import type {
  CoordinatorRole,
  DutyScheduleItem,
  ManagedUser,
  TeacherAccessType,
  TeacherAssignment,
  UserProfile,
  UserRole,
} from '../types';
import {
  ALL_ROLES,
  ROLE_LABELS,
  TEACHER_ACCESS_LABELS,
  USER_CATEGORY_LABELS,
} from '../types';

export interface DemoAccount {
  id: string;
  username: string;
  password: string;
  displayName: string;
  email: string;
  portalLabel: string;
  portalDesc: string;
  defaultRole: UserRole;
  allowedRoles: UserRole[];
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'demo_admin',
    username: 'admin',
    password: '123',
    displayName: 'M. Taqiyyuddin (Demo Admin)',
    email: 'admin@sditalikhlash.sch.id',
    portalLabel: 'Administrator',
    portalDesc: 'Data master, akun & pengaturan',
    defaultRole: 'administrator',
    allowedRoles: ALL_ROLES,
  },
  {
    id: 'demo_kepsek',
    username: 'kepsek',
    password: '123',
    displayName: 'Ustadz H. Abdullah, M.Pd.',
    email: 'kepsek@sditalikhlash.sch.id',
    portalLabel: 'Kepala Sekolah',
    portalDesc: 'Monitoring eksekutif & persetujuan',
    defaultRole: 'kepala_sekolah',
    allowedRoles: ['kepala_sekolah', 'koordinator_akademik', 'koordinator_tahfiz'],
  },
  {
    id: 'demo_guru',
    username: 'guru',
    password: '123',
    displayName: 'Ustadzah Siti Rahmah, S.Pd.',
    email: 'rahmah@sditalikhlash.sch.id',
    portalLabel: 'Guru & Wali Kelas',
    portalDesc: 'Piket, umum, mapel, Qur\'an & diniyah',
    defaultRole: 'guru_kelas',
    allowedRoles: ['guru_kelas', 'guru_mapel', 'guru_tahfiz', 'guru_ummi', 'guru_diniyah'],
  },
  {
    id: 'demo_piket',
    username: 'piket',
    password: '123',
    displayName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
    email: 'fauzi@sditalikhlash.sch.id',
    portalLabel: 'Guru Piket',
    portalDesc: 'Scan QR kedatangan & pulang',
    defaultRole: 'guru_piket',
    allowedRoles: ['guru_piket', 'guru_diniyah'],
  },
  {
    id: 'demo_koord',
    username: 'koordinator',
    password: '123',
    displayName: 'Ustadz Salman Al-Farisi',
    email: 'salman@sditalikhlash.sch.id',
    portalLabel: 'Koordinator Bidang',
    portalDesc: 'Evaluasi kelompok & laporan',
    defaultRole: 'koordinator_tahfiz',
    allowedRoles: [
      'koordinator_tahfiz',
      'koordinator_ummi',
      'koordinator_diniyah',
      'koordinator_akademik',
      'koordinator_kesiswaan',
    ],
  },
  {
    id: 'demo_ortu',
    username: 'orangtua',
    password: '123',
    displayName: 'Bpk. Ridwan Hakim (Wali Fatih)',
    email: 'ridwan.hakim@contoh.id',
    portalLabel: 'Siswa / Wali Murid',
    portalDesc: 'Pantau perkembangan & rapor',
    defaultRole: 'orang_tua',
    allowedRoles: ['orang_tua'],
  },
];

export interface DemoAuthResult {
  ok: boolean;
  error?: string;
  profile?: UserProfile;
}

export function getEffectiveTeacherAccesses(user: Pick<ManagedUser, 'teacherAccesses' | 'teacherAccess'>): TeacherAccessType[] {
  if (Array.isArray(user.teacherAccesses) && user.teacherAccesses.length > 0) {
    return Array.from(new Set(user.teacherAccesses));
  }
  if (user.teacherAccess) return [user.teacherAccess];
  return ['guru_umum'];
}

export function getEffectiveCoordinatorRoles(
  user: Pick<ManagedUser, 'coordinatorRoles' | 'coordinatorRole'>,
): CoordinatorRole[] {
  if (Array.isArray(user.coordinatorRoles) && user.coordinatorRoles.length > 0) {
    return Array.from(new Set(user.coordinatorRoles));
  }
  if (user.coordinatorRole) return [user.coordinatorRole];
  return ['koordinator_akademik'];
}

