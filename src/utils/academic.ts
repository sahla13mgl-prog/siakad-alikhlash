import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassRoom,
  DayOfWeek,
  DutyScheduleItem,
  GradeWeights,
  LessonScheduleItem,
  ModuleKey,
  MonthlyReportStatus,
  ProgramGroup,
  SchoolSettings,
  Student,
  TahfizStatus,
  TeacherAssignment,
  UserRole,
} from '../types';

export const DEFAULT_GRADE_WEIGHTS: GradeWeights = {
  task: 20,
  daily: 25,
  practice: 20,
  exam: 35,
};

export const DINIYAH_SUBJECT_OPTIONS: readonly string[] = [
  'Fiqih Ibadah',
  'Aqidah',
  'Hadits',
  'Tarikh',
  'Bahasa Arab',
];

export const ALL_DAYS: readonly DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function resolveEffectiveGradeWeights(
  settings: Pick<SchoolSettings, 'gradeWeights' | 'classGradeWeights'>,
  className?: string,
): GradeWeights {
  if (className && settings.classGradeWeights) {
    const custom = settings.classGradeWeights[className];
    if (custom) {
      const sum = custom.task + custom.daily + custom.practice + custom.exam;
      if (sum > 0) return custom;
    }
  }
  return settings.gradeWeights ?? DEFAULT_GRADE_WEIGHTS;
}

export function getTeacherDutyDays(
  teacherName: string,
  dutySchedules: DutyScheduleItem[],
): DayOfWeek[] {
  if (!normalizeTeacherName(teacherName)) return [];
  const daySet = new Set<DayOfWeek>();
  dutySchedules.forEach((d) => {
    if (!d.active) return;
    if (matchesTeacherName(d.teacherName, teacherName)) {
      d.days.forEach((day) => daySet.add(day));
    }
  });
  return ALL_DAYS.filter((day) => daySet.has(day));
}

export function isTeacherOnDutyToday(
  teacherName: string,
  dutySchedules: DutyScheduleItem[],
  day: DayOfWeek = getIndonesianDayName(),
): boolean {
  const assignedDays = getTeacherDutyDays(teacherName, dutySchedules);
  return assignedDays.includes(day);
}

export function calculateFinalScore(
  scores: { task: number; daily: number; practice: number; exam: number },
  weights: GradeWeights = DEFAULT_GRADE_WEIGHTS,
): number {
  const totalWeight = weights.task + weights.daily + weights.practice + weights.exam;
  if (totalWeight <= 0) return 0;
  const weighted =
    clampScore(scores.task) * weights.task +
    clampScore(scores.daily) * weights.daily +
    clampScore(scores.practice) * weights.practice +
    clampScore(scores.exam) * weights.exam;
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function mapScoreToPredicate(score: number): 'A' | 'B' | 'C' | 'D' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

export function mapScoreToLetterGrade(
  score: number,
): 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C' | 'D' {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 86) return 'A-';
  if (score >= 82) return 'B+';
  if (score >= 78) return 'B';
  if (score >= 74) return 'B-';
  if (score >= 65) return 'C';
  return 'D';
}

