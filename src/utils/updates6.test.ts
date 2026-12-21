import assert from 'node:assert/strict';
import test from 'node:test';
import type { DutyScheduleItem, LessonScheduleItem, ManagedUser, Teacher } from '../types';
import {
  buildMonthCalendarCells,
  canReviewMonthlyReports,
  filterSchedulesForTeacherWorkspace,
  getAcademicYearMonths,
  getAllowedModulesForRole,
  getAllowedReportFieldsForRoles,
  isBreakScheduleItem,
} from './academic';
import { authenticateDemoUser } from './demoAuth';
import { syncDutySchedulesToManagedUsers } from './schoolUtils';

const SAMPLE_SCHEDULES: LessonScheduleItem[] = [
  {
    id: 's1',
    day: 'Senin',
    startTime: '07:30',
    endTime: '08:30',
    classId: 'c5',
    className: 'Kelas 5A',
    subjectName: 'Matematika',
    teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
    room: 'R-301',
    academicYear: '2026/2027',
    ownerId: 'o1',
  },
  {
    id: 's2',
    day: 'Senin',
    startTime: '08:30',
    endTime: '09:00',
    classId: 'c5',
    className: 'Kelas 5A',
    subjectName: 'Istirahat Pertama',
    teacherName: '-',
    room: '-',
    academicYear: '2026/2027',
    ownerId: 'o1',
  },
  {
    id: 's3',
    day: 'Senin',
    startTime: '09:00',
    endTime: '10:00',
    classId: 'c5',
    className: 'Kelas 5A',
    subjectName: 'Fikih',
    teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
    room: 'R-301',
    academicYear: '2026/2027',
    ownerId: 'o1',
  },
  {
    id: 's4',
    day: 'Senin',
    startTime: '10:00',
    endTime: '11:00',
    classId: 'c3',
    className: 'Kelas 3A',
    subjectName: 'IPAS',
    teacherName: 'Ustadzah Nurhayati, S.Pd.',
    room: 'R-201',
    academicYear: '2026/2027',
    ownerId: 'o1',
  },
  {
    id: 's5',
    day: 'Senin',
    startTime: '11:45',
    endTime: '12:30',
    classId: 'c3',
    className: 'Kelas 3A',
    subjectName: 'ISHOMA & Shalat Dhuhur',
    teacherName: '-',
    room: '-',
    academicYear: '2026/2027',
    ownerId: 'o1',
  },
];

test('isBreakScheduleItem detects recess and prayer break slots', () => {
  assert.equal(isBreakScheduleItem('Istirahat'), true);
  assert.equal(isBreakScheduleItem('Istirahat Pertama'), true);
  assert.equal(isBreakScheduleItem('ISHOMA'), true);
  assert.equal(isBreakScheduleItem('Break Time'), true);
  assert.equal(isBreakScheduleItem('Matematika'), false);
  assert.equal(isBreakScheduleItem('Fikih'), false);
});

test('filterSchedulesForTeacherWorkspace scopes strictly and never includes Istirahat', () => {
  const wali = filterSchedulesForTeacherWorkspace({
    schedules: SAMPLE_SCHEDULES,
    role: 'guru_kelas',
    teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
    day: 'Senin',
    homeroomClassName: 'Kelas 5A',
  });
  assert.deepEqual(
    wali.map((s) => s.subjectName),
    ['Matematika', 'Fikih'],
  );

  const diniyah = filterSchedulesForTeacherWorkspace({
    schedules: SAMPLE_SCHEDULES,
    role: 'guru_diniyah',
    teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
    day: 'Senin',
    diniyahClasses: ['Kelas 5A'],
  });
  assert.deepEqual(
    diniyah.map((s) => s.subjectName),
    ['Fikih'],
  );

  const mapel = filterSchedulesForTeacherWorkspace({
    schedules: SAMPLE_SCHEDULES,
    role: 'guru_mapel',
    teacherName: 'Ustadzah Nurhayati, S.Pd.',
    day: 'Senin',
    assignedSubjects: ['IPAS'],
  });
  assert.deepEqual(
    mapel.map((s) => s.subjectName),
    ['IPAS'],
  );
});

test('RBAC allows koordinator_kesiswaan student_affairs and kepala_sekolah teachers + student_affairs', () => {
  const kesiswaanMods = getAllowedModulesForRole('koordinator_kesiswaan');
  assert.equal(kesiswaanMods.includes('student_affairs'), true);
  assert.equal(kesiswaanMods.includes('monthly_reports'), true);

  const ksMods = getAllowedModulesForRole('kepala_sekolah');
  assert.equal(ksMods.includes('teachers'), true);
  assert.equal(ksMods.includes('student_affairs'), true);
});

test('Monthly report scoping locks teachers to own fields and lets coordinators/admin/KS review', () => {
  assert.deepEqual(getAllowedReportFieldsForRoles('guru_tahfiz'), ['Tahfiz']);
  assert.deepEqual(getAllowedReportFieldsForRoles('guru_ummi'), ['Metode Ummi']);
  assert.deepEqual(getAllowedReportFieldsForRoles('guru_diniyah'), ['Diniyah']);
  assert.deepEqual(getAllowedReportFieldsForRoles('guru_kelas'), ['Umum / Wali Kelas']);
  assert.equal(canReviewMonthlyReports('guru_kelas'), false);
  assert.equal(canReviewMonthlyReports('guru_tahfiz'), false);
  assert.equal(canReviewMonthlyReports('koordinator_kesiswaan'), true);
  assert.equal(canReviewMonthlyReports('administrator'), true);
  assert.equal(canReviewMonthlyReports('kepala_sekolah'), true);
});

