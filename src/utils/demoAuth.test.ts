import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticateDemoUser,
  buildAutoStudentAccount,
  buildAutoTeacherAccount,
  DEFAULT_STUDENT_PASSWORD,
  DEFAULT_TEACHER_PASSWORD,
  DEMO_ACCOUNTS,
  findDemoAccountByRole,
  generateShortTeacherUsername,
  getManagedUserSummary,
  resolveManagedUserRole,
  resolveManagedUserRoles,
} from './demoAuth.ts';
import type { ManagedUser } from '../types.ts';

test('authenticateDemoUser accepts valid demo credentials and preserves role', () => {
  const res = authenticateDemoUser('admin', '123', 'administrator');
  assert.equal(res.ok, true);
  assert.equal(res.profile?.activeRole, 'administrator');
  assert.equal(res.profile?.demoMode, true);
});

test('authenticateDemoUser is case-insensitive on username and trims whitespace', () => {
  const res = authenticateDemoUser('  GURU ', '123', 'guru_tahfiz');
  assert.equal(res.ok, true);
  assert.equal(res.profile?.activeRole, 'guru_tahfiz');
});

test('authenticateDemoUser rejects empty username or password', () => {
  assert.equal(authenticateDemoUser('', '123', 'administrator').ok, false);
  assert.equal(authenticateDemoUser('admin', '', 'administrator').ok, false);
});

test('authenticateDemoUser rejects unknown user and wrong password', () => {
  const unknown = authenticateDemoUser('tidak_ada', '123', 'administrator');
  assert.equal(unknown.ok, false);
  assert.ok(unknown.error?.includes('tidak ditemukan'));

  const wrongPw = authenticateDemoUser('admin', 'salah', 'administrator');
  assert.equal(wrongPw.ok, false);
  assert.ok(wrongPw.error?.includes('Password'));
});

test('authenticateDemoUser keeps orangtua scoped to orang_tua role', () => {
  const res = authenticateDemoUser('orangtua', '123', 'administrator');
  assert.equal(res.ok, true);
  assert.equal(res.profile?.activeRole, 'orang_tua');
  assert.deepEqual(res.profile?.roles, ['orang_tua']);
});

test('findDemoAccountByRole resolves every portal group cleanly', () => {
  assert.equal(DEMO_ACCOUNTS.length, 6);
  assert.equal(findDemoAccountByRole('guru_piket').username, 'piket');
  assert.equal(findDemoAccountByRole('orang_tua').username, 'orangtua');
});

test('managedUsers strictly enforces guru_umum, guru_diniyah, guru_mapel, siswa, koordinator, admin', () => {
  const users: ManagedUser[] = [
    {
      id: 'u1',
      username: 'ust_diniyah',
      password: 'abc',
      displayName: 'Ustadz Diniyah',
      email: 'd@test.id',
      category: 'guru',
      teacherAccess: 'guru_diniyah',
      active: true,
      ownerId: 'demo_admin',
    },
    {
      id: 'u2',
      username: 'ust_mapel',
      password: 'abc',
      displayName: 'Ustadzah Mapel',
      email: 'm@test.id',
      category: 'guru',
      teacherAccesses: ['guru_mapel'],
      assignedSubjects: ['Matematika', 'IPAS'],
      active: true,
      ownerId: 'demo_admin',
    },
    {
      id: 'u3',
      username: 'nonaktif',
      password: 'abc',
      displayName: 'Nonaktif',
      email: 'n@test.id',
      category: 'siswa',
      linkedStudentIds: ['stu_001'],
      active: false,
      ownerId: 'demo_admin',
    },
    {
      id: 'u4',
      username: 'ust_multi',
      password: 'abc',
      displayName: 'Ustadz Multi Akses',
      email: 'multi@test.id',
      category: 'guru',
      teacherAccesses: ['guru_piket', 'guru_tahfiz', 'guru_ummi', 'guru_diniyah', 'koordinator'],
      coordinatorRoles: ['koordinator_tahfiz'],
      scheduleNote: 'Piket Senin · Tahfiz & Ummi',
      active: true,
      ownerId: 'demo_admin',
    },
  ];

  // Even if guru_diniyah clicks Admin portal card, role stays strictly guru_diniyah
  const din = authenticateDemoUser('ust_diniyah', 'abc', 'administrator', users);
  assert.equal(din.ok, true);
  assert.equal(din.profile?.activeRole, 'guru_diniyah');
  assert.deepEqual(din.profile?.roles, ['guru_diniyah']);
  assert.equal(din.profile?.teacherAccess, 'guru_diniyah');

  const mapel = authenticateDemoUser('ust_mapel', 'abc', 'administrator', users);
  assert.equal(mapel.ok, true);
  assert.equal(mapel.profile?.activeRole, 'guru_mapel');
  assert.deepEqual(mapel.profile?.assignedSubjects, ['Matematika', 'IPAS']);
  assert.equal(getManagedUserSummary(users[1]), 'Guru Mapel (Matematika, IPAS)');

  const multi = authenticateDemoUser('ust_multi', 'abc', 'administrator', users);
  assert.equal(multi.ok, true);
  assert.deepEqual(multi.profile?.roles, [
    'guru_piket',
    'guru_tahfiz',
    'guru_ummi',
    'guru_diniyah',
    'koordinator_tahfiz',
  ]);
  assert.equal(multi.profile?.roles?.includes('administrator'), false);
  assert.equal(multi.profile?.scheduleNote, 'Piket Senin · Tahfiz & Ummi');
  assert.deepEqual(resolveManagedUserRoles(users[3]), [
    'guru_piket',
    'guru_tahfiz',
    'guru_ummi',
    'guru_diniyah',
    'koordinator_tahfiz',
  ]);

  const disabled = authenticateDemoUser('nonaktif', 'abc', 'orang_tua', users);
  assert.equal(disabled.ok, false);
  assert.ok(disabled.error?.includes('dinonaktifkan'));

  assert.equal(
    resolveManagedUserRole({ ...users[0], category: 'guru', teacherAccess: 'guru_umum', teacherAccesses: undefined }),
    'guru_kelas',
  );
  assert.equal(
    resolveManagedUserRole({ ...users[0], category: 'siswa' }),
    'orang_tua',
  );
  assert.equal(
    resolveManagedUserRole({ ...users[0], category: 'koordinator', coordinatorRole: 'koordinator_diniyah' }),
    'koordinator_diniyah',
  );
});

