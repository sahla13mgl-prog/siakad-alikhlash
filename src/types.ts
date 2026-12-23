export type UserRole =
  | 'administrator'
  | 'kepala_sekolah'
  | 'guru_tahfiz'
  | 'guru_ummi'
  | 'guru_diniyah'
  | 'guru_kelas'
  | 'guru_mapel'
  | 'guru_piket'
  | 'koordinator_tahfiz'
  | 'koordinator_ummi'
  | 'koordinator_diniyah'
  | 'koordinator_akademik'
  | 'koordinator_kesiswaan'
  | 'orang_tua';

export const ROLE_LABELS: Record<UserRole, string> = {
  administrator: 'Administrator',
  kepala_sekolah: 'Kepala Sekolah',
  guru_tahfiz: 'Guru Tahfiz',
  guru_ummi: 'Guru Metode Ummi',
  guru_diniyah: 'Guru Diniyah',
  guru_kelas: 'Wali Kelas',
  guru_mapel: 'Guru Mata Pelajaran',
  guru_piket: 'Guru Piket',
  koordinator_tahfiz: 'Koordinator Tahfiz',
  koordinator_ummi: 'Koordinator Ummi',
  koordinator_diniyah: 'Koordinator Diniyah',
  koordinator_akademik: 'Koordinator Akademik',
  koordinator_kesiswaan: 'Koordinator Kesiswaan',
  orang_tua: 'Orang Tua / Wali Murid',
};

export const ALL_ROLES: UserRole[] = Object.keys(ROLE_LABELS) as UserRole[];

export type UserCategory = 'siswa' | 'guru' | 'koordinator' | 'admin';

export const USER_CATEGORY_LABELS: Record<UserCategory, string> = {
  siswa: 'Siswa',
  guru: 'Guru',
  koordinator: 'Koordinator',
  admin: 'Admin',
};

export type TeacherAccessType =
  | 'guru_piket'
  | 'guru_umum'
  | 'guru_mapel'
  | 'guru_tahfiz'
  | 'guru_ummi'
  | 'guru_diniyah'
  | 'koordinator';

export const TEACHER_ACCESS_LABELS: Record<TeacherAccessType, string> = {
  guru_piket: 'Guru Piket',
  guru_umum: 'Guru Umum',
  guru_mapel: 'Guru Mapel',
  guru_tahfiz: 'Guru Tahfiz',
  guru_ummi: 'Guru Ummi',
  guru_diniyah: 'Guru Diniyah',
  koordinator: 'Koordinator',
};

export type CoordinatorRole = Extract<
  UserRole,
  | 'koordinator_tahfiz'
  | 'koordinator_ummi'
  | 'koordinator_diniyah'
  | 'koordinator_akademik'
  | 'koordinator_kesiswaan'
>;