test('getAcademicYearMonths produces 12 months Juli 2026 to Juni 2027', () => {
  const months = getAcademicYearMonths('2026/2027');
  assert.equal(months.length, 12);
  assert.equal(months[0].label, 'Juli 2026');
  assert.equal(months[5].label, 'Desember 2026');
  assert.equal(months[6].label, 'Januari 2027');
  assert.equal(months[11].label, 'Juni 2027');
});

test('buildMonthCalendarCells aligns Monday-first and marks today', () => {
  // December 2026 starts on Tuesday (offset 1 from Monday)
  const cells = buildMonthCalendarCells(2026, 11, '2026-12-21');
  assert.equal(cells.length, 35);
  assert.equal(cells[0].dateStr, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].dateStr, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);
  const todayCell = cells.find((c) => c.dateStr === '2026-12-21');
  assert.equal(todayCell?.isToday, true);
});

test('syncDutySchedulesToManagedUsers adds and strips guru_piket automatically', () => {
  const teachers: Teacher[] = [
    {
      id: 't1',
      nip: '1',
      name: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      email: 'fauzi@sch.id',
      phone: '0811',
      address: '-',
      position: '',
      teachingFields: 'Diniyah',
      active: true,
      ownerId: 'o1',
    },
    {
      id: 't2',
      nip: '2',
      name: 'Ustadzah Maryam Hasanah, S.Pd.',
      email: 'maryam@sch.id',
      phone: '0812',
      address: '-',
      position: '',
      teachingFields: 'Ummi',
      active: true,
      ownerId: 'o1',
    },
  ];
  const users: ManagedUser[] = [
    {
      id: 'u1',
      username: 'fauzi',
      password: '123',
      displayName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      email: 'fauzi@sch.id',
      category: 'guru',
      teacherAccesses: ['guru_diniyah'],
      active: true,
      ownerId: 'o1',
    },
    {
      id: 'u2',
      username: 'maryam',
      password: '123',
      displayName: 'Ustadzah Maryam Hasanah, S.Pd.',
      email: 'maryam@sch.id',
      category: 'guru',
      teacherAccesses: ['guru_ummi', 'guru_piket'],
      scheduleNote: 'Halaqah B · Piket: Senin',
      active: true,
      ownerId: 'o1',
    },
  ];
  const dutySchedules: DutyScheduleItem[] = [
    {
      id: 'd1',
      teacherId: 't1',
      teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      days: ['Senin', 'Rabu'],
      note: 'Gerbang',
      active: true,
      ownerId: 'o1',
    },
  ];

  const synced = syncDutySchedulesToManagedUsers(dutySchedules, teachers, users);
  assert.equal(synced.changedCount, 2);
  const fauzi = synced.users.find((u) => u.id === 'u1')!;
  const maryam = synced.users.find((u) => u.id === 'u2')!;
  assert.equal(fauzi.teacherAccesses?.includes('guru_piket'), true);
  assert.match(fauzi.scheduleNote || '', /Piket: Senin, Rabu/);
  assert.equal(maryam.teacherAccesses?.includes('guru_piket'), false);
  assert.deepEqual(maryam.teacherAccesses, ['guru_ummi']);
  assert.equal(maryam.scheduleNote, 'Halaqah B');
});

test('authenticateDemoUser for guru_piket requires teacher credentials registered on duty schedule', () => {
  const users: ManagedUser[] = [
    {
      id: 'u_diniyah',
      username: 'diniyah',
      password: '123',
      displayName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      email: 'fauzi@sch.id',
      category: 'guru',
      teacherAccesses: ['guru_diniyah'],
      active: true,
      ownerId: 'o1',
    },
    {
      id: 'u_mapel',
      username: 'mapel',
      password: '123',
      displayName: 'Ustadzah Nurhayati, S.Pd.',
      email: 'nurhayati@sch.id',
      category: 'guru',
      teacherAccesses: ['guru_mapel'],
      active: true,
      ownerId: 'o1',
    },
  ];
  const dutySchedules: DutyScheduleItem[] = [
    {
      id: 'd1',
      teacherId: 'tch_01',
      teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      days: ['Senin', 'Selasa'],
      note: 'Gerbang',
      active: true,
      ownerId: 'o1',
    },
  ];

  // Unscheduled teacher rejected
  const denied = authenticateDemoUser('mapel', '123', 'guru_piket', users, {
    demoEnabled: true,
    dutySchedules,
  });
  assert.equal(denied.ok, false);

  // Scheduled teacher allowed & logs into guru_piket
  const allowed = authenticateDemoUser('diniyah', '123', 'guru_piket', users, {
    demoEnabled: true,
    dutySchedules,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.profile?.activeRole, 'guru_piket');
});