export function resolveManagedUserRoles(user: ManagedUser): UserRole[] {
  switch (user.category) {
    case 'admin':
      return ALL_ROLES;
    case 'siswa':
      return ['orang_tua'];
    case 'koordinator': {
      const roles = new Set<UserRole>(getEffectiveCoordinatorRoles(user));
      if (user.isPrincipal) roles.add('kepala_sekolah');
      return Array.from(roles);
    }
    case 'guru': {
      const accesses = getEffectiveTeacherAccesses(user);
      const roles = new Set<UserRole>();
      accesses.forEach((acc) => {
        switch (acc) {
          case 'guru_piket':
            roles.add('guru_piket');
            break;
          case 'guru_umum':
            roles.add('guru_kelas');
            break;
          case 'guru_mapel':
            roles.add('guru_mapel');
            break;
          case 'guru_tahfiz':
            roles.add('guru_tahfiz');
            break;
          case 'guru_ummi':
            roles.add('guru_ummi');
            break;
          case 'guru_diniyah':
            roles.add('guru_diniyah');
            break;
          case 'koordinator':
            getEffectiveCoordinatorRoles(user).forEach((cr) => roles.add(cr));
            break;
        }
      });
      if (user.isPrincipal) roles.add('kepala_sekolah');
      return roles.size > 0 ? Array.from(roles) : ['guru_kelas'];
    }
  }
}

export function resolveManagedUserRole(user: ManagedUser): UserRole {
  return resolveManagedUserRoles(user)[0] ?? 'guru_kelas';
}

export function getManagedUserSummary(user: ManagedUser): string {
  const principalPrefix = user.isPrincipal && user.category !== 'admin' ? 'Kepala Sekolah' : '';
  if (user.category === 'guru') {
    const accesses = getEffectiveTeacherAccesses(user);
    const parts = accesses.map((acc) => {
      if (acc === 'guru_mapel' && user.assignedSubjects && user.assignedSubjects.length > 0) {
        return `${TEACHER_ACCESS_LABELS[acc]} (${user.assignedSubjects.join(', ')})`;
      }
      if (acc === 'koordinator') {
        const cr = getEffectiveCoordinatorRoles(user).map((r) => ROLE_LABELS[r]);
        return cr.join(', ');
      }
      return TEACHER_ACCESS_LABELS[acc];
    });
    return [principalPrefix, ...parts].filter(Boolean).join(', ');
  }
  if (user.category === 'koordinator') {
    const coords = getEffectiveCoordinatorRoles(user).map((r) => ROLE_LABELS[r]);
    return [principalPrefix, ...coords].filter(Boolean).join(', ');
  }
  if (user.category === 'siswa') {
    return 'Akses Baca Portal Siswa';
  }
  return USER_CATEGORY_LABELS.admin + ' (Akses Penuh)';
}

export function findDemoAccountByRole(role: UserRole): DemoAccount {
  return (
    DEMO_ACCOUNTS.find((acc) => acc.defaultRole === role) ??
    DEMO_ACCOUNTS.find((acc) => acc.username !== 'admin' && acc.allowedRoles.includes(role)) ??
    DEMO_ACCOUNTS[0]
  );
}

/**
 * Builds a deterministic synthetic email used solely for Firebase Email/Password
 * authentication so teachers and students can sign in with their username/NISN
 * from any browser without connecting a Google account.
 */
export function buildManagedAuthEmail(usernameInput: string): string {
  const clean = usernameInput.trim().toLowerCase().replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.includes('@') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return clean;
  }
  const safeLocal = clean.replace(/[^a-z0-9._-]/g, '') || 'user';
  return `${safeLocal}@akun.sditalikhlash.sch.id`;
}

