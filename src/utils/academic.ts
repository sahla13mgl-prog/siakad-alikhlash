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
  const needle = normalizeTeacherName(teacherName);
  if (!needle) return [];
  const firstToken = needle.split(' ')[0];
  const daySet = new Set<DayOfWeek>();
  dutySchedules.forEach((d) => {
    if (!d.active) return;
    const tNorm = normalizeTeacherName(d.teacherName);
    if (!tNorm) return;
    if (tNorm === needle || tNorm.includes(needle) || needle.includes(tNorm) || (firstToken.length >= 3 && tNorm.includes(firstToken))) {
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
  const needle = normalizeTeacherName(teacherName);
  if (!needle) return null;
  const firstToken = needle.split(' ')[0];
  const byAssignment = assignments.find((a) => {
    if (!a.active) return false;
    const isHomeroomRole =
      a.roleType === 'guru_kelas' || Boolean(a.selectedRoles?.includes('guru_umum'));
    if (!isHomeroomRole) return false;
    const aNorm = normalizeTeacherName(a.teacherName);
    return Boolean(aNorm && (aNorm === needle || aNorm.includes(firstToken) || needle.includes(aNorm.split(' ')[0])));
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
  const byHomeroom = classes.find((c) => {
    const ht = normalizeTeacherName(c.homeroomTeacher);
    return ht && (ht.includes(needle) || needle.includes(ht));
  });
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
): ProgramGroup[] {
  const matching = programGroups.filter((g) => g.program === program);
  const needle = normalizeTeacherName(teacherName);
  if (!needle) return matching;
  const firstToken = needle.split(' ')[0];
  const mine = matching.filter((g) => {
    const gNorm = normalizeTeacherName(g.teacherName);
    return Boolean(
      gNorm && (gNorm === needle || gNorm.includes(firstToken) || needle.includes(gNorm.split(' ')[0])),
    );
  });
  return mine.length > 0 ? mine : matching;
}

export function getTeacherDiniyahClasses(
  teacherName: string,
  classes: ClassRoom[],
  assignments: TeacherAssignment[],
  schedules: LessonScheduleItem[],
  day: DayOfWeek = getIndonesianDayName(),
): string[] {
  const needle = normalizeTeacherName(teacherName);
  const firstToken = needle.split(' ')[0] || '';
  const matchTeacher = (candidate: string) => {
    if (!needle) return false;
    const cNorm = normalizeTeacherName(candidate);
    return Boolean(cNorm && (cNorm === needle || cNorm.includes(firstToken) || needle.includes(cNorm.split(' ')[0])));
  };

  const result = new Set<string>();
  // Active day schedules first
  schedules.forEach((sch) => {
    if (sch.day === day && (!needle || matchTeacher(sch.teacherName)) && sch.className) {
      result.add(sch.className);
    }
  });
  // Assigned classes for Diniyah teacher
  assignments.forEach((asg) => {
    if (!asg.active) return;
    if (matchTeacher(asg.teacherName) && asg.assignedClasses?.length) {
      asg.assignedClasses.forEach((cls) => result.add(cls));
    }
  });
  if (result.size > 0) return Array.from(result);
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

export function matchesTeacherName(a: string, b: string): boolean {
  const normA = normalizeTeacherName(a);
  const normB = normalizeTeacherName(b);
  if (!normA || !normB) return false;
  return (
    normA === normB ||
    normA.includes(normB.split(' ')[0]) ||
    normB.includes(normA.split(' ')[0])
  );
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

/**
 * Strictly filters lesson schedules for the active teacher's workbench:
 * - ALWAYS excludes "Istirahat" / break slots.
 * - For `guru_kelas` (Wali Kelas): shows all non-break lessons of their homeroom class on the selected day.
 * - For `guru_mapel`: shows only lessons matching their teacherName or assignedSubjects.
 * - For `guru_diniyah`: shows only Diniyah lessons matching their teacherName / assigned classes.
 * - For `guru_tahfiz` / `guru_ummi`: shows only their Tahfiz / Ummi lessons.
 */
export function filterSchedulesForTeacherWorkspace(params: {
  schedules: LessonScheduleItem[];
  role: UserRole;
  teacherName: string;
  day: DayOfWeek | 'Semua';
  homeroomClassName?: string;
  assignedSubjects?: string[];
  diniyahClasses?: string[];
}): LessonScheduleItem[] {
  const {
    schedules,
    role,
    teacherName,
    day,
    homeroomClassName,
    assignedSubjects = [],
    diniyahClasses = [],
  } = params;

  const subjectSet = new Set(assignedSubjects.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const diniyahClassSet = new Set(diniyahClasses.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const homeLower = (homeroomClassName || '').trim().toLowerCase();

  return schedules
    .filter((item) => {
      if (isBreakScheduleItem(item.subjectName)) return false;
      if (day !== 'Semua' && item.day !== day) return false;
      const itemSubjLower = (item.subjectName || '').trim().toLowerCase();
      const itemClassLower = (item.className || '').trim().toLowerCase();

      if (role === 'guru_kelas') {
        if (homeLower) return itemClassLower === homeLower;
        return matchesTeacherName(item.teacherName, teacherName);
      }

      if (role === 'guru_mapel') {
        if (item.teacherName && matchesTeacherName(item.teacherName, teacherName)) return true;
        if (subjectSet.size > 0 && subjectSet.has(itemSubjLower)) return true;
        return false;
      }

      if (role === 'guru_diniyah') {
        const isDiniyah = isDiniyahSubjectName(item.subjectName);
        if (!isDiniyah) return false;
        if (item.teacherName && matchesTeacherName(item.teacherName, teacherName)) return true;
        if (diniyahClassSet.size > 0) return diniyahClassSet.has(itemClassLower);
        return false;
      }

      if (role === 'guru_tahfiz') {
        return itemSubjLower.includes('tahfiz') || matchesTeacherName(item.teacherName, teacherName);
      }

      if (role === 'guru_ummi') {
        return itemSubjLower.includes('ummi') || matchesTeacherName(item.teacherName, teacherName);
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