export function getIndonesianDayName(date: Date = new Date()): DayOfWeek {
  const map: DayOfWeek[] = ['Senin', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return map[date.getDay()] ?? 'Senin';
}

export function normalizeTeacherName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(ustadzah|ustadz|ustzh|ust|hj|h|dr|drs|ir|s\.?pd\.?i?|m\.?pd|al-?hafiz)\b\.?/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getHomeroomClassForTeacher(
  teacherName: string,
  classes: ClassRoom[],
  assignments: TeacherAssignment[] = [],
): ClassRoom | null {
  if (!normalizeTeacherName(teacherName)) return null;
  const byAssignment = assignments.find((a) => {
    if (!a.active) return false;
    const isHomeroomRole =
      a.roleType === 'guru_kelas' || Boolean(a.selectedRoles?.includes('guru_umum'));
    if (!isHomeroomRole) return false;
    return matchesTeacherName(a.teacherName, teacherName);
  });
  if (byAssignment) {
    const targetId = byAssignment.homeroomClassId || '';
    const targetLabel = (byAssignment.homeroomClassName || byAssignment.targetName || '').toLowerCase();
    const matched = classes.find(
      (c) =>
        (targetId && c.id === targetId) ||
        (targetLabel && c.name.toLowerCase() === targetLabel) ||
        c.id === byAssignment.targetName,
    );
    if (matched) return matched;
  }
  const byHomeroom = classes.find((c) => matchesTeacherName(c.homeroomTeacher, teacherName));
  return byHomeroom ?? null;
}

export function buildGradeDescription(predicate: 'A' | 'B' | 'C' | 'D', subject: string): string {
  switch (predicate) {
    case 'A':
      return `Sangat baik dalam menguasai kompetensi mata pelajaran ${subject} secara konsisten.`;
    case 'B':
      return `Baik dalam memahami materi ${subject}, perlu sedikit penguatan pada latihan lanjutan.`;
    case 'C':
      return `Cukup memahami kompetensi dasar ${subject}, disarankan pendampingan rutin.`;
    case 'D':
      return `Perlu bimbingan intensif untuk menguasai materi dasar ${subject}.`;
  }
}

export function classifyArrivalStatus(timeHHMM: string, cutoffHHMM: string): AttendanceStatus {
  const parseMinutes = (val: string) => {
    const [h, m] = val.split(':').map((n) => parseInt(n, 10));
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  };
  const arrival = parseMinutes(timeHHMM);
  const cutoff = parseMinutes(cutoffHHMM);
  if (arrival === null || cutoff === null) return 'Hadir';
  return arrival > cutoff ? 'Terlambat' : 'Hadir';
}

export function hasDuplicateScan(
  records: Pick<AttendanceRecord, 'studentId' | 'date' | 'checkInTime' | 'checkOutTime'>[],
  studentId: string,
  date: string,
  mode: 'in' | 'out',
): boolean {
  const existing = records.find((r) => r.studentId === studentId && r.date === date);
  if (!existing) return false;
  return mode === 'in' ? Boolean(existing.checkInTime) : Boolean(existing.checkOutTime);
}

export function validateTahfizEntry(input: {
  studentId: string;
  surah: string;
  ayatStart: number;
  ayatEnd: number;
  status: TahfizStatus;
  note: string;
}): string | null {
  if (!input.studentId.trim()) return 'Pilih siswa terlebih dahulu.';
  if (!input.surah.trim()) return 'Nama surah wajib diisi.';
  if (input.ayatStart < 1 || input.ayatEnd < input.ayatStart) {
    return 'Rentang ayat tidak valid (ayat akhir harus ≥ ayat awal).';
  }
  if (
    (input.status === 'Harus Diulang' || input.status === 'Mengulang') &&
    input.note.trim().length > 0 &&
    input.note.trim().length < 3
  ) {
    return 'Catatan evaluasi terlalu singkat (minimal 3 karakter jika diisi).';
  }
  return null;
}

export function computeTahfizAverage(scores: {
  fluency: number;
  accuracy: number;
  tajwid: number;
  makhraj: number;
  independence: number;
}): number {
  const sum =
    clampScore(scores.fluency) +
    clampScore(scores.accuracy) +
    clampScore(scores.tajwid) +
    clampScore(scores.makhraj) +
    clampScore(scores.independence);
  return Math.round((sum / 5) * 10) / 10;
}

/**
 * Simplified 2-aspect Tahfiz scoring (Kelancaran & Tajwid only).
 */
export function computeTahfizTwoAspectAverage(fluency: number, tajwid: number): number {
  return Math.round(((clampScore(fluency) + clampScore(tajwid)) / 2) * 10) / 10;
}

export const PASSING_TAHFIZ_GRADES = new Set(['A+', 'A', 'A-', 'B+', 'B', 'B-']);

export const QURAN_LETTER_GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C', 'D'] as const;
export type QuranLetterGrade = (typeof QURAN_LETTER_GRADES)[number];

export interface QuranLetterGradeEvaluation {
  letterGrade: QuranLetterGrade;
  score: number;
  statusLabel: 'Lulus' | 'Mengulang';
  tahfizStatus: 'Lulus dan Melanjutkan' | 'Mengulang';
  ummiStatus: 'Lulus' | 'Perlu Pengulangan';
}

const QURAN_GRADE_SCORE_MAP: Record<QuranLetterGrade, number> = {
  'A+': 97,
  A: 92,
  'A-': 88,
  'B+': 84,
  B: 80,
  'B-': 76,
  C: 68,
  D: 58,
};

export function mapLetterGradeToQuranEvaluation(
  letterGrade: string,
): QuranLetterGradeEvaluation | null {
  const normalized = letterGrade.trim().toUpperCase();
  if (!(normalized in QURAN_GRADE_SCORE_MAP)) return null;
  const grade = normalized as QuranLetterGrade;
  const passing = PASSING_TAHFIZ_GRADES.has(grade);
  return {
    letterGrade: grade,
    score: QURAN_GRADE_SCORE_MAP[grade],
    statusLabel: passing ? 'Lulus' : 'Mengulang',
    tahfizStatus: passing ? 'Lulus dan Melanjutkan' : 'Mengulang',
    ummiStatus: passing ? 'Lulus' : 'Perlu Pengulangan',
  };
}

export function mapTahfizGradeToAutoStatus(
  letterGrade: string,
): 'Lulus dan Melanjutkan' | 'Mengulang' {
  return PASSING_TAHFIZ_GRADES.has(letterGrade.trim().toUpperCase())
    ? 'Lulus dan Melanjutkan'
    : 'Mengulang';
}

export function evaluateTahfizTwoAspect(fluency: number, tajwid: number): {
  score: number;
  letterGrade: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C' | 'D';
  status: 'Lulus dan Melanjutkan' | 'Mengulang';
} {
  const score = computeTahfizTwoAspectAverage(fluency, tajwid);
  const letterGrade = mapScoreToLetterGrade(score);
  const status = mapTahfizGradeToAutoStatus(letterGrade);
  return { score, letterGrade, status };
}

const VALID_REPORT_TRANSITIONS: Record<MonthlyReportStatus, MonthlyReportStatus[]> = {
  Draft: ['Dikirim', 'Diarsipkan'],
  Dikirim: ['Dalam Pemeriksaan', 'Perlu Revisi', 'Disetujui'],
  'Dalam Pemeriksaan': ['Perlu Revisi', 'Disetujui'],
  'Perlu Revisi': ['Draft', 'Dikirim'],
  Disetujui: ['Diarsipkan'],
  Diarsipkan: [],
};

export function canTransitionReportStatus(
  from: MonthlyReportStatus,
  to: MonthlyReportStatus,
): boolean {
  return VALID_REPORT_TRANSITIONS[from]?.includes(to) ?? false;
}

export function getAllowedModulesForRole(role: UserRole): ModuleKey[] {
  const commonTail: ModuleKey[] = ['calendar', 'notifications'];
  switch (role) {
    case 'administrator':
      return [
        'dashboard',
        'school_identity',
        'parent_portal',
        'students',
        'buku_induk',
        'promotions',
        'teachers',
        'classes',
        'attendance',
        'tahfiz',
        'ummi',
        'diniyah',
        'academics',
        'student_affairs',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'communication',
        'contacts',
        'reports',
        ...commonTail,
        'settings',
        'backups',
        'audit_logs',
      ];
    case 'kepala_sekolah':
      return [
        'dashboard',
        'students',
        'buku_induk',
        'teachers',
        'attendance',
        'tahfiz',
        'ummi',
        'diniyah',
        'academics',
        'student_affairs',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'contacts',
        ...commonTail,
      ];
    case 'guru_piket':
      return ['attendance'];
    case 'guru_tahfiz':
      return [
        'dashboard',
        'students',
        'tahfiz',
        'monthly_reports',
        'documents',
        'communication',
        ...commonTail,
      ];
    case 'guru_ummi':
      return [
        'dashboard',
        'students',
        'ummi',
        'monthly_reports',
        'documents',
        'communication',
        ...commonTail,
      ];
    case 'guru_diniyah':
      return [
        'dashboard',
        'students',
        'diniyah',
        'monthly_reports',
        'documents',
        'communication',
        ...commonTail,
      ];
    case 'guru_kelas':
      return [
        'dashboard',
        'students',
        'buku_induk',
        'academics',
        'attendance',
        'monthly_reports',
        'documents',
        'communication',
        'reports',
        ...commonTail,
      ];
    case 'guru_mapel':
      return [
        'dashboard',
        'students',
        'academics',
        'monthly_reports',
        'documents',
        'communication',
        ...commonTail,
      ];
    case 'koordinator_tahfiz':
      return [
        'dashboard',
        'tahfiz',
        'students',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'communication',
        ...commonTail,
      ];
    case 'koordinator_ummi':
      return [
        'dashboard',
        'ummi',
        'students',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'communication',
        ...commonTail,
      ];
    case 'koordinator_diniyah':
      return [
        'dashboard',
        'diniyah',
        'students',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'communication',
        ...commonTail,
      ];
    case 'koordinator_akademik':
      return [
        'dashboard',
        'academics',
        'students',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'communication',
        ...commonTail,
      ];
    case 'koordinator_kesiswaan':
      return [
        'dashboard',
        'student_affairs',
        'students',
        'buku_induk',
        'attendance',
        'monthly_reports',
        'teacher_monitoring',
        'documents',
        'reports',
        'communication',
        ...commonTail,
      ];
    case 'orang_tua':
      return [
        'parent_portal',
        'tahfiz',
        'ummi',
        'diniyah',
        'academics',
        'attendance',
        'reports',
        'communication',
        'calendar',
        'notifications',
      ];
  }
}

const CANONICAL_MODULE_ORDER: ModuleKey[] = [
  'dashboard',
  'parent_portal',
  'students',
  'buku_induk',
  'promotions',
  'teachers',
  'classes',
  'attendance',
  'tahfiz',
  'ummi',
  'diniyah',
  'academics',
  'student_affairs',
  'monthly_reports',
  'teacher_monitoring',
  'documents',
  'communication',
  'contacts',
  'reports',
  'calendar',
  'notifications',
  'school_identity',
  'settings',
  'backups',
  'audit_logs',
];

export function getAllowedModulesForRoles(roles: UserRole[]): ModuleKey[] {
  if (!roles || roles.length === 0) return ['dashboard'];
  const allowed = new Set<ModuleKey>();
  roles.forEach((r) => {
    getAllowedModulesForRole(r).forEach((m) => allowed.add(m));
  });
  return CANONICAL_MODULE_ORDER.filter((m) => allowed.has(m));
}

export function getDefaultModuleForRole(role: UserRole): ModuleKey {
  if (role === 'orang_tua') return 'parent_portal';
  if (role === 'guru_piket') return 'attendance';
  return 'dashboard';
}

export function isWithinCommunicationHours(
  currentHHMM: string,
  startHHMM: string,
  endHHMM: string,
): boolean {
  const toMin = (s: string) => {
    const [h, m] = s.split(':').map((n) => parseInt(n, 10));
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
  };
  const now = toMin(currentHHMM);
  return now >= toMin(startHHMM) && now <= toMin(endHHMM);
}

export const UMMI_SESSIONS = ['Sesi 1', 'Sesi 2', 'Sesi 3'] as const;
export type UmmiSession = (typeof UMMI_SESSIONS)[number];

export const WEEKDAY_COLUMNS: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];

