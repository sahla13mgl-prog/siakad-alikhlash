import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QURAN_SURAHS,
  formatTahfizSurahRange,
  getSurahByName,
  searchQuranSurahs,
} from '../data/quranSurahs';
import {
  buildWhatsAppCredentialsMessage,
  buildWhatsAppDirectUrl,
  buildWhatsAppUrl,
  clearDeletedProgramGroupFromStudents,
  ensureTeacherRoleForProgramGroup,
  filterMessagesForRole,
  matchStudentsForPortal,
  normalizeIndonesianPhone,
  syncMissingManagedAccounts,
} from './schoolUtils';
import type { ManagedUser, SchoolMessage, Student, Teacher, TeacherAssignment } from '../types';

const makeStudent = (overrides: Partial<Student> & Pick<Student, 'id' | 'name' | 'nis' | 'nisn' | 'className'>): Student => ({
  gender: 'L',
  birthPlaceDate: 'Jakarta, 01 Januari 2016',
  address: 'Jl. Sekolah No. 1',
  classId: 'cls_1',
  tahfizGroup: '',
  ummiGroup: '',
  entryYear: '2026',
  status: 'Aktif',
  fatherName: 'Ridwan',
  motherName: 'Aisyah',
  parentPhone: '081234567801',
  parentEmail: 'wali@contoh.id',
  ownerId: 'demo_admin',
  ...overrides,
});

const makeTeacher = (overrides: Partial<Teacher> & Pick<Teacher, 'id' | 'name'>): Teacher => ({
  nip: '19900101',
  email: 'guru@sch.id',
  phone: '0811223344',
  address: 'Jakarta',
  position: 'Guru Tahfiz',
  teachingFields: 'Tahfiz',
  active: true,
  ownerId: 'demo_admin',
  ...overrides,
});

describe("Al-Qur'an 114 Surahs helper", () => {
  it('contains all 114 surahs across 30 juz', () => {
    assert.equal(QURAN_SURAHS.length, 114);
    assert.equal(QURAN_SURAHS[0].name, 'Al-Fatihah');
    assert.equal(QURAN_SURAHS[113].name, 'An-Nas');
    assert.equal(QURAN_SURAHS[113].juzEnd, 30);
  });

  it('finds surahs by name, number, and juz', () => {
    assert.equal(searchQuranSurahs('mulk')[0]?.name, 'Al-Mulk');
    assert.equal(searchQuranSurahs('112')[0]?.name, 'Al-Ikhlas');
    const juz30 = searchQuranSurahs('juz 30');
    assert.ok(juz30.some((s) => s.name === 'An-Naba'));
    assert.ok(juz30.some((s) => s.name === 'An-Nas'));
  });

  it('looks up surah by name ignoring punctuation and case', () => {
    const naba = getSurahByName('an naba');
    assert.equal(naba?.number, 78);
    assert.equal(naba?.totalAyat, 40);
  });

  it('formats single-surah and cross-surah Murajaah ranges', () => {
    assert.equal(
      formatTahfizSurahRange({
        surah: 'Al-Mulk',
        ayatStart: 1,
        ayatEnd: 12,
        activityType: 'Ziyadah',
      }),
      'QS. Al-Mulk ayat 1–12',
    );
    assert.equal(
      formatTahfizSurahRange({
        surah: 'An-Naba',
        ayatStart: 1,
        surahEnd: 'An-Naziat',
        ayatEnd: 15,
        activityType: 'Murajaah',
      }),
      'QS. An-Naba ayat 1 s.d. QS. An-Naziat ayat 15',
    );
  });
});

