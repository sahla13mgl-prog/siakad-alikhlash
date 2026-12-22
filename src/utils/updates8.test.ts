import assert from 'node:assert/strict';
import test from 'node:test';
import { authenticateDemoUser, buildManagedAuthEmail } from './demoAuth';
import { clearReportsOnlyData, REPORT_ONLY_COLLECTIONS, stripUndefinedDeep } from './schoolUtils';
import type { ManagedUser } from '../types';

test('REPORT_ONLY_COLLECTIONS contains strictly report/transaction collections and excludes Buku Induk & Manajemen Pengguna', () => {
  const forbidden = [
    'managedUsers',
    'settings',
    'students',
    'teachers',
    'classes',
    'subjects',
    'academicYears',
    'teacherAssignments',
    'dutySchedules',
    'programGroups',
    'lessonSchedules',
    'enrollmentHistory',
    'promotionBatches',
    'documents',
    'calendarEvents',
    'academicArchives',
    'backups',
    'auditLogs',
  ];
  const set = new Set<string>(REPORT_ONLY_COLLECTIONS);
  for (const name of forbidden) {
    assert.equal(set.has(name), false, `Collection "${name}" MUST NOT be deleted by Hapus Data Laporan Saja`);
  }
  assert.equal(set.has('attendanceRecords'), true);
  assert.equal(set.has('dailyReports'), true);
  assert.equal(set.has('incidents'), true);
  assert.equal(set.has('monthlyReports'), true);
  assert.equal(set.has('tahfizRecords'), true);
  assert.equal(set.has('ummiRecords'), true);
  assert.equal(set.has('diniyahRecords'), true);
  assert.equal(set.has('grades'), true);
  assert.equal(set.has('journals'), true);
  assert.equal(set.has('messages'), true);
  assert.equal(set.has('notifications'), true);
});

test('clearReportsOnlyData clears all 15 report collections while preserving managedUsers and Buku Induk', () => {
  const snapshot = {
    settings: { id: 'settings_1', schoolName: 'SD Al Ikhlash' },
    managedUsers: [{ id: 'usr_admin', username: 'admin' }],
    students: [{ id: 'stu_1', name: 'Fatih' }],
    teachers: [{ id: 'tch_1', name: 'Ust. Ahmad' }],
    classes: [{ id: 'cls_1', name: 'Kelas 1' }],
    subjects: [{ id: 'sub_1', name: 'MTK' }],
    academicYears: [{ id: 'ay_1', name: '2026/2027' }],
    teacherAssignments: [{ id: 'asg_1' }],
    dutySchedules: [{ id: 'duty_1' }],
    programGroups: [{ id: 'pg_1' }],
    lessonSchedules: [{ id: 'ls_1' }],
    enrollmentHistory: [{ id: 'enr_1' }],
    promotionBatches: [{ id: 'pb_1' }],
    documents: [{ id: 'doc_1' }],
    calendarEvents: [{ id: 'cal_1' }],
    academicArchives: [{ id: 'arc_1' }],
    backups: [{ id: 'bkp_1' }],
    attendanceRecords: [{ id: 'att_1' }, { id: 'att_2' }],
    lessonAttendance: [{ id: 'la_1' }],
    tahfizRecords: [{ id: 'thf_1' }],
    ummiRecords: [{ id: 'umm_1' }],
    diniyahRecords: [{ id: 'din_1' }],
    grades: [{ id: 'grd_1' }],
    journals: [{ id: 'jrn_1' }],
    dailyReports: [{ id: 'dr_1' }, { id: 'dr_2' }],
    incidents: [{ id: 'inc_1' }],
    assignments: [{ id: 'asn_1' }],
    monthlyReports: [{ id: 'mr_1' }],
    reportApprovals: [{ id: 'ra_1' }],
    teacherEvaluations: [{ id: 'te_1' }],
    messages: [{ id: 'msg_1' }],
    notifications: [{ id: 'ntf_1' }],
    auditLogs: [
      {
        id: 'log_0',
        action: 'INIT',
        module: 'Sistem',
        detail: 'Init',
        actorName: 'Admin',
        actorEmail: 'admin@test.id',
        timestamp: '2026-07-01T00:00:00.000Z',
        ownerId: 'owner_1',
      },
    ],
  };

  const { snapshot: next, removedCount } = clearReportsOnlyData(
    snapshot,
    'Administrator',
    'admin@sditalikhlash.sch.id',
    'owner_1',
    '2026-12-22T01:00:00.000Z',
  );

  // 2 + 1 + 1 + 1 + 1 + 1 + 1 + 2 + 1 + 1 + 1 + 1 + 1 + 1 + 1 = 17
  assert.equal(removedCount, 17);

  for (const col of REPORT_ONLY_COLLECTIONS) {
    assert.deepEqual(next[col], [], `Expected ${col} to be cleared`);
  }

  // Preserved collections untouched
  assert.deepEqual(next.settings, snapshot.settings);
  assert.deepEqual(next.managedUsers, snapshot.managedUsers);
  assert.deepEqual(next.students, snapshot.students);
  assert.deepEqual(next.teachers, snapshot.teachers);
  assert.deepEqual(next.classes, snapshot.classes);
  assert.deepEqual(next.subjects, snapshot.subjects);
  assert.deepEqual(next.academicYears, snapshot.academicYears);
  assert.deepEqual(next.teacherAssignments, snapshot.teacherAssignments);
  assert.deepEqual(next.dutySchedules, snapshot.dutySchedules);
  assert.deepEqual(next.programGroups, snapshot.programGroups);
  assert.deepEqual(next.lessonSchedules, snapshot.lessonSchedules);
  assert.deepEqual(next.enrollmentHistory, snapshot.enrollmentHistory);
  assert.deepEqual(next.promotionBatches, snapshot.promotionBatches);
  assert.deepEqual(next.documents, snapshot.documents);
  assert.deepEqual(next.calendarEvents, snapshot.calendarEvents);
  assert.deepEqual(next.academicArchives, snapshot.academicArchives);
  assert.deepEqual(next.backups, snapshot.backups);

  // Audit log prepended
  assert.equal(next.auditLogs.length, 2);
  assert.equal(next.auditLogs[0].action, 'CLEAR_REPORTS_ONLY');
  assert.match(next.auditLogs[0].detail, /17 data laporan/);
});