export interface ManagedUser {
  id: string;
  username: string;
  password: string;
  displayName: string;
  email: string;
  category: UserCategory;
  teacherAccesses?: TeacherAccessType[];
  /** @deprecated legacy single-access field kept for backward compatibility */
  teacherAccess?: TeacherAccessType;
  coordinatorRoles?: CoordinatorRole[];
  /** @deprecated legacy single coordinator role kept for backward compatibility */
  coordinatorRole?: CoordinatorRole;
  assignedSubjects?: string[];
  linkedStudentIds?: string[];
  scheduleNote?: string;
  active: boolean;
  isPrincipal?: boolean;
  mustChangePassword?: boolean;
  firebaseAuthUid?: string;
  authEmail?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface SchoolMemberDoc {
  uid: string;
  managedUserId: string;
  schoolOwnerId: string;
  username: string;
  category: UserCategory;
  active: boolean;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  roles: UserRole[];
  activeRole: UserRole;
  userCategory?: UserCategory;
  teacherAccesses?: TeacherAccessType[];
  teacherAccess?: TeacherAccessType;
  assignedSubjects?: string[];
  linkedStudentIds?: string[];
  scheduleNote?: string;
  active?: boolean;
  mustChangePassword?: boolean;
  schoolOwnerId?: string;
  managedUserId?: string;
  authProvider?: 'google' | 'password' | 'local';
  demoMode?: boolean;
  updatedAt?: string;
}

export interface GradeWeights {
  task: number;
  daily: number;
  practice: number;
  exam: number;
}

export interface SchoolSettings {
  id?: string;
  schoolName: string;
  schoolSubtitle: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  schoolLogoUrl?: string;
  geospatialLink?: string;
  principalTeacherId?: string;
  principalName?: string;
  principalNip?: string;
  reportCity?: string;
  reportDate?: string;
  demoModeEnabled?: boolean;
  activeAcademicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  arrivalCutoff: string;
  dismissalTime: string;
  commHoursStart: string;
  commHoursEnd: string;
  gradeWeights: GradeWeights;
  classGradeWeights?: Record<string, GradeWeights>;
  reportTemplate?: ReportCardTemplate;
  backupSchedule?: BackupScheduleConfig;
  settingScope?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface BackupScheduleConfig {
  enabled: boolean;
  intervalHours: number;
  retentionCount: number;
  lastRunAt?: string;
}

export interface ReportCardTemplate {
  headerTitle: string;
  subtitle: string;
  city: string;
  reportDate?: string;
  headmasterName: string;
  headmasterNip: string;
  showKnowledgeSkill: boolean;
  showTahfiz: boolean;
  showUmmi: boolean;
  showDiniyah: boolean;
  showCharacter: boolean;
  showAttendance: boolean;
  footerNote: string;
}

export interface Student {
  id: string;
  nis: string;
  nisn: string;
  name: string;
  gender: 'L' | 'P';
  birthPlaceDate: string;
  address: string;
  classId: string;
  className: string;
  tahfizGroup?: string;
  ummiGroup?: string;
  entryYear: string;
  entryDate?: string;
  previousSchool?: string;
  status: 'Aktif' | 'Nonaktif' | 'Lulus' | 'Pindah';
  fatherName: string;
  motherName: string;
  parentPhone: string;
  parentEmail: string;
  guardianName?: string;
  notes?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface Teacher {
  id: string;
  nip: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  position: string;
  teachingFields: string;
  active: boolean;
  ownerId: string;
  updatedAt?: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  level: string;
  homeroomTeacher: string;
  academicYear: string;
  capacity: number;
  room: string;
  ownerId: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  category: 'Umum' | 'Diniyah' | 'Muatan Lokal' | 'Tahfiz';
  kkm: number;
  ownerId: string;
}

export interface AcademicYear {
  id: string;
  name: string;
  semester: 'Ganjil' | 'Genap';
  startDate: string;
  endDate: string;
  isActive: boolean;
  ownerId: string;
}

export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';

export interface LessonScheduleItem {
  id: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
  classId: string;
  className: string;
  subjectName: string;
  teacherName: string;
  room: string;
  academicYear: string;
  ownerId: string;
  updatedAt?: string;
}

export interface TeacherAssignment {
  id: string;
  teacherId?: string;
  teacherName: string;
  roleType: UserRole;
  targetName: string;
  selectedRoles?: TeacherAccessType[];
  homeroomClassId?: string;
  homeroomClassName?: string;
  assignedSubjects?: string[];
  diniyahSubjects?: string[];
  assignedClasses?: string[];
  coordinatorRoles?: CoordinatorRole[];
  academicYear: string;
  period: string;
  active: boolean;
  ownerId: string;
  updatedAt?: string;
}

export interface ProgramGroup {
  id: string;
  program: 'Tahfiz' | 'Ummi';
  name: string;
  session?: 'Sesi 1' | 'Sesi 2' | 'Sesi 3';
  teacherId?: string;
  teacherName: string;
  studentIds: string[];
  academicYear: string;
  note?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface DutyScheduleItem {
  id: string;
  teacherId?: string;
  teacherName: string;
  days: DayOfWeek[];
  note?: string;
  active: boolean;
  ownerId: string;
  updatedAt?: string;
}

export type AttendanceStatus =
  | 'Hadir'
  | 'Terlambat'
  | 'Izin'
  | 'Sakit'
  | 'Tanpa Keterangan';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  className: string;
  date: string;
  checkInTime: string;
  checkOutTime: string;
  status: AttendanceStatus;
  recordedBy: string;
  note: string;
  ownerId: string;
  updatedAt?: string;
}

export type SessionAttendanceProgram = 'Tahfiz' | 'Ummi' | 'Diniyah' | 'Mapel';

export interface ProgramSessionAttendance {
  id: string;
  program: SessionAttendanceProgram;
  date: string;
  subjectOrGroup: string;
  className: string;
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  note: string;
  teacherName: string;
  ownerId: string;
  updatedAt?: string;
}

export type TahfizActivityType =
  | 'Ziyadah'
  | 'Murajaah'
  | "Tasmi'"
  | 'Pengulangan'
  | 'Evaluasi';

export type TahfizStatus =
  | 'Lulus dan Melanjutkan'
  | 'Mengulang'
  | 'Sangat Baik'
  | 'Baik'
  | 'Cukup'
  | 'Perlu Bimbingan'
  | 'Harus Diulang';

export interface TahfizRecord {
  id: string;
  studentId: string;
  studentName: string;
  groupName: string;
  date: string;
  surah: string;
  surahEnd?: string;
  ayatStart: number;
  ayatEnd: number;
  activityType: TahfizActivityType;
  fluency: number;
  accuracy: number;
  tajwid: number;
  makhraj: number;
  independence: number;
  score?: number;
  letterGrade?: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C' | 'D';
  status: TahfizStatus;
  note: string;
  teacherName: string;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export type UmmiStatus =
  | 'Lancar'
  | 'Cukup Lancar'
  | 'Belum Lancar'
  | 'Perlu Pengulangan'
  | 'Siap Naik Jilid'
  | 'Lulus';

export interface UmmiRecord {
  id: string;
  studentId: string;
  studentName: string;
  groupName: string;
  date: string;
  volume: string;
  page: number;
  material: string;
  fluency: number;
  makhraj: number;
  tajwid: number;
  score: number;
  letterGrade?: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C' | 'D';
  status: UmmiStatus;
  note: string;
  teacherName: string;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DiniyahRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  subject: string;
  date: string;
  material: string;
  competency: string;
  score: number;
  attendance: AttendanceStatus;
  note: string;
  teacherName: string;
  ownerId: string;
}

export interface GradeRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  subject: string;
  taskScore: number;
  dailyScore: number;
  practiceScore: number;
  examScore: number;
  finalScore: number;
  predicate: 'A' | 'B' | 'C' | 'D';
  description: string;
  teacherName: string;
  ownerId: string;
}

export interface LearningJournal {
  id: string;
  date: string;
  className: string;
  subject: string;
  material: string;
  objective: string;
  activity: string;
  method: string;
  result: string;
  obstacle: string;
  followUp: string;
  teacherName: string;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DailyReport {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  date: string;
  subject?: string;
  isGeneral?: boolean;
  behavior: string;
  discipline: string;
  independence: string;
  cooperation: string;
  note: string;
  teacherName: string;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export type IncidentCategory =
  | 'Prestasi'
  | 'Perilaku Positif'
  | 'Pelanggaran Kedisiplinan'
  | 'Konflik Antarsiswa'
  | 'Permasalahan Pembelajaran'
  | 'Kesehatan / Keselamatan'
  | 'Lainnya';

export interface IncidentRecord {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  dateTime: string;
  category: IncidentCategory;
  chronology: string;
  actionTaken: string;
  followUp: string;
  reporterName: string;
  status: 'Terbuka' | 'Ditindaklanjuti' | 'Selesai';
  isSensitive: boolean;
  sharedWithParent: boolean;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AssignmentRecord {
  id: string;
  title: string;
  subject: string;
  className: string;
  description: string;
  dueDate: string;
  status: 'Aktif' | 'Selesai' | 'Draft';
  teacherName: string;
  ownerId: string;
  createdAt?: string;
  updatedAt?: string;
}

export type MonthlyReportStatus =
  | 'Draft'
  | 'Dikirim'
  | 'Dalam Pemeriksaan'
  | 'Perlu Revisi'
  | 'Disetujui'
  | 'Diarsipkan';

export interface MonthlyReport {
  id: string;
  teacherName: string;
  field: string;
  targetGroup: string;
  month: string;
  year: string;
  activities: string;
  achievements: string;
  studentProgress: string;
  needsAttention: string;
  obstacles: string;
  solutions: string;
  followUp: string;
  status: MonthlyReportStatus;
  reviewerNote?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface SchoolMessage {
  id: string;
  threadId: string;
  studentName: string;
  category:
    | 'Informasi Sekolah'
    | 'Akademik'
    | 'Tahfiz'
    | 'Metode Ummi'
    | 'Diniyah'
    | 'Kehadiran'
    | 'Perilaku'
    | 'Konsultasi'
    | 'Lainnya';
  isSchoolWide?: boolean;
  targetClass?: string;
  targetGroup?: string;
  targetProgram?: 'Tahfiz' | 'Ummi' | 'Diniyah' | 'Kelas' | 'Mapel';
  senderName: string;
  senderRole: string;
  body: string;
  read: boolean;
  createdAt: string;
  ownerId: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  targetRole: string;
  read: boolean;
  createdAt: string;
  ownerId: string;
}

export interface LearningDocument {
  id: string;
  title: string;
  docType: string;
  field: string;
  academicYear: string;
  semester: string;
  teacherName: string;
  driveFileId?: string;
  driveLink?: string;
  mimeType: string;
  createdAt: string;
  ownerId: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  category: 'Akademik' | 'Ujian' | 'Tahfiz' | 'Diniyah' | 'Rapat Guru' | 'Libur' | 'Kegiatan';
  date: string;
  time: string;
  location: string;
  description: string;
  ownerId: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  module: string;
  detail: string;
  actorName: string;
  actorEmail: string;
  timestamp: string;
  ownerId: string;
}

export type EnrollmentStatus = 'Aktif' | 'Naik Kelas' | 'Tinggal Kelas' | 'Pindah' | 'Lulus';

export interface EnrollmentHistoryRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  classId: string;
  className: string;
  homeroomTeacher: string;
  status: EnrollmentStatus;
  entryDate: string;
  previousAcademicYear?: string;
  previousClassName?: string;
  batchId?: string;
  notes?: string;
  ownerId: string;
  updatedAt?: string;
}

export interface PromotionStudentSnapshot {
  studentId: string;
  studentName: string;
  previousClassId: string;
  previousClassName: string;
  previousStatus: Student['status'];
  createdEnrollmentId: string;
  previousActiveEnrollmentIds: string[];
}

export interface PromotionBatchRecord {
  id: string;
  createdAt: string;
  actorName: string;
  sourceYear: string;
  targetYear: string;
  targetSemester: 'Ganjil' | 'Genap';
  sourceClassId: string;
  sourceClassName: string;
  targetClassId: string;
  targetClassName: string;
  actionType: Exclude<EnrollmentStatus, 'Aktif'>;
  studentSnapshots: PromotionStudentSnapshot[];
  notes?: string;
  reverted: boolean;
  revertedAt?: string;
  revertedBy?: string;
  ownerId: string;
}

export type ReportApprovalStatus =
  | 'Draft'
  | 'Diperiksa Wali Kelas'
  | 'Diverifikasi Koordinator'
  | 'Disetujui Kepala Sekolah'
  | 'Diarsipkan';

export interface ReportCardApprovalRecord {
  id: string;
  studentId: string;
  studentName: string;
  nis: string;
  className: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  periodType: 'Semester' | 'Tahunan';
  status: ReportApprovalStatus;
  homeroomNote: string;
  coordinatorNote: string;
  headmasterNote: string;
  approvedByHomeroomAt?: string;
  approvedByCoordinatorAt?: string;
  approvedByHeadmasterAt?: string;
  archivedAt?: string;
  snapshotSummary?: {
    avgGrade: number;
    avgTahfiz: number;
    avgUmmi: number;
    avgDiniyah: number;
    attHadir: number;
    attLate: number;
    attIzin: number;
    attSakit: number;
    attAlpa: number;
  };
  ownerId: string;
  updatedAt?: string;
}

export interface TeacherEvaluationRecord {
  id: string;
  teacherId: string;
  teacherName: string;
  field: string;
  month: string;
  year: string;
  scoreCompletion: number;
  headmasterNote: string;
  followUp: string;
  status: 'Baik' | 'Dalam Pemantauan' | 'Perlu Tindak Lanjut';
  evaluatorName: string;
  createdAt: string;
  ownerId: string;
}

export interface DatabaseBackupRecord {
  id: string;
  label: string;
  type: 'Manual' | 'Terjadwal' | 'Pra-Pemulihan';
  status: 'Berhasil' | 'Gagal';
  createdAt: string;
  createdBy: string;
  totalRecords: number;
  sizeBytes: number;
  checksum: string;
  includesDocumentsMeta: boolean;
  driveBackupSummary?: string;
  driveFileId?: string;
  driveLink?: string;
  payloadJson: string;
  errorMessage?: string;
  lastRestoreTestAt?: string;
  lastRestoreTestOk?: boolean;
  ownerId: string;
}

export interface AcademicArchiveRecord {
  id: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  label: string;
  archivedAt: string;
  archivedBy: string;
  studentCount: number;
  gradeCount: number;
  tahfizCount: number;
  ummiCount: number;
  diniyahCount: number;
  documentCount: number;
  reportCount: number;
  monthlyReportCount: number;
  summaryJson: string;
  ownerId: string;
}

export type ModuleKey =
  | 'dashboard'
  | 'students'
  | 'buku_induk'
  | 'promotions'
  | 'teachers'
  | 'classes'
  | 'attendance'
  | 'tahfiz'
  | 'ummi'
  | 'diniyah'
  | 'academics'
  | 'parent_portal'
  | 'monthly_reports'
  | 'documents'
  | 'communication'
  | 'calendar'
  | 'contacts'
  | 'reports'
  | 'teacher_monitoring'
  | 'student_affairs'
  | 'notifications'
  | 'school_identity'
  | 'settings'
  | 'backups'
  | 'audit_logs';