test('generateShortTeacherUsername strips honorifics and deduplicates', () => {
  assert.equal(generateShortTeacherUsername('Ustadzah Fatimah Azzahra, S.Pd.I', []), 'fatimah');
  assert.equal(generateShortTeacherUsername('Ustadz Ahmad Fauzi', ['ahmad']), 'ahmad2');
});

test('buildAutoTeacherAccount and buildAutoStudentAccount apply default passwords', () => {
  const teacherAcc = buildAutoTeacherAccount({
    teacherId: 't_1',
    name: 'Ustadz Budi Santoso',
    position: 'Guru Tahfiz & Piket',
    teachingFields: 'Tahfiz Al-Quran',
    existingUsernames: [],
    ownerId: 'demo_admin',
  });
  assert.equal(teacherAcc.username, 'budi');
  assert.equal(teacherAcc.password, DEFAULT_TEACHER_PASSWORD);
  assert.equal(teacherAcc.password, 'alikhlash1');
  assert.equal(teacherAcc.mustChangePassword, true);
  assert.ok(teacherAcc.teacherAccesses?.includes('guru_tahfiz'));
  assert.ok(teacherAcc.teacherAccesses?.includes('guru_piket'));

  const studentAcc = buildAutoStudentAccount({
    studentId: 's_1',
    name: 'Zaid Al-Ghifari',
    nisn: '0123456789',
    nis: '2026001',
    existingUsernames: [],
    ownerId: 'demo_admin',
  });
  assert.equal(studentAcc.username, '0123456789');
  assert.equal(studentAcc.password, DEFAULT_STUDENT_PASSWORD);
  assert.equal(studentAcc.password, 'sdqu2026');
  assert.equal(studentAcc.mustChangePassword, true);
  assert.deepEqual(studentAcc.linkedStudentIds, ['s_1']);

  const loginRes = authenticateDemoUser('budi', 'alikhlash1', 'guru_tahfiz', [teacherAcc], {
    demoEnabled: false,
  });
  assert.equal(loginRes.ok, true);
  assert.equal(loginRes.profile?.mustChangePassword, true);
  assert.equal(loginRes.profile?.demoMode, false);

  const blockedDemoFallback = authenticateDemoUser('kepsek', '123', 'kepala_sekolah', [teacherAcc], {
    demoEnabled: false,
  });
  assert.equal(blockedDemoFallback.ok, false);

  const blockedNonPrincipal = authenticateDemoUser('budi', 'alikhlash1', 'kepala_sekolah', [teacherAcc], {
    demoEnabled: false,
  });
  assert.equal(blockedNonPrincipal.ok, false);

  const principalTeacher = { ...teacherAcc, isPrincipal: true };
  const allowedPrincipal = authenticateDemoUser('budi', 'alikhlash1', 'kepala_sekolah', [principalTeacher], {
    demoEnabled: false,
  });
  assert.equal(allowedPrincipal.ok, true);
  assert.equal(allowedPrincipal.profile?.activeRole, 'kepala_sekolah');
  assert.ok(allowedPrincipal.profile?.roles.includes('kepala_sekolah'));
  assert.ok(allowedPrincipal.profile?.roles.includes('guru_tahfiz'));
});
