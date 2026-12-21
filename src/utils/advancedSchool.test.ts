import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPromotionBatch,
  buildBackupRecord,
  buildPromotionConflicts,
  computeIntegrityChecksum,
  computeTeacherMetrics,
  revertPromotionBatch,
  summarizeAttendance,
  validateBackupPayload,
} from './advancedSchool';
import type { ClassRoom, EnrollmentHistoryRecord, Student, Teacher } from '../types';

const sampleStudents: Student[] = [
  {
    id: 'stu_a',
    nis: '2026001',
    nisn: '001',
    name: 'Ahmad Fatih',
    gender: 'L',
    birthPlaceDate: 'Jakarta, 1 Jan 2016',
    address: 'Jl. Melati',
    classId: 'cls_4',
    className: 'Kelas 4',
    entryYear: '2022',
    status: 'Aktif',
    fatherName: 'Ayah A',
    motherName: 'Ibu A',
    parentPhone: '0812',
    parentEmail: 'a@example.com',
    ownerId: 'demo',
  },
];

const sampleEnrollments: EnrollmentHistoryRecord[] = [
  {
    id: 'enr_old',
    studentId: 'stu_a',
    studentName: 'Ahmad Fatih',
    nis: '2026001',
    academicYear: '2026/2027',
    semester: 'Ganjil',
    classId: 'cls_4',
    className: 'Kelas 4',
    homeroomTeacher: 'Ust. Budi',
    status: 'Aktif',
    entryDate: '2026-07-13',
    ownerId: 'demo',
  },
];

const cls4: ClassRoom = {
  id: 'cls_4',
  name: 'Kelas 4',
  level: '4',
  homeroomTeacher: 'Ust. Budi',
  academicYear: '2026/2027',
  capacity: 28,
  room: 'R-4',
  ownerId: 'demo',
};

const cls5: ClassRoom = {
  id: 'cls_5',
  name: 'Kelas 5',
  level: '5',
  homeroomTeacher: 'Ustzh. Siti',
  academicYear: '2027/2028',
  capacity: 28,
  room: 'R-5',
  ownerId: 'demo',
};

test('computeIntegrityChecksum is deterministic and detects changes', () => {
  const c1 = computeIntegrityChecksum('{"students":[1,2]}');
  const c2 = computeIntegrityChecksum('{"students":[1,2]}');
  const c3 = computeIntegrityChecksum('{"students":[1,3]}');
  assert.equal(c1, c2);
  assert.notEqual(c1, c3);
});

test('applyPromotionBatch preserves history, permanent NIS, and revert restores cleanly', () => {
  const res = applyPromotionBatch({
    students: sampleStudents,
    enrollments: sampleEnrollments,
    selectedStudentIds: ['stu_a'],
    sourceYear: '2026/2027',
    targetYear: '2027/2028',
    targetSemester: 'Ganjil',
    sourceClass: cls4,
    targetClass: cls5,
    actionType: 'Naik Kelas',
    actorName: 'Admin',
    ownerId: 'demo',
    nowIso: '2027-07-10T08:00:00.000Z',
  });

  // NIS unchanged, class updated
  assert.equal(res.students[0].nis, '2026001');
  assert.equal(res.students[0].classId, 'cls_5');
  assert.equal(res.students[0].status, 'Aktif');
  // Prior enrollment kept, only 1 active enrollment
  assert.equal(res.enrollments.length, 2);
  assert.equal(res.enrollments.filter((e) => e.status === 'Aktif').length, 1);

  // Conflict detected if targeting same period again
  const conflicts = buildPromotionConflicts(
    res.enrollments,
    ['stu_a'],
    '2027/2028',
    'Ganjil',
    'Naik Kelas',
  );
  assert.equal(conflicts.length, 1);

  // Revert restores prior state accurately
  const reverted = revertPromotionBatch(res.students, res.enrollments, res.batch, 'Admin');
  assert.equal(reverted.students[0].classId, 'cls_4');
  assert.equal(reverted.enrollments.length, 1);
  assert.equal(reverted.enrollments[0].status, 'Aktif');
  assert.equal(reverted.batch.reverted, true);
});

test('computeTeacherMetrics produces pending items and completion scores', () => {
  const teachers: Teacher[] = [
    {
      id: 't1',
      nip: '001',
      name: 'Ustadz Salman Al-Farisi',
      email: 'salman@x.id',
      phone: '0811',
      address: 'Depok',
      position: 'Guru Tahfiz',
      teachingFields: 'Tahfiz',
      active: true,
      ownerId: 'demo',
    },
  ];
  const metrics = computeTeacherMetrics({
    teachers,
    journals: [],
    grades: [],
    dailyReports: [],
    tahfizRecords: [],
    ummiRecords: [],
    diniyahRecords: [],
    monthlyReports: [],
    documents: [],
    assignments: [],
  });
  assert.equal(metrics.length, 1);
  assert.equal(metrics[0].pendingItems.includes('Jurnal pembelajaran belum diisi'), true);
  assert.equal(metrics[0].pendingItems.includes('Laporan bulanan belum dikirim'), true);
});

test('buildBackupRecord excludes nested backups and validateBackupPayload catches tampering', () => {
  const snapshot = {
    students: sampleStudents,
    documents: [{ id: 'd1', driveFileId: 'abc' }],
    backups: [{ id: 'nested_should_not_appear' }],
  };
  const bkp = buildBackupRecord({
    snapshot,
    label: 'Tes Backup',
    type: 'Manual',
    createdBy: 'Admin',
    ownerId: 'demo',
  });
  assert.equal(bkp.status, 'Berhasil');
  assert.equal(bkp.includesDocumentsMeta, true);
  const parsed = JSON.parse(bkp.payloadJson) as Record<string, unknown>;
  assert.equal('backups' in parsed, false);

  const okCheck = validateBackupPayload(bkp.payloadJson, bkp.checksum);
  assert.equal(okCheck.ok, true);

  const badCheck = validateBackupPayload(`${bkp.payloadJson} `, bkp.checksum);
  assert.equal(badCheck.ok, false);
});

test('summarizeAttendance counts all 5 attendance statuses accurately', () => {
  const summary = summarizeAttendance([
    { id: '1', studentId: 's', studentName: 'S', nis: '1', className: 'K', date: '2026-12-01', checkInTime: '', checkOutTime: '', status: 'Hadir', recordedBy: '', note: '', ownerId: '' },
    { id: '2', studentId: 's', studentName: 'S', nis: '1', className: 'K', date: '2026-12-02', checkInTime: '', checkOutTime: '', status: 'Terlambat', recordedBy: '', note: '', ownerId: '' },
    { id: '3', studentId: 's', studentName: 'S', nis: '1', className: 'K', date: '2026-12-03', checkInTime: '', checkOutTime: '', status: 'Izin', recordedBy: '', note: '', ownerId: '' },
    { id: '4', studentId: 's', studentName: 'S', nis: '1', className: 'K', date: '2026-12-04', checkInTime: '', checkOutTime: '', status: 'Sakit', recordedBy: '', note: '', ownerId: '' },
    { id: '5', studentId: 's', studentName: 'S', nis: '1', className: 'K', date: '2026-12-05', checkInTime: '', checkOutTime: '', status: 'Tanpa Keterangan', recordedBy: '', note: '', ownerId: '' },
  ]);
  assert.deepEqual(summary, { Hadir: 1, Terlambat: 1, Izin: 1, Sakit: 1, Alpa: 1 });
});