describe('WhatsApp & auto-account sync utilities', () => {
  it('normalizes Indonesian phone numbers and builds safe wa.me links', () => {
    assert.equal(normalizeIndonesianPhone('0812-3456-7890'), '6281234567890');
    assert.equal(normalizeIndonesianPhone('+62 811 2233 44'), '62811223344');
    assert.equal(normalizeIndonesianPhone(''), '');

    const msg = buildWhatsAppCredentialsMessage({
      recipientName: 'Budi',
      username: '0154829101',
      password: 'sdqu2026',
      schoolName: 'SDIT Al Ikhlash',
      roleLabel: 'Siswa',
    });
    assert.ok(msg.includes('https://siakad-alikhlash.netlify.app/'));
    assert.ok(msg.includes('0154829101'));
    assert.ok(msg.includes('sdqu2026'));

    const url = buildWhatsAppUrl('0812-3456-7890', msg);
    assert.ok(url.startsWith('https://wa.me/6281234567890?text='));
    assert.ok(buildWhatsAppUrl('', msg).startsWith('https://wa.me/?text='));

    const teacherMsg = buildWhatsAppCredentialsMessage({
      recipientName: 'Ustadz Ahmad',
      username: 'ahmad',
      password: 'alikhlash1',
      schoolName: 'SDIT Al Ikhlash',
      roleLabel: 'Guru',
    });
    assert.ok(teacherMsg.includes('https://siakad-alikhlash.netlify.app/'));
    assert.ok(buildWhatsAppDirectUrl('0812-3456-7890', teacherMsg, 'auto', false).startsWith('https://web.whatsapp.com/send?phone=6281234567890&text='));
    assert.ok(buildWhatsAppDirectUrl('0812-3456-7890', teacherMsg, 'auto', true).startsWith('whatsapp://send?phone=6281234567890&text='));
    assert.ok(buildWhatsAppDirectUrl('0812-3456-7890', teacherMsg, 'web').startsWith('https://web.whatsapp.com/send?phone=6281234567890&text='));
    assert.ok(buildWhatsAppDirectUrl('0812-3456-7890', teacherMsg, 'app').startsWith('whatsapp://send?phone=6281234567890&text='));
    assert.ok(buildWhatsAppDirectUrl('', teacherMsg, 'web').startsWith('https://web.whatsapp.com/send?text='));
    assert.ok(buildWhatsAppDirectUrl('0812-3456-7890', teacherMsg, 'wa_me').startsWith('https://wa.me/6281234567890?text='));
  });

  it('auto-syncs missing student and teacher accounts idempotently', () => {
    const students: Student[] = [
      makeStudent({ id: 'stu_1', nis: '202601', nisn: '0150001111', name: 'Ahmad Fatih', className: 'Kelas 5A' }),
      makeStudent({ id: 'stu_2', nis: '202602', nisn: '', name: 'Zahra Salma', gender: 'P', className: 'Kelas 5A' }),
    ];
    const teachers: Teacher[] = [
      makeTeacher({ id: 'tch_1', name: 'Ustadz Salman Al-Farisi', email: 'salman@sch.id' }),
    ];
    const existing: ManagedUser[] = [];
    const first = syncMissingManagedAccounts(students, teachers, existing, 'demo_admin');
    assert.equal(first.addedCount, 3);

    const stu1Acc = first.users.find((u) => u.linkedStudentIds?.includes('stu_1'));
    const stu2Acc = first.users.find((u) => u.linkedStudentIds?.includes('stu_2'));
    const tchAcc = first.users.find((u) => u.category === 'guru');
    assert.equal(stu1Acc?.username, '0150001111');
    assert.equal(stu1Acc?.password, 'sdqu2026');
    assert.equal(stu2Acc?.username, '202602');
    assert.equal(tchAcc?.password, 'alikhlash1');

    const second = syncMissingManagedAccounts(students, teachers, first.users, 'demo_admin');
    assert.equal(second.addedCount, 0);
    assert.equal(second.users.length, 3);
  });
});

describe('Role-scoped communication & portal search', () => {
  const sampleMessages: SchoolMessage[] = [
    {
      id: 'm1',
      threadId: 't1',
      studentName: 'Seluruh Sekolah',
      category: 'Informasi Sekolah',
      isSchoolWide: true,
      senderName: 'Admin',
      senderRole: 'Administrator',
      body: 'Libur nasional pekan depan.',
      read: false,
      createdAt: '2026-12-20T08:00:00Z',
      ownerId: 'demo_admin',
    },
    {
      id: 'm2',
      threadId: 't2',
      studentName: 'Ahmad Fatih',
      category: 'Tahfiz',
      senderName: 'Ustadz Salman',
      senderRole: 'Guru Tahfiz',
      body: 'Setoran lancar.',
      read: false,
      createdAt: '2026-12-20T09:00:00Z',
      ownerId: 'demo_admin',
    },
    {
      id: 'm3',
      threadId: 't3',
      studentName: 'Budi Santoso',
      category: 'Metode Ummi',
      senderName: 'Ustadzah Maryam',
      senderRole: 'Guru Ummi',
      body: 'Lanjut halaman 12.',
      read: false,
      createdAt: '2026-12-20T10:00:00Z',
      ownerId: 'demo_admin',
    },
    {
      id: 'm4',
      threadId: 't4',
      studentName: 'Budi Santoso',
      category: 'Diniyah',
      targetClass: 'Kelas 3A',
      senderName: 'Ustadz Fauzi',
      senderRole: 'Guru Diniyah',
      body: 'Tugas Fikih.',
      read: false,
      createdAt: '2026-12-20T11:00:00Z',
      ownerId: 'demo_admin',
    },
  ];

  it('shows Informasi Sekolah to ALL roles while scoping private messages', () => {
    const parentMsgs = filterMessagesForRole({
      messages: sampleMessages,
      activeRole: 'orang_tua',
      actorName: 'Wali Ahmad',
      scopedStudentNames: new Set(['ahmad fatih']),
    });
    assert.deepEqual(parentMsgs.map((m) => m.id), ['m1', 'm2']);

    const tahfizMsgs = filterMessagesForRole({
      messages: sampleMessages,
      activeRole: 'guru_tahfiz',
      actorName: 'Ustadz Salman',
      scopedStudentNames: new Set(['ahmad fatih']),
    });
    assert.deepEqual(tahfizMsgs.map((m) => m.id), ['m1', 'm2']);

    const ummiMsgs = filterMessagesForRole({
      messages: sampleMessages,
      activeRole: 'guru_ummi',
      actorName: 'Ustadzah Maryam',
      scopedStudentNames: new Set(['budi santoso']),
    });
    assert.deepEqual(ummiMsgs.map((m) => m.id), ['m1', 'm3']);

    const diniyahMsgs = filterMessagesForRole({
      messages: sampleMessages,
      activeRole: 'guru_diniyah',
      actorName: 'Ustadz Fauzi',
      scopedStudentNames: new Set(['budi santoso']),
      diniyahClasses: ['Kelas 3A'],
    });
    assert.deepEqual(diniyahMsgs.map((m) => m.id), ['m1', 'm4']);
  });

  it('matches portal students by name, NISN, or full class roster', () => {
    const students: Student[] = [
      makeStudent({ id: '1', nis: '101', nisn: '0011', name: 'Fatih', className: 'Kelas 5A' }),
      makeStudent({ id: '2', nis: '102', nisn: '0012', name: 'Aisyah', gender: 'P', className: 'Kelas 5A' }),
      makeStudent({ id: '3', nis: '103', nisn: '0013', name: 'Zayd', classId: 'c2', className: 'Kelas 3B' }),
    ];

    const byClass = matchStudentsForPortal(students, 'Kelas 5A');
    assert.equal(byClass.matchedClass, 'Kelas 5A');
    assert.equal(byClass.students.length, 2);

    const byNisn = matchStudentsForPortal(students, '0013');
    assert.equal(byNisn.students.length, 1);
    assert.equal(byNisn.students[0].name, 'Zayd');

    const byName = matchStudentsForPortal(students, 'fatih');
    assert.equal(byName.students.length, 1);
    assert.equal(byName.matchedClass, null);
  });
});