/**
 * Returns students eligible to be placed into a Tahfiz or Ummi halaqah/group:
 * - excludes students already assigned to ANY OTHER group of the same program
 * - keeps students already inside `editingGroupId` so they remain checked
 * - filters by searchQuery (name, NISN, NIS, or className)
 */
export function getAvailableStudentsForProgramGroup(
  students: Student[],
  programGroups: ProgramGroup[],
  program: 'Tahfiz' | 'Ummi',
  editingGroupId: string | null,
  searchQuery = '',
): {
  available: Student[];
  hiddenCount: number;
  takenByGroupMap: Record<string, string>;
} {
  const takenByGroupMap: Record<string, string> = {};
  programGroups
    .filter((g) => g.program === program && g.id !== editingGroupId)
    .forEach((g) => {
      const label = program === 'Ummi' && g.session ? `${g.name} (${g.session})` : g.name;
      g.studentIds.forEach((sid) => {
        if (!takenByGroupMap[sid]) takenByGroupMap[sid] = label;
      });
    });

  const q = searchQuery.trim().toLowerCase();
  const eligible = students.filter((s) => !takenByGroupMap[s.id]);
  const hiddenCount = students.length - eligible.length;
  const available = q
    ? eligible.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.nis || '').toLowerCase().includes(q) ||
          (s.className || '').toLowerCase().includes(q),
      )
    : eligible;

  return { available, hiddenCount, takenByGroupMap };
}

export function findDuplicateProgramStudents(
  programGroups: ProgramGroup[],
  program: 'Tahfiz' | 'Ummi',
  candidateGroupId: string | null,
  studentIds: string[],
): Array<{ studentId: string; groupName: string }> {
  const taken = new Map<string, string>();
  programGroups
    .filter((g) => g.program === program && g.id !== candidateGroupId)
    .forEach((g) => {
      g.studentIds.forEach((sid) => {
        if (!taken.has(sid)) {
          taken.set(sid, program === 'Ummi' && g.session ? `${g.name} (${g.session})` : g.name);
        }
      });
    });

  const conflicts: Array<{ studentId: string; groupName: string }> = [];
  studentIds.forEach((sid) => {
    const existingGroup = taken.get(sid);
    if (existingGroup) {
      conflicts.push({ studentId: sid, groupName: existingGroup });
    }
  });
  return conflicts;
}

export interface ScheduleMatrixRow {
  slotKey: string;
  startTime: string;
  endTime: string;
  cells: Partial<Record<DayOfWeek, LessonScheduleItem>>;
}

export function buildClassScheduleMatrix(
  lessonSchedules: LessonScheduleItem[],
  classId: string,
  className: string,
  days: DayOfWeek[] = WEEKDAY_COLUMNS,
): ScheduleMatrixRow[] {
  const relevant = lessonSchedules.filter(
    (s) =>
      (classId && s.classId === classId) ||
      (className && s.className.toLowerCase() === className.toLowerCase()),
  );
  const rowMap = new Map<string, ScheduleMatrixRow>();
  relevant.forEach((item) => {
    if (!days.includes(item.day)) return;
    const key = `${item.startTime}|${item.endTime}`;
    const row =
      rowMap.get(key) ??
      {
        slotKey: key,
        startTime: item.startTime,
        endTime: item.endTime,
        cells: {},
      };
    if (!row.cells[item.day]) {
      row.cells[item.day] = item;
    }
    rowMap.set(key, row);
  });

  return Array.from(rowMap.values()).sort((a, b) =>
    `${a.startTime}-${a.endTime}`.localeCompare(`${b.startTime}-${b.endTime}`),
  );
}

export function validateNewPassword(
  newPassword: string,
  confirmPassword: string,
  oldPassword?: string,
): string | null {
  const trimmed = newPassword.trim();
  if (trimmed.length < 6) {
    return 'Password baru minimal 6 karakter.';
  }
  if (trimmed !== confirmPassword.trim()) {
    return 'Konfirmasi password tidak sama.';
  }
  if (oldPassword && trimmed === oldPassword.trim()) {
    return 'Password baru harus berbeda dari password awal.';
  }
  return null;
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Checks whether a teacher/user can still edit or delete a daily record (journal, report, incident).
 * Admin can always modify/delete regardless of age.
 * Non-admin users can only modify/delete records created within 24 hours (or dated today if no timestamp exists).
 */
export function canModifyRecordWithin24Hours(
  record: { createdAt?: string; updatedAt?: string; date?: string; dateTime?: string },
  isAdmin: boolean,
  nowMs: number = Date.now(),
): { allowed: boolean; label: string } {
  if (isAdmin) {
    return { allowed: true, label: 'Akses Admin' };
  }
  const timestamp = record.createdAt || record.updatedAt;
  if (timestamp) {
    const parsedMs = Date.parse(timestamp);
    if (Number.isFinite(parsedMs)) {
      const elapsed = nowMs - parsedMs;
      if (elapsed <= TWENTY_FOUR_HOURS_MS && elapsed >= -TWENTY_FOUR_HOURS_MS) {
        return { allowed: true, label: 'Aktif (< 24 jam)' };
      }
      return { allowed: false, label: 'Terkunci (> 24 jam)' };
    }
  }
  const dateStr = (record.date || record.dateTime || '').trim();
  const datePart = dateStr.slice(0, 10);
  const todayPart = new Date(nowMs).toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    if (datePart === todayPart) {
      return { allowed: true, label: 'Hari aktif' };
    }
    if (dateStr.includes(' ') || dateStr.includes('T')) {
      const parsedDate = Date.parse(dateStr.replace(' ', 'T'));
      if (Number.isFinite(parsedDate) && nowMs - parsedDate <= TWENTY_FOUR_HOURS_MS && nowMs - parsedDate >= -TWENTY_FOUR_HOURS_MS) {
        return { allowed: true, label: 'Aktif (< 24 jam)' };
      }
    }
    return { allowed: false, label: 'Terkunci (> 24 jam)' };
  }
  return { allowed: true, label: 'Aktif (< 24 jam)' };
}