test('authenticateDemoUser rejects fake demo accounts when demoEnabled is false and guides Cloud Firebase sync', () => {
  const adminOnly: ManagedUser[] = [
    {
      id: 'usr_admin',
      username: 'admin',
      password: '123',
      displayName: 'Administrator Sekolah',
      email: 'admin@sditalikhlash.sch.id',
      category: 'admin',
      active: true,
      ownerId: 'owner_1',
    },
  ];

  const badGuru = authenticateDemoUser('guru', '123', 'guru_kelas', adminOnly, {
    demoEnabled: false,
  });
  assert.equal(badGuru.ok, false);
  assert.match(badGuru.error || '', /Hubungkan Cloud Firebase/i);

  const okAdmin = authenticateDemoUser('admin', '123', 'administrator', adminOnly, {
    demoEnabled: false,
  });
  assert.equal(okAdmin.ok, true);
  assert.equal(okAdmin.profile?.activeRole, 'administrator');
});

test('stripUndefinedDeep removes undefined keys recursively while preserving null and primitives', () => {
  const raw = {
    id: 'usr_admin',
    username: 'admin',
    teacherAccesses: undefined,
    teacherAccess: undefined,
    coordinatorRoles: undefined,
    note: null,
    active: true,
    count: 0,
    nested: { keep: 'ok', drop: undefined, list: [1, undefined, { a: 'x', b: undefined }] },
  };
  const cleaned = stripUndefinedDeep(raw);
  assert.equal('teacherAccesses' in cleaned, false);
  assert.equal('teacherAccess' in cleaned, false);
  assert.equal('coordinatorRoles' in cleaned, false);
  assert.equal(cleaned.note, null);
  assert.equal(cleaned.active, true);
  assert.equal(cleaned.count, 0);
  assert.deepEqual(cleaned.nested, { keep: 'ok', list: [1, { a: 'x' }] });
});

test('buildManagedAuthEmail generates deterministic emails for usernames and preserves real emails', () => {
  assert.equal(buildManagedAuthEmail('Fauzi'), 'fauzi@akun.sditalikhlash.sch.id');
  assert.equal(buildManagedAuthEmail(' 0154829101 '), '0154829101@akun.sditalikhlash.sch.id');
  assert.equal(
    buildManagedAuthEmail('ust.fauzi@sditalikhlash.sch.id'),
    'ust.fauzi@sditalikhlash.sch.id',
  );
  assert.equal(buildManagedAuthEmail('   '), '');
});

test('authenticateDemoUser skips plaintext password check only when skipPasswordCheck is explicitly true', () => {
  const teacherUser: ManagedUser[] = [
    {
      id: 'usr_tch_1',
      username: 'fauzi',
      password: '',
      displayName: 'Ustadz Ahmad Fauzi',
      email: 'fauzi@sditalikhlash.sch.id',
      category: 'guru',
      teacherAccesses: ['guru_umum'],
      active: true,
      ownerId: 'school_uid',
    },
  ];
  const denied = authenticateDemoUser('fauzi', 'wrong', 'guru_kelas', teacherUser, {
    demoEnabled: false,
  });
  assert.equal(denied.ok, false);

  const allowed = authenticateDemoUser('fauzi', 'server-verified-pw', 'guru_kelas', teacherUser, {
    demoEnabled: false,
    skipPasswordCheck: true,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.profile?.activeRole, 'guru_kelas');
});
