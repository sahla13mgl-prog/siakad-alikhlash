import type {
  AssignmentRecord,
  AttendanceRecord,
  ClassRoom,
  DailyReport,
  DatabaseBackupRecord,
  DiniyahRecord,
  EnrollmentHistoryRecord,
  EnrollmentStatus,
  GradeRecord,
  LearningDocument,
  MonthlyReport,
  PromotionBatchRecord,
  PromotionStudentSnapshot,
  ReportCardTemplate,
  Student,
  TahfizRecord,
  Teacher,
  UmmiRecord,
  LearningJournal,
} from '../types';

export const DEFAULT_REPORT_TEMPLATE: ReportCardTemplate = {
  headerTitle: 'LAPORAN HASIL BELAJAR & PERKEMBANGAN TERPADU',
  subtitle: "SD Islam Tahfizhul Qur'an Al Ikhlash",
  city: 'Jakarta',
  headmasterName: 'Ustadz H. Abdullah, M.Pd.',
  headmasterNip: '19800315 200501 1 002',
  showKnowledgeSkill: true,
  showTahfiz: true,
  showUmmi: true,
  showDiniyah: true,
  showCharacter: true,
  showAttendance: true,
  footerNote:
    'Mohon sinergi ayah dan bunda dalam membimbing murajaah Al-Qur’an, pembiasaan ibadah, dan adab Islami di rumah.',
};

/**
 * Deterministic FNV-1a 32-bit hex checksum for verifying backup payload integrity.
 */
export function computeIntegrityChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export interface PromotionInput {
  students: Student[];
  enrollments: EnrollmentHistoryRecord[];
  selectedStudentIds: string[];
  sourceYear: string;
  targetYear: string;
  targetSemester: 'Ganjil' | 'Genap';
  sourceClass: ClassRoom | null;
  targetClass: ClassRoom | null;
  actionType: Exclude<EnrollmentStatus, 'Aktif'>;
  actorName: string;
  notes?: string;
  ownerId: string;
  nowIso?: string;
}

export interface PromotionResult {
  students: Student[];
  enrollments: EnrollmentHistoryRecord[];
  batch: PromotionBatchRecord;
  conflicts: string[];
}

export function buildPromotionConflicts(
  enrollments: EnrollmentHistoryRecord[],
  selectedStudentIds: string[],
  targetYear: string,
  targetSemester: 'Ganjil' | 'Genap',
  actionType: Exclude<EnrollmentStatus, 'Aktif'>,
): string[] {
  if (actionType === 'Pindah' || actionType === 'Lulus') return [];
  const conflicts: string[] = [];
  selectedStudentIds.forEach((stuId) => {
    const dup = enrollments.find(
      (e) =>
        e.studentId === stuId &&
        e.academicYear === targetYear &&
        e.semester === targetSemester &&
        e.status === 'Aktif',
    );
    if (dup) {
      conflicts.push(
        `${dup.studentName} (${dup.nis}) sudah memiliki penempatan aktif di ${dup.className} untuk ${targetYear} ${targetSemester}.`,
      );
    }
  });
  return conflicts;
}