export function getTeacherProgramGroups(
  teacherName: string,
  programGroups: ProgramGroup[],
  program: 'Tahfiz' | 'Ummi',
  options?: { strict?: boolean; teacherId?: string },
): ProgramGroup[] {
  const matching = programGroups.filter((g) => g.program === program);
  const strict = Boolean(options?.strict);
  const teacherId = (options?.teacherId || '').trim();
  const needle = normalizeTeacherName(teacherName);

  if (!teacherId && !needle) {
    return strict ? [] : matching;
  }

  const byId = teacherId
    ? matching.filter((g) => (g.teacherId || '').trim() === teacherId)
    : [];
  if (byId.length > 0) return byId;

  const mine = needle
    ? matching.filter((g) => matchesTeacherName(g.teacherName, teacherName))
    : [];
  if (mine.length > 0) return mine;

  return strict ? [] : matching;
}

export function getTeacherDiniyahClasses(
  teacherName: string,
  classes: ClassRoom[],
  assignments: TeacherAssignment[],
  schedules: LessonScheduleItem[],
  day?: DayOfWeek,
  options?: { teacherId?: string; strict?: boolean; onlyScheduledDay?: boolean },
): string[] {
  const teacherId = (options?.teacherId || '').trim();
  const matchTeacher = (candidateName: string, candidateId?: string) => {
    if (teacherId && candidateId && candidateId.trim() === teacherId) return true;
    return matchesTeacherName(candidateName, teacherName);
  };

  const assignedClassSet = new Set<string>();
  const assignedSubjectSet = new Set<string>();
  assignments.forEach((asg) => {
    if (asg.active === false) return;
    if (!matchTeacher(asg.teacherName, asg.teacherId)) return;
    const isDiniyahAsg =
      asg.roleType === 'guru_diniyah' ||
      Boolean(asg.selectedRoles?.includes('guru_diniyah')) ||
      Boolean(asg.diniyahSubjects?.length);
    if (!isDiniyahAsg) return;
    (asg.assignedClasses || []).forEach((cls) => {
      if (cls.trim()) assignedClassSet.add(cls.trim().toLowerCase());
    });
    (asg.diniyahSubjects || []).forEach((subj) => {
      if (subj.trim()) assignedSubjectSet.add(subj.trim().toLowerCase());
    });
  });

  const onlyScheduledDay = Boolean(options?.onlyScheduledDay && day !== undefined);
  const result = new Set<string>();

  // Schedules matching the teacher (or unassigned schedules matching the teacher's assignment)
  schedules.forEach((sch) => {
    if (day !== undefined && sch.day !== day) return;
    if (isBreakScheduleItem(sch.subjectName)) return;
    if (!isDiniyahSubjectName(sch.subjectName)) return;
    if (!sch.className?.trim()) return;

    const directTeacherMatch = Boolean(sch.teacherName?.trim() && matchTeacher(sch.teacherName));
    const unassignedAssignedMatch =
      !sch.teacherName?.trim() &&
      assignedClassSet.has(sch.className.trim().toLowerCase()) &&
      (assignedSubjectSet.size === 0 || assignedSubjectSet.has(sch.subjectName.trim().toLowerCase()));

    if (directTeacherMatch || unassignedAssignedMatch) {
      result.add(sch.className.trim());
    }
  });

  // Only include unscheduled assignedClasses when NOT restricted strictly to the active day
  if (!onlyScheduledDay) {
    assignments.forEach((asg) => {
      if (asg.active === false) return;
      if (!matchTeacher(asg.teacherName, asg.teacherId)) return;
      const isDiniyahAsg =
        asg.roleType === 'guru_diniyah' ||
        Boolean(asg.selectedRoles?.includes('guru_diniyah')) ||
        Boolean(asg.diniyahSubjects?.length);
      if (isDiniyahAsg && asg.assignedClasses?.length) {
        asg.assignedClasses.forEach((cls) => {
          if (cls.trim()) result.add(cls.trim());
        });
      }
    });
  }

  if (result.size > 0) return Array.from(result);
  return options?.strict || onlyScheduledDay ? [] : classes.map((c) => c.name);
}

/**
 * Returns the Diniyah subjects assigned to a teacher from TeacherAssignments
 * (plus any Diniyah subject explicitly scheduled for that teacher in LessonSchedules).
 * When `strict: true` and nothing matches, returns `[]`.
 */
export function getTeacherDiniyahSubjects(
  teacherName: string,
  assignments: TeacherAssignment[],
  schedules: LessonScheduleItem[] = [],
  options?: { teacherId?: string; strict?: boolean; day?: DayOfWeek; className?: string },
): string[] {
  const teacherId = (options?.teacherId || '').trim();
  const matchTeacher = (candidateName: string, candidateId?: string) => {
    if (teacherId && candidateId && candidateId.trim() === teacherId) return true;
    return matchesTeacherName(candidateName, teacherName);
  };

  const assignedSet = new Map<string, string>();
  assignments.forEach((asg) => {
    if (asg.active === false) return;
    if (!matchTeacher(asg.teacherName, asg.teacherId)) return;
    const list = [
      ...(asg.diniyahSubjects || []),
      ...(asg.assignedSubjects || []).filter((s) => isDiniyahSubjectName(s)),
    ];
    list.forEach((subj) => {
      const trimmed = subj.trim();
      if (trimmed && !assignedSet.has(trimmed.toLowerCase())) {
        assignedSet.set(trimmed.toLowerCase(), trimmed);
      }
    });
  });

  const classLower = (options?.className || '').trim().toLowerCase();
  const scheduledSet = new Map<string, string>();
  schedules.forEach((sch) => {
    if (isBreakScheduleItem(sch.subjectName)) return;
    if (!isDiniyahSubjectName(sch.subjectName)) return;
    if (options?.day !== undefined && sch.day !== options.day) return;
    if (classLower && sch.className.trim().toLowerCase() !== classLower) return;
    if (!sch.teacherName?.trim() || !matchTeacher(sch.teacherName)) return;
    const trimmed = sch.subjectName.trim();
    if (trimmed && !scheduledSet.has(trimmed.toLowerCase())) {
      scheduledSet.set(trimmed.toLowerCase(), trimmed);
    }
  });

  const combined = new Map<string, string>();
  // If filtering for a specific day/class and teacher has scheduled subject(s) there, prioritize them
  if ((options?.day !== undefined || classLower) && scheduledSet.size > 0) {
    scheduledSet.forEach((label, key) => combined.set(key, label));
  }
  assignedSet.forEach((label, key) => {
    if (!combined.has(key)) combined.set(key, label);
  });
  if (assignedSet.size === 0) {
    scheduledSet.forEach((label, key) => {
      if (!combined.has(key)) combined.set(key, label);
    });
  }

  if (combined.size > 0) return Array.from(combined.values());
  return options?.strict ? [] : [...DINIYAH_SUBJECT_OPTIONS];
}

