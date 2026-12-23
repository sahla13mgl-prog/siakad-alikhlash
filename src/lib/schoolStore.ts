import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AcademicArchiveRecord,
  AcademicYear,
  AssignmentRecord,
  AttendanceRecord,
  AuditLogItem,
  CalendarEventItem,
  ClassRoom,
  DailyReport,
  DatabaseBackupRecord,
  DiniyahRecord,
  DutyScheduleItem,
  EnrollmentHistoryRecord,
  GradeRecord,
  IncidentRecord,
  LearningDocument,
  LearningJournal,
  LessonScheduleItem,
  ManagedUser,
  MonthlyReport,
  NotificationItem,
  ProgramGroup,
  ProgramSessionAttendance,
  PromotionBatchRecord,
  ReportCardApprovalRecord,
  SchoolMemberDoc,
  SchoolMessage,
  SchoolSettings,
  Student,
  Subject,
  TahfizRecord,
  Teacher,
  TeacherAssignment,
  TeacherEvaluationRecord,
  UmmiRecord,
  UserProfile,
} from '../types';
import { ALL_ROLES } from '../types';
import { DEFAULT_GRADE_WEIGHTS } from '../utils/academic';
import { DEFAULT_REPORT_TEMPLATE } from '../utils/advancedSchool';
import { stripUndefinedDeep } from '../utils/schoolUtils';

export const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '',
  );