export function applyPromotionBatch(input: PromotionInput): PromotionResult {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const entryDate = nowIso.slice(0, 10);
  const batchId = `prm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const conflicts = buildPromotionConflicts(
    input.enrollments,
    input.selectedStudentIds,
    input.targetYear,
    input.targetSemester,
    input.actionType,
  );

  const selectedSet = new Set(input.selectedStudentIds);
  const snapshots: PromotionStudentSnapshot[] = [];
  const nextEnrollments: EnrollmentHistoryRecord[] = input.enrollments.map((e) => ({ ...e }));

  const nextStudents = input.students.map((stu) => {
    if (!selectedSet.has(stu.id)) return stu;

    // Close previous active enrollments so each student only has 1 active placement per target period
    const previousActiveIds: string[] = [];
    for (let i = 0; i < nextEnrollments.length; i += 1) {
      const enr = nextEnrollments[i];
      if (enr.studentId === stu.id && enr.status === 'Aktif') {
        previousActiveIds.push(enr.id);
        nextEnrollments[i] = {
          ...enr,
          status: input.actionType,
          updatedAt: nowIso,
        };
      }
    }

    const newEnrollmentId = `enr_${batchId}_${stu.id}`;
    snapshots.push({
      studentId: stu.id,
      studentName: stu.name,
      previousClassId: stu.classId,
      previousClassName: stu.className,
      previousStatus: stu.status,
      createdEnrollmentId: newEnrollmentId,
      previousActiveEnrollmentIds: previousActiveIds,
    });

    const isStayingInSchool = input.actionType === 'Naik Kelas' || input.actionType === 'Tinggal Kelas';
    const nextClassId = isStayingInSchool
      ? (input.targetClass?.id || stu.classId)
      : stu.classId;
    const nextClassName = isStayingInSchool
      ? (input.targetClass?.name || stu.className)
      : stu.className;
    const nextStudentStatus: Student['status'] =
      input.actionType === 'Lulus'
        ? 'Lulus'
        : input.actionType === 'Pindah'
          ? 'Pindah'
          : 'Aktif';

    nextEnrollments.unshift({
      id: newEnrollmentId,
      studentId: stu.id,
      studentName: stu.name,
      nis: stu.nis,
      academicYear: input.targetYear,
      semester: input.targetSemester,
      classId: nextClassId,
      className: nextClassName,
      homeroomTeacher: input.targetClass?.homeroomTeacher || '-',
      status: isStayingInSchool ? 'Aktif' : input.actionType,
      entryDate,
      previousAcademicYear: input.sourceYear,
      previousClassName: stu.className,
      batchId,
      notes: input.notes?.trim() || `${input.actionType} dari ${stu.className}`,
      ownerId: input.ownerId,
      updatedAt: nowIso,
    });

    return {
      ...stu,
      classId: nextClassId,
      className: nextClassName,
      status: nextStudentStatus,
      updatedAt: nowIso,
    };
  });

  const batch: PromotionBatchRecord = {
    id: batchId,
    createdAt: nowIso,
    actorName: input.actorName,
    sourceYear: input.sourceYear,
    targetYear: input.targetYear,
    targetSemester: input.targetSemester,
    sourceClassId: input.sourceClass?.id || '',
    sourceClassName: input.sourceClass?.name || 'Semua Kelas',
    targetClassId: input.targetClass?.id || '',
    targetClassName: input.targetClass?.name || input.actionType,
    actionType: input.actionType,
    studentSnapshots: snapshots,
    notes: input.notes?.trim() || '',
    reverted: false,
    ownerId: input.ownerId,
  };

  return { students: nextStudents, enrollments: nextEnrollments, batch, conflicts };
}

export function revertPromotionBatch(
  students: Student[],
  enrollments: EnrollmentHistoryRecord[],
  batch: PromotionBatchRecord,
  revertedBy: string,
  nowIso = new Date().toISOString(),
): { students: Student[]; enrollments: EnrollmentHistoryRecord[]; batch: PromotionBatchRecord } {
  const snapMap = new Map(batch.studentSnapshots.map((s) => [s.studentId, s]));
  const createdIds = new Set(batch.studentSnapshots.map((s) => s.createdEnrollmentId));
  const restoreActiveIds = new Set(
    batch.studentSnapshots.flatMap((s) => s.previousActiveEnrollmentIds),
  );

  const nextStudents = students.map((stu) => {
    const snap = snapMap.get(stu.id);
    if (!snap) return stu;
    return {
      ...stu,
      classId: snap.previousClassId,
      className: snap.previousClassName,
      status: snap.previousStatus,
      updatedAt: nowIso,
    };
  });

  const nextEnrollments = enrollments
    .filter((enr) => !createdIds.has(enr.id))
    .map((enr) =>
      restoreActiveIds.has(enr.id) ? { ...enr, status: 'Aktif' as const, updatedAt: nowIso } : enr,
    );

  return {
    students: nextStudents,
    enrollments: nextEnrollments,
    batch: {
      ...batch,
      reverted: true,
      revertedAt: nowIso,
      revertedBy,
    },
  };
}

export interface TeacherPerformanceMetric {
  teacherId: string;
  teacherName: string;
  field: string;
  journalCount: number;
  gradeCount: number;
  studentProgressCount: number;
  monthlyReportCount: number;
  documentCount: number;
  assignmentCount: number;
  evalCount: number;
  onTimeReportScore: number;
  completionScore: number;
  pendingItems: string[];
}

export function computeTeacherMetrics(params: {
  teachers: Teacher[];
  journals: LearningJournal[];
  grades: GradeRecord[];
  dailyReports: DailyReport[];
  tahfizRecords: TahfizRecord[];
  ummiRecords: UmmiRecord[];
  diniyahRecords: DiniyahRecord[];
  monthlyReports: MonthlyReport[];
  documents: LearningDocument[];
  assignments: AssignmentRecord[];
  monthFilter?: string;
}): TeacherPerformanceMetric[] {
  const matchName = (recordTeacher: string, teacherName: string) => {
    const a = (recordTeacher || '').toLowerCase();
    const b = teacherName.toLowerCase();
    if (!a || !b) return false;
    const core = b.split(',')[0].replace(/ustadzah|ustadz|h\./gi, '').trim();
    return a.includes(b) || (core.length >= 4 && a.includes(core));
  };

  return params.teachers.map((t) => {
    const journalCount = params.journals.filter((j) => matchName(j.teacherName, t.name)).length;
    const gradeCount = params.grades.filter((g) => matchName(g.teacherName, t.name)).length;
    const progressCount =
      params.dailyReports.filter((d) => matchName(d.teacherName, t.name)).length +
      params.tahfizRecords.filter((r) => matchName(r.teacherName, t.name)).length +
      params.ummiRecords.filter((r) => matchName(r.teacherName, t.name)).length +
      params.diniyahRecords.filter((r) => matchName(r.teacherName, t.name)).length;
    const teacherMonthly = params.monthlyReports.filter(
      (r) =>
        matchName(r.teacherName, t.name) &&
        (!params.monthFilter || params.monthFilter === 'ALL' || r.month === params.monthFilter),
    );
    const monthlyReportCount = teacherMonthly.length;
    const submittedReports = teacherMonthly.filter((r) => r.status !== 'Draft').length;
    const documentCount = params.documents.filter((d) => matchName(d.teacherName, t.name)).length;
    const assignmentCount = params.assignments.filter((a) => matchName(a.teacherName, t.name)).length;
    const evalCount =
      gradeCount +
      params.tahfizRecords.filter((r) => matchName(r.teacherName, t.name)).length +
      params.ummiRecords.filter((r) => matchName(r.teacherName, t.name)).length +
      params.diniyahRecords.filter((r) => matchName(r.teacherName, t.name)).length;

    const pendingItems: string[] = [];
    if (journalCount === 0) pendingItems.push('Jurnal pembelajaran belum diisi');
    if (evalCount === 0) pendingItems.push('Evaluasi / nilai siswa belum diinput');
    if (progressCount === 0) pendingItems.push('Catatan perkembangan siswa belum lengkap');
    if (submittedReports === 0) pendingItems.push('Laporan bulanan belum dikirim');
    if (documentCount === 0) pendingItems.push('Modul ajar / RPP belum diunggah');
    if (assignmentCount === 0 && t.teachingFields.toLowerCase().includes('matematika')) {
      pendingItems.push('Penugasan siswa belum dibuat');
    }

    const checks = [
      journalCount > 0 ? 1 : 0,
      gradeCount > 0 || evalCount > 0 ? 1 : 0,
      progressCount > 0 ? 1 : 0,
      submittedReports > 0 ? 1 : 0,
      documentCount > 0 ? 1 : 0,
      assignmentCount > 0 || t.teachingFields.toLowerCase().includes('tahfiz') || t.teachingFields.toLowerCase().includes('ummi') ? 1 : 0,
      evalCount >= 1 ? 1 : 0,
      submittedReports > 0 ? 1 : 0,
    ];
    const completionScore = Math.round((checks.reduce((s, v) => s + v, 0) / checks.length) * 100);
    const onTimeReportScore = submittedReports > 0 ? 100 : monthlyReportCount > 0 ? 50 : 0;

    return {
      teacherId: t.id,
      teacherName: t.name,
      field: t.teachingFields || t.position || 'Umum',
      journalCount,
      gradeCount,
      studentProgressCount: progressCount,
      monthlyReportCount,
      documentCount,
      assignmentCount,
      evalCount,
      onTimeReportScore,
      completionScore,
      pendingItems,
    };
  });
}

export function buildBackupRecord<T extends Record<string, unknown>>(params: {
  snapshot: T;
  label: string;
  type: DatabaseBackupRecord['type'];
  createdBy: string;
  ownerId: string;
  nowIso?: string;
}): DatabaseBackupRecord {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const payloadObj: Record<string, unknown> = { ...params.snapshot };
  // Never nest previous backup payloads recursively inside a new backup payload
  delete payloadObj.backups;

  const payloadJson = JSON.stringify(payloadObj);
  const checksum = computeIntegrityChecksum(payloadJson);
  let totalRecords = 0;
  Object.values(payloadObj).forEach((val) => {
    if (Array.isArray(val)) totalRecords += val.length;
    else if (val && typeof val === 'object') totalRecords += 1;
  });

  const docs = Array.isArray(payloadObj.documents)
    ? (payloadObj.documents as LearningDocument[])
    : [];
  const driveDocs = docs.filter((d) => Boolean(d.driveFileId || d.driveLink)).length;

  return {
    id: `bkp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label: params.label,
    type: params.type,
    status: 'Berhasil',
    createdAt: nowIso,
    createdBy: params.createdBy,
    totalRecords,
    sizeBytes: new Blob([payloadJson]).size,
    checksum,
    includesDocumentsMeta: true,
    driveBackupSummary:
      driveDocs > 0
        ? `${driveDocs} referensi dokumen Google Drive tercatat dalam metadata`
        : 'Seluruh metadata dokumen lokal tercatat',
    payloadJson,
    ownerId: params.ownerId,
  };
}