/**
 * Returns all class names a teacher is responsible for across ALL days
 * (used for scoping Data Master Siswa, Komunikasi Internal, and module views).
 */
export function getTeacherAssignedClassesAllDays(params: {
  role: UserRole;
  teacherName: string;
  teacherId?: string;
  classes: ClassRoom[];
  assignments: TeacherAssignment[];
  schedules: LessonScheduleItem[];
  programGroups?: ProgramGroup[];
  students?: Student[];
}): string[] {
  const {
    role,
    teacherName,
    teacherId,
    classes,
    assignments,
    schedules,
    programGroups = [],
    students = [],
  } = params;
  const tid = (teacherId || '').trim();
  const matchTeacher = (candidateName: string, candidateId?: string) => {
    if (tid && candidateId && candidateId.trim() === tid) return true;
    return matchesTeacherName(candidateName, teacherName);
  };

  if (role === 'guru_kelas') {
    const hr = getHomeroomClassForTeacher(teacherName, classes, assignments);
    return hr ? [hr.name] : [];
  }

  if (role === 'guru_diniyah') {
    return getTeacherDiniyahClasses(teacherName, classes, assignments, schedules, undefined, {
      teacherId,
      strict: true,
    });
  }

  if (role === 'guru_mapel') {
    const result = new Set<string>();
    const mapelSubjectSet = new Set<string>();
    assignments.forEach((asg) => {
      if (asg.active === false) return;
      if (!matchTeacher(asg.teacherName, asg.teacherId)) return;
      const isMapelAsg =
        asg.roleType === 'guru_mapel' ||
        Boolean(asg.selectedRoles?.includes('guru_mapel')) ||
        Boolean(asg.assignedSubjects?.length);
      if (!isMapelAsg) return;
      (asg.assignedSubjects || []).forEach((s) => {
        if (s.trim()) mapelSubjectSet.add(s.trim().toLowerCase());
      });
      (asg.assignedClasses || []).forEach((c) => {
        if (c.trim()) result.add(c.trim());
      });
    });

    schedules.forEach((sch) => {
      if (isBreakScheduleItem(sch.subjectName)) return;
      if (!sch.className?.trim()) return;
      const directMatch = Boolean(sch.teacherName?.trim() && matchTeacher(sch.teacherName));
      const unassignedSubjectMatch =
        !sch.teacherName?.trim() &&
        mapelSubjectSet.size > 0 &&
        mapelSubjectSet.has(sch.subjectName.trim().toLowerCase());
      if (directMatch || unassignedSubjectMatch) {
        result.add(sch.className.trim());
      }
    });

    return Array.from(result);
  }

  if (role === 'guru_tahfiz' || role === 'guru_ummi') {
    const prog = role === 'guru_tahfiz' ? 'Tahfiz' : 'Ummi';
    const groups = getTeacherProgramGroups(teacherName, programGroups, prog, {
      strict: true,
      teacherId,
    });
    const ids = new Set(groups.flatMap((g) => g.studentIds));
    const grpNames = new Set(groups.map((g) => g.name.trim().toLowerCase()).filter(Boolean));
    const clsSet = new Set<string>();
    students.forEach((s) => {
      const grpField = (prog === 'Tahfiz' ? s.tahfizGroup : s.ummiGroup) || '';
      if (ids.has(s.id) || (grpField && grpNames.has(grpField.trim().toLowerCase()))) {
        if (s.className) clsSet.add(s.className);
      }
    });
    return Array.from(clsSet);
  }

  return classes.map((c) => c.name);
}

export function formatDueDateTime(dueDate?: string): string {
  if (!dueDate) return '-';
  const trimmed = dueDate.trim();
  if (trimmed.includes('T')) {
    const [d, t] = trimmed.split('T');
    return `${d} pukul ${t.slice(0, 5)}`;
  }
  return trimmed;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) into formal Indonesian date format
 * (e.g. "23 Desember 2026"). Passes through non-ISO text unchanged.
 */
