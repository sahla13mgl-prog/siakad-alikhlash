import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFinalScore,
  mapScoreToPredicate,
  mapScoreToLetterGrade,
  getIndonesianDayName,
  getHomeroomClassForTeacher,
  classifyArrivalStatus,
  hasDuplicateScan,
  validateTahfizEntry,
  computeTahfizAverage,
  canTransitionReportStatus,
  getAllowedModulesForRole,
  getAllowedModulesForRoles,
  isWithinCommunicationHours,
  getDefaultModuleForRole,
  DINIYAH_SUBJECT_OPTIONS,
  resolveEffectiveGradeWeights,
  getTeacherDutyDays,
  isTeacherOnDutyToday,
  getAvailableStudentsForProgramGroup,
  findDuplicateProgramStudents,
  buildClassScheduleMatrix,
  validateNewPassword,
  UMMI_SESSIONS,
  computeTahfizTwoAspectAverage,
  mapTahfizGradeToAutoStatus,
  evaluateTahfizTwoAspect,
  canModifyRecordWithin24Hours,
  getTeacherProgramGroups,
  getTeacherDiniyahClasses,
  getTeacherDiniyahSubjects,
  getTeacherAssignedClassesAllDays,
  isPjokSubjectName,
  detectScheduleConflict,
  formatDueDateTime,
  formatIndonesianLongDate,
  matchesTeacherName,
  resolveHomeroomTeacherForClass,
  resolveLiveTeacherSubjects,
  resolveDefaultTeacherForScheduleSubject,
  filterSchedulesForTeacherWorkspace,
  mapLetterGradeToQuranEvaluation,
} from './academic';

test('calculateFinalScore computes weighted average accurately', () => {
  const result = calculateFinalScore(
    { task: 90, daily: 85, practice: 80, exam: 92 },
    { task: 20, daily: 25, practice: 20, exam: 35 },
  );
  // 18 + 21.25 + 16 + 32.2 = 87.45 -> 87.5
  assert.equal(result, 87.5);
});

test('mapScoreToPredicate assigns expected Indonesian grade bands', () => {
  assert.equal(mapScoreToPredicate(95), 'A');
  assert.equal(mapScoreToPredicate(84), 'B');
  assert.equal(mapScoreToPredicate(73), 'C');
  assert.equal(mapScoreToPredicate(62), 'D');
});

test('mapScoreToLetterGrade assigns Tahfiz letter grades cleanly', () => {
  assert.equal(mapScoreToLetterGrade(96), 'A+');
  assert.equal(mapScoreToLetterGrade(91), 'A');
  assert.equal(mapScoreToLetterGrade(87), 'A-');
  assert.equal(mapScoreToLetterGrade(83), 'B+');
  assert.equal(mapScoreToLetterGrade(79), 'B');
  assert.equal(mapScoreToLetterGrade(75), 'B-');
  assert.equal(mapScoreToLetterGrade(68), 'C');
  assert.equal(mapScoreToLetterGrade(55), 'D');
});

test('getIndonesianDayName returns valid Indonesian weekday', () => {
  const validDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  assert.ok(validDays.includes(getIndonesianDayName(new Date('2026-12-21T08:00:00Z'))));
});

test('getHomeroomClassForTeacher matches class via assignment or homeroomTeacher', () => {
  const classes = [
    {
      id: 'cls_4a',
      name: '4A',
      level: '4',
      homeroomTeacher: 'Ustadzah Fatimah Azzahra',
      academicYear: '2026/2027',
      capacity: 28,
      room: 'R4A',
      ownerId: 'demo',
    },
    {
      id: 'cls_5a',
      name: '5A',
      level: '5',
      homeroomTeacher: 'Ustadz Ahmad',
      academicYear: '2026/2027',
      capacity: 28,
      room: 'R5A',
      ownerId: 'demo',
    },
  ];
  const matched = getHomeroomClassForTeacher('Fatimah', classes, []);
  assert.equal(matched?.name, '4A');
  assert.equal(getHomeroomClassForTeacher('Tidak Ada', classes, []), null);
});

test('classifyArrivalStatus detects Hadir vs Terlambat accurately', () => {
  assert.equal(classifyArrivalStatus('06:55', '07:00'), 'Hadir');
  assert.equal(classifyArrivalStatus('07:00', '07:00'), 'Hadir');
  assert.equal(classifyArrivalStatus('07:01', '07:00'), 'Terlambat');
});

test('hasDuplicateScan blocks duplicate check-in and check-out on same day', () => {
  const records = [
    { studentId: 's1', date: '2026-12-19', checkInTime: '06:50', checkOutTime: '' },
  ];
  assert.equal(hasDuplicateScan(records, 's1', '2026-12-19', 'in'), true);
  assert.equal(hasDuplicateScan(records, 's1', '2026-12-19', 'out'), false);
  assert.equal(hasDuplicateScan(records, 's2', '2026-12-19', 'in'), false);
});

test('validateTahfizEntry validates range and allows optional evaluation note', () => {
  assert.equal(
    validateTahfizEntry({
      studentId: 's1',
      surah: 'An-Naba',
      ayatStart: 1,
      ayatEnd: 10,
      status: 'Mengulang',
      note: '',
    }),
    null,
  );
  assert.equal(
    validateTahfizEntry({
      studentId: 's1',
      surah: 'An-Naba',
      ayatStart: 1,
      ayatEnd: 10,
      status: 'Mengulang',
      note: 'ab',
    }),
    'Catatan evaluasi terlalu singkat (minimal 3 karakter jika diisi).',
  );
  assert.equal(
    validateTahfizEntry({
      studentId: 's1',
      surah: 'An-Naba',
      ayatStart: 1,
      ayatEnd: 10,
      status: 'Harus Diulang',
      note: 'Mad wajib muttasil masih tertukar pada ayat 4-6',
    }),
    null,
  );
});

