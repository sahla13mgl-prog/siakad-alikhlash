import assert from 'node:assert/strict';
import test from 'node:test';
import { authenticateDemoUser } from './demoAuth';
import {
  reconcileClassesAndAssignments,
  syncAssignmentFromClassHomeroom,
  syncClassesFromHomeroomAssignment,
  syncCoordinatorAssignmentsToManagedUsers,
} from './schoolUtils';
import type { ClassRoom, ManagedUser, Teacher, TeacherAssignment } from '../types';

const teachers: Teacher[] = [
  {
    id: 't1',
    name: 'Ustadzah Fatimah Az-Zahra',
    nip: '19880101',
    position: 'Guru Kelas 5',
    phone: '08120001',
    email: 'fatimah@sditalikhlash.sch.id',
    address: 'Jakarta',
    teachingFields: 'Tematik',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 't2',
    name: 'Ustadz Salman Al-Farisi, Al-Hafiz',
    nip: '19890202',
    position: 'Guru Tahfiz',
    phone: '08120002',
    email: 'salman@sditalikhlash.sch.id',
    address: 'Jakarta',
    teachingFields: 'Tahfiz',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 't3',
    name: 'Ustadz Bilal bin Rabah',
    nip: '19900303',
    position: 'Guru Mapel',
    phone: '08120003',
    email: 'bilal@sditalikhlash.sch.id',
    address: 'Jakarta',
    teachingFields: 'PJOK',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
];

const baseUsers: ManagedUser[] = [
  {
    id: 'usr_tch_t1',
    username: 'fatimah',
    password: '123',
    displayName: 'Ustadzah Fatimah Az-Zahra',
    email: 'fatimah@sditalikhlash.sch.id',
    category: 'guru',
    teacherAccesses: ['guru_umum'],
    teacherAccess: 'guru_umum',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'usr_tch_t2',
    username: 'salman',
    password: '123',
    displayName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
    email: 'salman@sditalikhlash.sch.id',
    category: 'koordinator',
    coordinatorRoles: ['koordinator_tahfiz'],
    coordinatorRole: 'koordinator_tahfiz',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'usr_tch_t3',
    username: 'bilal',
    password: '123',
    displayName: 'Ustadz Bilal bin Rabah',
    email: 'bilal@sditalikhlash.sch.id',
    category: 'guru',
    teacherAccesses: ['guru_mapel'],
    teacherAccess: 'guru_mapel',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
  {
    id: 'usr_stu_1',
    username: '0012345678',
    password: '123',
    displayName: 'Ahmad Zaki',
    email: 'ahmad@sditalikhlash.sch.id',
    category: 'siswa',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  },
];

const baseClasses: ClassRoom[] = [
  {
    id: 'cls_5a',
    name: 'Kelas 5A',
    level: '5',
    homeroomTeacher: 'Ustadzah Fatimah Az-Zahra',
    academicYear: '2026/2027',
    capacity: 28,
    room: 'Ruang 5A',
    ownerId: 'owner',
  },
  {
    id: 'cls_3a',
    name: 'Kelas 3A',
    level: '3',
    homeroomTeacher: '',
    academicYear: '2026/2027',
    capacity: 28,
    room: 'Ruang 3A',
    ownerId: 'owner',
  },
];

test('syncCoordinatorAssignmentsToManagedUsers grants, strips, and upgrades legacy coordinator account', () => {
  const assignments: TeacherAssignment[] = [
    {
      id: 'asg_t1',
      teacherId: 't1',
      teacherName: 'Ustadzah Fatimah Az-Zahra',
      roleType: 'guru_kelas',
      selectedRoles: ['guru_umum', 'koordinator'],
      coordinatorRoles: ['koordinator_kesiswaan'],
      homeroomClassId: 'cls_5a',
      homeroomClassName: 'Kelas 5A',
      targetName: 'Wali Kelas 5A · Koordinator Kesiswaan',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner',
      updatedAt: '2026-07-01T00:00:00.000Z',
    },
    {
      id: 'asg_t2',
      teacherId: 't2',
      teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
      roleType: 'guru_tahfiz',
      selectedRoles: ['guru_tahfiz', 'koordinator'],
      coordinatorRoles: ['koordinator_tahfiz'],
      targetName: 'Tahfiz · Koordinator Tahfiz',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner',
      updatedAt: '2026-07-01T00:00:00.000Z',
    },
  ];

  const synced = syncCoordinatorAssignmentsToManagedUsers(assignments, teachers, baseUsers);
  const fatimah = synced.users.find((u) => u.id === 'usr_tch_t1')!;
  const salman = synced.users.find((u) => u.id === 'usr_tch_t2')!;
  const bilal = synced.users.find((u) => u.id === 'usr_tch_t3')!;

  assert.equal(fatimah.category, 'guru');
  assert.ok(fatimah.teacherAccesses?.includes('koordinator'));
  assert.deepEqual(fatimah.coordinatorRoles, ['koordinator_kesiswaan']);

  // Legacy category: 'koordinator' matching teacher gets upgraded to 'guru'
  assert.equal(salman.category, 'guru');
  assert.ok(salman.teacherAccesses?.includes('guru_tahfiz'));
  assert.ok(salman.teacherAccesses?.includes('koordinator'));
  assert.deepEqual(salman.coordinatorRoles, ['koordinator_tahfiz']);

  // Unassigned teacher stays without coordinator role
  assert.equal(bilal.coordinatorRoles, undefined);

  // Removing coordinator assignment strips it while preserving teaching role
  const stripped = syncCoordinatorAssignmentsToManagedUsers(
    assignments.filter((a) => a.id !== 'asg_t1'),
    teachers,
    synced.users,
  );
  const fatimahAfter = stripped.users.find((u) => u.id === 'usr_tch_t1')!;
  assert.deepEqual(fatimahAfter.teacherAccesses, ['guru_umum']);
  assert.equal(fatimahAfter.coordinatorRoles, undefined);
});

test('authenticateDemoUser enforces Penugasan Koordinator when logging into Koordinator Bidang', () => {
  const assignments: TeacherAssignment[] = [
    {
      id: 'asg_t2',
      teacherId: 't2',
      teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
      roleType: 'guru_tahfiz',
      selectedRoles: ['guru_tahfiz', 'koordinator'],
      coordinatorRoles: ['koordinator_tahfiz'],
      targetName: 'Tahfiz · Koordinator Tahfiz',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner',
      updatedAt: '2026-07-01T00:00:00.000Z',
    },
  ];
  const syncedUsers = syncCoordinatorAssignmentsToManagedUsers(
    assignments,
    teachers,
    baseUsers,
  ).users;

  // Unassigned teacher rejected
  const rejectedTeacher = authenticateDemoUser(
    'bilal',
    '123',
    'koordinator_tahfiz',
    syncedUsers,
    { teacherAssignments: assignments },
  );
  assert.equal(rejectedTeacher.ok, false);
  assert.match(rejectedTeacher.error || '', /belum terdaftar pada Penugasan Koordinator/i);

  // Non-teacher account rejected
  const rejectedStudent = authenticateDemoUser(
    '0012345678',
    '123',
    'koordinator_tahfiz',
    syncedUsers,
    { teacherAssignments: assignments },
  );
  assert.equal(rejectedStudent.ok, false);
  assert.match(rejectedStudent.error || '', /akun Guru/i);

  // Assigned teacher accepted directly into Koordinator Tahfiz and retains guru_tahfiz in roles
  const accepted = authenticateDemoUser(
    'salman',
    '123',
    'koordinator_tahfiz',
    syncedUsers,
    { teacherAssignments: assignments },
  );
  assert.equal(accepted.ok, true);
  assert.equal(accepted.profile?.activeRole, 'koordinator_tahfiz');
  assert.ok(accepted.profile?.roles.includes('guru_tahfiz'));
  assert.ok(accepted.profile?.roles.includes('koordinator_tahfiz'));
});

test('syncAssignmentFromClassHomeroom updates Wali Kelas without touching Diniyah assignments', () => {
  const initialAssignments: TeacherAssignment[] = [
    {
      id: 'asg_t1',
      teacherId: 't1',
      teacherName: 'Ustadzah Fatimah Az-Zahra',
      roleType: 'guru_kelas',
      selectedRoles: ['guru_umum'],
      homeroomClassId: 'cls_5a',
      homeroomClassName: 'Kelas 5A',
      targetName: 'Wali Kelas 5A',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner',
      updatedAt: '2026-07-01T00:00:00.000Z',
    },
    {
      id: 'asg_diniyah',
      teacherId: 't2',
      teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
      roleType: 'guru_diniyah',
      selectedRoles: ['guru_diniyah'],
      diniyahSubjects: ['Fiqih Ibadah'],
      assignedClasses: ['Kelas 5A', 'Kelas 3A'],
      targetName: 'Diniyah: Fiqih Ibadah (Kelas 5A, Kelas 3A)',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner',
      updatedAt: '2026-07-01T00:00:00.000Z',
    },
  ];

  // Change Wali Kelas of Kelas 5A from Fatimah to Bilal
  const updatedRes = syncAssignmentFromClassHomeroom({
    classRoom: { ...baseClasses[0], homeroomTeacher: 'Ustadz Bilal bin Rabah' },
    teachers,
    assignments: initialAssignments,
    academicYear: '2026/2027',
    semester: 'Ganjil',
    ownerId: 'owner',
  });
  assert.equal(updatedRes.changed, true);
  assert.deepEqual(updatedRes.deletedIds, ['asg_t1']);
  assert.ok(updatedRes.assignments.some((a) => a.teacherId === 't3' && a.homeroomClassId === 'cls_5a'));
  // Diniyah assignment mentioning Kelas 5A must remain completely untouched!
  const diniyahAfter = updatedRes.assignments.find((a) => a.id === 'asg_diniyah');
  assert.ok(diniyahAfter);
  assert.deepEqual(diniyahAfter.assignedClasses, ['Kelas 5A', 'Kelas 3A']);

  // Deleting Kelas 5A clears Bilal's homeroom assignment
  const deletedRes = syncAssignmentFromClassHomeroom({
    classRoom: null,
    deletedClassId: 'cls_5a',
    deletedClassName: 'Kelas 5A',
    teachers,
    assignments: updatedRes.assignments,
    academicYear: '2026/2027',
    semester: 'Ganjil',
    ownerId: 'owner',
  });
  assert.equal(deletedRes.changed, true);
  assert.equal(
    deletedRes.assignments.some((a) => a.homeroomClassId === 'cls_5a'),
    false,
  );
  // Diniyah still untouched
  assert.ok(deletedRes.assignments.some((a) => a.id === 'asg_diniyah'));
});

test('syncClassesFromHomeroomAssignment moves and clears homeroomTeacher accurately', () => {
  const prevAsg: TeacherAssignment = {
    id: 'asg_t1',
    teacherId: 't1',
    teacherName: 'Ustadzah Fatimah Az-Zahra',
    roleType: 'guru_kelas',
    selectedRoles: ['guru_umum'],
    homeroomClassId: 'cls_5a',
    homeroomClassName: 'Kelas 5A',
    targetName: 'Wali Kelas 5A',
    academicYear: '2026/2027',
    period: 'Semester Ganjil 2026/2027',
    active: true,
    ownerId: 'owner',
    updatedAt: '2026-07-01T00:00:00.000Z',
  };
  const movedAsg: TeacherAssignment = {
    ...prevAsg,
    homeroomClassId: 'cls_3a',
    homeroomClassName: 'Kelas 3A',
    targetName: 'Wali Kelas 3A',
  };

  const moved = syncClassesFromHomeroomAssignment({
    classes: baseClasses,
    assignment: movedAsg,
    previousAssignment: prevAsg,
  });
  assert.equal(moved.classes.find((c) => c.id === 'cls_5a')?.homeroomTeacher, '');
  assert.equal(
    moved.classes.find((c) => c.id === 'cls_3a')?.homeroomTeacher,
    'Ustadzah Fatimah Az-Zahra',
  );

  const deleted = syncClassesFromHomeroomAssignment({
    classes: moved.classes,
    assignment: null,
    previousAssignment: movedAsg,
  });
  assert.equal(deleted.classes.find((c) => c.id === 'cls_3a')?.homeroomTeacher, '');
});

test('reconcileClassesAndAssignments is idempotent', () => {
  const pass1 = reconcileClassesAndAssignments({
    classes: baseClasses,
    assignments: [],
    teachers,
    academicYear: '2026/2027',
    semester: 'Ganjil',
    ownerId: 'owner',
  });
  assert.equal(pass1.changedCount, 1);
  assert.ok(pass1.assignments.some((a) => a.homeroomClassId === 'cls_5a'));

  const pass2 = reconcileClassesAndAssignments({
    classes: pass1.classes,
    assignments: pass1.assignments,
    teachers,
    academicYear: '2026/2027',
    semester: 'Ganjil',
    ownerId: 'owner',
  });
  assert.equal(pass2.changedCount, 0);
});
