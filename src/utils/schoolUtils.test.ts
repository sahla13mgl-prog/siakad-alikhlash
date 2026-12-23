import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  QURAN_SURAHS,
  formatTahfizSurahRange,
  getSurahByName,
  searchQuranSurahs,
} from '../data/quranSurahs';
import {
  buildStudentTeacherHistory,
  buildTeacherMessageTargets,
  buildWhatsAppCredentialsMessage,
  buildWhatsAppDirectUrl,
  buildWhatsAppUrl,
  clearDeletedProgramGroupFromStudents,
  ensureTeacherRoleForProgramGroup,
  filterMessagesForRole,
  formatConciseHomeroomLabel,
  getSupervisingTeachersForStudents,
  matchStudentsForPortal,
  normalizeIndonesianPhone,
  syncMissingManagedAccounts,
  syncPrincipalToManagedUsers,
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

describe('Supervising teachers and group broadcast communication', () => {
  it('getSupervisingTeachersForStudents gathers homeroom, halaqah, schedule, and assignment teachers', () => {
    const stu = makeStudent({ id: 's1', nis: '1', nisn: '001', name: 'Ali', className: 'Kelas 4A', tahfizGroup: 'Halaqah A', ummiGroup: 'Ummi 1' });
    const classes = [
      { id: 'c4a', name: 'Kelas 4A', level: '4', homeroomTeacher: 'Ustadzah Fatimah', academicYear: '2026/2027', capacity: 25, room: 'R1', ownerId: 'd' },
      { id: 'c5a', name: 'Kelas 5A', level: '5', homeroomTeacher: 'Ustadz Tidak Mengajar', academicYear: '2026/2027', capacity: 25, room: 'R2', ownerId: 'd' },
    ];
    const groups = [
      { id: 'g1', program: 'Tahfiz' as const, name: 'Halaqah A', teacherName: 'Ustadz Salman', studentIds: ['s1'], academicYear: '2026/2027', ownerId: 'd' },
      { id: 'g2', program: 'Tahfiz' as const, name: 'Halaqah B', teacherName: 'Ustadz Zaid', studentIds: ['s9'], academicYear: '2026/2027', ownerId: 'd' },
      { id: 'g3', program: 'Ummi' as const, name: 'Ummi 1', teacherName: 'Ustadzah Maryam', studentIds: ['s1'], academicYear: '2026/2027', ownerId: 'd' },
    ];
    const schedules = [
      { id: 'sc1', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
    ];
    const teachers = getSupervisingTeachersForStudents({
      students: [stu],
      classes,
      programGroups: groups,
      teacherAssignments: [],
      lessonSchedules: schedules,
    });
    assert.deepEqual(teachers.sort(), [
      'Ustadz Bilal',
      'Ustadz Salman',
      'Ustadzah Fatimah',
      'Ustadzah Maryam',
    ]);
  });

  it('allows teachers to target all supervised students and filters parent inbox to supervising teachers only', () => {
    const stu1 = makeStudent({ id: 's1', nis: '1', nisn: '001', name: 'Ali', className: 'Kelas 4A', tahfizGroup: 'Halaqah A' });
    const stu2 = makeStudent({ id: 's2', nis: '2', nisn: '002', name: 'Umar', className: 'Kelas 4B', tahfizGroup: 'Halaqah A' });
    const targets = buildTeacherMessageTargets({
      activeRole: 'guru_tahfiz',
      students: [stu1, stu2],
      programGroups: [
        { id: 'g1', program: 'Tahfiz', name: 'Halaqah A', teacherName: 'Ustadz Salman', studentIds: ['s1', 's2'], academicYear: '2026/2027', ownerId: 'd' },
      ],
    });
    assert.equal(targets[0].value, 'Seluruh Siswa Halaqah Tahfiz');
    assert.equal(targets[0].targetProgram, 'Tahfiz');

    const msgs: SchoolMessage[] = [
      {
        id: 'broadcast_my_teacher',
        threadId: 't_b1',
        studentName: 'Seluruh Siswa Halaqah Tahfiz',
        category: 'Tahfiz',
        targetGroup: 'Seluruh Siswa Halaqah Tahfiz',
        targetProgram: 'Tahfiz',
        senderName: 'Ustadz Salman',
        senderRole: 'Guru Tahfiz',
        body: 'Besok murajaah juz 30.',
        read: false,
        createdAt: '2026-12-20T09:00:00Z',
        ownerId: 'd',
      },
      {
        id: 'broadcast_other_teacher',
        threadId: 't_b2',
        studentName: 'Seluruh Siswa Halaqah Tahfiz',
        category: 'Tahfiz',
        targetGroup: 'Seluruh Siswa Halaqah Tahfiz',
        targetProgram: 'Tahfiz',
        senderName: 'Ustadz Zaid',
        senderRole: 'Guru Tahfiz',
        body: 'Pesan halaqah lain.',
        read: false,
        createdAt: '2026-12-20T09:05:00Z',
        ownerId: 'd',
      },
      {
        id: 'direct_unrelated_teacher',
        threadId: 't_d1',
        studentName: 'Ali',
        category: 'Akademik',
        senderName: 'Ustadz Asing',
        senderRole: 'Guru Mapel',
        body: 'Seharusnya tidak muncul.',
        read: false,
        createdAt: '2026-12-20T09:10:00Z',
        ownerId: 'd',
      },
    ];

    const parentInbox = filterMessagesForRole({
      messages: msgs,
      activeRole: 'orang_tua',
      actorName: 'Wali Ali',
      scopedStudentNames: new Set(['ali']),
      allowedTeacherNames: ['Ustadz Salman', 'Ustadzah Fatimah'],
      studentClassNames: ['Kelas 4A'],
      studentGroupNames: ['Halaqah A'],
    });
    assert.deepEqual(parentInbox.map((m) => m.id), ['broadcast_my_teacher']);
  });
});

describe('formatConciseHomeroomLabel & buildStudentTeacherHistory', () => {
  it('formats homeroom labels concisely', () => {
    assert.equal(formatConciseHomeroomLabel('Kelas 1 Abu Bakar'), 'Wali Kelas 1');
    assert.equal(formatConciseHomeroomLabel('Kelas 4A'), 'Wali Kelas 4A');
    assert.equal(formatConciseHomeroomLabel('5B'), 'Wali Kelas 5B');
  });

  it('builds strictly concise supervising teacher labels scoped to the student', () => {
    const stu = makeStudent({
      id: 'stu_1',
      name: 'Naila',
      nis: '1001',
      nisn: '001122',
      classId: 'c1',
      className: 'Kelas 1 Abu Bakar',
      tahfizGroup: 'Halaqah A',
      ummiGroup: 'Ummi Jilid 2',
    });

    const rows = buildStudentTeacherHistory({
      student: stu,
      classes: [
        {
          id: 'c1',
          name: 'Kelas 1 Abu Bakar',
          level: '1',
          homeroomTeacher: 'Ustadzah Nur',
          academicYear: '2026/2027',
          capacity: 28,
          room: 'R1',
          ownerId: 'd',
        },
      ],
      programGroups: [
        {
          id: 'pg_t1',
          program: 'Tahfiz',
          name: 'Halaqah A',
          teacherName: 'Ustadz Salman',
          academicYear: '2026/2027',
          studentIds: ['stu_1'],
          ownerId: 'd',
        },
        {
          id: 'pg_t2',
          program: 'Tahfiz',
          name: 'Halaqah B',
          teacherName: 'Ustadz Lain',
          academicYear: '2026/2027',
          studentIds: ['stu_999'],
          ownerId: 'd',
        },
        {
          id: 'pg_u1',
          program: 'Ummi',
          name: 'Ummi Jilid 2',
          teacherName: 'Ustadzah Maryam',
          academicYear: '2026/2027',
          studentIds: ['stu_1'],
          ownerId: 'd',
        },
      ],
      teacherAssignments: [
        {
          id: 'ta_1',
          teacherName: 'Ustadzah Nur',
          roleType: 'guru_kelas',
          selectedRoles: ['guru_umum'],
          targetName: 'Wali Kelas 1 Abu Bakar',
          academicYear: '2026/2027',
          period: 'Ganjil',
          active: true,
          ownerId: 'd',
        },
      ],
      lessonSchedules: [
        {
          id: 'ls_1',
          day: 'Senin',
          startTime: '07:30',
          endTime: '08:15',
          classId: 'c1',
          className: 'Kelas 1 Abu Bakar',
          subjectName: 'Fikih',
          teacherName: 'Ustadz Fauzi',
          room: 'R1',
          academicYear: '2026/2027',
          ownerId: 'd',
        },
        {
          id: 'ls_2',
          day: 'Selasa',
          startTime: '08:00',
          endTime: '09:00',
          classId: 'c1',
          className: 'Kelas 1 Abu Bakar',
          subjectName: 'PJOK',
          teacherName: 'Ustadz Budi',
          room: 'Lapangan',
          academicYear: '2026/2027',
          ownerId: 'd',
        },
      ],
      activeAcademicYear: '2026/2027',
    });

    const labels = rows.map((r) => `${r.teacherName} => ${r.roleLabel}`);
    assert.ok(labels.includes('Ustadzah Nur => Wali Kelas 1'));
    assert.ok(labels.includes('Ustadz Salman => Tahfiz'));
    assert.ok(labels.includes('Ustadzah Maryam => Metode Ummi'));
    assert.ok(labels.includes('Ustadz Fauzi => Diniyah: Fikih'));
    assert.ok(labels.includes('Ustadz Budi => Guru PJOK'));
    assert.ok(!labels.some((l) => l.includes('Ustadz Lain')));
  });
});

describe('syncPrincipalToManagedUsers', () => {
  it('assigns isPrincipal to selected teacher and revokes from previous principal without losing teaching roles', () => {
    const teachers = [
      makeTeacher({ id: 't1', name: 'Ustadz H. Abdullah', email: 'abdullah@sch.id' }),
      makeTeacher({ id: 't2', name: 'Ustadzah Siti Rahmah', email: 'rahmah@sch.id' }),
    ];
    const users: ManagedUser[] = [
      {
        id: 'usr_t1',
        username: 'abdullah',
        password: '123',
        displayName: 'Ustadz H. Abdullah',
        email: 'abdullah@sch.id',
        category: 'guru',
        teacherAccesses: ['guru_umum'],
        isPrincipal: true,
        active: true,
        ownerId: 'd',
      },
      {
        id: 'usr_t2',
        username: 'rahmah',
        password: '123',
        displayName: 'Ustadzah Siti Rahmah',
        email: 'rahmah@sch.id',
        category: 'guru',
        teacherAccesses: ['guru_tahfiz'],
        active: true,
        ownerId: 'd',
      },
    ];

    const res = syncPrincipalToManagedUsers({
      principalTeacherId: 't2',
      principalName: 'Ustadzah Siti Rahmah',
      teachers,
      users,
    });

    assert.equal(res.changedCount, 2);
    const oldPrincipal = res.users.find((u) => u.id === 'usr_t1');
    const newPrincipal = res.users.find((u) => u.id === 'usr_t2');
    assert.equal(oldPrincipal?.isPrincipal, undefined);
    assert.deepEqual(oldPrincipal?.teacherAccesses, ['guru_umum']);
    assert.equal(newPrincipal?.isPrincipal, true);
    assert.deepEqual(newPrincipal?.teacherAccesses, ['guru_tahfiz']);
    assert.equal(res.matchedUser?.id, 'usr_t2');
  });
});