export function authenticateDemoUser(
  usernameInput: string,
  passwordInput: string,
  selectedRole: UserRole,
  managedUsers?: ManagedUser[],
  options?: {
    demoEnabled?: boolean;
    skipPasswordCheck?: boolean;
    dutySchedules?: DutyScheduleItem[];
    teacherAssignments?: TeacherAssignment[];
  },
): DemoAuthResult {
  const demoEnabled = options?.demoEnabled !== false;
  const skipPasswordCheck = Boolean(options?.skipPasswordCheck);
  const dutySchedules = options?.dutySchedules ?? [];
  const teacherAssignments = options?.teacherAssignments ?? [];
  const username = usernameInput.trim().toLowerCase();
  const password = passwordInput.trim();

  if (!username) {
    return { ok: false, error: 'Username wajib diisi.' };
  }
  if (!password && !skipPasswordCheck) {
    return { ok: false, error: 'Password wajib diisi.' };
  }

  // Prioritize Admin-managed accounts so role & teacher access updates take effect immediately.
  if (managedUsers && managedUsers.length > 0) {
    const managed = managedUsers.find((u) => u.username.trim().toLowerCase() === username);
    if (managed) {
      if (!managed.active) {
        return {
          ok: false,
          error: 'Akun ini sedang dinonaktifkan oleh Administrator.',
        };
      }
      if (!skipPasswordCheck && managed.password !== password) {
        return {
          ok: false,
          error: 'Password tidak sesuai. Periksa kembali password akun Anda.',
        };
      }
      const roles = resolveManagedUserRoles(managed);
      const accesses = managed.category === 'guru' ? getEffectiveTeacherAccesses(managed) : undefined;

      // When logging in through the Guru Piket option, require a teacher/admin account
      // that is synced with Jadwal Piket (or explicitly granted guru_piket access).
      if (selectedRole === 'guru_piket' && managed.category !== 'admin') {
        if (managed.category !== 'guru') {
          return {
            ok: false,
            error: 'Menu Guru Piket hanya dapat diakses menggunakan akun Guru yang terjadwal piket.',
          };
        }
        const nameLower = managed.displayName.toLowerCase();
        const firstWord = nameLower
          .replace(/\b(ustadzah|ustadz|ustzh|ust|ibu|bpk|bapak|hj|h)\b\.?/gi, '')
          .trim()
          .split(/\s+/)[0] || '';
        const hasDutySchedule = dutySchedules.some(
          (d) =>
            d.active !== false &&
            d.days.length > 0 &&
            (d.teacherName.toLowerCase() === nameLower ||
              (firstWord.length >= 3 && d.teacherName.toLowerCase().includes(firstWord))),
        );
        if (!roles.includes('guru_piket') && !hasDutySchedule) {
          return {
            ok: false,
            error: `Akun guru "${managed.displayName}" belum terdaftar pada Jadwal Piket. Hubungi Administrator untuk penugasan piket.`,
          };
        }
        if (!roles.includes('guru_piket')) {
          roles.push('guru_piket');
        }
      }

      // When logging in through Koordinator Bidang, require a teacher/admin account
      // that is integrated with Penugasan Koordinator (or explicitly assigned coordinatorRoles).
      if (selectedRole.startsWith('koordinator_') && managed.category !== 'admin') {
        if (managed.category !== 'guru' && managed.category !== 'koordinator') {
          return {
            ok: false,
            error:
              'Menu Koordinator hanya dapat diakses menggunakan akun Guru yang memiliki Penugasan Koordinator.',
          };
        }
        const nameLower = managed.displayName.toLowerCase();
        const firstWord =
          nameLower
            .replace(/\b(ustadzah|ustadz|ustzh|ust|ibu|bpk|bapak|hj|h)\b\.?/gi, '')
            .trim()
            .split(/\s+/)[0] || '';
        const matchedCoordAssignments = teacherAssignments.filter(
          (a) =>
            a.active !== false &&
            (Boolean(a.selectedRoles?.includes('koordinator')) ||
              a.roleType.startsWith('koordinator_')) &&
            (a.teacherName.toLowerCase() === nameLower ||
              (firstWord.length >= 3 && a.teacherName.toLowerCase().includes(firstWord))),
        );
        const assignedCoordRoles = new Set<CoordinatorRole>();
        matchedCoordAssignments.forEach((a) => {
          if (Array.isArray(a.coordinatorRoles) && a.coordinatorRoles.length > 0) {
            a.coordinatorRoles.forEach((cr) => assignedCoordRoles.add(cr));
          } else if (a.roleType.startsWith('koordinator_')) {
            assignedCoordRoles.add(a.roleType as CoordinatorRole);
          }
        });
        if (
          (managed.category === 'guru' &&
            Array.isArray(managed.teacherAccesses) &&
            managed.teacherAccesses.includes('koordinator')) ||
          managed.category === 'koordinator'
        ) {
          getEffectiveCoordinatorRoles(managed).forEach((cr) => assignedCoordRoles.add(cr));
        }

        if (assignedCoordRoles.size === 0) {
          return {
            ok: false,
            error: `Akun guru "${managed.displayName}" belum terdaftar pada Penugasan Koordinator. Hubungi Administrator untuk penugasan koordinator.`,
          };
        }
        assignedCoordRoles.forEach((cr) => {
          if (!roles.includes(cr)) roles.push(cr);
        });
      }

      // When logging in through Kepala Sekolah, require an admin account or a user
      // assigned as Kepala Sekolah from Identitas Sekolah / Manajemen Pengguna.
      if (selectedRole === 'kepala_sekolah' && managed.category !== 'admin') {
        if (!roles.includes('kepala_sekolah')) {
          return {
            ok: false,
            error: `Akun "${managed.displayName}" belum ditugaskan sebagai Kepala Sekolah. Atur penugasan Kepala Sekolah di menu Identitas Sekolah atau Manajemen Pengguna.`,
          };
        }
      }

      const activeRole: UserRole =
        managed.category === 'admin'
          ? 'administrator'
          : roles.includes(selectedRole)
            ? selectedRole
            : selectedRole.startsWith('koordinator_')
              ? (roles.find((r) => r.startsWith('koordinator_')) ?? roles[0])
              : roles[0];

      const profile: UserProfile = {
        uid: managed.id,
        email: managed.email || `${managed.username}@sditalikhlash.sch.id`,
        displayName: managed.displayName,
        roles,
        activeRole,
        userCategory: managed.category,
        teacherAccesses: accesses,
        teacherAccess: accesses?.[0],
        assignedSubjects:
          accesses?.includes('guru_mapel') ? (managed.assignedSubjects ?? []) : undefined,
        linkedStudentIds: managed.category === 'siswa' ? (managed.linkedStudentIds ?? []) : [],
        scheduleNote: managed.scheduleNote,
        active: managed.active,
        mustChangePassword: Boolean(managed.mustChangePassword),
        demoMode: demoEnabled,
        updatedAt: new Date().toISOString(),
      };
      return { ok: true, profile };
    }
  }

  if (!demoEnabled) {
    return {
      ok: false,
      error: `Username "${usernameInput.trim()}" tidak ditemukan di akun terdaftar pada browser ini. Jika akun dibuat atau diubah di browser lain, klik "Hubungkan Cloud Firebase (Google)" untuk menyinkronkan data terbaru.`,
    };
  }

  const matched = DEMO_ACCOUNTS.find((acc) => acc.username === username);
  if (!matched) {
    return {
      ok: false,
      error: `Username "${usernameInput.trim()}" tidak ditemukan. Gunakan salah satu akun demo atau akun yang dibuat Administrator.`,
    };
  }

  if (matched.password !== password) {
    return {
      ok: false,
      error: 'Password tidak sesuai. Untuk mode demo gunakan password: 123',
    };
  }

  // If the matched account supports the selected role, open directly in that role;
  // otherwise fall back to the account's default role (or grant selected role for admin demo).
  const resolvedRole: UserRole =
    matched.username === 'admin' || matched.allowedRoles.includes(selectedRole)
      ? selectedRole
      : matched.defaultRole;

  const profile: UserProfile = {
    uid: matched.id,
    email: matched.email,
    displayName: matched.displayName,
    roles: matched.allowedRoles,
    activeRole: resolvedRole,
    linkedStudentIds: matched.defaultRole === 'orang_tua' ? ['stu_001', 'stu_002'] : [],
    active: true,
    demoMode: true,
    updatedAt: new Date().toISOString(),
  };

  return { ok: true, profile };
}

