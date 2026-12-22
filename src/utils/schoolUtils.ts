import {
  ROLE_LABELS,
  type ClassRoom,
  type CoordinatorRole,
  type DutyScheduleItem,
  type ManagedUser,
  type SchoolMessage,
  type Student,
  type Teacher,
  type TeacherAccessType,
  type TeacherAssignment,
  type UserRole,
} from '../types';
import {
  buildAutoStudentAccount,
  buildAutoTeacherAccount,
  DEFAULT_STUDENT_PASSWORD,
  DEFAULT_TEACHER_PASSWORD,
} from './demoAuth';
import { ALL_DAYS, matchesTeacherName } from './academic';

export function normalizeIndonesianPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export const APP_PORTAL_URL = 'https://siakad-alikhlash.netlify.app/';
export type WhatsAppOpenMode = 'auto' | 'web' | 'app' | 'wa_me';
const WA_OPEN_MODE_STORAGE_KEY = 'al_ikhlash_wa_open_mode_v1';

export function buildWhatsAppCredentialsMessage(params: {
  recipientName: string;
  username: string;
  password: string;
  schoolName: string;
  roleLabel: string;
  appUrl?: string;
}): string {
  const link = (params.appUrl || APP_PORTAL_URL).trim();
  return [
    `Assalamu'alaikum ${params.recipientName},`,
    '',
    `Berikut informasi akun ${params.roleLabel} Anda untuk ${params.schoolName}:`,
    `• Link Aplikasi: ${link}`,
    `• Username: ${params.username}`,
    `• Password Awal: ${params.password}`,
    '',
    'Silakan klik link di atas untuk masuk. Demi keamanan, saat pertama kali masuk Anda akan diminta mengganti password awal.',
    'Terima kasih. Wassalamu\'alaikum warahmatullahi wabarakatuh.',
  ].join('\n');
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizeIndonesianPhone(phone);
  const encoded = encodeURIComponent(text);
  if (!normalized) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${normalized}?text=${encoded}`;
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

/**
 * Builds a WhatsApp URL that connects directly into an already-open WhatsApp Web
 * session on desktop (`web.whatsapp.com/send`) or directly into the installed
 * WhatsApp app (`whatsapp://send`) without passing through the `wa.me` landing page.
 */
export function buildWhatsAppDirectUrl(
  phone: string,
  text: string,
  mode: WhatsAppOpenMode = 'auto',
  isMobile: boolean = isMobileDevice(),
): string {
  const normalized = normalizeIndonesianPhone(phone);
  const encoded = encodeURIComponent(text);
  const query = normalized ? `phone=${normalized}&text=${encoded}` : `text=${encoded}`;

  const resolvedMode = mode === 'auto' ? (isMobile ? 'app' : 'web') : mode;
  if (resolvedMode === 'app') {
    return `whatsapp://send?${query}`;
  }
  if (resolvedMode === 'web') {
    return `https://web.whatsapp.com/send?${query}`;
  }
  return buildWhatsAppUrl(phone, text);
}

export function loadPreferredWhatsAppMode(): WhatsAppOpenMode {
  try {
    if (typeof window === 'undefined') return 'auto';
    const stored = window.localStorage.getItem(WA_OPEN_MODE_STORAGE_KEY);
    if (stored === 'auto' || stored === 'web' || stored === 'app' || stored === 'wa_me') {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function savePreferredWhatsAppMode(mode: WhatsAppOpenMode): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(WA_OPEN_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function findManagedUserForStudent(
  student: Student,
  users: ManagedUser[],
): ManagedUser | undefined {
  const idMatch = users.find(
    (u) => u.category === 'siswa' && (u.linkedStudentIds?.includes(student.id) || u.id === `usr_stu_${student.id}`),
  );
  if (idMatch) return idMatch;
  const expected = ((student.nisn || '').trim() || student.nis.trim()).toLowerCase();
  if (!expected) return undefined;
  return users.find(
    (u) => u.category === 'siswa' && u.username.trim().toLowerCase() === expected,
  );
}

export function findManagedUserForTeacher(
  teacher: Teacher,
  users: ManagedUser[],
): ManagedUser | undefined {
  const idMatch = users.find(
    (u) => (u.category === 'guru' || u.category === 'koordinator') && u.id === `usr_tch_${teacher.id}`,
  );
  if (idMatch) return idMatch;
  const lowerName = teacher.name.trim().toLowerCase();
  const lowerEmail = (teacher.email || '').trim().toLowerCase();
  return users.find((u) => {
    if (u.category !== 'guru' && u.category !== 'koordinator') return false;
    if (lowerEmail && (u.email || '').trim().toLowerCase() === lowerEmail) return true;
    return u.displayName.trim().toLowerCase() === lowerName;
  });
}

export function syncMissingManagedAccounts(
  students: Student[],
  teachers: Teacher[],
  existingUsers: ManagedUser[],
  ownerId: string,
): { users: ManagedUser[]; addedCount: number } {
  const next = [...existingUsers];
  const takenUsernames = new Set(next.map((u) => u.username.trim().toLowerCase()));
  let addedCount = 0;

  for (const stu of students) {
    if (findManagedUserForStudent(stu, next)) continue;
    const acc = buildAutoStudentAccount({
      studentId: stu.id,
      name: stu.name,
      nisn: stu.nisn,
      nis: stu.nis,
      parentEmail: stu.parentEmail,
      existingUsernames: Array.from(takenUsernames),
      ownerId: stu.ownerId || ownerId,
    });
    next.push(acc);
    takenUsernames.add(acc.username.trim().toLowerCase());
    addedCount += 1;
  }

  for (const tch of teachers) {
    if (findManagedUserForTeacher(tch, next)) continue;
    const acc = buildAutoTeacherAccount({
      teacherId: tch.id,
      name: tch.name,
      email: tch.email,
      position: tch.position,
      teachingFields: tch.teachingFields,
      existingUsernames: Array.from(takenUsernames),
      ownerId: tch.ownerId || ownerId,
    });
    next.push(acc);
    takenUsernames.add(acc.username.trim().toLowerCase());
    addedCount += 1;
  }

  return { users: next, addedCount };
}

export function getStudentCredentials(
  student: Student,
  users: ManagedUser[],
): { username: string; password: string } {
  const matched = findManagedUserForStudent(student, users);
  if (matched) return { username: matched.username, password: matched.password };
  return {
    username: (student.nisn || '').trim() || student.nis.trim() || student.id,
    password: DEFAULT_STUDENT_PASSWORD,
  };
}

export function getTeacherCredentials(
  teacher: Teacher,
  users: ManagedUser[],
): { username: string; password: string } {
  const matched = findManagedUserForTeacher(teacher, users);
  if (matched) return { username: matched.username, password: matched.password };
  const short = teacher.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'guru';
  return { username: short, password: DEFAULT_TEACHER_PASSWORD };
}

export function isSchoolWideMessage(msg: Pick<SchoolMessage, 'category' | 'isSchoolWide'>): boolean {
  return Boolean(msg.isSchoolWide) || msg.category === 'Informasi Sekolah';
}

export function filterMessagesForRole(params: {
  messages: SchoolMessage[];
  activeRole: UserRole;
  actorName: string;
  scopedStudentNames: Set<string>;
  diniyahClasses?: string[];
}): SchoolMessage[] {
  const { messages, activeRole, actorName, scopedStudentNames, diniyahClasses = [] } = params;
  const actorLower = (actorName || '').trim().toLowerCase();
  const diniyahClassSet = new Set(diniyahClasses.map((c) => c.trim().toLowerCase()));

  if (activeRole === 'administrator' || activeRole === 'kepala_sekolah') {
    return messages;
  }

  return messages.filter((msg) => {
    // Informasi Sekolah from Admin / Kepala Sekolah is visible to ALL users
    if (isSchoolWideMessage(msg)) return true;

    const targetName = (msg.studentName || '').trim().toLowerCase();
    const isOwnMessage = actorLower && (msg.senderName || '').trim().toLowerCase() === actorLower;
    if (isOwnMessage) return true;

    if (activeRole === 'orang_tua') {
      return Boolean(targetName && scopedStudentNames.has(targetName));
    }

    if (activeRole === 'guru_kelas') {
      return Boolean(targetName && scopedStudentNames.has(targetName));
    }

    if (activeRole === 'guru_tahfiz') {
      return (
        msg.category === 'Tahfiz' &&
        (scopedStudentNames.size === 0 || !targetName || scopedStudentNames.has(targetName))
      );
    }

    if (activeRole === 'guru_ummi') {
      return (
        msg.category === 'Metode Ummi' &&
        (scopedStudentNames.size === 0 || !targetName || scopedStudentNames.has(targetName))
      );
    }

    if (activeRole === 'guru_diniyah') {
      if (msg.category !== 'Diniyah') return false;
      if (msg.targetClass && diniyahClassSet.size > 0) {
        return diniyahClassSet.has(msg.targetClass.trim().toLowerCase());
      }
      return scopedStudentNames.size === 0 || !targetName || scopedStudentNames.has(targetName);
    }

    if (activeRole === 'guru_mapel') {
      return msg.category === 'Akademik' || msg.category === 'Konsultasi' || msg.category === 'Kehadiran';
    }

    if (activeRole === 'koordinator_tahfiz') {
      return msg.category === 'Tahfiz' || msg.category === 'Konsultasi';
    }
    if (activeRole === 'koordinator_ummi') {
      return msg.category === 'Metode Ummi' || msg.category === 'Konsultasi';
    }
    if (activeRole === 'koordinator_diniyah') {
      return msg.category === 'Diniyah' || msg.category === 'Konsultasi';
    }

    return true;
  });
}

export function matchStudentsForPortal(
  students: Student[],
  query: string,
): { students: Student[]; matchedClass: string | null } {
  const q = query.trim().toLowerCase();
  if (!q) return { students, matchedClass: null };

  const uniqueClasses = Array.from(new Set(students.map((s) => s.className).filter(Boolean)));
  const exactClass = uniqueClasses.find((c) => c.toLowerCase() === q);
  if (exactClass) {
    return {
      students: students.filter((s) => s.className.toLowerCase() === exactClass.toLowerCase()),
      matchedClass: exactClass,
    };
  }

  const matches = students.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      (s.nisn || '').toLowerCase().includes(q) ||
      (s.nis || '').toLowerCase().includes(q) ||
      (s.className || '').toLowerCase().includes(q),
  );

  const distinctMatchedClasses = Array.from(new Set(matches.map((s) => s.className).filter(Boolean)));
  const allMatchByClass =
    matches.length > 0 &&
    distinctMatchedClasses.length === 1 &&
    distinctMatchedClasses[0].toLowerCase().includes(q);

  return {
    students: matches,
    matchedClass: allMatchByClass ? distinctMatchedClasses[0] : null,
  };
}

/**
 * Synchronizes active Jadwal Piket entries directly into teacher ManagedUser accounts.
 * - Teachers with ≥1 active duty schedule automatically receive `guru_piket` in `teacherAccesses`.
 * - Teachers with 0 active duty schedules have `guru_piket` removed (while preserving their other teaching roles).
 */
export function syncDutySchedulesToManagedUsers(
  dutySchedules: DutyScheduleItem[],
  teachers: Teacher[],
  users: ManagedUser[],
): { users: ManagedUser[]; changedCount: number } {
  const activeSchedules = dutySchedules.filter((d) => d.active !== false && d.days.length > 0);
  let changedCount = 0;

  const next = users.map((u) => {
    if (u.category !== 'guru') return u;
    const matchedTeacher = teachers.find(
      (t) =>
        u.id === `usr_tch_${t.id}` ||
        (u.email && t.email && u.email.toLowerCase() === t.email.toLowerCase()) ||
        matchesTeacherName(u.displayName, t.name),
    );
    const myDuties = activeSchedules.filter(
      (d) =>
        (matchedTeacher && d.teacherId && d.teacherId === matchedTeacher.id) ||
        matchesTeacherName(d.teacherName, u.displayName),
    );
    const hasActiveDuty = myDuties.length > 0;
    const currentAccesses =
      Array.isArray(u.teacherAccesses) && u.teacherAccesses.length > 0
        ? [...u.teacherAccesses]
        : u.teacherAccess
          ? [u.teacherAccess]
          : ['guru_umum' as const];

    const alreadyHasPiket = currentAccesses.includes('guru_piket');
    let nextAccesses = currentAccesses;
    if (hasActiveDuty && !alreadyHasPiket) {
      nextAccesses = [...currentAccesses, 'guru_piket'];
    } else if (!hasActiveDuty && alreadyHasPiket) {
      const stripped = currentAccesses.filter((a) => a !== 'guru_piket');
      nextAccesses = stripped.length > 0 ? stripped : ['guru_umum'];
    }

    const dutyDays = Array.from(new Set(myDuties.flatMap((d) => d.days))).sort(
      (a, b) => ALL_DAYS.indexOf(a) - ALL_DAYS.indexOf(b),
    );
    const baseNote = (u.scheduleNote || '')
      .replace(/\s*·?\s*Piket:?\s*[^·]+/gi, '')
      .replace(/^Piket:?\s*[^·]+/gi, '')
      .trim();
    const dutyTag = dutyDays.length > 0 ? `Piket: ${dutyDays.join(', ')}` : '';
    const nextNote = [baseNote, dutyTag].filter(Boolean).join(' · ');

    const accessesChanged =
      nextAccesses.length !== currentAccesses.length ||
      nextAccesses.some((a, i) => a !== currentAccesses[i]);
    const noteChanged = nextNote !== (u.scheduleNote || '');

    if (!accessesChanged && !noteChanged) return u;
    changedCount += 1;
    return {
      ...u,
      teacherAccesses: nextAccesses,
      teacherAccess: nextAccesses[0],
      scheduleNote: nextNote,
    };
  });

  return { users: next, changedCount };
}

export function isCoordinatorRole(role: UserRole): role is CoordinatorRole {
  return role.startsWith('koordinator_');
}

export function getEffectiveAssignmentRoles(asg: TeacherAssignment): TeacherAccessType[] {
  if (Array.isArray(asg.selectedRoles) && asg.selectedRoles.length > 0) {
    return Array.from(new Set(asg.selectedRoles));
  }
  switch (asg.roleType) {
    case 'guru_kelas':
      return ['guru_umum'];
    case 'guru_mapel':
      return ['guru_mapel'];
    case 'guru_diniyah':
      return ['guru_diniyah'];
    case 'guru_tahfiz':
      return ['guru_tahfiz'];
    case 'guru_ummi':
      return ['guru_ummi'];
    case 'guru_piket':
      return ['guru_piket'];
    default:
      if (isCoordinatorRole(asg.roleType)) {
        return ['koordinator'];
      }
      return [];
  }
}

export function getEffectiveAssignmentCoordinatorRoles(asg: TeacherAssignment): CoordinatorRole[] {
  if (Array.isArray(asg.coordinatorRoles) && asg.coordinatorRoles.length > 0) {
    return Array.from(new Set(asg.coordinatorRoles));
  }
  if (isCoordinatorRole(asg.roleType)) {
    return [asg.roleType];
  }
  return [];
}

export function formatTeacherAssignmentSummary(asg: Partial<TeacherAssignment>): string {
  const roles = asg.selectedRoles ?? [];
  const parts: string[] = [];
  if (roles.includes('guru_umum') && asg.homeroomClassName) {
    parts.push(`Wali ${asg.homeroomClassName}`);
  }
  if (roles.includes('guru_mapel') && asg.assignedSubjects && asg.assignedSubjects.length > 0) {
    parts.push(`Mapel: ${asg.assignedSubjects.join(', ')}`);
  }
  if (roles.includes('guru_diniyah')) {
    const subjs = asg.diniyahSubjects?.length ? asg.diniyahSubjects.join(', ') : 'Diniyah';
    const clsSuffix =
      asg.assignedClasses && asg.assignedClasses.length > 0
        ? ` (${asg.assignedClasses.join(', ')})`
        : '';
    parts.push(`Diniyah: ${subjs}${clsSuffix}`);
  }
  if (roles.includes('guru_tahfiz')) parts.push('Tahfiz');
  if (roles.includes('guru_ummi')) parts.push('Metode Ummi');
  if (roles.includes('koordinator') && asg.coordinatorRoles && asg.coordinatorRoles.length > 0) {
    parts.push(asg.coordinatorRoles.map((r) => ROLE_LABELS[r]).join(', '));
  }
  return parts.join(' · ') || asg.targetName || '-';
}

function resolvePrimaryRoleFromSelected(
  selectedRoles: TeacherAccessType[],
  coordinatorRoles: CoordinatorRole[] = [],
): UserRole {
  if (selectedRoles.includes('guru_umum')) return 'guru_kelas';
  if (selectedRoles.includes('guru_mapel')) return 'guru_mapel';
  if (selectedRoles.includes('guru_diniyah')) return 'guru_diniyah';
  if (selectedRoles.includes('guru_tahfiz')) return 'guru_tahfiz';
  if (selectedRoles.includes('guru_ummi')) return 'guru_ummi';
  if (selectedRoles.includes('koordinator')) {
    return coordinatorRoles[0] ?? 'koordinator_akademik';
  }
  return 'guru_kelas';
}

function findTeacherForManagedUser(
  user: ManagedUser,
  teachers: Teacher[],
): Teacher | undefined {
  const byId = teachers.find((t) => user.id === `usr_tch_${t.id}`);
  if (byId) return byId;

  const userEmail = (user.email || '').trim().toLowerCase();
  if (userEmail) {
    const byEmail = teachers.find(
      (t) => (t.email || '').trim().toLowerCase() === userEmail,
    );
    if (byEmail) return byEmail;
  }

  const userNorm = user.displayName
    .toLowerCase()
    .replace(/\b(ustadzah|ustadz|ustzh|ust|hj|h|dr|drs|ir|s\.?pd\.?i?|m\.?pd|al-?hafiz)\b\.?/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (userNorm) {
    const exactNormMatches = teachers.filter((t) => {
      const tNorm = t.name
        .toLowerCase()
        .replace(/\b(ustadzah|ustadz|ustzh|ust|hj|h|dr|drs|ir|s\.?pd\.?i?|m\.?pd|al-?hafiz)\b\.?/gi, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return tNorm === userNorm;
    });
    if (exactNormMatches.length === 1) return exactNormMatches[0];
  }

  const fuzzyMatches = teachers.filter((t) => matchesTeacherName(user.displayName, t.name));
  return fuzzyMatches.length === 1 ? fuzzyMatches[0] : undefined;
}

function doesAssignmentBelongToTeacher(
  assignment: TeacherAssignment,
  user: ManagedUser,
  matchedTeacher: Teacher | undefined,
): boolean {
  if (assignment.teacherId) {
    return Boolean(matchedTeacher && assignment.teacherId === matchedTeacher.id);
  }
  if (matchedTeacher && matchesTeacherName(assignment.teacherName, matchedTeacher.name)) {
    return true;
  }
  return matchesTeacherName(assignment.teacherName, user.displayName);
}

function stringArraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = Array.isArray(a) ? a : [];
  const arrB = Array.isArray(b) ? b : [];
  if (arrA.length !== arrB.length) return false;
  return arrA.every((item, idx) => item === arrB[idx]);
}

/**
 * Single source of truth that synchronizes ALL active Penugasan Guru (and optionally
 * Jadwal Piket) into teacher ManagedUser accounts.
 * - Teachers with ≥1 active assignment receive the exact union of their assigned roles,
 *   `assignedSubjects` (for `guru_mapel`), and `coordinatorRoles` (for `koordinator`).
 * - Teachers with 0 active assignments automatically default to `['guru_umum']`
 *   (plus `'guru_piket'` if active in Jadwal Piket).
 * - Legacy standalone `category: 'koordinator'` accounts matching a teacher are upgraded to `'guru'`.
 */
export function syncTeacherAssignmentsToManagedUsers(
  teacherAssignments: TeacherAssignment[],
  teachers: Teacher[],
  users: ManagedUser[],
  dutySchedules?: DutyScheduleItem[],
): { users: ManagedUser[]; changedCount: number; changedUsers: ManagedUser[] } {
  const activeAssignments = teacherAssignments.filter((a) => a.active !== false);
  const activeDutySchedules = Array.isArray(dutySchedules)
    ? dutySchedules.filter((d) => d.active !== false && d.days.length > 0)
    : null;

  let changedCount = 0;
  const changedUsers: ManagedUser[] = [];
  const nowIso = new Date().toISOString();

  const next = users.map((u) => {
    const matchedTeacher = findTeacherForManagedUser(u, teachers);
    if (u.category !== 'guru' && !(u.category === 'koordinator' && matchedTeacher)) {
      return u;
    }

    const myAssignments = activeAssignments.filter((a) =>
      doesAssignmentBelongToTeacher(a, u, matchedTeacher),
    );

    const roleSet = new Set<TeacherAccessType>();
    const coordRoleSet = new Set<CoordinatorRole>();
    const mapelSubjectSet = new Set<string>();

    myAssignments.forEach((a) => {
      const roles = getEffectiveAssignmentRoles(a);
      roles.forEach((r) => {
        if (r === 'guru_piket') return; // governed by Jadwal Piket
        roleSet.add(r);
      });
      if (roles.includes('koordinator')) {
        getEffectiveAssignmentCoordinatorRoles(a).forEach((cr) => coordRoleSet.add(cr));
      }
      if (roles.includes('guru_mapel')) {
        (a.assignedSubjects ?? []).forEach((s) => {
          const trimmed = s.trim();
          if (trimmed) mapelSubjectSet.add(trimmed);
        });
      }
    });

    const nextCoordRoles = Array.from(coordRoleSet);
    const hasCoord = nextCoordRoles.length > 0;
    if (!hasCoord) {
      roleSet.delete('koordinator');
    }

    // If no active teaching/coordinator assignment exists, default strictly to guru_umum
    if (roleSet.size === 0) {
      roleSet.add('guru_umum');
    }

    // Resolve guru_piket strictly from dutySchedules when supplied; otherwise preserve existing flag
    const currentAccesses =
      Array.isArray(u.teacherAccesses) && u.teacherAccesses.length > 0
        ? [...u.teacherAccesses]
        : u.teacherAccess
          ? [u.teacherAccess]
          : [];

    let hasActiveDuty = currentAccesses.includes('guru_piket');
    let nextNote = u.scheduleNote || '';

    if (activeDutySchedules) {
      const myDuties = activeDutySchedules.filter((d) =>
        d.teacherId
          ? Boolean(matchedTeacher && d.teacherId === matchedTeacher.id)
          : (matchedTeacher && matchesTeacherName(d.teacherName, matchedTeacher.name)) ||
            matchesTeacherName(d.teacherName, u.displayName),
      );
      hasActiveDuty = myDuties.length > 0;

      const dutyDays = Array.from(new Set(myDuties.flatMap((d) => d.days))).sort(
        (a, b) => ALL_DAYS.indexOf(a) - ALL_DAYS.indexOf(b),
      );
      const baseNote = (u.scheduleNote || '')
        .replace(/\s*·?\s*Piket:?\s*[^·]+/gi, '')
        .replace(/^Piket:?\s*[^·]+/gi, '')
        .trim();
      const dutyTag = dutyDays.length > 0 ? `Piket: ${dutyDays.join(', ')}` : '';
      nextNote = [baseNote, dutyTag].filter(Boolean).join(' · ');
    }

    if (hasActiveDuty) {
      roleSet.add('guru_piket');
    }

    const accessOrder: TeacherAccessType[] = [
      'guru_umum',
      'guru_mapel',
      'guru_diniyah',
      'guru_tahfiz',
      'guru_ummi',
      'koordinator',
      'guru_piket',
    ];
    const finalAccesses = accessOrder.filter((r) => roleSet.has(r));
    const hasMapel = finalAccesses.includes('guru_mapel');
    const nextAssignedSubjects = hasMapel ? Array.from(mapelSubjectSet) : [];

    const prevCoordRoles = Array.isArray(u.coordinatorRoles) ? u.coordinatorRoles : [];
    const prevAssignedSubjects = Array.isArray(u.assignedSubjects) ? u.assignedSubjects : [];

    const accessChanged = !stringArraysEqual(finalAccesses, currentAccesses);
    const primaryChanged = u.teacherAccess !== finalAccesses[0];
    const coordChanged = !stringArraysEqual(nextCoordRoles, prevCoordRoles);
    const subjectsChanged =
      hasMapel
        ? !stringArraysEqual(nextAssignedSubjects, prevAssignedSubjects)
        : prevAssignedSubjects.length > 0 || u.assignedSubjects !== undefined;
    const categoryChanged = u.category === 'koordinator';
    const noteChanged = activeDutySchedules ? nextNote !== (u.scheduleNote || '') : false;

    if (
      !accessChanged &&
      !primaryChanged &&
      !coordChanged &&
      !subjectsChanged &&
      !categoryChanged &&
      !noteChanged
    ) {
      return u;
    }

    changedCount += 1;
    const updated: ManagedUser = {
      ...u,
      category: 'guru',
      teacherAccesses: finalAccesses,
      teacherAccess: finalAccesses[0],
      ...(hasCoord
        ? { coordinatorRoles: nextCoordRoles, coordinatorRole: nextCoordRoles[0] }
        : { coordinatorRoles: undefined, coordinatorRole: undefined }),
      ...(hasMapel
        ? { assignedSubjects: nextAssignedSubjects }
        : { assignedSubjects: undefined }),
      ...(activeDutySchedules ? { scheduleNote: nextNote } : {}),
      updatedAt: nowIso,
    };
    if (!hasCoord) {
      delete updated.coordinatorRoles;
      delete updated.coordinatorRole;
    }
    if (!hasMapel) {
      delete updated.assignedSubjects;
    }
    changedUsers.push(updated);
    return updated;
  });

  return { users: next, changedCount, changedUsers };
}

/**
 * Backward-compatible alias delegating to `syncTeacherAssignmentsToManagedUsers`.
 */
export function syncCoordinatorAssignmentsToManagedUsers(
  teacherAssignments: TeacherAssignment[],
  teachers: Teacher[],
  users: ManagedUser[],
): { users: ManagedUser[]; changedCount: number } {
  const { users: synced, changedCount } = syncTeacherAssignmentsToManagedUsers(
    teacherAssignments,
    teachers,
    users,
  );
  return { users: synced, changedCount };
}

/**
 * Updates ClassRoom.homeroomTeacher automatically when a teacher's homeroom (`guru_umum`)
 * assignment is saved, moved to another class, or deleted.
 */
export function syncClassesFromHomeroomAssignment(params: {
  classes: ClassRoom[];
  assignment: TeacherAssignment | null;
  previousAssignment?: TeacherAssignment | null;
}): { classes: ClassRoom[]; changedCount: number } {
  const { classes, assignment, previousAssignment } = params;
  let changedCount = 0;

  const isHomeroomActive = Boolean(
    assignment &&
      assignment.active !== false &&
      getEffectiveAssignmentRoles(assignment).includes('guru_umum') &&
      (assignment.homeroomClassId || assignment.homeroomClassName),
  );
  const newClassId = isHomeroomActive ? assignment?.homeroomClassId : undefined;
  const newClassNameLower = isHomeroomActive
    ? (assignment?.homeroomClassName || '').trim().toLowerCase()
    : '';
  const teacherName = assignment?.teacherName || previousAssignment?.teacherName || '';

  const next = classes.map((c) => {
    const matchesNewClass =
      isHomeroomActive &&
      ((newClassId && c.id === newClassId) ||
        (newClassNameLower && c.name.trim().toLowerCase() === newClassNameLower));

    if (matchesNewClass) {
      if (c.homeroomTeacher === assignment!.teacherName) return c;
      changedCount += 1;
      return { ...c, homeroomTeacher: assignment!.teacherName };
    }

    // Clear old class if this teacher was previously assigned to it as Wali Kelas
    const wasPrevClass =
      previousAssignment &&
      ((previousAssignment.homeroomClassId && c.id === previousAssignment.homeroomClassId) ||
        (previousAssignment.homeroomClassName &&
          c.name.trim().toLowerCase() === previousAssignment.homeroomClassName.trim().toLowerCase()));
    const stillOwnedByTeacher = teacherName && matchesTeacherName(c.homeroomTeacher, teacherName);

    if (wasPrevClass || (!isHomeroomActive && previousAssignment && stillOwnedByTeacher)) {
      if (!c.homeroomTeacher) return c;
      changedCount += 1;
      return { ...c, homeroomTeacher: '' };
    }

    return c;
  });

  return { classes: next, changedCount };
}

/**
 * Automatically creates/updates/removes `guru_umum` (Guru Kelas) inside `teacherAssignments`
 * when a Kelas/Rombel is created, edited, or deleted in Manajemen Akademik.
 */
export function syncAssignmentFromClassHomeroom(params: {
  classRoom: ClassRoom | null;
  deletedClassId?: string;
  deletedClassName?: string;
  teachers: Teacher[];
  assignments: TeacherAssignment[];
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  ownerId: string;
}): { assignments: TeacherAssignment[]; changed: boolean; deletedIds: string[]; upserted: TeacherAssignment[] } {
  const {
    classRoom,
    deletedClassId,
    deletedClassName,
    teachers,
    assignments,
    academicYear,
    semester,
    ownerId,
  } = params;

  const targetClassId = classRoom?.id || deletedClassId || '';
  const targetClassNameLower = (classRoom?.name || deletedClassName || '').trim().toLowerCase();
  const pickedTeacher =
    classRoom && classRoom.homeroomTeacher
      ? teachers.find((t) => matchesTeacherName(t.name, classRoom.homeroomTeacher))
      : undefined;

  let next = [...assignments];
  let changed = false;
  const deletedIds: string[] = [];
  const upserted: TeacherAssignment[] = [];

  // 1. Remove this class from any OTHER teacher who previously held it as homeroom
  next = next
    .map((asg) => {
      const roles = getEffectiveAssignmentRoles(asg);
      if (!roles.includes('guru_umum')) return asg;
      const homeroomLower = (asg.homeroomClassName || '').trim().toLowerCase();
      const targetLower = (asg.targetName || '').trim().toLowerCase();
      const matchesClass =
        (targetClassId && asg.homeroomClassId === targetClassId) ||
        (targetClassNameLower &&
          (homeroomLower === targetClassNameLower ||
            (!asg.homeroomClassId &&
              !homeroomLower &&
              (targetLower === targetClassNameLower ||
                targetLower === `wali ${targetClassNameLower}`))));
      if (!matchesClass) return asg;

      const isSameTeacher =
        classRoom &&
        ((pickedTeacher && asg.teacherId === pickedTeacher.id) ||
          matchesTeacherName(asg.teacherName, classRoom.homeroomTeacher));
      if (isSameTeacher) return asg;

      changed = true;
      const remainingRoles = roles.filter((r) => r !== 'guru_umum');
      if (remainingRoles.length === 0) {
        deletedIds.push(asg.id);
        return null;
      }
      const updated: TeacherAssignment = {
        ...asg,
        selectedRoles: remainingRoles,
        homeroomClassId: undefined,
        homeroomClassName: undefined,
        roleType: resolvePrimaryRoleFromSelected(remainingRoles, asg.coordinatorRoles),
        targetName: formatTeacherAssignmentSummary({
          ...asg,
          selectedRoles: remainingRoles,
          homeroomClassId: undefined,
          homeroomClassName: undefined,
        }),
        updatedAt: new Date().toISOString(),
      };
      upserted.push(updated);
      return updated;
    })
    .filter((item): item is TeacherAssignment => item !== null);

  // 2. If a Wali Kelas is selected for this classRoom, upsert their guru_umum assignment
  if (classRoom && classRoom.homeroomTeacher.trim()) {
    const teacherName = pickedTeacher?.name || classRoom.homeroomTeacher.trim();
    const existingIdx = next.findIndex(
      (a) =>
        (pickedTeacher && a.teacherId === pickedTeacher.id) ||
        matchesTeacherName(a.teacherName, teacherName),
    );
    const nowIso = new Date().toISOString();

    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      const existingRoles = getEffectiveAssignmentRoles(existing);
      const mergedRoles = Array.from(new Set<TeacherAccessType>(['guru_umum', ...existingRoles]));
      const needsUpdate =
        !existingRoles.includes('guru_umum') ||
        existing.homeroomClassId !== classRoom.id ||
        existing.homeroomClassName !== classRoom.name;
      if (needsUpdate) {
        const updated: TeacherAssignment = {
          ...existing,
          teacherId: existing.teacherId || pickedTeacher?.id,
          teacherName,
          selectedRoles: mergedRoles,
          homeroomClassId: classRoom.id,
          homeroomClassName: classRoom.name,
          roleType: resolvePrimaryRoleFromSelected(mergedRoles, existing.coordinatorRoles),
          targetName: formatTeacherAssignmentSummary({
            ...existing,
            selectedRoles: mergedRoles,
            homeroomClassId: classRoom.id,
            homeroomClassName: classRoom.name,
          }),
          active: true,
          updatedAt: nowIso,
        };
        next[existingIdx] = updated;
        upserted.push(updated);
        changed = true;
      }
    } else {
      const created: TeacherAssignment = {
        id: `asg_hr_${classRoom.id}`,
        teacherId: pickedTeacher?.id,
        teacherName,
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum'],
        homeroomClassId: classRoom.id,
        homeroomClassName: classRoom.name,
        targetName: `Wali ${classRoom.name}`,
        academicYear,
        period: `Semester ${semester} ${academicYear}`,
        active: true,
        ownerId,
        updatedAt: nowIso,
      };
      next = [created, ...next];
      upserted.push(created);
      changed = true;
    }
  }

  return { assignments: next, changed, deletedIds, upserted };
}

/**
 * Reconciles existing classes and teacherAssignments idempotently on initial load / migration:
 * - Active `guru_umum` assignments populate matching ClassRoom.homeroomTeacher.
 * - Classes with a homeroomTeacher ensure a matching `guru_umum` assignment exists.
 */
export function reconcileClassesAndAssignments(params: {
  classes: ClassRoom[];
  assignments: TeacherAssignment[];
  teachers: Teacher[];
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  ownerId: string;
}): { classes: ClassRoom[]; assignments: TeacherAssignment[]; changedCount: number } {
  let classes = [...params.classes];
  let assignments = [...params.assignments];
  let changedCount = 0;

  // Step 1: Push explicit guru_umum assignments to classes
  assignments.forEach((asg) => {
    if (asg.active === false) return;
    if (!getEffectiveAssignmentRoles(asg).includes('guru_umum')) return;
    const res = syncClassesFromHomeroomAssignment({ classes, assignment: asg });
    classes = res.classes;
    changedCount += res.changedCount;
  });

  // Step 2: Ensure every class with homeroomTeacher has a corresponding guru_umum assignment
  classes.forEach((cls) => {
    if (!cls.homeroomTeacher?.trim()) return;
    const res = syncAssignmentFromClassHomeroom({
      classRoom: cls,
      teachers: params.teachers,
      assignments,
      academicYear: params.academicYear,
      semester: params.semester,
      ownerId: params.ownerId,
    });
    if (res.changed) {
      assignments = res.assignments;
      changedCount += 1;
    }
  });

  return { classes, assignments, changedCount };
}

/**
 * Collections deleted by "Hapus Data Laporan Saja".
 * Strictly excludes Manajemen Pengguna (managedUsers) and all Buku Induk / master data
 * (settings, teachers, teacherAssignments, dutySchedules, students, classes, subjects,
 * academicYears, programGroups, lessonSchedules, enrollmentHistory, promotionBatches,
 * documents, calendarEvents, academicArchives, backups).
 */
export const REPORT_ONLY_COLLECTIONS = [
  'attendanceRecords',
  'lessonAttendance',
  'tahfizRecords',
  'ummiRecords',
  'diniyahRecords',
  'grades',
  'journals',
  'dailyReports',
  'incidents',
  'assignments',
  'monthlyReports',
  'reportApprovals',
  'teacherEvaluations',
  'messages',
  'notifications',
] as const;

export type ReportOnlyCollectionKey = (typeof REPORT_ONLY_COLLECTIONS)[number];

export function clearReportsOnlyData<
  T extends {
    auditLogs: Array<{
      id: string;
      action: string;
      module: string;
      detail: string;
      actorName: string;
      actorEmail: string;
      timestamp: string;
      ownerId: string;
    }>;
  } & Partial<Record<ReportOnlyCollectionKey, unknown[]>>,
>(
  snapshot: T,
  actorName: string,
  actorEmail: string,
  ownerId: string,
  nowIso = new Date().toISOString(),
): { snapshot: T; removedCount: number } {
  let removedCount = 0;
  const cleared: Record<string, unknown[]> = {};
  for (const key of REPORT_ONLY_COLLECTIONS) {
    const arr = snapshot[key];
    if (Array.isArray(arr)) {
      removedCount += arr.length;
    }
    cleared[key] = [];
  }

  const next = {
    ...snapshot,
    ...cleared,
    auditLogs: [
      {
        id: `log_clear_reports_${Date.now().toString(36)}`,
        action: 'CLEAR_REPORTS_ONLY',
        module: 'Sistem',
        detail: `Menghapus ${removedCount} data laporan/transaksi. Manajemen Pengguna & Buku Induk tetap aman.`,
        actorName,
        actorEmail,
        timestamp: nowIso,
        ownerId,
      },
      ...(snapshot.auditLogs || []),
    ],
  } as T;

  return { snapshot: next, removedCount };
}

/**
 * Recursively removes object properties with value `undefined` while preserving
 * `null`, primitives, arrays, and nested objects so Firestore setDoc/updateDoc/batch
 * never fail with "Unsupported field value: undefined".
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Ensures that when a teacher is assigned as pengampu of a Tahfiz or Metode Ummi
 * halaqah in ProgramGroups, their TeacherAssignment automatically includes the
 * matching `guru_tahfiz` / `guru_ummi` access role so login access & workbench stay synced.
 */
export function ensureTeacherRoleForProgramGroup(params: {
  group: { program: 'Tahfiz' | 'Ummi'; teacherId?: string; teacherName: string; academicYear?: string };
  assignments: TeacherAssignment[];
  academicYear: string;
  semester: string;
  ownerId: string;
  nowIso?: string;
}): {
  assignments: TeacherAssignment[];
  changed: boolean;
  upserted: TeacherAssignment | null;
} {
  const { group, assignments, academicYear, semester, ownerId, nowIso = new Date().toISOString() } = params;
  const teacherName = (group.teacherName || '').trim();
  if (!teacherName) return { assignments, changed: false, upserted: null };

  const requiredAccess: TeacherAccessType = group.program === 'Tahfiz' ? 'guru_tahfiz' : 'guru_ummi';
  const requiredLabel = group.program === 'Tahfiz' ? 'Tahfiz' : 'Metode Ummi';
  const tid = (group.teacherId || '').trim();

  const existingIdx = assignments.findIndex(
    (a) =>
      a.active !== false &&
      ((tid && a.teacherId && a.teacherId.trim() === tid) || matchesTeacherName(a.teacherName, teacherName)),
  );

  if (existingIdx >= 0) {
    const existing = assignments[existingIdx];
    const currentRoles = getEffectiveAssignmentRoles(existing);
    if (currentRoles.includes(requiredAccess)) {
      return { assignments, changed: false, upserted: null };
    }
    const nextRoles = [...currentRoles, requiredAccess];
    const nextTarget = [existing.targetName, requiredLabel].filter(Boolean).join(' · ');
    const updated: TeacherAssignment = {
      ...existing,
      teacherId: existing.teacherId || tid || undefined,
      selectedRoles: nextRoles,
      targetName: nextTarget,
      updatedAt: nowIso,
    };
    const next = [...assignments];
    next[existingIdx] = updated;
    return { assignments: next, changed: true, upserted: updated };
  }

  const newAsg: TeacherAssignment = {
    id: `asg_grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    teacherId: tid || undefined,
    teacherName,
    roleType: requiredAccess,
    selectedRoles: [requiredAccess],
    targetName: requiredLabel,
    academicYear: group.academicYear || academicYear,
    period: `Semester ${semester} ${group.academicYear || academicYear}`,
    active: true,
    ownerId,
    updatedAt: nowIso,
  };
  return {
    assignments: [newAsg, ...assignments],
    changed: true,
    upserted: newAsg,
  };
}

/**
 * Clears stale tahfizGroup / ummiGroup references from students when a halaqah is deleted.
 */
export function clearDeletedProgramGroupFromStudents(
  students: Student[],
  deletedGroup: { program: 'Tahfiz' | 'Ummi'; name: string },
  nowIso = new Date().toISOString(),
): { students: Student[]; changedStudents: Student[] } {
  const targetName = (deletedGroup.name || '').trim();
  if (!targetName) return { students, changedStudents: [] };
  const changedStudents: Student[] = [];
  const nextStudents = students.map((s) => {
    if (deletedGroup.program === 'Tahfiz' && (s.tahfizGroup || '').trim() === targetName) {
      const updated = { ...s, tahfizGroup: '', updatedAt: nowIso };
      changedStudents.push(updated);
      return updated;
    }
    if (deletedGroup.program === 'Ummi' && (s.ummiGroup || '').trim() === targetName) {
      const updated = { ...s, ummiGroup: '', updatedAt: nowIso };
      changedStudents.push(updated);
      return updated;
    }
    return s;
  });
  return { students: nextStudents, changedStudents };
}