export async function loadOrCreateUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoURL?: string,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile: UserProfile = {
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Pengguna',
      photoURL: photoURL || '',
      roles: ALL_ROLES,
      activeRole: 'administrator',
      linkedStudentIds: [],
      active: true,
      demoMode: false,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', uid), stripUndefinedDeep(profile));
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserActiveRole(uid: string, activeRole: UserProfile['activeRole']) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeRole,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadSchoolMember(uid: string): Promise<SchoolMemberDoc | null> {
  const safeId = safeDocId(uid);
  const path = `schoolMembers/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'schoolMembers', safeId));
    return snap.exists() ? (snap.data() as SchoolMemberDoc) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSchoolMember(member: SchoolMemberDoc): Promise<void> {
  const safeId = safeDocId(member.uid);
  const path = `schoolMembers/${safeId}`;
  try {
    await setDoc(doc(db, 'schoolMembers', safeId), stripUndefinedDeep(member));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadManagedUserById(docId: string): Promise<ManagedUser | null> {
  const safeId = safeDocId(docId);
  const path = `managedUsers/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'managedUsers', safeId));
    return snap.exists() ? ({ ...(snap.data() as ManagedUser), id: snap.id }) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listOwnedCollection<T>(collectionName: string, ownerId: string, maxRows = 150): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('ownerId', '==', ownerId),
      limit(maxRows),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function saveOwnedDoc<T extends Record<string, unknown>>(
  collectionName: string,
  id: string,
  payload: T,
  ownerId: string,
): Promise<void> {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `${collectionName}/${safeId}`;
  try {
    await setDoc(
      doc(db, collectionName, safeId),
      stripUndefinedDeep({
        ...payload,
        ownerId,
        updatedAt: new Date().toISOString(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnedDoc(
  collectionName: string,
  id: string,
  updates: Record<string, unknown>,
): Promise<void> {
  const safeId = safeDocId(id);
  const path = `${collectionName}/${safeId}`;
  try {
    await updateDoc(
      doc(db, collectionName, safeId),
      stripUndefinedDeep({
        ...updates,
        updatedAt: new Date().toISOString(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOwnedDoc(collectionName: string, id: string): Promise<void> {
  const safeId = safeDocId(id);
  const path = `${collectionName}/${safeId}`;
  try {
    await deleteDoc(doc(db, collectionName, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendAuditLog(
  ownerId: string,
  actorName: string,
  actorEmail: string,
  action: string,
  module: string,
  detail: string,
) {
  const id = makeId('log');
  const log: AuditLogItem = {
    id,
    action,
    module,
    detail: detail.slice(0, 400),
    actorName,
    actorEmail,
    timestamp: new Date().toISOString(),
    ownerId,
  };
  try {
    await setDoc(
      doc(db, 'auditLogs', safeDocId(id)),
      stripUndefinedDeep({
        ...log,
        ownerId,
        updatedAt: new Date().toISOString(),
      }),
    );
  } catch (error) {
    // Audit logging is best-effort and must never abort primary user saves (e.g. password change).
    console.warn(`Audit log skipped (${module}/${action}):`, error);
  }
}

export interface SchoolSnapshot {
  settings: SchoolSettings;
  students: Student[];
  teachers: Teacher[];
  classes: ClassRoom[];
  subjects: Subject[];
  academicYears: AcademicYear[];
  teacherAssignments: TeacherAssignment[];
  attendanceRecords: AttendanceRecord[];
  tahfizRecords: TahfizRecord[];
  ummiRecords: UmmiRecord[];
  diniyahRecords: DiniyahRecord[];
  grades: GradeRecord[];
  journals: LearningJournal[];
  dailyReports: DailyReport[];
  incidents: IncidentRecord[];
  assignments: AssignmentRecord[];
  monthlyReports: MonthlyReport[];
  messages: SchoolMessage[];
  notifications: NotificationItem[];
  documents: LearningDocument[];
  calendarEvents: CalendarEventItem[];
  auditLogs: AuditLogItem[];
  managedUsers: ManagedUser[];
  enrollmentHistory: EnrollmentHistoryRecord[];
  promotionBatches: PromotionBatchRecord[];
  reportApprovals: ReportCardApprovalRecord[];
  teacherEvaluations: TeacherEvaluationRecord[];
  backups: DatabaseBackupRecord[];
  academicArchives: AcademicArchiveRecord[];
  lessonSchedules: LessonScheduleItem[];
  lessonAttendance: ProgramSessionAttendance[];
  programGroups: ProgramGroup[];
  dutySchedules: DutyScheduleItem[];
}

export function defaultSchoolSettings(ownerId: string): SchoolSettings {
  return {
    id: `settings_${ownerId.slice(0, 12)}`,
    schoolName: "SD Islam Tahfizhul Qur'an Al Ikhlash",
    schoolSubtitle: 'Integrated Academic & School Management System',
    schoolAddress: 'Jl. Pendidikan Islam No. 12, Jakarta',
    schoolPhone: '(021) 555-0192',
    schoolEmail: 'admin@sditalikhlash.sch.id',
    activeAcademicYear: '2026/2027',
    activeSemester: 'Ganjil',
    arrivalCutoff: '07:00',
    dismissalTime: '14:30',
    commHoursStart: '07:00',
    commHoursEnd: '16:00',
    gradeWeights: { ...DEFAULT_GRADE_WEIGHTS },
    reportTemplate: { ...DEFAULT_REPORT_TEMPLATE },
    backupSchedule: {
      enabled: true,
      intervalHours: 24,
      retentionCount: 10,
    },
    settingScope: 'school',
    ownerId,
  };
}

export const SYNCED_ARRAY_COLLECTIONS = [
  'students',
  'teachers',
  'classes',
  'subjects',
  'academicYears',
  'teacherAssignments',
  'attendanceRecords',
  'tahfizRecords',
  'ummiRecords',
  'diniyahRecords',
  'grades',
  'journals',
  'dailyReports',
  'incidents',
  'assignments',
  'monthlyReports',
  'messages',
  'notifications',
  'documents',
  'calendarEvents',
  'auditLogs',
  'managedUsers',
  'enrollmentHistory',
  'promotionBatches',
  'reportApprovals',
  'teacherEvaluations',
  'backups',
  'academicArchives',
  'lessonSchedules',
  'lessonAttendance',
  'programGroups',
  'dutySchedules',
] as const;

type SyncedArrayCollectionKey = (typeof SYNCED_ARRAY_COLLECTIONS)[number];

function safeDocId(rawId: string): string {
  return String(rawId || 'doc').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || 'doc';
}

export async function loadAllSchoolData(
  ownerId: string,
  opts?: { isAdminOrOwner?: boolean; selfManagedUserId?: string },
): Promise<SchoolSnapshot> {
  const isAdminOrOwner = opts?.isAdminOrOwner !== false;
  const [
    settingsList,
    students,
    teachers,
    classes,
    subjects,
    academicYears,
    teacherAssignments,
    attendanceRecords,
    tahfizRecords,
    ummiRecords,
    diniyahRecords,
    grades,
    journals,
    dailyReports,
    incidents,
    assignments,
    monthlyReports,
    messages,
    notifications,
    documents,
    calendarEvents,
    auditLogs,
    managedUsers,
    enrollmentHistory,
    promotionBatches,
    reportApprovals,
    teacherEvaluations,
    backups,
    academicArchives,
    lessonSchedules,
    lessonAttendance,
    programGroups,
    dutySchedules,
  ] = await Promise.all([
    listOwnedCollection<SchoolSettings>('settings', ownerId, 5),
    listOwnedCollection<Student>('students', ownerId, 500),
    listOwnedCollection<Teacher>('teachers', ownerId, 200),
    listOwnedCollection<ClassRoom>('classes', ownerId, 100),
    listOwnedCollection<Subject>('subjects', ownerId, 150),
    listOwnedCollection<AcademicYear>('academicYears', ownerId, 50),
    listOwnedCollection<TeacherAssignment>('teacherAssignments', ownerId, 250),
    listOwnedCollection<AttendanceRecord>('attendanceRecords', ownerId, 500),
    listOwnedCollection<TahfizRecord>('tahfizRecords', ownerId, 500),
    listOwnedCollection<UmmiRecord>('ummiRecords', ownerId, 500),
    listOwnedCollection<DiniyahRecord>('diniyahRecords', ownerId, 500),
    listOwnedCollection<GradeRecord>('grades', ownerId, 500),
    listOwnedCollection<LearningJournal>('journals', ownerId, 300),
    listOwnedCollection<DailyReport>('dailyReports', ownerId, 300),
    listOwnedCollection<IncidentRecord>('incidents', ownerId, 300),
    listOwnedCollection<AssignmentRecord>('assignments', ownerId, 300),
    listOwnedCollection<MonthlyReport>('monthlyReports', ownerId, 300),
    listOwnedCollection<SchoolMessage>('messages', ownerId, 300),
    listOwnedCollection<NotificationItem>('notifications', ownerId, 200),
    listOwnedCollection<LearningDocument>('documents', ownerId, 250),
    listOwnedCollection<CalendarEventItem>('calendarEvents', ownerId, 250),
    listOwnedCollection<AuditLogItem>('auditLogs', ownerId, 150),
    isAdminOrOwner
      ? listOwnedCollection<ManagedUser>('managedUsers', ownerId, 500)
      : opts?.selfManagedUserId
        ? loadManagedUserById(opts.selfManagedUserId).then((u) => (u ? [u] : []))
        : Promise.resolve([] as ManagedUser[]),
    listOwnedCollection<EnrollmentHistoryRecord>('enrollmentHistory', ownerId, 400),
    listOwnedCollection<PromotionBatchRecord>('promotionBatches', ownerId, 100),
    listOwnedCollection<ReportCardApprovalRecord>('reportApprovals', ownerId, 300),
    listOwnedCollection<TeacherEvaluationRecord>('teacherEvaluations', ownerId, 200),
    isAdminOrOwner
      ? listOwnedCollection<DatabaseBackupRecord>('backups', ownerId, 25)
      : Promise.resolve([] as DatabaseBackupRecord[]),
    listOwnedCollection<AcademicArchiveRecord>('academicArchives', ownerId, 50),
    listOwnedCollection<LessonScheduleItem>('lessonSchedules', ownerId, 400),
    listOwnedCollection<ProgramSessionAttendance>('lessonAttendance', ownerId, 500),
    listOwnedCollection<ProgramGroup>('programGroups', ownerId, 150),
    listOwnedCollection<DutyScheduleItem>('dutySchedules', ownerId, 150),
  ]);

  const pickLatestSettingsDoc = (list: SchoolSettings[]): SchoolSettings => {
    if (list.length === 0) return defaultSchoolSettings(ownerId);
    const sorted = [...list].sort((a, b) => {
      const timeA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const timeB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (Number.isFinite(timeB - timeA) && timeB !== timeA) return timeB - timeA;
      const hasLogoA = Boolean(a.schoolLogoUrl?.trim());
      const hasLogoB = Boolean(b.schoolLogoUrl?.trim());
      if (hasLogoA !== hasLogoB) return hasLogoB ? 1 : -1;
      return 0;
    });
    return sorted[0];
  };

  return {
    settings: pickLatestSettingsDoc(settingsList),
    students,
    teachers,
    classes,
    subjects,
    academicYears,
    teacherAssignments,
    attendanceRecords,
    tahfizRecords,
    ummiRecords,
    diniyahRecords,
    grades,
    journals,
    dailyReports,
    incidents,
    assignments,
    monthlyReports,
    messages,
    notifications,
    documents,
    calendarEvents,
    auditLogs,
    managedUsers,
    enrollmentHistory,
    promotionBatches,
    reportApprovals,
    teacherEvaluations,
    backups,
    academicArchives,
    lessonSchedules,
    lessonAttendance,
    programGroups,
    dutySchedules,
  };
}

interface PendingBatchOp {
  type: 'set' | 'delete';
  col: string;
  id: string;
  data?: Record<string, unknown>;
}

async function commitBatchOps(ops: PendingBatchOp[]): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const slice = ops.slice(i, i + CHUNK);
    const batch = writeBatch(db);
    for (const op of slice) {
      const ref = doc(db, op.col, op.id);
      if (op.type === 'delete') {
        batch.delete(ref);
      } else if (op.data) {
        batch.set(ref, op.data);
      }
    }
    await batch.commit();
  }
}

export async function pushSnapshotDiffToFirestore(
  prev: SchoolSnapshot,
  next: SchoolSnapshot,
  ownerId: string,
): Promise<number> {
  const ops: PendingBatchOp[] = [];
  const nowIso = new Date().toISOString();

  // Settings diff
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    const settingsId = safeDocId(next.settings.id || `settings_${ownerId.slice(0, 12)}`);
    ops.push({
      type: 'set',
      col: 'settings',
      id: settingsId,
      data: stripUndefinedDeep({
        ...next.settings,
        id: settingsId,
        ownerId,
        updatedAt: nowIso,
      }) as Record<string, unknown>,
    });
  }

  for (const col of SYNCED_ARRAY_COLLECTIONS) {
    const prevList = (prev[col] ?? []) as Array<{ id: string }>;
    const nextList = (next[col] ?? []) as Array<{ id: string }>;
    const prevMap = new Map(prevList.map((item) => [item.id, JSON.stringify(item)]));
    const nextIds = new Set(nextList.map((item) => item.id));

    for (const item of nextList) {
      const serialized = JSON.stringify(item);
      // Skip oversized backup docs (> 750KB) to stay well under Firestore 1MB doc limit
      if (col === 'backups' && serialized.length > 750_000) continue;
      if (prevMap.get(item.id) !== serialized) {
        const docId = safeDocId(item.id);
        ops.push({
          type: 'set',
          col,
          id: docId,
          data: stripUndefinedDeep({
            ...item,
            id: docId,
            ownerId,
            updatedAt: nowIso,
          }) as Record<string, unknown>,
        });
      }
    }

    // auditLogs rules restrict delete to admins; skip bulk delete for auditLogs
    if (col !== 'auditLogs') {
      for (const item of prevList) {
        if (!nextIds.has(item.id)) {
          ops.push({ type: 'delete', col, id: safeDocId(item.id) });
        }
      }
    }
  }

  if (ops.length === 0) return 0;
  try {
    await commitBatchOps(ops);
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'snapshot_diff_sync');
  }
}

export async function pushFullSnapshotToFirestore(
  snapshot: SchoolSnapshot,
  ownerId: string,
): Promise<number> {
  const ops: PendingBatchOp[] = [];
  const nowIso = new Date().toISOString();
  const settingsId = safeDocId(snapshot.settings.id || `settings_${ownerId.slice(0, 12)}`);

  ops.push({
    type: 'set',
    col: 'settings',
    id: settingsId,
    data: stripUndefinedDeep({
      ...snapshot.settings,
      id: settingsId,
      ownerId,
      updatedAt: nowIso,
    }) as Record<string, unknown>,
  });

  for (const col of SYNCED_ARRAY_COLLECTIONS) {
    const list = (snapshot[col] ?? []) as Array<{ id: string }>;
    for (const item of list) {
      const serialized = JSON.stringify(item);
      if (col === 'backups' && serialized.length > 750_000) continue;
      const docId = safeDocId(item.id);
      ops.push({
        type: 'set',
        col,
        id: docId,
        data: stripUndefinedDeep({
          ...item,
          id: docId,
          ownerId,
          updatedAt: nowIso,
        }) as Record<string, unknown>,
      });
    }
  }

  if (ops.length === 0) return 0;
  try {
    await commitBatchOps(ops);
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'snapshot_full_sync');
  }
}

export async function deleteAllInCollections(
  collectionNames: readonly SyncedArrayCollectionKey[],
  ownerId: string,
): Promise<number> {
  const ops: PendingBatchOp[] = [];
  for (const col of collectionNames) {
    const docs = await listOwnedCollection<{ id: string }>(col, ownerId, 500);
    for (const d of docs) {
      ops.push({ type: 'delete', col, id: safeDocId(d.id) });
    }
  }
  if (ops.length === 0) return 0;
  try {
    await commitBatchOps(ops);
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'clear_collections');
  }
}


// Explicitly user-triggered demonstration dataset (tagged & stored in Firestore)
export async function seedDemoSchoolData(ownerId: string, actorName: string, actorEmail: string) {
  const today = new Date().toISOString().slice(0, 10);
  const batch = writeBatch(db);
  const put = (col: string, id: string, data: Record<string, unknown>) => {
    batch.set(doc(db, col, id), { ...data, ownerId, updatedAt: new Date().toISOString() });
  };

  put('settings', `settings_${ownerId.slice(0, 12)}`, {
    ...defaultSchoolSettings(ownerId),
  });

  const classes: Omit<ClassRoom, 'ownerId'>[] = [
    { id: 'cls_1a', name: 'Kelas 1 Abu Bakar', level: '1', homeroomTeacher: 'Ustadzah Nurhayati, S.Pd.', academicYear: '2026/2027', capacity: 28, room: 'R-101' },
    { id: 'cls_3a', name: 'Kelas 3 Umar bin Khattab', level: '3', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', academicYear: '2026/2027', capacity: 28, room: 'R-201' },
    { id: 'cls_5a', name: 'Kelas 5 Utsman bin Affan', level: '5', homeroomTeacher: 'Ustadzah Siti Rahmah, S.Pd.', academicYear: '2026/2027', capacity: 26, room: 'R-301' },
  ];
  classes.forEach((c) => put('classes', c.id, c));

  const students: Omit<Student, 'ownerId'>[] = [
    {
      id: 'stu_001',
      nis: '20261001',
      nisn: '0154829101',
      name: 'Muhammad Fatih Al-Ayyubi',
      gender: 'L',
      birthPlaceDate: 'Jakarta, 14 Mei 2016',
      address: 'Jl. Melati No. 8, Pasar Minggu',
      classId: 'cls_5a',
      className: 'Kelas 5 Utsman bin Affan',
      tahfizGroup: 'Halaqah Juz 30 & 29 (Ust. Salman)',
      ummiGroup: 'Ummi Al-Qur\'an A',
      entryYear: '2022',
      status: 'Aktif',
      fatherName: 'Bpk. Ridwan Hakim',
      motherName: 'Ibu Aisyah Putri',
      parentPhone: '0812-3456-7801',
      parentEmail: 'ridwan.hakim@contoh.id',
    },
    {
      id: 'stu_002',
      nis: '20261002',
      nisn: '0154829102',
      name: 'Aisyah Humaira Zahra',
      gender: 'P',
      birthPlaceDate: 'Depok, 22 Agustus 2016',
      address: 'Jl. Kenanga No. 15, Jagakarsa',
      classId: 'cls_5a',
      className: 'Kelas 5 Utsman bin Affan',
      tahfizGroup: 'Halaqah Juz 30 & 29 (Ust. Salman)',
      ummiGroup: 'Ummi Tajwid B',
      entryYear: '2022',
      status: 'Aktif',
      fatherName: 'Bpk. Hendra Wijaya',
      motherName: 'Ibu Khadijah Sari',
      parentPhone: '0812-3456-7802',
      parentEmail: 'hendra.w@contoh.id',
    },
    {
      id: 'stu_003',
      nis: '20261003',
      nisn: '0174829103',
      name: 'Zayd Abdurrahman',
      gender: 'L',
      birthPlaceDate: 'Bekasi, 03 Februari 2018',
      address: 'Jl. Cempaka No. 4, Pancoran',
      classId: 'cls_3a',
      className: 'Kelas 3 Umar bin Khattab',
      tahfizGroup: 'Halaqah Pemula A (Ustzh. Maryam)',
      ummiGroup: 'Ummi Jilid 4',
      entryYear: '2024',
      status: 'Aktif',
      fatherName: 'Bpk. Arif Santoso',
      motherName: 'Ibu Dewi Lestari',
      parentPhone: '0812-3456-7803',
      parentEmail: 'arif.santoso@contoh.id',
    },
    {
      id: 'stu_004',
      nis: '20261004',
      nisn: '0194829104',
      name: 'Naila Safira Azzahra',
      gender: 'P',
      birthPlaceDate: 'Jakarta, 19 November 2019',
      address: 'Jl. Dahlia No. 21, Kebagusan',
      classId: 'cls_1a',
      className: 'Kelas 1 Abu Bakar',
      tahfizGroup: 'Halaqah Pemula B (Ustzh. Maryam)',
      ummiGroup: 'Ummi Jilid 2',
      entryYear: '2026',
      status: 'Aktif',
      fatherName: 'Bpk. Fajar Nugroho',
      motherName: 'Ibu Ratna Dewi',
      parentPhone: '0812-3456-7804',
      parentEmail: 'fajar.n@contoh.id',
    },
  ];
  students.forEach((s) => put('students', s.id, s));

  const teachers: Omit<Teacher, 'ownerId'>[] = [
    { id: 'tch_01', nip: '19870412-001', name: 'Ustadz Ahmad Fauzi, S.Pd.I.', email: 'fauzi@sditalikhlash.sch.id', phone: '0811-2233-4401', address: 'Jakarta Selatan', position: 'Wali Kelas 3 & Koordinator Diniyah', teachingFields: 'Diniyah, Kelas 3', active: true },
    { id: 'tch_02', nip: '19900815-002', name: 'Ustadz Salman Al-Farisi, Al-Hafiz', email: 'salman@sditalikhlash.sch.id', phone: '0811-2233-4402', address: 'Depok', position: 'Guru & Koordinator Tahfiz', teachingFields: 'Tahfiz Al-Qur\'an', active: true },
    { id: 'tch_03', nip: '19920219-003', name: 'Ustadzah Siti Rahmah, S.Pd.', email: 'rahmah@sditalikhlash.sch.id', phone: '0811-2233-4403', address: 'Jakarta Selatan', position: 'Wali Kelas 5', teachingFields: 'Matematika, Bahasa Indonesia, IPAS', active: true },
    { id: 'tch_04', nip: '19940610-004', name: 'Ustadzah Maryam Hasanah, S.Pd.', email: 'maryam@sditalikhlash.sch.id', phone: '0811-2233-4404', address: 'Bekasi', position: 'Guru Metode Ummi', teachingFields: 'Metode Ummi & Tahfiz Pemula', active: true },
  ];
  teachers.forEach((t) => put('teachers', t.id, t));

  const subjects: Omit<Subject, 'ownerId'>[] = [
    { id: 'sub_mtk', code: 'MTK', name: 'Matematika', category: 'Umum', kkm: 75 },
    { id: 'sub_bind', code: 'BIN', name: 'Bahasa Indonesia', category: 'Umum', kkm: 75 },
    { id: 'sub_ipas', code: 'IPAS', name: 'IPAS', category: 'Umum', kkm: 75 },
    { id: 'sub_fikih', code: 'FKH', name: 'Fikih', category: 'Diniyah', kkm: 78 },
    { id: 'sub_akidah', code: 'AKD', name: 'Akidah Akhlak', category: 'Diniyah', kkm: 78 },
    { id: 'sub_arab', code: 'BAR', name: 'Bahasa Arab', category: 'Diniyah', kkm: 75 },
  ];
  subjects.forEach((s) => put('subjects', s.id, s));

  put('academicYears', 'ay_2627_g1', {
    id: 'ay_2627_g1',
    name: '2026/2027',
    semester: 'Ganjil',
    startDate: '2026-07-13',
    endDate: '2026-12-19',
    isActive: true,
  });

  put('attendanceRecords', 'att_001', {
    id: 'att_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', nis: '20261001', className: 'Kelas 5 Utsman bin Affan', date: today, checkInTime: '06:48', checkOutTime: '', status: 'Hadir', recordedBy: actorName, note: '',
  });
  put('attendanceRecords', 'att_002', {
    id: 'att_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', nis: '20261002', className: 'Kelas 5 Utsman bin Affan', date: today, checkInTime: '07:08', checkOutTime: '', status: 'Terlambat', recordedBy: actorName, note: 'Terjebak hujan ringan',
  });
  put('attendanceRecords', 'att_003', {
    id: 'att_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', nis: '20261003', className: 'Kelas 3 Umar bin Khattab', date: today, checkInTime: '06:55', checkOutTime: '', status: 'Hadir', recordedBy: actorName, note: '',
  });

  put('tahfizRecords', 'thf_001', {
    id: 'thf_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', groupName: 'Halaqah Juz 30 & 29', date: today, surah: 'Al-Mulk', ayatStart: 1, ayatEnd: 12, activityType: 'Ziyadah', fluency: 92, accuracy: 90, tajwid: 89, makhraj: 91, independence: 90, status: 'Sangat Baik', note: 'Lancar dan memperhatikan ghunnah dengan baik.', teacherName: 'Ustadz Salman Al-Farisi',
  });
  put('tahfizRecords', 'thf_002', {
    id: 'thf_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', groupName: 'Halaqah Juz 30 & 29', date: today, surah: 'An-Naba', ayatStart: 1, ayatEnd: 20, activityType: 'Murajaah', fluency: 88, accuracy: 86, tajwid: 85, makhraj: 87, independence: 86, status: 'Baik', note: 'Pertahankan murajaah harian bersama orang tua.', teacherName: 'Ustadz Salman Al-Farisi',
  });
  put('tahfizRecords', 'thf_003', {
    id: 'thf_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', groupName: 'Halaqah Pemula A', date: today, surah: 'Al-Insyiqaq', ayatStart: 1, ayatEnd: 10, activityType: 'Pengulangan', fluency: 74, accuracy: 72, tajwid: 75, makhraj: 76, independence: 70, status: 'Harus Diulang', note: 'Perlu pengulangan pada panjang pendek ayat 5 sampai 8.', teacherName: 'Ustadzah Maryam Hasanah',
  });

  put('ummiRecords', 'umm_001', {
    id: 'umm_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', groupName: 'Ummi Al-Qur\'an A', date: today, volume: 'Al-Qur\'an', page: 42, material: 'Juz 3 - Waqaf & Ibtida', fluency: 91, makhraj: 90, tajwid: 92, score: 91, status: 'Lancar', note: 'Siap masuk evaluasi munaqasyah internal.', teacherName: 'Ustadzah Maryam Hasanah',
  });
  put('ummiRecords', 'umm_002', {
    id: 'umm_002', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', groupName: 'Ummi Jilid 4', date: today, volume: 'Jilid 4', page: 28, material: 'Huruf Tasydid & Ghunnah', fluency: 84, makhraj: 82, tajwid: 80, score: 82, status: 'Cukup Lancar', note: 'Latihan konsistensi dengung 2 harakat.', teacherName: 'Ustadzah Maryam Hasanah',
  });
  put('ummiRecords', 'umm_003', {
    id: 'umm_003', studentId: 'stu_004', studentName: 'Naila Safira Azzahra', groupName: 'Ummi Jilid 2', date: today, volume: 'Jilid 2', page: 38, material: 'Bacaan Panjang (Mad Asli)', fluency: 90, makhraj: 88, tajwid: 89, score: 89, status: 'Siap Naik Jilid', note: 'Sangat baik, siap naik ke Jilid 3 pekan depan.', teacherName: 'Ustadzah Maryam Hasanah',
  });

  put('diniyahRecords', 'din_001', {
    id: 'din_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', subject: 'Fikih', date: today, material: 'Tata Cara Shalat Berjamaah & Masbuq', competency: 'Mempraktikkan adab makmum masbuq', score: 90, attendance: 'Hadir', note: 'Aktif bertanya saat praktik di mushalla.', teacherName: 'Ustadz Ahmad Fauzi',
  });

  put('grades', 'grd_001', {
    id: 'grd_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', subject: 'Matematika', taskScore: 92, dailyScore: 88, practiceScore: 90, examScore: 91, finalScore: 90.3, predicate: 'A', description: 'Sangat baik dalam menguasai pecahan desimal dan soal cerita.', teacherName: 'Ustadzah Siti Rahmah',
  });
  put('grades', 'grd_002', {
    id: 'grd_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', className: 'Kelas 5 Utsman bin Affan', subject: 'Bahasa Indonesia', taskScore: 86, dailyScore: 84, practiceScore: 88, examScore: 85, finalScore: 85.6, predicate: 'B', description: 'Baik dalam menyusun paragraf eksposisi dan presentasi.', teacherName: 'Ustadzah Siti Rahmah',
  });

  put('monthlyReports', 'rep_001', {
    id: 'rep_001', teacherName: 'Ustadz Salman Al-Farisi', field: 'Tahfiz', targetGroup: 'Halaqah Juz 30 & 29', month: 'Desember', year: '2026', activities: 'Setoran harian ziyadah, murajaah pagi, dan tasmi\' setengah juz.', achievements: '82% siswa mencapai target hafalan semester ganjil.', studentProgress: 'Mayoritas siswa meningkat kelancaran makhraj dan tajwid.', needsAttention: 'Zayd Abdurrahman memerlukan pengulangan mad pada Al-Insyiqaq.', obstacles: 'Beberapa siswa hadir mendekati jam masuk sehingga waktu murajaah berkurang.', solutions: 'Penjadwalan murajaah rumah bersama wali murid.', followUp: 'Evaluasi ulang pada pekan pertama semester genap.', status: 'Dikirim', reviewerNote: '',
  });

  put('messages', 'msg_001', {
    id: 'msg_001', threadId: 'thr_01', studentName: 'Muhammad Fatih Al-Ayyubi', category: 'Tahfiz', senderName: 'Ustadz Salman Al-Farisi', senderRole: 'Guru Tahfiz', body: 'Assalamu\'alaikum Bapak/Ibu, Alhamdulillah hari ini Fatih lancar menyetorkan QS Al-Mulk ayat 1-12.', read: false, createdAt: new Date().toISOString(),
  });

  put('notifications', 'ntf_001', {
    id: 'ntf_001', title: 'Laporan Bulanan Tahfiz Dikirim', body: 'Ustadz Salman Al-Farisi mengirimkan laporan bulan Desember 2026 untuk ditinjau koordinator.', category: 'Laporan', targetRole: 'kepala_sekolah', read: false, createdAt: new Date().toISOString(),
  });

  put('calendarEvents', 'cal_001', {
    id: 'cal_001', title: 'Tasmi\' Akbar Juz 30 Semester Ganjil', category: 'Tahfiz', date: '2026-12-22', time: '08:00', location: 'Mushalla Utama Al Ikhlash', description: 'Uji publik hafalan Juz 30 bagi siswa kelas 3-6 bersama wali murid.',
  });

  put('auditLogs', 'log_seed', {
    id: 'log_seed', action: 'SEED_DEMO', module: 'Sistem', detail: 'Memuat data awal demonstrasi untuk pengujian workflow akademik.', actorName, actorEmail, timestamp: new Date().toISOString(),
  });

  await batch.commit();
}