export function formatIndonesianLongDate(isoDate?: string): string {
  const trimmed = (isoDate || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return trimmed;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return trimmed;
  return `${day} ${INDONESIAN_MONTHS[monthIdx]} ${year}`;
}

/**
 * Resolves the real homeroom teacher name for a given class name from
 * Manajemen Kelas (`classes.homeroomTeacher`) or active Penugasan Guru (`teacherAssignments`).
 * Falls back to `Wali ${className}` only if no homeroom teacher is assigned.
 */
export function resolveHomeroomTeacherForClass(
  className: string,
  classes: ClassRoom[],
  teacherAssignments: TeacherAssignment[] = [],
): string {
  const target = (className || '').trim().toLowerCase();
  if (!target) return 'Wali Kelas';

  const matchedClass = classes.find((c) => c.name.trim().toLowerCase() === target);
  if (matchedClass?.homeroomTeacher?.trim()) {
    return matchedClass.homeroomTeacher.trim();
  }

  const matchedAssignment = teacherAssignments.find((ta) => {
    if (ta.active === false) return false;
    const isHomeroomRole =
      ta.roleType === 'guru_kelas' ||
      (Array.isArray(ta.selectedRoles) && ta.selectedRoles.includes('guru_umum'));
    if (!isHomeroomRole) return false;
    const taTarget = (ta.targetName || '').trim().toLowerCase();
    return (
      taTarget === target ||
      taTarget === `wali ${target}` ||
      taTarget === `wali kelas ${target.replace(/^kelas\s+/i, '')}` ||
      (Boolean(matchedClass?.name) && taTarget.includes(matchedClass!.name.trim().toLowerCase()))
    );
  });

  if (matchedAssignment?.teacherName?.trim()) {
    return matchedAssignment.teacherName.trim();
  }

  return `Wali ${className}`;
}

/**
 * Matches two teacher names robustly while avoiding false positives when two
 * teachers share only a common first name (e.g., "Ahmad Fauzi" vs "Ahmad Hidayat").
 */
export function matchesTeacherName(a: string, b: string): boolean {
  const normA = normalizeTeacherName(a);
  const normB = normalizeTeacherName(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  // Single-word query (e.g. "Salman", "Fatimah", "Bilal") matches full name containing that token
  if (tokensA.length === 1) return tokensB.includes(tokensA[0]);
  if (tokensB.length === 1) return tokensA.includes(tokensB[0]);

  // Multi-word comparison: shorter token set must ALL appear in longer token set
  const shorter = tokensA.length <= tokensB.length ? tokensA : tokensB;
  const longerSet = new Set(tokensA.length <= tokensB.length ? tokensB : tokensA);
  return shorter.every((tok) => longerSet.has(tok));
}

/**
 * Returns true if a schedule slot represents a break/recess ("Istirahat", "ISHOMA", etc.)
 * which must not be shown inside teacher workbenches.
 */
export function isBreakScheduleItem(subjectName: string): boolean {
  const lower = (subjectName || '').trim().toLowerCase();
  if (!lower) return false;
  return /\b(istirahat|ishoma|break|rehat|makan siang|sholat dhuhur|shalat dhuhur)\b/.test(lower);
}

const ALL_DINIYAH_KEYWORDS = [
  'fiqih',
  'fikih',
  'aqidah',
  'akidah',
  'hadits',
  'hadis',
  'tarikh',
  'bahasa arab',
  'diniyah',
];

export function isDiniyahSubjectName(subjectName: string): boolean {
  const lower = (subjectName || '').trim().toLowerCase();
  return ALL_DINIYAH_KEYWORDS.some((kw) => lower.includes(kw));
}

export function isTahfizSubjectName(subjectName: string): boolean {
  return (subjectName || '').trim().toLowerCase().includes('tahfiz');
}

export function isUmmiSubjectName(subjectName: string): boolean {
  return (subjectName || '').trim().toLowerCase().includes('ummi');
}

export function isPjokSubjectName(subjectName: string): boolean {
  const lower = (subjectName || '').trim().toLowerCase();
  if (!lower) return false;
  return /\b(pjok|penjas|penjaskes|olahraga|pendidikan jasmani)\b/.test(lower);
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const parts = (hhmm || '').trim().split(':');
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function resolveClassGradeLevel(
  classId: string,
  className: string,
  classes: ClassRoom[],
): string {
  const matched = classes.find(
    (c) =>
      (classId && c.id === classId) ||
      (className && c.name.trim().toLowerCase() === className.trim().toLowerCase()),
  );
  const rawLevel = (matched?.level || '').trim();
  if (rawLevel) {
    const numMatch = rawLevel.match(/\d+/);
    return numMatch ? numMatch[0] : rawLevel.toLowerCase();
  }
  const fromName = (className || '').match(/\d+/);
  return fromName ? fromName[0] : '';
}

export interface ScheduleConflictDetail {
  existing: LessonScheduleItem;
  reason: 'same_subject' | 'same_teacher' | 'both';
  isPjokSameLevel: boolean;
  candidateLevel: string;
  existingLevel: string;
}

export interface ScheduleConflictResult {
  severity: 'none' | 'warning' | 'error';
  message: string;
  conflicts: LessonScheduleItem[];
  details: ScheduleConflictDetail[];
}

/**
 * Validates a candidate lesson schedule entry against all existing entries on the same day.
 * - Tahfiz & Metode Ummi run concurrently across classes (multiple halaqah/teachers), so
 *   Tahfiz/Ummi vs Tahfiz/Ummi slots never conflict.
 * - For general, mapel, and diniyah subjects, different teachers teaching the same subject
 *   at the same time in different classes do NOT conflict.
 * - Blocks overlapping slots when the SAME teacher is scheduled in two different classes.
 * - Exception: PJOK with the same teacher running concurrently across classes on the SAME
 *   grade level (`level`) is ALLOWED with `severity: 'warning'` notification.
 * - PJOK with the same teacher across DIFFERENT grade levels is still BLOCKED (`severity: 'error'`).
 */
export function detectScheduleConflict(params: {
  candidate: {
    id?: string;
    day: DayOfWeek;
    startTime: string;
    endTime: string;
    classId: string;
    className: string;
    subjectName: string;
    teacherName: string;
  };
  existingSchedules: LessonScheduleItem[];
  classes: ClassRoom[];
}): ScheduleConflictResult {
  const { candidate, existingSchedules, classes } = params;
  const empty: ScheduleConflictResult = {
    severity: 'none',
    message: '',
    conflicts: [],
    details: [],
  };
  const subj = (candidate.subjectName || '').trim();
  if (!subj || isBreakScheduleItem(subj)) return empty;

  const candStart = parseTimeToMinutes(candidate.startTime);
  const candEnd = parseTimeToMinutes(candidate.endTime);
  if (candStart === null || candEnd === null) return empty;
  if (candEnd <= candStart) {
    return {
      severity: 'error',
      message: `Rentang waktu tidak valid (${candidate.startTime}–${candidate.endTime}). Jam selesai harus lebih besar dari jam mulai.`,
      conflicts: [],
      details: [],
    };
  }

  const candSubjLower = subj.toLowerCase();
  const candClassLower = (candidate.className || '').trim().toLowerCase();
  const candLevel = resolveClassGradeLevel(candidate.classId, candidate.className, classes);
  const candIsPjok = isPjokSubjectName(subj);
  const candIsTahfizOrUmmi = isTahfizSubjectName(subj) || isUmmiSubjectName(subj);
  const candTeacher = (candidate.teacherName || '').trim();

  const details: ScheduleConflictDetail[] = [];

  for (const existing of existingSchedules) {
    if (candidate.id && existing.id === candidate.id) continue;
    if (existing.day !== candidate.day) continue;
    if (isBreakScheduleItem(existing.subjectName)) continue;

    const exClassLower = (existing.className || '').trim().toLowerCase();
    const isSameClass =
      (candidate.classId && existing.classId && existing.classId === candidate.classId) ||
      (candClassLower && exClassLower === candClassLower);
    if (isSameClass) continue;

    const exStart = parseTimeToMinutes(existing.startTime);
    const exEnd = parseTimeToMinutes(existing.endTime);
    if (exStart === null || exEnd === null) continue;
    const overlaps = candStart < exEnd && exStart < candEnd;
    if (!overlaps) continue;

    const exIsTahfizOrUmmi =
      isTahfizSubjectName(existing.subjectName) || isUmmiSubjectName(existing.subjectName);
    if (candIsTahfizOrUmmi && exIsTahfizOrUmmi) continue;

    const exSubjLower = (existing.subjectName || '').trim().toLowerCase();
    const exIsPjok = isPjokSubjectName(existing.subjectName);
    const sameSubject =
      Boolean(candSubjLower && exSubjLower && candSubjLower === exSubjLower) ||
      (candIsPjok && exIsPjok);
    const exTeacher = (existing.teacherName || '').trim();
    const sameTeacher = Boolean(
      candTeacher && exTeacher && matchesTeacherName(candTeacher, exTeacher),
    );

    // Different teachers (or unassigned teacher) do NOT conflict across classes
    if (!sameTeacher) continue;

    const exLevel = resolveClassGradeLevel(existing.classId, existing.className, classes);
    const sameLevel = Boolean(candLevel && exLevel && candLevel === exLevel);
    const isPjokSameLevel = candIsPjok && exIsPjok && sameLevel;
    const reason: ScheduleConflictDetail['reason'] = sameSubject ? 'both' : 'same_teacher';

    details.push({
      existing,
      reason,
      isPjokSameLevel,
      candidateLevel: candLevel,
      existingLevel: exLevel,
    });
  }

  if (details.length === 0) return empty;

  const errors = details.filter((d) => !d.isPjokSameLevel);
  const warnings = details.filter((d) => d.isPjokSameLevel);

  if (errors.length > 0) {
    const summary = errors
      .map((d) => {
        const ex = d.existing;
        const reasonLabel =
          d.reason === 'both'
            ? `mapel "${ex.subjectName}" & guru "${ex.teacherName}"`
            : `guru "${ex.teacherName}"`;
        return `${ex.className} (${ex.startTime}–${ex.endTime}, ${reasonLabel})`;
      })
      .join('; ');
    const pjokDiffLevelNote = errors.some(
      (d) => isPjokSubjectName(d.existing.subjectName) && candIsPjok,
    )
      ? ' PJOK hanya diizinkan bersamaan pada jenjang kelas yang sama.'
      : '';
    return {
      severity: 'error',
      message: `Jadwal bentrok pada hari ${candidate.day} (${candidate.startTime}–${candidate.endTime}) dengan ${summary}. Silakan ubah jam, hari, atau guru pengampu.${pjokDiffLevelNote}`,
      conflicts: errors.map((d) => d.existing),
      details,
    };
  }

  const warnClasses = warnings
    .map((d) => `${d.existing.className} (${d.existing.startTime}–${d.existing.endTime})`)
    .join(', ');
  const lvlText = candLevel ? `jenjang Kelas ${candLevel}` : 'jenjang yang sama';
  return {
    severity: 'warning',
    message: `Peringatan: Jadwal PJOK berlangsung bersamaan pada ${lvlText} dengan ${warnClasses} (${candidate.day} ${candidate.startTime}–${candidate.endTime}). Diperbolehkan karena masih dalam jenjang yang sama.`,
    conflicts: warnings.map((d) => d.existing),
    details,
  };
}

/**
 * Resolves live assigned subjects for a teacher directly from TeacherAssignments
 * (fallback to account assignedSubjects if no active assignment lists subjects).
 */
export function resolveLiveTeacherSubjects(params: {
  teacherId?: string;
  teacherName: string;
  assignments: TeacherAssignment[];
  fallbackSubjects?: string[];
}): string[] {
  const { teacherId, teacherName, assignments, fallbackSubjects = [] } = params;
  const tid = (teacherId || '').trim();
  const subjects = new Set<string>();
  assignments.forEach((asg) => {
    if (asg.active === false) return;
    const isMatch =
      (tid && asg.teacherId && asg.teacherId.trim() === tid) ||
      matchesTeacherName(asg.teacherName, teacherName);
    if (!isMatch) return;
    (asg.assignedSubjects || []).forEach((s) => {
      if (s.trim()) subjects.add(s.trim());
    });
  });
  if (subjects.size > 0) return Array.from(subjects);
  return fallbackSubjects.filter((s) => s.trim());
}

/**
 * Automatically selects the best matching teacher for a Jadwal Pelajaran cell
 * using Penugasan Guru, Kelompok Halaqah (Tahfiz/Ummi), and Wali Kelas.
 */
export function resolveDefaultTeacherForScheduleSubject(params: {
  subjectName: string;
  className: string;
  assignments: TeacherAssignment[];
  programGroups?: ProgramGroup[];
  classes?: ClassRoom[];
}): string {
  const { subjectName, className, assignments, programGroups = [], classes = [] } = params;
  const subj = (subjectName || '').trim();
  if (!subj || isBreakScheduleItem(subj)) return '';
  const subjLower = subj.toLowerCase();
  const classLower = (className || '').trim().toLowerCase();

  // 1. Tahfiz / Ummi -> first assigned teacher in matching ProgramGroup
  if (isTahfizSubjectName(subj)) {
    const grp = programGroups.find((g) => g.program === 'Tahfiz' && g.teacherName?.trim());
    if (grp) return grp.teacherName;
    const asg = assignments.find(
      (a) =>
        a.active !== false &&
        (a.roleType === 'guru_tahfiz' || a.selectedRoles?.includes('guru_tahfiz')),
    );
    return asg?.teacherName || '';
  }
  if (isUmmiSubjectName(subj)) {
    const grp = programGroups.find((g) => g.program === 'Ummi' && g.teacherName?.trim());
    if (grp) return grp.teacherName;
    const asg = assignments.find(
      (a) =>
        a.active !== false &&
        (a.roleType === 'guru_ummi' || a.selectedRoles?.includes('guru_ummi')),
    );
    return asg?.teacherName || '';
  }

  // 2. Diniyah -> prefer teacher assigned both the subject and class
  if (isDiniyahSubjectName(subj)) {
    const exactBoth = assignments.find(
      (a) =>
        a.active !== false &&
        (a.diniyahSubjects || []).some((s) => s.trim().toLowerCase() === subjLower) &&
        (a.assignedClasses || []).some((c) => c.trim().toLowerCase() === classLower),
    );
    if (exactBoth) return exactBoth.teacherName;
    const bySubject = assignments.find(
      (a) =>
        a.active !== false &&
        (a.diniyahSubjects || []).some((s) => s.trim().toLowerCase() === subjLower),
    );
    if (bySubject) return bySubject.teacherName;
  }

  // 3. Guru Mapel assigned to that exact subject
  const mapelMatch = assignments.find(
    (a) =>
      a.active !== false &&
      (a.assignedSubjects || []).some((s) => s.trim().toLowerCase() === subjLower),
  );
  if (mapelMatch) return mapelMatch.teacherName;

  // 4. Fallback to homeroom teacher for that class
  const homeroom = classes.find((c) => c.name.trim().toLowerCase() === classLower);
  if (homeroom?.homeroomTeacher?.trim()) return homeroom.homeroomTeacher;

  return '';
}

/**
 * Strictly filters lesson schedules for the active teacher's workbench:
 * - ALWAYS excludes "Istirahat" / break slots.
 * - For `guru_kelas` (Wali Kelas): shows all non-break lessons of their homeroom class on the selected day.
 * - For `guru_mapel`: shows only lessons matching their teacherName or assignedSubjects.
 * - For `guru_diniyah`: shows only Diniyah lessons matching their teacherName / assigned classes.
 * - For `guru_tahfiz` / `guru_ummi`: shows only their Tahfiz / Ummi lessons (never unrelated classes).
 */
export function filterSchedulesForTeacherWorkspace(params: {
  schedules: LessonScheduleItem[];
  role: UserRole;
  teacherName: string;
  teacherId?: string;
  day: DayOfWeek | 'Semua';
  homeroomClassName?: string;
  assignedSubjects?: string[];
  diniyahClasses?: string[];
  programGroupClassNames?: string[];
}): LessonScheduleItem[] {
  const {
    schedules,
    role,
    teacherName,
    day,
    homeroomClassName,
    assignedSubjects = [],
    diniyahClasses = [],
    programGroupClassNames = [],
  } = params;

  const subjectSet = new Set(assignedSubjects.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const diniyahClassSet = new Set(diniyahClasses.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const halaqahClassSet = new Set(
    programGroupClassNames.map((c) => c.trim().toLowerCase()).filter(Boolean),
  );
  const homeLower = (homeroomClassName || '').trim().toLowerCase();

  return schedules
    .filter((item) => {
      if (isBreakScheduleItem(item.subjectName)) return false;
      if (day !== 'Semua' && item.day !== day) return false;
      const itemSubjLower = (item.subjectName || '').trim().toLowerCase();
      const itemClassLower = (item.className || '').trim().toLowerCase();
      const teacherMatch = Boolean(item.teacherName && matchesTeacherName(item.teacherName, teacherName));

      if (role === 'guru_kelas') {
        if (
          isDiniyahSubjectName(item.subjectName) ||
          isTahfizSubjectName(item.subjectName) ||
          isUmmiSubjectName(item.subjectName)
        ) {
          return false;
        }
        const hasAssignedTeacher = Boolean(item.teacherName?.trim());
        if (hasAssignedTeacher) {
          return teacherMatch && (!homeLower || itemClassLower === homeLower);
        }
        if (homeLower) {
          return itemClassLower === homeLower;
        }
        return subjectSet.size > 0 && subjectSet.has(itemSubjLower);
      }

      if (role === 'guru_mapel') {
        if (teacherMatch) return true;
        if (!item.teacherName?.trim() && subjectSet.size > 0 && subjectSet.has(itemSubjLower)) {
          return true;
        }
        return false;
      }

      if (role === 'guru_diniyah') {
        if (!isDiniyahSubjectName(item.subjectName)) return false;
        if (teacherMatch) return true;
        if (!item.teacherName?.trim() && diniyahClassSet.size > 0) {
          return diniyahClassSet.has(itemClassLower);
        }
        return false;
      }

      if (role === 'guru_tahfiz') {
        if (!isTahfizSubjectName(item.subjectName)) return false;
        if (teacherMatch) return true;
        if (!item.teacherName?.trim() && halaqahClassSet.size > 0) {
          return halaqahClassSet.has(itemClassLower);
        }
        return false;
      }

      if (role === 'guru_ummi') {
        if (!isUmmiSubjectName(item.subjectName)) return false;
        if (teacherMatch) return true;
        if (!item.teacherName?.trim() && halaqahClassSet.size > 0) {
          return halaqahClassSet.has(itemClassLower);
        }
        return false;
      }

      return true;
    })
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export interface AcademicMonthOption {
  year: number;
  monthIndex: number; // 0-11
  label: string;
  key: string; // YYYY-MM
}

/**
 * Generates the 12 months spanning an academic year (Juli startYear – Juni endYear).
 */
export function getAcademicYearMonths(academicYear: string): AcademicMonthOption[] {
  const match = (academicYear || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  const now = new Date();
  const startYear = match
    ? Number(match[1])
    : now.getMonth() >= 6
      ? now.getFullYear()
      : now.getFullYear() - 1;
  const endYear = match ? Number(match[2]) : startYear + 1;

  const result: AcademicMonthOption[] = [];
  for (let i = 0; i < 12; i += 1) {
    const monthIndex = (6 + i) % 12; // starts July (6)
    const year = monthIndex >= 6 ? startYear : endYear;
    const key = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    result.push({
      year,
      monthIndex,
      label: `${INDONESIAN_MONTHS[monthIndex]} ${year}`,
      key,
    });
  }
  return result;
}

export interface MonthCalendarCell {
  dateStr: string; // YYYY-MM-DD
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

/**
 * Builds Monday-first calendar grid cells (35 or 42 cells) for a given year & monthIndex (0-11).
 */
export function buildMonthCalendarCells(
  year: number,
  monthIndex: number,
  todayStr: string = new Date().toISOString().slice(0, 10),
): MonthCalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: MonthCalendarCell[] = [];
  for (let idx = 0; idx < totalCells; idx += 1) {
    const d = new Date(year, monthIndex, idx - startOffset + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayNum = String(d.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${dayNum}`;
    const dow = d.getDay();
    cells.push({
      dateStr,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: dateStr === todayStr,
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return cells;
}

export function getAllowedReportFieldsForRoles(
  activeRole: UserRole,
  assignedRoles: UserRole[] = [],
): string[] {
  const allRoles = Array.from(new Set([activeRole, ...assignedRoles]));
  const isPrivileged = allRoles.some((r) =>
    [
      'administrator',
      'kepala_sekolah',
      'koordinator_tahfiz',
      'koordinator_ummi',
      'koordinator_diniyah',
      'koordinator_akademik',
      'koordinator_kesiswaan',
    ].includes(r),
  );
  if (isPrivileged) {
    return ['Tahfiz', 'Metode Ummi', 'Diniyah', 'Umum / Wali Kelas', 'Mata Pelajaran', 'Kesiswaan'];
  }
  const fields: string[] = [];
  if (allRoles.includes('guru_tahfiz')) fields.push('Tahfiz');
  if (allRoles.includes('guru_ummi')) fields.push('Metode Ummi');
  if (allRoles.includes('guru_diniyah')) fields.push('Diniyah');
  if (allRoles.includes('guru_kelas')) fields.push('Umum / Wali Kelas');
  if (allRoles.includes('guru_mapel')) fields.push('Mata Pelajaran');
  if (fields.length === 0) return ['Umum / Wali Kelas'];
  return Array.from(new Set(fields));
}

export function canReviewMonthlyReports(role: UserRole, assignedRoles: UserRole[] = []): boolean {
  const reviewers: UserRole[] = [
    'administrator',
    'kepala_sekolah',
    'koordinator_tahfiz',
    'koordinator_ummi',
    'koordinator_diniyah',
    'koordinator_akademik',
    'koordinator_kesiswaan',
  ];
  return reviewers.includes(role) || assignedRoles.some((r) => reviewers.includes(r));
}