describe('ProgramGroup (Halaqah) synchronization helpers', () => {
  it('ensureTeacherRoleForProgramGroup auto-adds guru_tahfiz/guru_ummi idempotently', () => {
    const existing: TeacherAssignment[] = [
      {
        id: 'asg_1',
        teacherId: 'tch_1',
        teacherName: 'Ustadz Salman Al-Farisi',
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum'],
        targetName: 'Wali Kelas 4A',
        academicYear: '2026/2027',
        period: 'Semester Ganjil 2026/2027',
        active: true,
        ownerId: 'admin',
      },
    ];

    const first = ensureTeacherRoleForProgramGroup({
      group: { program: 'Tahfiz', teacherId: 'tch_1', teacherName: 'Ustadz Salman Al-Farisi' },
      assignments: existing,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      ownerId: 'admin',
    });
    assert.equal(first.changed, true);
    assert.deepEqual(first.upserted?.selectedRoles, ['guru_umum', 'guru_tahfiz']);

    // Idempotent second call
    const second = ensureTeacherRoleForProgramGroup({
      group: { program: 'Tahfiz', teacherId: 'tch_1', teacherName: 'Ustadz Salman Al-Farisi' },
      assignments: first.assignments,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      ownerId: 'admin',
    });
    assert.equal(second.changed, false);

    // Creates new assignment when teacher has none yet
    const created = ensureTeacherRoleForProgramGroup({
      group: { program: 'Ummi', teacherId: 'tch_2', teacherName: 'Ustadzah Maryam' },
      assignments: first.assignments,
      academicYear: '2026/2027',
      semester: 'Ganjil',
      ownerId: 'admin',
    });
    assert.equal(created.changed, true);
    assert.equal(created.assignments.length, 2);
    assert.deepEqual(created.upserted?.selectedRoles, ['guru_ummi']);
  });

  it('clearDeletedProgramGroupFromStudents clears only matching program group references', () => {
    const students: Student[] = [
      makeStudent({ id: '1', nis: '1', nisn: '001', name: 'Ali', className: '4A', tahfizGroup: 'Halaqah A', ummiGroup: 'Ummi 1' }),
      makeStudent({ id: '2', nis: '2', nisn: '002', name: 'Budi', className: '4A', tahfizGroup: 'Halaqah B', ummiGroup: 'Ummi 1' }),
    ];

    const res = clearDeletedProgramGroupFromStudents(students, { program: 'Tahfiz', name: 'Halaqah A' });
    assert.equal(res.changedStudents.length, 1);
    assert.equal(res.students[0].tahfizGroup, '');
    assert.equal(res.students[0].ummiGroup, 'Ummi 1');
    assert.equal(res.students[1].tahfizGroup, 'Halaqah B');
  });
});

