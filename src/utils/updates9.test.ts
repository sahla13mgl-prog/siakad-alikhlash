import assert from 'node:assert/strict';
import test from 'node:test';
import type { DutyScheduleItem, ManagedUser, Teacher, TeacherAssignment } from '../types';
import { syncTeacherAssignmentsToManagedUsers } from './schoolUtils';

const sampleTeachers: Teacher[] = [
  {
    id: 't_ahmad1',
    nip: '1001',
    name: 'Ustadz Ahmad Fauzi, S.Pd.I.',
    email: 'fauzi@sditalikhlash.sch.id',
    phone: '081200001',
    address: 'Jakarta',
    position: 'Guru Tahfiz',
    teachingFields: 'Tahfiz',
    active: true,
    ownerId: 'owner_1',
  },
  {
    id: 't_ahmad2',
    nip: '1002',
    name: 'Ustadz Ahmad Dani, S.Pd.',
    email: 'dani@sditalikhlash.sch.id',
    phone: '081200002',
    address: 'Jakarta',
    position: 'Guru Mapel',
    teachingFields: 'Matematika',
    active: true,
    ownerId: 'owner_1',
  },
  {
    id: 't_maryam',
    nip: '1003',
    name: 'Ustadzah Maryam Hasanah, S.Pd.',
    email: 'maryam@sditalikhlash.sch.id',
    phone: '081200003',
    address: 'Jakarta',
    position: 'Guru Ummi',
    teachingFields: 'Metode Ummi',
    active: true,
    ownerId: 'owner_1',
  },
];

const baseUsers: ManagedUser[] = [
  {
    id: 'usr_tch_t_ahmad1',
    username: 'fauzi',
    password: 'alikhlash1',
    displayName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
    email: 'fauzi@sditalikhlash.sch.id',
    category: 'guru',
    teacherAccesses: ['guru_tahfiz'],
    teacherAccess: 'guru_tahfiz',
    active: true,
    ownerId: 'owner_1',
  },
  {
    id: 'usr_tch_t_ahmad2',
    username: 'dani',
    password: 'alikhlash1',
    displayName: 'Ustadz Ahmad Dani, S.Pd.',
    email: 'dani@sditalikhlash.sch.id',
    category: 'guru',
    teacherAccesses: ['guru_mapel'],
    teacherAccess: 'guru_mapel',
    assignedSubjects: ['Matematika'],
    active: true,
    ownerId: 'owner_1',
  },
  {
    id: 'usr_tch_t_maryam',
    username: 'maryam',
    password: 'alikhlash1',
    displayName: 'Ustadzah Maryam Hasanah, S.Pd.',
    email: 'maryam@sditalikhlash.sch.id',
    category: 'guru',
    teacherAccesses: ['guru_ummi'],
    teacherAccess: 'guru_ummi',
    active: true,
    ownerId: 'owner_1',
  },
  {
    id: 'usr_admin',
    username: 'admin',
    password: '123',
    displayName: 'Administrator',
    email: 'admin@sditalikhlash.sch.id',
    category: 'admin',
    active: true,
    ownerId: 'owner_1',
  },
];

test('unassigned teachers automatically default to guru_umum and clear stale roles/subjects', () => {
  const duty: DutyScheduleItem[] = [
    {
      id: 'd1',
      teacherId: 't_maryam',
      teacherName: 'Ustadzah Maryam Hasanah, S.Pd.',
      days: ['Senin'],
      active: true,
      ownerId: 'owner_1',
    },
  ];

  const synced = syncTeacherAssignmentsToManagedUsers([], sampleTeachers, baseUsers, duty);
  const fauzi = synced.users.find((u) => u.id === 'usr_tch_t_ahmad1')!;
  const dani = synced.users.find((u) => u.id === 'usr_tch_t_ahmad2')!;
  const maryam = synced.users.find((u) => u.id === 'usr_tch_t_maryam')!;
  const admin = synced.users.find((u) => u.id === 'usr_admin')!;

  assert.deepEqual(fauzi.teacherAccesses, ['guru_umum']);
  assert.equal(fauzi.teacherAccess, 'guru_umum');

  assert.deepEqual(dani.teacherAccesses, ['guru_umum']);
  assert.equal(dani.assignedSubjects, undefined);

  // Unassigned teacher with active duty schedule gets guru_umum + guru_piket
  assert.deepEqual(maryam.teacherAccesses, ['guru_umum', 'guru_piket']);
  assert.match(maryam.scheduleNote || '', /Piket: Senin/);

  // Admin stays untouched
  assert.equal(admin.category, 'admin');
  assert.equal(synced.changedCount, 3);
  assert.equal(synced.changedUsers.length, 3);

  // Idempotency check
  const second = syncTeacherAssignmentsToManagedUsers([], sampleTeachers, synced.users, duty);
  assert.equal(second.changedCount, 0);
  assert.equal(second.changedUsers.length, 0);
});