export function validateBackupPayload(
  payloadJson: string,
  expectedChecksum?: string,
): { ok: boolean; error?: string; totalRecords: number; parsed?: Record<string, unknown>; checksum: string } {
  try {
    if (!payloadJson || !payloadJson.trim()) {
      return { ok: false, error: 'Payload backup kosong.', totalRecords: 0, checksum: '' };
    }
    const checksum = computeIntegrityChecksum(payloadJson);
    if (expectedChecksum && checksum !== expectedChecksum) {
      return {
        ok: false,
        error: `Checksum tidak cocok (diharapkan ${expectedChecksum}, ditemukan ${checksum}).`,
        totalRecords: 0,
        checksum,
      };
    }
    const parsed = JSON.parse(payloadJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.students)) {
      return {
        ok: false,
        error: 'Struktur backup tidak valid: koleksi utama siswa tidak ditemukan.',
        totalRecords: 0,
        checksum,
      };
    }
    let totalRecords = 0;
    Object.values(parsed).forEach((val) => {
      if (Array.isArray(val)) totalRecords += val.length;
      else if (val && typeof val === 'object') totalRecords += 1;
    });
    return { ok: true, totalRecords, parsed, checksum };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Format JSON backup rusak.',
      totalRecords: 0,
      checksum: '',
    };
  }
}

export function summarizeAttendance(records: AttendanceRecord[]) {
  return {
    Hadir: records.filter((a) => a.status === 'Hadir').length,
    Terlambat: records.filter((a) => a.status === 'Terlambat').length,
    Izin: records.filter((a) => a.status === 'Izin').length,
    Sakit: records.filter((a) => a.status === 'Sakit').length,
    Alpa: records.filter((a) => a.status === 'Tanpa Keterangan').length,
  };
}