test('computeTahfizAverage averages 5 rubric dimensions cleanly', () => {
  assert.equal(
    computeTahfizAverage({ fluency: 90, accuracy: 85, tajwid: 88, makhraj: 87, independence: 90 }),
    88,
  );
});

test('canTransitionReportStatus enforces monthly report workflow', () => {
  assert.equal(canTransitionReportStatus('Draft', 'Dikirim'), true);
  assert.equal(canTransitionReportStatus('Dikirim', 'Disetujui'), true);
  assert.equal(canTransitionReportStatus('Draft', 'Disetujui'), false);
  assert.equal(canTransitionReportStatus('Diarsipkan', 'Dikirim'), false);
});

test('getAllowedModulesForRole scopes access strictly and removes campus_3d', () => {
  const parentModules = getAllowedModulesForRole('orang_tua');
  assert.equal(parentModules.includes('parent_portal'), true);
  assert.equal(parentModules.includes('audit_logs'), false);
  assert.equal(parentModules.includes('settings'), false);
  assert.equal((parentModules as string[]).includes('campus_3d'), false);

  const piketModules = getAllowedModulesForRole('guru_piket');
  assert.deepEqual(piketModules, ['attendance']);
  assert.equal(getDefaultModuleForRole('guru_piket'), 'attendance');

  const adminModules = getAllowedModulesForRole('administrator');
  assert.equal(adminModules.includes('audit_logs'), true);
  assert.equal(adminModules.includes('settings'), true);
  assert.equal(adminModules.includes('school_identity'), true);
  assert.equal(adminModules.includes('parent_portal'), true);
  assert.equal(adminModules.includes('buku_induk'), true);
  assert.equal(adminModules.includes('promotions'), true);
  assert.equal(adminModules.includes('teacher_monitoring'), true);
  assert.equal(adminModules.includes('backups'), true);
  assert.equal((adminModules as string[]).includes('campus_3d'), false);

  const kepsekModules = getAllowedModulesForRole('kepala_sekolah');
  assert.equal(kepsekModules.includes('buku_induk'), true);
  assert.equal(kepsekModules.includes('teacher_monitoring'), true);
  assert.equal(kepsekModules.includes('promotions'), false);
  assert.equal(kepsekModules.includes('backups'), false);

  const guruUmumModules = getAllowedModulesForRole('guru_kelas');
  assert.equal(guruUmumModules.includes('academics'), true);
  assert.equal(guruUmumModules.includes('attendance'), true);
  assert.equal(guruUmumModules.includes('buku_induk'), true);
  assert.equal(guruUmumModules.includes('promotions'), false);
  assert.equal(guruUmumModules.includes('backups'), false);
  assert.equal(guruUmumModules.includes('diniyah'), false);
  assert.equal(guruUmumModules.includes('settings'), false);

  const guruDiniyahModules = getAllowedModulesForRole('guru_diniyah');
  assert.equal(guruDiniyahModules.includes('diniyah'), true);
  assert.equal(guruDiniyahModules.includes('academics'), false);
  assert.equal(guruDiniyahModules.includes('attendance'), false);
  assert.equal(guruDiniyahModules.includes('settings'), false);

  const guruMapelModules = getAllowedModulesForRole('guru_mapel');
  assert.equal(guruMapelModules.includes('academics'), true);
  assert.equal(guruMapelModules.includes('diniyah'), false);
  assert.equal(guruMapelModules.includes('attendance'), false);
  assert.equal(guruMapelModules.includes('settings'), false);
  assert.equal(guruMapelModules.includes('backups'), false);

  const koordTahfizModules = getAllowedModulesForRole('koordinator_tahfiz');
  assert.equal(koordTahfizModules.includes('teacher_monitoring'), true);
  assert.equal(koordTahfizModules.includes('backups'), false);
});

test('getAllowedModulesForRoles merges multiple teacher assignments cleanly', () => {
  const combined = getAllowedModulesForRoles(['guru_piket', 'guru_diniyah', 'guru_tahfiz']);
  assert.equal(combined.includes('attendance'), true);
  assert.equal(combined.includes('diniyah'), true);
  assert.equal(combined.includes('tahfiz'), true);
  assert.equal(combined.includes('ummi'), false);
  assert.equal(combined.includes('academics'), false);
  assert.equal(combined.includes('settings'), false);
  assert.equal(combined.includes('audit_logs'), false);
  assert.equal(combined.includes('backups'), false);
  assert.equal(combined.includes('promotions'), false);
});

test('isWithinCommunicationHours respects teacher working hours', () => {
  assert.equal(isWithinCommunicationHours('08:30', '07:00', '16:00'), true);
  assert.equal(isWithinCommunicationHours('19:30', '07:00', '16:00'), false);
});

test('DINIYAH_SUBJECT_OPTIONS contains the five required Diniyah subjects', () => {
  assert.deepEqual(
    DINIYAH_SUBJECT_OPTIONS,
    ['Fiqih Ibadah', 'Aqidah', 'Hadits', 'Tarikh', 'Bahasa Arab'],
  );
});

test('resolveEffectiveGradeWeights prefers class-specific weights over default', () => {
  const settings = {
    gradeWeights: { task: 20, daily: 25, practice: 20, exam: 35 },
    classGradeWeights: {
      'Kelas 5 Utsman bin Affan': { task: 30, daily: 20, practice: 20, exam: 30 },
    },
  };
  assert.deepEqual(
    resolveEffectiveGradeWeights(settings, 'Kelas 5 Utsman bin Affan'),
    { task: 30, daily: 20, practice: 20, exam: 30 },
  );
  assert.deepEqual(
    resolveEffectiveGradeWeights(settings, 'Kelas 1 Abu Bakar'),
    { task: 20, daily: 25, practice: 20, exam: 35 },
  );
});