export const DEFAULT_TEACHER_PASSWORD = 'alikhlash1';
export const DEFAULT_STUDENT_PASSWORD = 'sdqu2026';

export function generateShortTeacherUsername(
  fullName: string,
  existingUsernames: string[] = [],
): string {
  const cleaned = fullName
    .replace(/\b(ustadzah|ustadz|ustzh|ust|ibu|bpk|bapak|hj|h|dr|drs|ir|s\.?pd\.?i?|s\.?ag|m\.?pd|m\.?ag|al-?hafiz|al-?hafizh)\b\.?/gi, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  const firstWord = (cleaned.split(/\s+/)[0] || fullName.replace(/[^a-zA-Z0-9]/g, '') || 'guru')
    .toLowerCase()
    .slice(0, 16);
  const base = firstWord || 'guru';
  const taken = new Set(existingUsernames.map((u) => u.trim().toLowerCase()));
  if (!taken.has(base)) return base;
  let counter = 2;
  while (taken.has(`${base}${counter}`)) counter += 1;
  return `${base}${counter}`;
}

export function inferTeacherAccessesFromFields(position: string, teachingFields: string): TeacherAccessType[] {
  const hay = `${position} ${teachingFields}`.toLowerCase();
  const accesses: TeacherAccessType[] = [];
  if (hay.includes('piket')) accesses.push('guru_piket');
  if (hay.includes('wali kelas') || hay.includes('guru kelas') || hay.includes('tematik') || hay.includes('umum')) {
    accesses.push('guru_umum');
  }
  if (hay.includes('tahfiz') || hay.includes('tahfidz') || hay.includes('halaqah')) accesses.push('guru_tahfiz');
  if (hay.includes('ummi')) accesses.push('guru_ummi');
  if (hay.includes('diniyah') || hay.includes('fikih') || hay.includes('akidah') || hay.includes('arab')) {
    accesses.push('guru_diniyah');
  }
  if (hay.includes('matematika') || hay.includes('bahasa indonesia') || hay.includes('ipas') || hay.includes('mapel')) {
    accesses.push('guru_mapel');
  }
  return accesses.length > 0 ? Array.from(new Set(accesses)) : ['guru_umum'];
}

export function buildAutoTeacherAccount(params: {
  teacherId: string;
  name: string;
  email?: string;
  position?: string;
  teachingFields?: string;
  existingUsernames: string[];
  ownerId: string;
}): ManagedUser {
  const username = generateShortTeacherUsername(params.name, params.existingUsernames);
  const teacherAccesses = inferTeacherAccessesFromFields(
    params.position || '',
    params.teachingFields || '',
  );
  return {
    id: `usr_tch_${params.teacherId}`,
    username,
    password: DEFAULT_TEACHER_PASSWORD,
    displayName: params.name.trim(),
    email: (params.email || '').trim() || `${username}@sditalikhlash.sch.id`,
    category: 'guru',
    teacherAccesses,
    teacherAccess: teacherAccesses[0],
    scheduleNote: params.position?.trim() || 'Akun otomatis data guru',
    active: true,
    mustChangePassword: true,
    ownerId: params.ownerId,
    updatedAt: new Date().toISOString(),
  };
}

export function buildAutoStudentAccount(params: {
  studentId: string;
  name: string;
  nisn?: string;
  nis: string;
  parentEmail?: string;
  existingUsernames: string[];
  ownerId: string;
}): ManagedUser {
  const rawBase = (params.nisn || '').trim() || params.nis.trim() || params.studentId;
  const base = rawBase.toLowerCase().replace(/[^a-z0-9]/g, '') || 'siswa';
  const taken = new Set(params.existingUsernames.map((u) => u.trim().toLowerCase()));
  let username = base;
  let counter = 2;
  while (taken.has(username)) {
    username = `${base}${counter}`;
    counter += 1;
  }
  return {
    id: `usr_stu_${params.studentId}`,
    username,
    password: DEFAULT_STUDENT_PASSWORD,
    displayName: params.name.trim(),
    email: (params.parentEmail || '').trim() || `${username}@siswa.sditalikhlash.sch.id`,
    category: 'siswa',
    linkedStudentIds: [params.studentId],
    scheduleNote: 'Akun otomatis data siswa / orang tua',
    active: true,
    mustChangePassword: true,
    ownerId: params.ownerId,
    updatedAt: new Date().toISOString(),
  };
}