test('changing, combining, and deleting assignments updates teacher accounts without first-name collisions', () => {
  const initialAssignments: TeacherAssignment[] = [
    {
      id: 'asg_1',
      teacherId: 't_ahmad1',
      teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
      roleType: 'guru_diniyah',
      selectedRoles: ['guru_diniyah', 'guru_tahfiz'],
      diniyahSubjects: ['Fikih'],
      assignedClasses: ['Kelas 5A'],
      targetName: 'Diniyah: Fikih (Kelas 5A) · Tahfiz',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner_1',
    },
    {
      id: 'asg_2',
      teacherId: 't_ahmad2',
      teacherName: 'Ustadz Ahmad Dani, S.Pd.',
      roleType: 'guru_mapel',
      selectedRoles: ['guru_mapel', 'koordinator'],
      assignedSubjects: ['IPAS', 'Matematika'],
      coordinatorRoles: ['koordinator_akademik'],
      targetName: 'Mapel: IPAS, Matematika · Koordinator Akademik',
      academicYear: '2026/2027',
      period: 'Semester Ganjil 2026/2027',
      active: true,
      ownerId: 'owner_1',
    },
  ];

  const pass1 = syncTeacherAssignmentsToManagedUsers(
    initialAssignments,
    sampleTeachers,
    baseUsers,
    [],
  );
  const fauzi1 = pass1.users.find((u) => u.id === 'usr_tch_t_ahmad1')!;
  const dani1 = pass1.users.find((u) => u.id === 'usr_tch_t_ahmad2')!;
  const maryam1 = pass1.users.find((u) => u.id === 'usr_tch_t_maryam')!;

  // First-name collision ("Ahmad") MUST NOT bleed roles between Fauzi and Dani
  assert.deepEqual(fauzi1.teacherAccesses, ['guru_diniyah', 'guru_tahfiz']);
  assert.equal(fauzi1.coordinatorRoles, undefined);
  assert.equal(fauzi1.assignedSubjects, undefined);

  assert.deepEqual(dani1.teacherAccesses, ['guru_mapel', 'koordinator']);
  assert.deepEqual(dani1.assignedSubjects, ['IPAS', 'Matematika']);
  assert.deepEqual(dani1.coordinatorRoles, ['koordinator_akademik']);

  assert.deepEqual(maryam1.teacherAccesses, ['guru_umum']);

  // Edit Fauzi's assignment: switch from Diniyah+Tahfiz to Ummi only
  const editedAssignments: TeacherAssignment[] = [
    {
      ...initialAssignments[0],
      roleType: 'guru_ummi',
      selectedRoles: ['guru_ummi'],
      diniyahSubjects: [],
      targetName: 'Metode Ummi',
    },
    // Mark Dani's assignment inactive -> should fall back to guru_umum and clear mapel + koordinator
    {
      ...initialAssignments[1],
      active: false,
    },
  ];

  const pass2 = syncTeacherAssignmentsToManagedUsers(
    editedAssignments,
    sampleTeachers,
    pass1.users,
    [],
  );
  const fauzi2 = pass2.users.find((u) => u.id === 'usr_tch_t_ahmad1')!;
  const dani2 = pass2.users.find((u) => u.id === 'usr_tch_t_ahmad2')!;

  assert.deepEqual(fauzi2.teacherAccesses, ['guru_ummi']);
  assert.equal(fauzi2.teacherAccess, 'guru_ummi');

  assert.deepEqual(dani2.teacherAccesses, ['guru_umum']);
  assert.equal(dani2.assignedSubjects, undefined);
  assert.equal(dani2.coordinatorRoles, undefined);
  assert.equal(dani2.coordinatorRole, undefined);
});