test('getTeacherDutyDays and isTeacherOnDutyToday sync duty access with schedule', () => {
  const schedules = [
    {
      id: 'd1',
      teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
      days: ['Selasa' as const, 'Kamis' as const],
      active: true,
      ownerId: 'demo',
    },
    {
      id: 'd2',
      teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      days: ['Senin' as const],
      active: false,
      ownerId: 'demo',
    },
  ];
  assert.deepEqual(getTeacherDutyDays('Siti Rahmah', schedules), ['Selasa', 'Kamis']);
  assert.equal(isTeacherOnDutyToday('Siti Rahmah', schedules, 'Selasa'), true);
  assert.equal(isTeacherOnDutyToday('Siti Rahmah', schedules, 'Senin'), false);
  assert.equal(isTeacherOnDutyToday('Ahmad Fauzi', schedules, 'Senin'), false);
});

test('getAvailableStudentsForProgramGroup prevents double halaqah, keeps editing group members, and filters by search', () => {
  const students = [
    { id: 's1', nis: '101', nisn: '001', name: 'Fatih Al-Ayyubi', className: 'Kelas 5A' },
    { id: 's2', nis: '102', nisn: '002', name: 'Aisyah Zahra', className: 'Kelas 5A' },
    { id: 's3', nis: '103', nisn: '003', name: 'Zayd Abdurrahman', className: 'Kelas 3A' },
  ] as Parameters<typeof getAvailableStudentsForProgramGroup>[0];

  const groups = [
    {
      id: 'g_u1',
      program: 'Ummi' as const,
      name: 'Ummi A',
      session: 'Sesi 1' as const,
      teacherName: 'Ustzh. Maryam',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 'g_u2',
      program: 'Ummi' as const,
      name: 'Ummi B',
      session: 'Sesi 2' as const,
      teacherName: 'Ustzh. Maryam',
      studentIds: ['s2'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 'g_t1',
      program: 'Tahfiz' as const,
      name: 'Halaqah 1',
      teacherName: 'Ust. Salman',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
  ];

  // Creating new Ummi group: s1 & s2 hidden, only s3 available
  const forNew = getAvailableStudentsForProgramGroup(students, groups, 'Ummi', null, '');
  assert.deepEqual(
    forNew.available.map((s) => s.id),
    ['s3'],
  );
  assert.equal(forNew.hiddenCount, 2);
  assert.equal(forNew.takenByGroupMap.s1, 'Ummi A (Sesi 1)');

  // Editing g_u1: s1 stays selectable, s2 hidden
  const forEdit = getAvailableStudentsForProgramGroup(students, groups, 'Ummi', 'g_u1', '');
  assert.deepEqual(
    forEdit.available.map((s) => s.id),
    ['s1', 's3'],
  );

  // Search filters remaining available students
  const searched = getAvailableStudentsForProgramGroup(students, groups, 'Ummi', 'g_u1', 'zayd');
  assert.deepEqual(
    searched.available.map((s) => s.id),
    ['s3'],
  );

  // Duplicate validation catches conflict
  const conflicts = findDuplicateProgramStudents(groups, 'Ummi', 'g_u2', ['s1', 's2']);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].studentId, 's1');
  assert.deepEqual(UMMI_SESSIONS, ['Sesi 1', 'Sesi 2', 'Sesi 3']);
});

test('buildClassScheduleMatrix groups lessons by time slot and weekday', () => {
  const schedules = [
    {
      id: 'sch1',
      day: 'Senin' as const,
      startTime: '08:00',
      endTime: '08:45',
      classId: 'c1',
      className: 'Kelas 5A',
      subjectName: 'Matematika',
      teacherName: 'Ustzh. Nurhayati',
      room: 'R-301',
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 'sch2',
      day: 'Selasa' as const,
      startTime: '07:15',
      endTime: '08:00',
      classId: 'c1',
      className: 'Kelas 5A',
      subjectName: 'Metode Ummi',
      teacherName: 'Ustzh. Maryam',
      room: 'Mushalla',
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 'sch3',
      day: 'Rabu' as const,
      startTime: '08:00',
      endTime: '08:45',
      classId: 'c2',
      className: 'Kelas 1A',
      subjectName: 'IPAS',
      teacherName: 'Ustzh. Nurhayati',
      room: 'R-101',
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
  ];
  const matrix = buildClassScheduleMatrix(schedules, 'c1', 'Kelas 5A');
  assert.equal(matrix.length, 2);
  assert.equal(matrix[0].startTime, '07:15');
  assert.equal(matrix[0].cells.Selasa?.subjectName, 'Metode Ummi');
  assert.equal(matrix[1].startTime, '08:00');
  assert.equal(matrix[1].cells.Senin?.subjectName, 'Matematika');
  assert.equal(matrix[1].cells.Rabu, undefined);
});

test('validateNewPassword enforces minimum length, confirmation match, and change from old password', () => {
  assert.ok(validateNewPassword('123', '123', 'alikhlash1'));
  assert.ok(validateNewPassword('rahasia1', 'rahasia2', 'alikhlash1'));
  assert.ok(validateNewPassword('alikhlash1', 'alikhlash1', 'alikhlash1'));
  assert.equal(validateNewPassword('aman2026', 'aman2026', 'alikhlash1'), null);
});

test('evaluateTahfizTwoAspect computes average, letter grade, and auto pass/repeat status', () => {
  assert.equal(computeTahfizTwoAspectAverage(90, 86), 88);
  assert.equal(mapTahfizGradeToAutoStatus('A+'), 'Lulus dan Melanjutkan');
  assert.equal(mapTahfizGradeToAutoStatus('B-'), 'Lulus dan Melanjutkan');
  assert.equal(mapTahfizGradeToAutoStatus('C'), 'Mengulang');
  assert.equal(mapTahfizGradeToAutoStatus('D'), 'Mengulang');

  assert.deepEqual(evaluateTahfizTwoAspect(96, 94), {
    score: 95,
    letterGrade: 'A+',
    status: 'Lulus dan Melanjutkan',
  });
  assert.deepEqual(evaluateTahfizTwoAspect(74, 74), {
    score: 74,
    letterGrade: 'B-',
    status: 'Lulus dan Melanjutkan',
  });
  assert.deepEqual(evaluateTahfizTwoAspect(70, 72), {
    score: 71,
    letterGrade: 'C',
    status: 'Mengulang',
  });
  assert.deepEqual(evaluateTahfizTwoAspect(55, 60), {
    score: 57.5,
    letterGrade: 'D',
    status: 'Mengulang',
  });
});

test('canModifyRecordWithin24Hours locks records older than 24h for teachers but allows admin', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const fresh = { createdAt: '2026-12-20T06:00:00Z' };
  const expired = { createdAt: '2026-12-18T10:00:00Z' };
  assert.equal(canModifyRecordWithin24Hours(fresh, false, now).allowed, true);
  assert.equal(canModifyRecordWithin24Hours(expired, false, now).allowed, false);
  assert.equal(canModifyRecordWithin24Hours(expired, true, now).allowed, true);
  assert.equal(canModifyRecordWithin24Hours({ date: '2026-12-20' }, false, now).allowed, true);
  assert.equal(canModifyRecordWithin24Hours({ date: '2026-12-18' }, false, now).allowed, false);
});

test('getTeacherProgramGroups, getTeacherDiniyahClasses, and formatDueDateTime work cleanly', () => {
  const groups = [
    {
      id: 't1',
      program: 'Tahfiz' as const,
      name: 'Halaqah Salman',
      teacherName: 'Ustadz Salman Al-Farisi',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 't2',
      program: 'Tahfiz' as const,
      name: 'Halaqah Zaid',
      teacherName: 'Ustadz Zaid',
      studentIds: ['s2'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
  ];
  assert.deepEqual(
    getTeacherProgramGroups('Salman', groups, 'Tahfiz').map((g) => g.name),
    ['Halaqah Salman'],
  );

  const classes = [
    { id: 'c1', name: 'Kelas 4A', level: '4', homeroomTeacher: 'A', academicYear: '2026/2027', capacity: 25, room: 'R1', ownerId: 'd' },
    { id: 'c2', name: 'Kelas 5A', level: '5', homeroomTeacher: 'B', academicYear: '2026/2027', capacity: 25, room: 'R2', ownerId: 'd' },
  ];
  const schedules = [
    { id: 'sc1', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c1', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
  ];
  assert.deepEqual(getTeacherDiniyahClasses('Bilal', classes, [], schedules, 'Senin'), ['Kelas 4A']);
  assert.equal(formatDueDateTime('2026-12-25T14:30'), '2026-12-25 pukul 14:30');
  assert.equal(formatDueDateTime('2026-12-25'), '2026-12-25');
});

test('matchesTeacherName prevents first-name collisions while supporting single-word and subset queries', () => {
  assert.equal(matchesTeacherName('Ustadz Ahmad Fauzi, S.Pd.', 'Ustadz Ahmad Hidayat'), false);
  assert.equal(matchesTeacherName('Ahmad Fauzi', 'Ahmad Hidayat'), false);
  assert.equal(matchesTeacherName('Ustadz Salman Al-Farisi', 'Salman'), true);
  assert.equal(matchesTeacherName('Siti Rahmah', 'Ustadzah Siti Rahmah, S.Pd.'), true);
  assert.equal(matchesTeacherName('', 'Ahmad'), false);
});

test('getTeacherProgramGroups supports strict scoping and teacherId precedence', () => {
  const groups = [
    {
      id: 'g1',
      program: 'Tahfiz' as const,
      name: 'Halaqah A',
      teacherId: 'tch_a',
      teacherName: 'Ustadz Ahmad Fauzi',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
    {
      id: 'g2',
      program: 'Tahfiz' as const,
      name: 'Halaqah B',
      teacherId: 'tch_b',
      teacherName: 'Ustadz Ahmad Hidayat',
      studentIds: ['s2'],
      academicYear: '2026/2027',
      ownerId: 'demo',
    },
  ];
  assert.deepEqual(
    getTeacherProgramGroups('Ustadz Baru', groups, 'Tahfiz', { strict: true }).map((g) => g.id),
    [],
  );
  assert.deepEqual(
    getTeacherProgramGroups('Nama Berbeda', groups, 'Tahfiz', { strict: true, teacherId: 'tch_b' }).map((g) => g.id),
    ['g2'],
  );
  assert.deepEqual(
    getTeacherProgramGroups('Ustadz Ahmad Fauzi', groups, 'Tahfiz', { strict: true }).map((g) => g.id),
    ['g1'],
  );
});

test('resolveLiveTeacherSubjects prefers live assignments and falls back cleanly', () => {
  const assignments = [
    {
      id: 'a1',
      teacherId: 'tch_1',
      teacherName: 'Ustadz Budi',
      roleType: 'guru_mapel' as const,
      selectedRoles: ['guru_mapel' as const],
      assignedSubjects: ['Matematika', 'IPAS'],
      targetName: 'Mapel: Matematika, IPAS',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'admin',
    },
  ];
  assert.deepEqual(
    resolveLiveTeacherSubjects({
      teacherId: 'tch_1',
      teacherName: 'Ustadz Budi',
      assignments,
      fallbackSubjects: ['Bahasa Indonesia'],
    }),
    ['Matematika', 'IPAS'],
  );
  assert.deepEqual(
    resolveLiveTeacherSubjects({
      teacherId: 'tch_2',
      teacherName: 'Ustadz Lain',
      assignments,
      fallbackSubjects: ['SBdP'],
    }),
    ['SBdP'],
  );
});

test('resolveDefaultTeacherForScheduleSubject picks teacher from halaqah, diniyah, mapel, or homeroom', () => {
  const programGroups = [
    {
      id: 'pg_t',
      program: 'Tahfiz' as const,
      name: 'Halaqah 1',
      teacherName: 'Ustadz Salman',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'admin',
    },
    {
      id: 'pg_u',
      program: 'Ummi' as const,
      name: 'Ummi 1',
      teacherName: 'Ustadzah Maryam',
      studentIds: ['s1'],
      academicYear: '2026/2027',
      ownerId: 'admin',
    },
  ];
  const assignments = [
    {
      id: 'a_d',
      teacherName: 'Ustadz Bilal',
      roleType: 'guru_diniyah' as const,
      selectedRoles: ['guru_diniyah' as const],
      diniyahSubjects: ['Fiqih Ibadah'],
      assignedClasses: ['Kelas 4A'],
      targetName: 'Diniyah',
      academicYear: '2026/2027',
      period: 'Ganjil',
      active: true,
      ownerId: 'admin',
    },
    {
      id: 'a_m',
      teacherName: 'Ustadzah Nur',
      roleType: 'guru_mapel' as const,
      selectedRoles: ['guru_mapel' as const],
      assignedSubjects: ['Matematika'],
      targetName: 'Mapel',
      academicYear: '2026/2027',
      period: 'Ganjil',
      active: true,
      ownerId: 'admin',
    },
  ];
  const classes = [
    { id: 'c4', name: 'Kelas 4A', level: '4', homeroomTeacher: 'Ustadzah Fatimah', academicYear: '2026/2027', capacity: 28, room: 'R4', ownerId: 'admin' },
  ];

  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Istirahat', className: 'Kelas 4A', assignments, programGroups, classes }), '');
  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Tahfiz Al-Quran', className: 'Kelas 4A', assignments, programGroups, classes }), 'Ustadz Salman');
  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Metode Ummi', className: 'Kelas 4A', assignments, programGroups, classes }), 'Ustadzah Maryam');
  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Fiqih Ibadah', className: 'Kelas 4A', assignments, programGroups, classes }), 'Ustadz Bilal');
  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Matematika', className: 'Kelas 4A', assignments, programGroups, classes }), 'Ustadzah Nur');
  assert.equal(resolveDefaultTeacherForScheduleSubject({ subjectName: 'Bahasa Indonesia', className: 'Kelas 4A', assignments, programGroups, classes }), 'Ustadzah Fatimah');
});

test('filterSchedulesForTeacherWorkspace strictly excludes breaks and scopes by role, teacher, and halaqah classes', () => {
  const schedules = [
    { id: '1', day: 'Senin' as const, startTime: '07:00', endTime: '07:45', classId: 'c1', className: 'Kelas 4A', subjectName: 'Tahfiz Pagi', teacherName: 'Ustadz Salman', room: 'Mushalla', academicYear: '2026/2027', ownerId: 'd' },
    { id: '2', day: 'Senin' as const, startTime: '07:00', endTime: '07:45', classId: 'c2', className: 'Kelas 5A', subjectName: 'Tahfiz Pagi', teacherName: 'Ustadz Zaid', room: 'Mushalla', academicYear: '2026/2027', ownerId: 'd' },
    { id: '3', day: 'Senin' as const, startTime: '08:00', endTime: '08:30', classId: 'c1', className: 'Kelas 4A', subjectName: 'Tahfiz Al-Quran', teacherName: '', room: 'Mushalla', academicYear: '2026/2027', ownerId: 'd' },
    { id: '4', day: 'Senin' as const, startTime: '09:30', endTime: '10:00', classId: 'c1', className: 'Kelas 4A', subjectName: 'Istirahat', teacherName: 'Ustadz Salman', room: '-', academicYear: '2026/2027', ownerId: 'd' },
    { id: '5', day: 'Senin' as const, startTime: '10:00', endTime: '10:45', classId: 'c1', className: 'Kelas 4A', subjectName: 'Matematika', teacherName: '', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '6', day: 'Senin' as const, startTime: '10:45', endTime: '11:30', classId: 'c1', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
  ];

  // Tahfiz teacher sees own scheduled Tahfiz + blank-teacher Tahfiz in their halaqah's class, NEVER Zaid or Istirahat
  assert.deepEqual(
    filterSchedulesForTeacherWorkspace({
      schedules,
      role: 'guru_tahfiz',
      teacherName: 'Ustadz Salman',
      day: 'Senin',
      programGroupClassNames: ['Kelas 4A'],
    }).map((s) => s.id),
    ['1', '3'],
  );

  // Mapel teacher sees blank-teacher Matematika when assigned, never Tahfiz or Istirahat
  assert.deepEqual(
    filterSchedulesForTeacherWorkspace({
      schedules,
      role: 'guru_mapel',
      teacherName: 'Ustadzah Nur',
      day: 'Senin',
      assignedSubjects: ['Matematika'],
    }).map((s) => s.id),
    ['5'],
  );

  // Diniyah teacher sees only their Diniyah lessons
  assert.deepEqual(
    filterSchedulesForTeacherWorkspace({
      schedules,
      role: 'guru_diniyah',
      teacherName: 'Ustadz Bilal',
      day: 'Senin',
      diniyahClasses: ['Kelas 4A'],
    }).map((s) => s.id),
    ['6'],
  );
});

test('getTeacherDiniyahClasses onlyScheduledDay locks classes without schedule on that day', () => {
  const classes = [
    { id: 'c4a', name: 'Kelas 4A', level: '4', homeroomTeacher: 'A', academicYear: '2026/2027', capacity: 25, room: 'R1', ownerId: 'd' },
    { id: 'c5a', name: 'Kelas 5A', level: '5', homeroomTeacher: 'B', academicYear: '2026/2027', capacity: 25, room: 'R2', ownerId: 'd' },
  ];
  const assignments = [
    {
      id: 'asg_din',
      teacherId: 'tch_bilal',
      teacherName: 'Ustadz Bilal',
      roleType: 'guru_diniyah' as const,
      selectedRoles: ['guru_diniyah' as const],
      diniyahSubjects: ['Fiqih Ibadah', 'Aqidah'],
      assignedClasses: ['Kelas 4A', 'Kelas 5A'],
      targetName: 'Diniyah',
      academicYear: '2026/2027',
      period: 'Ganjil',
      active: true,
      ownerId: 'd',
    },
  ];
  const schedules = [
    { id: 'sc1', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
  ];

  assert.deepEqual(
    getTeacherDiniyahClasses('Ustadz Bilal', classes, assignments, schedules, 'Senin', {
      teacherId: 'tch_bilal',
      strict: true,
      onlyScheduledDay: true,
    }),
    ['Kelas 4A'],
  );
  assert.deepEqual(
    getTeacherDiniyahClasses('Ustadz Bilal', classes, assignments, schedules, 'Selasa', {
      teacherId: 'tch_bilal',
      strict: true,
      onlyScheduledDay: true,
    }),
    [],
  );
  // All-days scoping for Data Master returns both assigned classes
  assert.deepEqual(
    getTeacherDiniyahClasses('Ustadz Bilal', classes, assignments, schedules, undefined, {
      teacherId: 'tch_bilal',
      strict: true,
    }).sort(),
    ['Kelas 4A', 'Kelas 5A'],
  );
});

test('getTeacherDiniyahSubjects strictly returns assigned and scheduled subjects only', () => {
  const assignments = [
    {
      id: 'asg_din',
      teacherId: 'tch_bilal',
      teacherName: 'Ustadz Bilal',
      roleType: 'guru_diniyah' as const,
      selectedRoles: ['guru_diniyah' as const],
      diniyahSubjects: ['Fiqih Ibadah'],
      assignedClasses: ['Kelas 4A'],
      targetName: 'Diniyah',
      academicYear: '2026/2027',
      period: 'Ganjil',
      active: true,
      ownerId: 'd',
    },
  ];
  const schedules = [
    { id: 'sc1', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sc2', day: 'Selasa' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Tarikh', teacherName: 'Ustadz Lain', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
  ];

  assert.deepEqual(
    getTeacherDiniyahSubjects('Ustadz Bilal', assignments, schedules, {
      teacherId: 'tch_bilal',
      strict: true,
    }),
    ['Fiqih Ibadah'],
  );
  assert.deepEqual(
    getTeacherDiniyahSubjects('Ustadz Tanpa Mapel', assignments, schedules, { strict: true }),
    [],
  );
});

test('getTeacherAssignedClassesAllDays strictly scopes guru_mapel and guru_diniyah', () => {
  const classes = [
    { id: 'c1', name: 'Kelas 4A', level: '4', homeroomTeacher: 'A', academicYear: '2026/2027', capacity: 25, room: 'R1', ownerId: 'd' },
    { id: 'c2', name: 'Kelas 4B', level: '4', homeroomTeacher: 'B', academicYear: '2026/2027', capacity: 25, room: 'R2', ownerId: 'd' },
    { id: 'c3', name: 'Kelas 5A', level: '5', homeroomTeacher: 'C', academicYear: '2026/2027', capacity: 25, room: 'R3', ownerId: 'd' },
  ];
  const assignments = [
    {
      id: 'a_m',
      teacherId: 'tch_nur',
      teacherName: 'Ustadzah Nur',
      roleType: 'guru_mapel' as const,
      selectedRoles: ['guru_mapel' as const],
      assignedSubjects: ['Matematika'],
      targetName: 'Mapel: Matematika',
      academicYear: '2026/2027',
      period: 'Ganjil',
      active: true,
      ownerId: 'd',
    },
  ];
  const schedules = [
    { id: 's1', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c1', className: 'Kelas 4A', subjectName: 'Matematika', teacherName: 'Ustadzah Nur', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
    { id: 's2', day: 'Rabu' as const, startTime: '09:00', endTime: '09:45', classId: 'c3', className: 'Kelas 5A', subjectName: 'Matematika', teacherName: '', room: 'R3', academicYear: '2026/2027', ownerId: 'd' },
    { id: 's3', day: 'Kamis' as const, startTime: '09:00', endTime: '09:45', classId: 'c2', className: 'Kelas 4B', subjectName: 'Bahasa Indonesia', teacherName: 'Ustadzah Lain', room: 'R2', academicYear: '2026/2027', ownerId: 'd' },
  ];

  assert.deepEqual(
    getTeacherAssignedClassesAllDays({
      role: 'guru_mapel',
      teacherName: 'Ustadzah Nur',
      teacherId: 'tch_nur',
      classes,
      assignments,
      schedules,
    }).sort(),
    ['Kelas 4A', 'Kelas 5A'],
  );
  assert.deepEqual(
    getTeacherAssignedClassesAllDays({
      role: 'guru_mapel',
      teacherName: 'Ustadz Kosong',
      classes,
      assignments,
      schedules,
    }),
    [],
  );
});

test('detectScheduleConflict allows concurrent Tahfiz/Ummi and different teachers, blocks same-teacher overlaps (except same-level PJOK)', () => {
  const classes = [
    { id: 'c4a', name: 'Kelas 4A', level: '4', homeroomTeacher: 'A', academicYear: '2026/2027', capacity: 25, room: 'R1', ownerId: 'd' },
    { id: 'c4b', name: 'Kelas 4B', level: '4', homeroomTeacher: 'B', academicYear: '2026/2027', capacity: 25, room: 'R2', ownerId: 'd' },
    { id: 'c5a', name: 'Kelas 5A', level: '5', homeroomTeacher: 'C', academicYear: '2026/2027', capacity: 25, room: 'R3', ownerId: 'd' },
  ];
  const existing = [
    { id: 'sch_mtk', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Matematika', teacherName: 'Ustadzah Nur', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sch_din', day: 'Senin' as const, startTime: '10:00', endTime: '10:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Fiqih', teacherName: 'Ustadz Bilal', room: 'R1', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sch_thf', day: 'Senin' as const, startTime: '07:15', endTime: '08:00', classId: 'c4a', className: 'Kelas 4A', subjectName: "Tahfiz Al-Qur'an", teacherName: 'Ustadz Salman', room: 'Mushalla', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sch_umm', day: 'Senin' as const, startTime: '07:15', endTime: '08:00', classId: 'c4b', className: 'Kelas 4B', subjectName: 'Metode Ummi', teacherName: 'Ustadzah Maryam', room: 'R2', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sch_pjok4a', day: 'Selasa' as const, startTime: '07:30', endTime: '08:30', classId: 'c4a', className: 'Kelas 4A', subjectName: 'PJOK', teacherName: 'Ustadz Hadi', room: 'Lapangan', academicYear: '2026/2027', ownerId: 'd' },
    { id: 'sch_brk', day: 'Senin' as const, startTime: '09:30', endTime: '10:00', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Istirahat', teacherName: '', room: '-', academicYear: '2026/2027', ownerId: 'd' },
  ];

  assert.equal(isPjokSubjectName('PJOK'), true);
  assert.equal(isPjokSubjectName('Penjaskes'), true);
  assert.equal(isPjokSubjectName('Pendidikan Jasmani'), true);
  assert.equal(isPjokSubjectName('Matematika'), false);

  // Same subject (umum) with DIFFERENT teacher -> NONE
  const diffTeacherUmum = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '08:15', endTime: '09:00', classId: 'c4b', className: 'Kelas 4B', subjectName: 'Matematika', teacherName: 'Ustadz Lain' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(diffTeacherUmum.severity, 'none');

  // Same subject (diniyah) with DIFFERENT teacher -> NONE
  const diffTeacherDiniyah = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '10:00', endTime: '10:45', classId: 'c5a', className: 'Kelas 5A', subjectName: 'Fiqih', teacherName: 'Ustadz Karim' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(diffTeacherDiniyah.severity, 'none');

  // Same subject (PJOK) with DIFFERENT teacher across different levels -> NONE
  const diffTeacherPjok = detectScheduleConflict({
    candidate: { day: 'Selasa', startTime: '07:45', endTime: '08:30', classId: 'c5a', className: 'Kelas 5A', subjectName: 'PJOK', teacherName: 'Ustadz Ridwan' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(diffTeacherPjok.severity, 'none');

  // Tahfiz & Metode Ummi running concurrently across classes -> NONE (even if teacher name matches or blank)
  const thfConcurrent = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '07:15', endTime: '08:00', classId: 'c5a', className: 'Kelas 5A', subjectName: "Tahfiz Al-Qur'an", teacherName: 'Ustadz Salman' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(thfConcurrent.severity, 'none');

  const ummConcurrent = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '07:15', endTime: '08:00', classId: 'c5a', className: 'Kelas 5A', subjectName: 'Metode Ummi', teacherName: '' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(ummConcurrent.severity, 'none');

  // Same teacher teaching different general subjects simultaneously -> ERROR
  const tchClash = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '08:00', endTime: '08:45', classId: 'c5a', className: 'Kelas 5A', subjectName: 'IPAS', teacherName: 'Ustadzah Nur' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(tchClash.severity, 'error');

  // Same teacher double-booked on non-Tahfiz subject during their Tahfiz slot -> ERROR
  const tchCrossProgram = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '07:30', endTime: '08:00', classId: 'c5a', className: 'Kelas 5A', subjectName: 'Fiqih', teacherName: 'Ustadz Salman' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(tchCrossProgram.severity, 'error');

  // Same PJOK teacher same level (4A & 4B) -> WARNING (allowed with notification!)
  const pjokSameLevel = detectScheduleConflict({
    candidate: { day: 'Selasa', startTime: '07:45', endTime: '08:30', classId: 'c4b', className: 'Kelas 4B', subjectName: 'PJOK', teacherName: 'Ustadz Hadi' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(pjokSameLevel.severity, 'warning');
  assert.match(pjokSameLevel.message, /jenjang/i);

  // Same PJOK teacher different level (4A & 5A) -> ERROR (blocked!)
  const pjokDiffLevel = detectScheduleConflict({
    candidate: { day: 'Selasa', startTime: '07:45', endTime: '08:30', classId: 'c5a', className: 'Kelas 5A', subjectName: 'PJOK', teacherName: 'Ustadz Hadi' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(pjokDiffLevel.severity, 'error');

  // Non-overlapping time -> NONE
  const okTime = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '08:45', endTime: '09:30', classId: 'c4b', className: 'Kelas 4B', subjectName: 'Matematika', teacherName: 'Ustadzah Nur' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(okTime.severity, 'none');

  // Invalid time range (end <= start) -> ERROR
  const badTime = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '09:00', endTime: '08:30', classId: 'c4b', className: 'Kelas 4B', subjectName: 'IPAS', teacherName: 'Ustadz Lain' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(badTime.severity, 'error');

  // Editing self -> NONE
  const selfEdit = detectScheduleConflict({
    candidate: { id: 'sch_mtk', day: 'Senin', startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Matematika', teacherName: 'Ustadzah Nur' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(selfEdit.severity, 'none');

  // Break slots ignored -> NONE
  const brkSlot = detectScheduleConflict({
    candidate: { day: 'Senin', startTime: '09:30', endTime: '10:00', classId: 'c4b', className: 'Kelas 4B', subjectName: 'Istirahat', teacherName: '' },
    existingSchedules: existing,
    classes,
  });
  assert.equal(brkSlot.severity, 'none');
});

test('formatIndonesianLongDate formats ISO dates and preserves custom text', () => {
  assert.equal(formatIndonesianLongDate('2026-12-23'), '23 Desember 2026');
  assert.equal(formatIndonesianLongDate('2027-01-05'), '5 Januari 2027');
  assert.equal(formatIndonesianLongDate(''), '');
  assert.equal(formatIndonesianLongDate('23 Des 2026'), '23 Des 2026');
});

test('resolveHomeroomTeacherForClass prioritizes classes then assignments then fallback', () => {
  const fromClass = resolveHomeroomTeacherForClass(
    'Kelas 5 Utsman bin Affan',
    [
      {
        id: 'c5',
        name: 'Kelas 5 Utsman bin Affan',
        level: '5',
        homeroomTeacher: 'Ustadzah Siti Rahmah, S.Pd.',
        academicYear: '2026/2027',
        capacity: 26,
        room: 'R-301',
        ownerId: 'd',
      },
    ],
    [],
  );
  assert.equal(fromClass, 'Ustadzah Siti Rahmah, S.Pd.');

  const fromAssignment = resolveHomeroomTeacherForClass(
    'Kelas 2B',
    [],
    [
      {
        id: 'ta1',
        teacherName: 'Ustadz Hasan',
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum'],
        targetName: 'Wali Kelas 2B',
        academicYear: '2026/2027',
        period: 'Ganjil',
        active: true,
        ownerId: 'd',
      },
    ],
  );
  assert.equal(fromAssignment, 'Ustadz Hasan');

  assert.equal(resolveHomeroomTeacherForClass('Kelas 6C', [], []), 'Wali Kelas 6C');
});

test('filterSchedulesForTeacherWorkspace for guru_kelas shows only own general subjects', () => {
  const schedules = [
    { id: '1', day: 'Senin' as const, startTime: '07:15', endTime: '08:00', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Tahfiz Al-Quran', teacherName: 'Ustadz Salman', room: 'Mushalla', academicYear: '2026/2027', ownerId: 'd' },
    { id: '2', day: 'Senin' as const, startTime: '08:00', endTime: '08:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Bahasa Indonesia', teacherName: 'Ustadzah Fatimah', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '3', day: 'Senin' as const, startTime: '08:45', endTime: '09:30', classId: 'c4a', className: 'Kelas 4A', subjectName: 'PJOK', teacherName: 'Ustadz Ridwan', room: 'Lapangan', academicYear: '2026/2027', ownerId: 'd' },
    { id: '4', day: 'Senin' as const, startTime: '09:30', endTime: '10:00', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Istirahat', teacherName: '', room: '-', academicYear: '2026/2027', ownerId: 'd' },
    { id: '5', day: 'Senin' as const, startTime: '10:00', endTime: '10:45', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Fiqih Ibadah', teacherName: 'Ustadz Bilal', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '6', day: 'Senin' as const, startTime: '10:45', endTime: '11:30', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Metode Ummi', teacherName: 'Ustadzah Maryam', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '7', day: 'Senin' as const, startTime: '11:30', endTime: '12:15', classId: 'c4a', className: 'Kelas 4A', subjectName: 'Matematika', teacherName: '', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '8', day: 'Senin' as const, startTime: '12:15', endTime: '13:00', classId: 'c4a', className: 'Kelas 4A', subjectName: 'IPAS', teacherName: 'Ustadzah Fatimah, S.Pd.', room: 'R4', academicYear: '2026/2027', ownerId: 'd' },
    { id: '9', day: 'Senin' as const, startTime: '13:00', endTime: '13:45', classId: 'c5a', className: 'Kelas 5A', subjectName: 'Bahasa Indonesia', teacherName: 'Ustadzah Fatimah', room: 'R5', academicYear: '2026/2027', ownerId: 'd' },
  ];

  const result = filterSchedulesForTeacherWorkspace({
    schedules,
    role: 'guru_kelas',
    teacherName: 'Ustadzah Fatimah',
    day: 'Senin',
    homeroomClassName: 'Kelas 4A',
  });
  assert.deepEqual(
    result.map((s) => s.id),
    ['2', '7', '8'],
  );
});

test('mapLetterGradeToQuranEvaluation maps passing and repeating letter grades consistently', () => {
  const gradeA = mapLetterGradeToQuranEvaluation('A');
  assert.ok(gradeA);
  assert.equal(gradeA.statusLabel, 'Lulus');
  assert.equal(gradeA.tahfizStatus, 'Lulus dan Melanjutkan');
  assert.equal(gradeA.ummiStatus, 'Lulus');
  assert.equal(gradeA.score, 92);

  const gradeBMinus = mapLetterGradeToQuranEvaluation('b-');
  assert.ok(gradeBMinus);
  assert.equal(gradeBMinus.statusLabel, 'Lulus');
  assert.equal(gradeBMinus.letterGrade, 'B-');

  const gradeC = mapLetterGradeToQuranEvaluation('C');
  assert.ok(gradeC);
  assert.equal(gradeC.statusLabel, 'Mengulang');
  assert.equal(gradeC.tahfizStatus, 'Mengulang');
  assert.equal(gradeC.ummiStatus, 'Perlu Pengulangan');

  const gradeD = mapLetterGradeToQuranEvaluation('D');
  assert.ok(gradeD);
  assert.equal(gradeD.statusLabel, 'Mengulang');
  assert.equal(gradeD.score, 58);

  assert.equal(mapLetterGradeToQuranEvaluation(''), null);
  assert.equal(mapLetterGradeToQuranEvaluation('Z'), null);
});



