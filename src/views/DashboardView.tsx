import React, { useMemo, useState } from 'react';
import tahfizStudyBanner from '../assets/images/tahfiz_study_banner_1797677321899.jpg';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
  LineChart,
} from 'recharts';
import {
  Users,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  ArrowRight,
  Database,
  AlertCircle,
  CalendarClock,
  ClipboardCheck,
  NotebookPen,
  Save,
  Plus,
  Trash2,
  Pencil,
  Lock,
  X,
} from 'lucide-react';
import type { SchoolSnapshot } from '../lib/schoolStore';
import { makeId } from '../lib/schoolStore';
import {
  ROLE_LABELS,
  type ClassRoom,
  type DailyReport,
  type DayOfWeek,
  type IncidentCategory,
  type IncidentRecord,
  type LearningJournal,
  type LessonScheduleItem,
  type ModuleKey,
  type ProgramGroup,
  type ProgramSessionAttendance,
  type TahfizActivityType,
  type TahfizRecord,
  type TeacherAssignment,
  type UmmiRecord,
  type UmmiStatus,
  type UserRole,
} from '../types';
import {
  canModifyRecordWithin24Hours,
  computeTahfizAverage,
  DINIYAH_SUBJECT_OPTIONS,
  evaluateTahfizTwoAspect,
  filterSchedulesForTeacherWorkspace,
  getIndonesianDayName,
  getTeacherDiniyahClasses,
  getTeacherDiniyahSubjects,
  getTeacherProgramGroups,
  mapScoreToLetterGrade,
  validateTahfizEntry,
} from '../utils/academic';
import {
  formatSurahJuzLabel,
  formatTahfizSurahRange,
  QURAN_SURAHS,
} from '../data/quranSurahs';
import { SearchableSelect, type SearchableOption } from '../components/SearchableSelect';
import { SessionAttendanceChecklist } from '../components/SessionAttendanceChecklist';

const DAYS_OF_WEEK: Array<DayOfWeek | 'Semua'> = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Semua',
];

const SURAH_OPTIONS: SearchableOption[] = QURAN_SURAHS.map((s) => ({
  value: s.name,
  label: `${s.number}. ${s.name}`,
  sublabel: `${s.totalAyat} ayat · ${formatSurahJuzLabel(s)}`,
  keywords: `juz ${s.juzStart} ${s.juzEnd} ${s.number} ${s.name}`,
}));

const UMMI_VOLUMES = [
  'Jilid 1', 'Jilid 2', 'Jilid 3', 'Jilid 4', 'Jilid 5', 'Jilid 6',
  'Gharib', 'Tajwid', "Al-Qur'an",
];

function getTahfizScore(rec: TahfizRecord): number {
  if (typeof rec.score === 'number' && Number.isFinite(rec.score)) return rec.score;
  return computeTahfizAverage(rec);
}

interface DashboardViewProps {
  role: UserRole;
  userName: string;
  teacherId?: string;
  teacherClassName?: string;
  assignedSubjects?: string[];
  isAdmin?: boolean;
  data: SchoolSnapshot;
  lessonSchedules?: LessonScheduleItem[];
  sessionAttendance?: ProgramSessionAttendance[];
  programGroups?: ProgramGroup[];
  teacherAssignments?: TeacherAssignment[];
  classes?: ClassRoom[];
  onNavigate: (module: ModuleKey) => void;
  onSaveAttendanceBatch?: (entries: ProgramSessionAttendance[]) => Promise<void>;
  onSaveJournal?: (journal: LearningJournal) => Promise<void>;
  onSaveDailyReport?: (report: DailyReport) => Promise<void>;
  onSaveIncident?: (incident: IncidentRecord) => Promise<void>;
  onSaveTahfiz?: (record: TahfizRecord) => Promise<void>;
  onSaveUmmi?: (record: UmmiRecord) => Promise<void>;
  onDeleteDoc?: (col: string, id: string) => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  role,
  userName,
  teacherId,
  teacherClassName,
  assignedSubjects,
  isAdmin = false,
  data,
  lessonSchedules,
  sessionAttendance,
  programGroups,
  teacherAssignments,
  classes,
  onNavigate,
  onSaveAttendanceBatch,
  onSaveJournal,
  onSaveDailyReport,
  onSaveIncident,
  onSaveTahfiz,
  onSaveUmmi,
  onDeleteDoc,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [workspaceDate, setWorkspaceDate] = useState(today);
  const todayDay: DayOfWeek = useMemo(() => {
    if (workspaceDate && /^\d{4}-\d{2}-\d{2}$/.test(workspaceDate)) {
      const [y, m, d] = workspaceDate.split('-').map(Number);
      return getIndonesianDayName(new Date(y, m - 1, d));
    }
    return getIndonesianDayName();
  }, [workspaceDate]);

  const isGeneralTeacherWorkspace = role === 'guru_kelas' || role === 'guru_mapel';
  const isTahfizWorkspace = role === 'guru_tahfiz';
  const isUmmiWorkspace = role === 'guru_ummi';
  const isDiniyahWorkspace = role === 'guru_diniyah';
  const isAnyTeacherWorkspace =
    isGeneralTeacherWorkspace || isTahfizWorkspace || isUmmiWorkspace || isDiniyahWorkspace;

  const [selectedDay, setSelectedDay] = useState<DayOfWeek | 'Semua'>(() => getIndonesianDayName());
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [workspaceTab, setWorkspaceTab] = useState<'attendance' | 'journal'>('attendance');

  // Journal state (Umum/Mapel & Diniyah)
  const [journalMaterial, setJournalMaterial] = useState('');
  const [journalObjective, setJournalObjective] = useState('');
  const [journalActivity, setJournalActivity] = useState('');
  const [journalObstacle, setJournalObstacle] = useState('');
  const [journalFollowUp, setJournalFollowUp] = useState('');
  const [journalFeedback, setJournalFeedback] = useState<string | null>(null);
  const [savingJournal, setSavingJournal] = useState(false);

  // Tahfiz workbench state
  const [tahfizTab, setTahfizTab] = useState<'setoran' | 'attendance' | 'history'>('setoran');
  const [selectedTahfizGroupId, setSelectedTahfizGroupId] = useState<string>('');
  const [editingTahfizId, setEditingTahfizId] = useState<string | null>(null);
  const [thfStudentId, setThfStudentId] = useState('');
  const [thfActivityType, setThfActivityType] = useState<TahfizActivityType>('Ziyadah');
  const [thfSurah, setThfSurah] = useState('An-Naba');
  const [thfSurahEnd, setThfSurahEnd] = useState('An-Naba');
  const [thfAyatStart, setThfAyatStart] = useState(1);
  const [thfAyatEnd, setThfAyatEnd] = useState(10);
  const [thfFluency, setThfFluency] = useState(88);
  const [thfTajwid, setThfTajwid] = useState(86);
  const [thfNote, setThfNote] = useState('');
  const [thfFeedback, setThfFeedback] = useState<string | null>(null);
  const [thfError, setThfError] = useState<string | null>(null);
  const [savingThf, setSavingThf] = useState(false);

  // Metode Ummi workbench state
  const [ummiTab, setUmmiTab] = useState<'setoran' | 'attendance' | 'history'>('setoran');
  const [selectedUmmiGroupId, setSelectedUmmiGroupId] = useState<string>('');
  const [editingUmmiId, setEditingUmmiId] = useState<string | null>(null);
  const [ummStudentId, setUmmStudentId] = useState('');
  const [ummVolume, setUmmVolume] = useState('Jilid 1');
  const [ummPage, setUmmPage] = useState(1);
  const [ummMaterial, setUmmMaterial] = useState('');
  const [ummFluency, setUmmFluency] = useState(86);
  const [ummMakhraj, setUmmMakhraj] = useState(85);
  const [ummTajwid, setUmmTajwid] = useState(86);
  const [ummStatus, setUmmStatus] = useState<UmmiStatus>('Lancar');
  const [ummNote, setUmmNote] = useState('');
  const [ummFeedback, setUmmFeedback] = useState<string | null>(null);
  const [ummError, setUmmError] = useState<string | null>(null);
  const [savingUmm, setSavingUmm] = useState(false);

  // Diniyah workbench state
  const [diniyahTab, setDiniyahTab] = useState<'attendance' | 'journal' | 'students'>('attendance');
  const [diniyahSubject, setDiniyahSubject] = useState<string>(DINIYAH_SUBJECT_OPTIONS[0]);
  const [diniyahSelectedClass, setDiniyahSelectedClass] = useState<string>('');

  // Lapor Harian Modal (beside Meja Kerja Guru Harian heading)
  const [laporModalOpen, setLaporModalOpen] = useState(false);
  const [laporNote, setLaporNote] = useState('');
  const [laporHasIncident, setLaporHasIncident] = useState(false);
  const [laporIncidentClass, setLaporIncidentClass] = useState('');
  const [laporStudentId, setLaporStudentId] = useState('');
  const [laporCategory, setLaporCategory] = useState<IncidentCategory>('Permasalahan Pembelajaran');
  const [laporAction, setLaporAction] = useState('');
  const [laporSharedWithParent, setLaporSharedWithParent] = useState(true);
  const [savingLapor, setSavingLapor] = useState(false);
  const [laporFeedback, setLaporFeedback] = useState<string | null>(null);

  const allSchedules = lessonSchedules ?? data.lessonSchedules;
  const allSessionAttendance = sessionAttendance ?? data.lessonAttendance;
  const allProgramGroups = programGroups ?? data.programGroups;
  const allTeacherAssignments = teacherAssignments ?? data.teacherAssignments;
  const allClasses = classes ?? data.classes;

  // Diniyah active-day classes (strictly scheduled on todayDay — NO fallback to unscheduled/all classes)
  const diniyahActiveClasses = useMemo(
    () =>
      getTeacherDiniyahClasses(userName, allClasses, allTeacherAssignments, allSchedules, todayDay, {
        teacherId,
        strict: true,
        onlyScheduledDay: true,
      }),
    [userName, allClasses, allTeacherAssignments, allSchedules, todayDay, teacherId],
  );

  // Strictly scoped Tahfiz halaqah groups & students for guru_tahfiz (NO fallback to all groups/students)
  const myTahfizGroups = useMemo(
    () => getTeacherProgramGroups(userName, allProgramGroups, 'Tahfiz', { strict: true, teacherId }),
    [userName, allProgramGroups, teacherId],
  );
  const activeTahfizGroup =
    myTahfizGroups.find((g) => g.id === selectedTahfizGroupId) ?? myTahfizGroups[0] ?? null;
  const activeTahfizStudentIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeTahfizGroup) {
      activeTahfizGroup.studentIds.forEach((id) => ids.add(id));
    }
    return ids;
  }, [activeTahfizGroup]);
  const myTahfizClassNames = useMemo(() => {
    const allIds = new Set(myTahfizGroups.flatMap((g) => g.studentIds));
    return Array.from(
      new Set(
        data.students
          .filter((s) => allIds.has(s.id) && s.className)
          .map((s) => s.className),
      ),
    );
  }, [data.students, myTahfizGroups]);
  const myTahfizStudents = useMemo(() => {
    if (!activeTahfizGroup) return [];
    const gNameLower = activeTahfizGroup.name.trim().toLowerCase();
    return data.students.filter(
      (s) =>
        activeTahfizStudentIds.has(s.id) ||
        (s.tahfizGroup && s.tahfizGroup.trim().toLowerCase() === gNameLower),
    );
  }, [data.students, activeTahfizGroup, activeTahfizStudentIds]);

  const myTahfizStudentOptions = useMemo<SearchableOption[]>(
    () =>
      myTahfizStudents.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.className,
        keywords: `${s.nis} ${s.nisn} ${s.className} ${s.tahfizGroup || ''}`,
      })),
    [myTahfizStudents],
  );

  // Strictly scoped Ummi groups & students for guru_ummi (NO fallback to all groups/students)
  const myUmmiGroups = useMemo(
    () => getTeacherProgramGroups(userName, allProgramGroups, 'Ummi', { strict: true, teacherId }),
    [userName, allProgramGroups, teacherId],
  );
  const activeUmmiGroup =
    myUmmiGroups.find((g) => g.id === selectedUmmiGroupId) ?? myUmmiGroups[0] ?? null;
  const activeUmmiStudentIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeUmmiGroup) {
      activeUmmiGroup.studentIds.forEach((id) => ids.add(id));
    }
    return ids;
  }, [activeUmmiGroup]);
  const myUmmiClassNames = useMemo(() => {
    const allIds = new Set(myUmmiGroups.flatMap((g) => g.studentIds));
    return Array.from(
      new Set(
        data.students
          .filter((s) => allIds.has(s.id) && s.className)
          .map((s) => s.className),
      ),
    );
  }, [data.students, myUmmiGroups]);
  const myUmmiStudents = useMemo(() => {
    if (!activeUmmiGroup) return [];
    const gNameLower = activeUmmiGroup.name.trim().toLowerCase();
    return data.students.filter(
      (s) =>
        activeUmmiStudentIds.has(s.id) ||
        (s.ummiGroup && s.ummiGroup.trim().toLowerCase() === gNameLower),
    );
  }, [data.students, activeUmmiGroup, activeUmmiStudentIds]);
  const myUmmiStudentOptions = useMemo<SearchableOption[]>(
    () =>
      myUmmiStudents.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.ummiGroup || s.className,
        keywords: `${s.nis} ${s.nisn} ${s.className} ${s.ummiGroup || ''}`,
      })),
    [myUmmiStudents],
  );

  // Schedules strictly scoped to the active teacher's role/access (never includes Istirahat)
  const filteredSchedules = useMemo(
    () =>
      filterSchedulesForTeacherWorkspace({
        schedules: allSchedules,
        role,
        teacherName: userName,
        teacherId,
        day: selectedDay,
        homeroomClassName: teacherClassName,
        assignedSubjects,
        diniyahClasses: role === 'guru_diniyah' ? diniyahActiveClasses : [],
        programGroupClassNames:
          role === 'guru_tahfiz'
            ? myTahfizClassNames
            : role === 'guru_ummi'
              ? myUmmiClassNames
              : [],
      }),
    [
      allSchedules,
      role,
      userName,
      teacherId,
      selectedDay,
      teacherClassName,
      assignedSubjects,
      diniyahActiveClasses,
      myTahfizClassNames,
      myUmmiClassNames,
    ],
  );

  const myTahfizSchedulesToday = useMemo(
    () =>
      filterSchedulesForTeacherWorkspace({
        schedules: allSchedules,
        role: 'guru_tahfiz',
        teacherName: userName,
        teacherId,
        day: todayDay,
        programGroupClassNames: myTahfizClassNames,
      }),
    [allSchedules, userName, teacherId, todayDay, myTahfizClassNames],
  );

  const myUmmiSchedulesToday = useMemo(
    () =>
      filterSchedulesForTeacherWorkspace({
        schedules: allSchedules,
        role: 'guru_ummi',
        teacherName: userName,
        teacherId,
        day: todayDay,
        programGroupClassNames: myUmmiClassNames,
      }),
    [allSchedules, userName, teacherId, todayDay, myUmmiClassNames],
  );

  const activeSchedule =
    filteredSchedules.find((s) => s.id === selectedScheduleId) ?? filteredSchedules[0] ?? null;

  const activeScheduleStudents = useMemo(() => {
    if (activeSchedule) {
      const matched = data.students.filter(
        (s) =>
          s.status === 'Aktif' &&
          s.className.toLowerCase() === activeSchedule.className.toLowerCase(),
      );
      if (matched.length > 0) return matched;
    }
    if (teacherClassName) {
      const byHome = data.students.filter(
        (s) =>
          s.status === 'Aktif' &&
          s.className.toLowerCase() === teacherClassName.toLowerCase(),
      );
      if (byHome.length > 0) return byHome;
    }
    if (role === 'guru_mapel') {
      return [];
    }
    return data.students.filter((s) => s.status === 'Aktif');
  }, [activeSchedule, teacherClassName, role, data.students]);

  const tahfizAutoEval = evaluateTahfizTwoAspect(thfFluency, thfTajwid);

  const myDiniyahSchedulesToday = useMemo(
    () =>
      filterSchedulesForTeacherWorkspace({
        schedules: allSchedules,
        role: 'guru_diniyah',
        teacherName: userName,
        teacherId,
        day: todayDay,
        diniyahClasses: diniyahActiveClasses,
      }),
    [allSchedules, userName, teacherId, todayDay, diniyahActiveClasses],
  );
  const activeDiniyahClass =
    (diniyahSelectedClass && diniyahActiveClasses.includes(diniyahSelectedClass)
      ? diniyahSelectedClass
      : diniyahActiveClasses[0]) || '';
  const diniyahAssignedSubjects = useMemo(
    () =>
      getTeacherDiniyahSubjects(userName, allTeacherAssignments, allSchedules, {
        teacherId,
        strict: true,
        day: todayDay,
        className: activeDiniyahClass || undefined,
      }),
    [userName, allTeacherAssignments, allSchedules, teacherId, todayDay, activeDiniyahClass],
  );
  const effectiveDiniyahSubject = diniyahAssignedSubjects.includes(diniyahSubject)
    ? diniyahSubject
    : diniyahAssignedSubjects[0] || '';
  const hasDiniyahScheduleToday = diniyahActiveClasses.length > 0 && Boolean(activeDiniyahClass);
  const activeDiniyahStudents = useMemo(() => {
    if (!activeDiniyahClass) return [];
    return data.students.filter(
      (s) =>
        s.status === 'Aktif' &&
        s.className.toLowerCase() === activeDiniyahClass.toLowerCase(),
    );
  }, [activeDiniyahClass, data.students]);

  // Lapor Harian student pool (depends on role)
  const laporEffectiveClass = isDiniyahWorkspace
    ? laporIncidentClass || activeDiniyahClass || diniyahActiveClasses[0] || ''
    : activeSchedule?.className || teacherClassName || '';
  const laporStudentOptions = useMemo(() => {
    if (isTahfizWorkspace) return myTahfizStudents;
    if (isUmmiWorkspace) return myUmmiStudents;
    if (isDiniyahWorkspace) {
      if (!laporEffectiveClass) return [];
      return data.students.filter(
        (s) =>
          s.status === 'Aktif' &&
          s.className.toLowerCase() === laporEffectiveClass.toLowerCase(),
      );
    }
    return activeScheduleStudents;
  }, [isTahfizWorkspace, isUmmiWorkspace, isDiniyahWorkspace, myTahfizStudents, myUmmiStudents, laporEffectiveClass, data.students, activeScheduleStudents]);

  const activeStudents = data.students.filter((s) => s.status === 'Aktif');
  const todayAttendance = data.attendanceRecords.filter((a) => a.date === today);
  const presentCount = todayAttendance.filter((a) => a.status === 'Hadir').length;
  const lateCount = todayAttendance.filter((a) => a.status === 'Terlambat').length;
  const absentCount = Math.max(0, activeStudents.length - todayAttendance.length);
  const sentReports = data.monthlyReports.filter((r) => r.status !== 'Draft').length;
  const pendingReports = data.monthlyReports.filter((r) =>
    ['Dikirim', 'Dalam Pemeriksaan', 'Perlu Revisi'].includes(r.status),
  ).length;
  const repeatTahfiz = data.tahfizRecords.filter(
    (t) => t.status === 'Mengulang' || t.status === 'Harus Diulang',
  ).length;

  const isEmpty = data.students.length === 0 && data.teachers.length === 0;

  const handleSaveJournalSubmit = async (e: React.FormEvent, mode: 'umum' | 'diniyah') => {
    e.preventDefault();
    if (!onSaveJournal || !journalMaterial.trim()) return;
    setSavingJournal(true);
    setJournalFeedback(null);
    const nowIso = new Date().toISOString();
    try {
      const targetClass =
        mode === 'diniyah'
          ? activeDiniyahClass
          : activeSchedule?.className || teacherClassName || 'Semua Kelas';
      if (mode === 'diniyah' && !targetClass) {
        return;
      }
      const targetSubject =
        mode === 'diniyah'
          ? effectiveDiniyahSubject || 'Diniyah'
          : activeSchedule?.subjectName || 'Pembelajaran Umum';
      await onSaveJournal({
        id: makeId('jrn'),
        date: workspaceDate,
        className: targetClass,
        subject: targetSubject,
        material: journalMaterial.trim(),
        objective: journalObjective.trim() || 'Penguasaan materi harian',
        activity: journalActivity.trim() || 'Penjelasan, diskusi, dan latihan terbimbing',
        method: mode === 'diniyah' ? 'Talaqqi & Diskusi' : 'Tatap Muka',
        result: 'Berjalan baik',
        obstacle: journalObstacle.trim() || '-',
        followUp: journalFollowUp.trim() || '-',
        teacherName: userName,
        ownerId: data.settings.ownerId || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setJournalMaterial('');
      setJournalObjective('');
      setJournalActivity('');
      setJournalObstacle('');
      setJournalFollowUp('');
      setJournalFeedback(
        `Jurnal pelajaran (${targetSubject} — ${targetClass}) tersimpan & langsung masuk ke Laporan.`,
      );
    } finally {
      setSavingJournal(false);
    }
  };

  const handleSaveTahfizSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTahfiz) return;
    const effectiveStudentId = thfStudentId || myTahfizStudents[0]?.id || '';
    const err = validateTahfizEntry({
      studentId: effectiveStudentId,
      surah: thfSurah,
      ayatStart: thfAyatStart,
      ayatEnd: thfAyatEnd,
      status: tahfizAutoEval.status,
      note: thfNote,
    });
    if (err) {
      setThfError(err);
      return;
    }
    const student = myTahfizStudents.find((s) => s.id === effectiveStudentId);
    if (!student) return;

    setSavingThf(true);
    setThfError(null);
    setThfFeedback(null);
    const nowIso = new Date().toISOString();
    const isMurajaah = thfActivityType === 'Murajaah';
    const effectiveEndSurah = isMurajaah ? (thfSurahEnd.trim() || thfSurah.trim()) : thfSurah.trim();
    const isCrossSurah =
      isMurajaah && effectiveEndSurah.toLowerCase() !== thfSurah.trim().toLowerCase();
    const safeStart = Math.max(1, Math.floor(thfAyatStart));
    const safeEnd = isCrossSurah
      ? Math.max(1, Math.floor(thfAyatEnd))
      : Math.max(safeStart, Math.floor(thfAyatEnd));
    const computed = evaluateTahfizTwoAspect(thfFluency, thfTajwid);
    const existing = editingTahfizId
      ? data.tahfizRecords.find((r) => r.id === editingTahfizId)
      : undefined;

    try {
      await onSaveTahfiz({
        id: existing ? existing.id : makeId('thf'),
        studentId: student.id,
        studentName: student.name,
        groupName: activeTahfizGroup?.name || student.tahfizGroup || 'Halaqah Tahfiz',
        date: workspaceDate,
        surah: thfSurah.trim(),
        surahEnd: isMurajaah ? effectiveEndSurah : undefined,
        ayatStart: safeStart,
        ayatEnd: safeEnd,
        activityType: thfActivityType,
        fluency: Math.min(100, Math.max(0, thfFluency)),
        accuracy: computed.score,
        tajwid: Math.min(100, Math.max(0, thfTajwid)),
        makhraj: computed.score,
        independence: computed.score,
        score: computed.score,
        letterGrade: computed.letterGrade,
        status: computed.status,
        note: thfNote.trim(),
        teacherName: existing?.teacherName || userName,
        ownerId: student.ownerId || data.settings.ownerId || '',
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setThfNote('');
      setEditingTahfizId(null);
      setThfFeedback(
        `Setoran ${student.name} tersimpan: ${computed.score} (${computed.letterGrade}) — ${computed.status}.`,
      );
    } catch (saveErr) {
      setThfError(saveErr instanceof Error ? saveErr.message : 'Gagal menyimpan setoran tahfiz.');
    } finally {
      setSavingThf(false);
    }
  };

  const handleSaveUmmiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveUmmi) return;
    const effectiveStudentId = ummStudentId || myUmmiStudents[0]?.id || '';
    const student = myUmmiStudents.find((s) => s.id === effectiveStudentId);
    if (!student) {
      setUmmError('Pilih siswa kelompok Metode Ummi terlebih dahulu.');
      return;
    }
    setSavingUmm(true);
    setUmmError(null);
    setUmmFeedback(null);
    const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);
    const f = clamp(ummFluency);
    const m = clamp(ummMakhraj);
    const t = clamp(ummTajwid);
    const safePage = Number.isFinite(ummPage) ? Math.min(604, Math.max(1, Math.floor(ummPage))) : 1;
    const score = Math.round(((f + m + t) / 3) * 10) / 10;
    const nowIso = new Date().toISOString();
    const existing = editingUmmiId
      ? data.ummiRecords.find((r) => r.id === editingUmmiId)
      : undefined;

    try {
      await onSaveUmmi({
        id: existing ? existing.id : makeId('umm'),
        studentId: student.id,
        studentName: student.name,
        groupName: activeUmmiGroup?.name || student.ummiGroup || `Ummi ${ummVolume}`,
        date: workspaceDate,
        volume: ummVolume,
        page: safePage,
        material: ummMaterial.trim() || `Latihan ${ummVolume} halaman ${safePage}`,
        fluency: f,
        makhraj: m,
        tajwid: t,
        score,
        status: ummStatus,
        note: ummNote.trim(),
        teacherName: existing?.teacherName || userName,
        ownerId: student.ownerId || data.settings.ownerId || '',
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setUmmMaterial('');
      setUmmNote('');
      setEditingUmmiId(null);
      setUmmFeedback(
        `Perkembangan Ummi ${student.name} (${ummVolume} hal. ${safePage}) tersimpan — ${ummStatus}.`,
      );
    } catch (saveErr) {
      setUmmError(saveErr instanceof Error ? saveErr.message : 'Gagal menyimpan perkembangan Ummi.');
    } finally {
      setSavingUmm(false);
    }
  };

  const handleOpenLaporModal = () => {
    setLaporFeedback(null);
    setLaporIncidentClass(activeDiniyahClass || diniyahActiveClasses[0] || '');
    setLaporModalOpen(true);
  };

  const handleSaveLaporHarian = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDailyReport || !laporNote.trim()) return;
    setSavingLapor(true);
    setLaporFeedback(null);
    const nowIso = new Date().toISOString();
    const targetStudent = laporHasIncident
      ? laporStudentOptions.find((s) => s.id === laporStudentId) ?? laporStudentOptions[0]
      : undefined;
    const contextClass = isTahfizWorkspace
      ? activeTahfizGroup?.name || 'Halaqah Tahfiz'
      : isUmmiWorkspace
        ? activeUmmiGroup?.name || 'Kelompok Metode Ummi'
        : isDiniyahWorkspace
          ? laporEffectiveClass || 'Diniyah'
          : activeSchedule?.className || teacherClassName || 'Semua Kelas';
    const contextSubject = isTahfizWorkspace
      ? 'Tahfiz'
      : isUmmiWorkspace
        ? 'Metode Ummi'
        : isDiniyahWorkspace
          ? effectiveDiniyahSubject || 'Diniyah'
          : activeSchedule?.subjectName || 'Pembelajaran Umum';

    try {
      await onSaveDailyReport({
        id: makeId('drp'),
        studentId: targetStudent?.id || '',
        studentName: targetStudent ? targetStudent.name : `Perkembangan Umum (${contextClass})`,
        className: targetStudent?.className || contextClass,
        subject: contextSubject,
        isGeneral: !laporHasIncident,
        date: workspaceDate,
        behavior: laporHasIncident ? 'Perlu Perhatian' : 'Baik',
        discipline: 'Disiplin',
        independence: 'Mandiri',
        cooperation: 'Aktif',
        note: laporNote.trim(),
        teacherName: userName,
        ownerId: data.settings.ownerId || '',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (laporHasIncident && targetStudent && onSaveIncident) {
        await onSaveIncident({
          id: makeId('inc'),
          studentId: targetStudent.id,
          studentName: targetStudent.name,
          className: targetStudent.className,
          dateTime: `${workspaceDate} ${nowIso.slice(11, 16)}`,
          category: laporCategory,
          chronology: laporNote.trim(),
          actionTaken: laporAction.trim() || '-',
          followUp: '-',
          reporterName: userName,
          isSensitive: false,
          sharedWithParent: laporSharedWithParent,
          status: 'Terbuka',
          ownerId: targetStudent.ownerId || data.settings.ownerId || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      setLaporNote('');
      setLaporAction('');
      setLaporHasIncident(false);
      setLaporModalOpen(false);
      setLaporFeedback(
        laporHasIncident && targetStudent
          ? `Laporan harian & kejadian siswa (${targetStudent.name}) berhasil disimpan.`
          : `Laporan perkembangan harian (${contextClass}) berhasil disimpan.`,
      );
    } finally {
      setSavingLapor(false);
    }
  };

  // Chart datasets derived directly from stored records
  const ummiVolumeCounts = data.ummiRecords.reduce<Record<string, number>>((acc, rec) => {
    const key = rec.volume || 'Lainnya';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const ummiChartData = Object.entries(ummiVolumeCounts).map(([volume, jumlah]) => ({
    volume,
    jumlah,
  }));

  const tahfizChartData = data.tahfizRecords.slice(0, 8).map((rec) => ({
    nama: rec.studentName.split(' ')[0],
    skor: getTahfizScore(rec),
  }));

  const subjectTotals = data.grades.reduce<Record<string, { sum: number; count: number }>>(
    (acc, g) => {
      if (!acc[g.subject]) acc[g.subject] = { sum: 0, count: 0 };
      acc[g.subject].sum += g.finalScore;
      acc[g.subject].count += 1;
      return acc;
    },
    {},
  );
  const academicChartData = Object.entries(subjectTotals).map(([mapel, val]) => ({
    mapel,
    rata: Math.round((val.sum / val.count) * 10) / 10,
  }));

  const myTodayTahfizRecords = data.tahfizRecords.filter((r) => {
    if (r.date !== workspaceDate) return false;
    if (!isTahfizWorkspace) return true;
    if (!activeTahfizGroup) return false;
    const gLower = activeTahfizGroup.name.trim().toLowerCase();
    return (
      activeTahfizStudentIds.has(r.studentId) ||
      (r.groupName || '').trim().toLowerCase() === gLower
    );
  });
  const myTodayUmmiRecords = data.ummiRecords.filter((r) => {
    if (r.date !== workspaceDate) return false;
    if (!isUmmiWorkspace) return true;
    if (!activeUmmiGroup) return false;
    const gLower = activeUmmiGroup.name.trim().toLowerCase();
    return (
      activeUmmiStudentIds.has(r.studentId) ||
      (r.groupName || '').trim().toLowerCase() === gLower
    );
  });
  const primaryActionTarget: ModuleKey =
    role === 'guru_piket'
      ? 'attendance'
      : role === 'guru_diniyah'
        ? 'diniyah'
        : role === 'guru_ummi'
          ? 'ummi'
          : 'tahfiz';
  const primaryActionLabel =
    role === 'guru_piket'
      ? 'Buka Absensi QR'
      : role === 'guru_diniyah'
        ? 'Buka Laporan Diniyah'
        : role === 'guru_ummi'
          ? 'Buka Metode Ummi'
          : 'Catat Setoran Tahfiz';

  return (
    <div className="space-y-6">
      {/* Compact Welcome Banner */}
      <div className="overflow-hidden rounded-xl border border-[#CFD8DC] bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#546E7A]">
              {ROLE_LABELS[role]}
              {teacherClassName
                ? ` · ${/^kelas\s/i.test(teacherClassName) ? teacherClassName : `Kelas ${teacherClassName}`}`
                : ''}{' '}
              · {data.settings.activeAcademicYear} · Semester {data.settings.activeSemester}
            </p>
            <h1 className="mt-1.5 text-2xl font-semibold text-[#263238] tracking-tight">
              Assalamu'alaikum, {userName}
            </h1>
            <p className="mt-1.5 text-sm text-[#546E7A] max-w-2xl leading-relaxed">
              Pantau ringkasan akademik, kehadiran harian, hafalan Al-Qur'an, Metode Ummi, diniyah,
              dan tindak lanjut laporan guru di {data.settings.schoolName}.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate(primaryActionTarget)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap"
              >
                {primaryActionLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-2 rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1] whitespace-nowrap"
              >
                Dokumen & Analisis Berkas
              </button>
            </div>
          </div>
          <div className="hidden lg:block lg:col-span-4 relative min-h-[180px]">
            <img
              src={tahfizStudyBanner}
              alt="Ruang belajar Al-Qur'an dan perpustakaan Al Ikhlash"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Clean Empty Database Notice */}
      {isEmpty && (
        <div className="rounded-xl border border-[#90CAF9]/70 bg-[#E3F2FD]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#1565C0] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#263238]">Database Sekolah Siap Diisi</p>
              <p className="text-xs text-[#546E7A] mt-0.5">
                Mulai lengkapi data melalui menu <strong>Buku Induk → Data Guru &amp; Penugasan</strong> dan <strong>Data Master Siswa</strong> (tersedia import Excel). Jika data sudah tersimpan di perangkat lain, sinkronkan lewat <strong>Pengaturan → Sinkronisasi Cloud Firebase</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap shrink-0"
          >
            Kelola Data Siswa
          </button>
        </div>
      )}

      {/* MEJA KERJA GURU HARIAN (Umum/Kelas, Mapel, Tahfiz, & Diniyah) */}
      {isAnyTeacherWorkspace && (
        <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-5">
          {/* Header with Lapor Harian button directly beside heading */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#263238] flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#546E7A]" />
                  Meja Kerja Guru Harian
                  {teacherClassName && isGeneralTeacherWorkspace ? (
                    <span className="rounded-md bg-[#ECEFF1] px-2 py-0.5 text-xs font-medium text-[#37474F]">
                      {/^kelas\s/i.test(teacherClassName)
                        ? teacherClassName
                        : `Kelas ${teacherClassName}`}
                    </span>
                  ) : null}
                  {isTahfizWorkspace && (
                    <span className="rounded-md bg-[#ECEFF1] px-2 py-0.5 text-xs font-medium text-[#37474F]">
                      Tahfiz Al-Qur'an
                    </span>
                  )}
                  {isUmmiWorkspace && (
                    <span className="rounded-md bg-[#ECEFF1] px-2 py-0.5 text-xs font-medium text-[#37474F]">
                      Metode Ummi
                    </span>
                  )}
                  {isDiniyahWorkspace && (
                    <span className="rounded-md bg-[#ECEFF1] px-2 py-0.5 text-xs font-medium text-[#37474F]">
                      Diniyah · {todayDay}
                    </span>
                  )}
                </h2>
                <button
                  type="button"
                  onClick={handleOpenLaporModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Lapor Harian
                </button>
              </div>
              <p className="text-xs text-[#78909C]">
                Aktif otomatis sesuai hari ini (<strong>{todayDay}, {today}</strong>). Semua data
                yang diisi langsung tercatat di menu Laporan dan dapat diedit selama 24 jam.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#546E7A] shrink-0">
              <span>Tanggal Aktif:</span>
              <input
                type="date"
                value={workspaceDate}
                onChange={(e) => setWorkspaceDate(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
              />
            </label>
          </div>

          {laporFeedback && (
            <div role="status" className="rounded-lg border border-[#66BB6A] bg-[#E8F5E9] px-3.5 py-2 text-xs text-[#1B5E20]">
              {laporFeedback}
            </div>
          )}

          {/* ── GURU KELAS / GURU MAPEL ── */}
          {isGeneralTeacherWorkspace && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {DAYS_OF_WEEK.map((day) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      setSelectedDay(day);
                      setSelectedScheduleId('');
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      selectedDay === day
                        ? 'border-[#546E7A] bg-[#546E7A] text-white'
                        : 'border-[#CFD8DC] bg-white text-[#546E7A] hover:bg-[#ECEFF1]'
                    }`}
                  >
                    {day}
                    {day === todayDay ? ' (Hari Ini)' : ''}
                  </button>
                ))}
              </div>

              {filteredSchedules.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CFD8DC] bg-[#F5F7FA] p-5 text-center text-xs text-[#78909C]">
                  Belum ada jadwal pelajaran pada hari <strong>{selectedDay}</strong>. Anda tetap
                  dapat mengisi kehadiran atau memilih hari lain.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredSchedules.map((sch) => {
                    const isActive = activeSchedule?.id === sch.id;
                    return (
                      <button
                        key={sch.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setSelectedScheduleId(sch.id);
                          setWorkspaceTab('attendance');
                        }}
                        className={`rounded-lg border p-3.5 text-left transition-colors ${
                          isActive
                            ? 'border-[#546E7A] bg-[#ECEFF1]/80 ring-1 ring-[#546E7A]/30'
                            : 'border-[#CFD8DC] bg-white hover:border-[#90A4AE]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#546E7A] tabular-nums">
                          <span>
                            {sch.day} · {sch.startTime}–{sch.endTime}
                          </span>
                          <span className="rounded bg-white border border-[#CFD8DC] px-1.5 py-0.5 text-[#37474F]">
                            {sch.className}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-[#263238] truncate">
                          {sch.subjectName}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="text-[11px] text-[#78909C] truncate">
                            Ruang {sch.room || '-'}
                          </p>
                          {isActive && (
                            <span className="rounded bg-[#546E7A] px-1.5 py-0.5 text-[10px] font-medium text-white">
                              Aktif
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-[#ECEFF1] pt-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('attendance')}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      workspaceTab === 'attendance'
                        ? 'border-[#546E7A] bg-[#546E7A] text-white'
                        : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                    }`}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Checklist Kehadiran Mapel
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('journal')}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      workspaceTab === 'journal'
                        ? 'border-[#546E7A] bg-[#546E7A] text-white'
                        : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                    }`}
                  >
                    <NotebookPen className="h-3.5 w-3.5" />
                    Input Jurnal Pelajaran
                  </button>
                </div>

                {workspaceTab === 'attendance' &&
                  (onSaveAttendanceBatch ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#263238]">
                          Kehadiran Mapel Aktif:{' '}
                          {activeSchedule
                            ? `${activeSchedule.subjectName} — ${activeSchedule.className}`
                            : teacherClassName || 'Pembelajaran Umum'}
                        </span>
                        {activeSchedule && (
                          <span className="text-[11px] font-medium text-[#546E7A] tabular-nums">
                            {activeSchedule.day} · {activeSchedule.startTime}–{activeSchedule.endTime}
                          </span>
                        )}
                      </div>
                      <SessionAttendanceChecklist
                        key={activeSchedule ? `sch-${activeSchedule.id}-${workspaceDate}` : `home-${teacherClassName}-${workspaceDate}`}
                        program="Mapel"
                        subjectOrGroup={
                          activeSchedule
                            ? `${activeSchedule.subjectName} (${activeSchedule.className})`
                            : teacherClassName
                              ? /^kelas\s/i.test(teacherClassName)
                                ? teacherClassName
                                : `Kelas ${teacherClassName}`
                              : 'Pembelajaran Umum'
                        }
                        date={workspaceDate}
                        students={activeScheduleStudents}
                        existingRecords={allSessionAttendance}
                        teacherName={userName}
                        compact
                        onSaveBatch={onSaveAttendanceBatch}
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-[#78909C]">
                      Penyimpanan checklist kehadiran mapel belum tersedia.
                    </p>
                  ))}

                {workspaceTab === 'journal' && (
                  <form
                    onSubmit={(e) => void handleSaveJournalSubmit(e, 'umum')}
                    className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA]/60 p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#263238]">
                      Jurnal Pelajaran Sesuai Mapel Terpilih:{' '}
                      {activeSchedule
                        ? `${activeSchedule.subjectName} — ${activeSchedule.className}`
                        : teacherClassName || 'Pembelajaran Umum'}
                    </p>
                    {journalFeedback && (
                      <div className="rounded-md border border-[#66BB6A] bg-[#E8F5E9] px-3 py-2 text-xs text-[#1B5E20]">
                        {journalFeedback}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Materi Pelajaran *</span>
                        <input
                          type="text"
                          required
                          value={journalMaterial}
                          onChange={(e) => setJournalMaterial(e.target.value)}
                          placeholder="Contoh: Pecahan Senilai"
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                        />
                      </label>
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Tujuan Pembelajaran</span>
                        <input
                          type="text"
                          value={journalObjective}
                          onChange={(e) => setJournalObjective(e.target.value)}
                          placeholder="Contoh: Siswa mampu membandingkan pecahan"
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                        />
                      </label>
                      <label className="text-xs text-[#546E7A] space-y-1 sm:col-span-2">
                        <span className="font-medium">Aktivitas Pembelajaran</span>
                        <input
                          type="text"
                          value={journalActivity}
                          onChange={(e) => setJournalActivity(e.target.value)}
                          placeholder="Contoh: Diskusi kelompok dan latihan soal"
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                        />
                      </label>
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Kendala (jika ada)</span>
                        <input
                          type="text"
                          value={journalObstacle}
                          onChange={(e) => setJournalObstacle(e.target.value)}
                          placeholder="-"
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                        />
                      </label>
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Tindak Lanjut</span>
                        <input
                          type="text"
                          value={journalFollowUp}
                          onChange={(e) => setJournalFollowUp(e.target.value)}
                          placeholder="Contoh: Penguatan latihan di rumah"
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingJournal}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingJournal ? 'Menyimpan...' : 'Simpan Jurnal Pelajaran'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}

          {/* ── GURU TAHFIZ ── */}
          {isTahfizWorkspace && (
            <div className="space-y-4">
              {myTahfizSchedulesToday.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#546E7A]">
                    Jadwal Tahfiz Anda · {todayDay}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {myTahfizSchedulesToday.map((sch) => (
                      <div
                        key={sch.id}
                        className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#546E7A] font-mono">
                          <span>
                            {sch.startTime}–{sch.endTime}
                          </span>
                          <span className="font-sans font-semibold text-[#37474F]">
                            {sch.className}
                          </span>
                        </div>
                        <p className="font-semibold text-[#263238] mt-0.5 truncate">
                          {sch.subjectName}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-[#37474F]">
                <div className="flex flex-wrap items-center gap-2">
                  <span>Halaqah Diampu:</span>
                  {myTahfizGroups.length === 0 ? (
                    <strong className="text-[#E65100]">Belum Ada Halaqah Ditugaskan</strong>
                  ) : (
                    myTahfizGroups.map((g) => {
                      const active = activeTahfizGroup?.id === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedTahfizGroupId(g.id);
                            setThfStudentId('');
                          }}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#546E7A] bg-[#546E7A] text-white'
                              : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                          }`}
                        >
                          {g.name} ({g.studentIds.length})
                        </button>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tahfiz')}
                  className="font-medium text-[#546E7A] hover:underline"
                >
                  Lihat Laporan Halaqah Saya →
                </button>
              </div>

              {myTahfizGroups.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#FFB74D] bg-[#FFF8E1] p-6 text-center text-xs text-[#5D4037]">
                  Belum ada halaqah Tahfiz yang ditugaskan kepada Anda. Hubungi Administrator untuk
                  menambahkan Anda sebagai guru pengampu pada menu{' '}
                  <strong>Manajemen Akademik → Kelas Tahfiz</strong>.
                </div>
              ) : (
                <>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setTahfizTab('setoran')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    tahfizTab === 'setoran'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Input Setoran Siswa
                </button>
                <button
                  type="button"
                  onClick={() => setTahfizTab('attendance')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    tahfizTab === 'attendance'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Checklist Kehadiran Halaqah
                </button>
                <button
                  type="button"
                  onClick={() => setTahfizTab('history')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    tahfizTab === 'history'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Setoran Hari Ini ({myTodayTahfizRecords.length})
                </button>
              </div>

              {tahfizTab === 'setoran' && (
                <form
                  onSubmit={(e) => void handleSaveTahfizSubmit(e)}
                  className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA]/60 p-4 space-y-3"
                >
                  {thfError && (
                    <div className="rounded-md bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                      {thfError}
                    </div>
                  )}
                  {thfFeedback && (
                    <div className="rounded-md border border-[#66BB6A] bg-[#E8F5E9] px-3 py-2 text-xs text-[#1B5E20]">
                      {thfFeedback}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="text-xs text-[#546E7A] space-y-1 lg:col-span-2">
                      <span className="block font-medium">Siswa Halaqah (Cari) *</span>
                      <SearchableSelect
                        value={thfStudentId || myTahfizStudents[0]?.id || ''}
                        onChange={setThfStudentId}
                        options={myTahfizStudentOptions}
                        placeholder="Cari & pilih siswa halaqah..."
                        searchPlaceholder="Ketik nama, NISN, atau kelas..."
                        ariaLabel="Pilih siswa halaqah"
                      />
                    </div>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Jenis Setoran</span>
                      <select
                        value={thfActivityType}
                        onChange={(e) => {
                          const nextType = e.target.value as TahfizActivityType;
                          setThfActivityType(nextType);
                          if (nextType === 'Murajaah' && !thfSurahEnd) setThfSurahEnd(thfSurah);
                        }}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        <option value="Ziyadah">Ziyadah (Hafalan Baru)</option>
                        <option value="Murajaah">Murajaah (Lintas Surat)</option>
                        <option value="Tasmi'">Tasmi'</option>
                        <option value="Pengulangan">Pengulangan</option>
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Ayat Awal</span>
                        <input
                          type="number"
                          min={1}
                          value={thfAyatStart}
                          onChange={(e) => setThfAyatStart(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238] tabular-nums"
                        />
                      </label>
                      <label className="text-xs text-[#546E7A] space-y-1">
                        <span className="font-medium">Ayat Akhir</span>
                        <input
                          type="number"
                          min={1}
                          value={thfAyatEnd}
                          onChange={(e) => setThfAyatEnd(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238] tabular-nums"
                        />
                      </label>
                    </div>
                    <div className="text-xs text-[#546E7A] space-y-1 lg:col-span-2">
                      <span className="block font-medium">
                        {thfActivityType === 'Murajaah' ? 'Surat Awal (114 Surat) *' : 'Surat (114 Surat / 30 Juz) *'}
                      </span>
                      <SearchableSelect
                        value={thfSurah}
                        onChange={(val) => {
                          setThfSurah(val);
                          if (thfActivityType !== 'Murajaah') setThfSurahEnd(val);
                        }}
                        options={SURAH_OPTIONS}
                        placeholder="Cari surat (1–114 / Juz)..."
                        searchPlaceholder="cth: Al-Mulk, 78, atau Juz 30..."
                        ariaLabel="Pilih surat Al-Qur'an"
                      />
                    </div>
                    {thfActivityType === 'Murajaah' && (
                      <div className="text-xs text-[#546E7A] space-y-1 lg:col-span-2">
                        <span className="block font-medium">Sampai Surat (Akhir Murajaah) *</span>
                        <SearchableSelect
                          value={thfSurahEnd}
                          onChange={setThfSurahEnd}
                          options={SURAH_OPTIONS}
                          placeholder="Cari surat akhir murajaah..."
                          searchPlaceholder="cth: An-Nas, 114, atau Juz 30..."
                          ariaLabel="Pilih surat akhir murajaah"
                        />
                      </div>
                    )}
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Kelancaran (0–100) *</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={thfFluency}
                        onChange={(e) => setThfFluency(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-mono text-[#263238] tabular-nums"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Tajwid (0–100) *</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={thfTajwid}
                        onChange={(e) => setThfTajwid(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-mono text-[#263238] tabular-nums"
                      />
                    </label>
                  </div>

                  {/* Auto calculated result */}
                  <div className="rounded-lg border border-[#CFD8DC] bg-white p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs">
                      <span>
                        Nilai Angka:{' '}
                        <strong className="font-mono text-sm text-[#263238]">
                          {tahfizAutoEval.score}
                        </strong>
                      </span>
                      <span>
                        Nilai Huruf:{' '}
                        <strong className="font-mono text-sm text-[#263238]">
                          {tahfizAutoEval.letterGrade}
                        </strong>
                      </span>
                    </div>
                    <span
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        tahfizAutoEval.status === 'Lulus dan Melanjutkan'
                          ? 'bg-[#66BB6A]/20 text-[#1B5E20]'
                          : 'bg-[#EF5350]/15 text-[#C62828]'
                      }`}
                    >
                      Status: {tahfizAutoEval.status}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                    <label className="text-xs text-[#546E7A] space-y-1 flex-1">
                      <span className="font-medium">Catatan Evaluasi Guru</span>
                      <input
                        type="text"
                        value={thfNote}
                        onChange={(e) => setThfNote(e.target.value)}
                        placeholder="Catatan tajwid, kelancaran, atau target murajaah berikutnya..."
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      />
                    </label>
                    <div className="flex gap-2">
                      {editingTahfizId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTahfizId(null);
                            setThfNote('');
                          }}
                          className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#546E7A]"
                        >
                          Batal
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingThf || myTahfizStudents.length === 0}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingThf
                          ? 'Menyimpan...'
                          : editingTahfizId
                            ? 'Perbarui Setoran'
                            : 'Simpan Setoran'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {tahfizTab === 'attendance' &&
                (onSaveAttendanceBatch ? (
                  <SessionAttendanceChecklist
                    program="Tahfiz"
                    subjectOrGroup={activeTahfizGroup?.name || 'Halaqah Tahfiz'}
                    date={workspaceDate}
                    students={myTahfizStudents}
                    existingRecords={allSessionAttendance}
                    teacherName={userName}
                    compact
                    onSaveBatch={onSaveAttendanceBatch}
                  />
                ) : (
                  <p className="text-xs text-[#78909C]">Checklist kehadiran belum tersedia.</p>
                ))}

              {tahfizTab === 'history' && (
                <div className="rounded-lg border border-[#CFD8DC] divide-y divide-[#ECEFF1] overflow-hidden">
                  {myTodayTahfizRecords.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[#78909C]">
                      Belum ada setoran tahfiz pada tanggal {workspaceDate}.
                    </p>
                  ) : (
                    myTodayTahfizRecords.map((rec) => {
                      const scoreVal = getTahfizScore(rec);
                      const grade = rec.letterGrade || mapScoreToLetterGrade(scoreVal);
                      const mod = canModifyRecordWithin24Hours(rec, isAdmin);
                      return (
                        <div key={rec.id} className="p-3.5 flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-[#263238]">
                              {rec.studentName} · {formatTahfizSurahRange(rec)}
                            </p>
                            <p className="text-[11px] text-[#546E7A] mt-0.5">
                              Kelancaran {rec.fluency} · Tajwid {rec.tajwid} ·{' '}
                              <strong>
                                {scoreVal} ({grade})
                              </strong>{' '}
                              ·{' '}
                              <span
                                className={
                                  rec.status === 'Mengulang' || rec.status === 'Harus Diulang'
                                    ? 'text-[#C62828] font-semibold'
                                    : 'text-[#2E7D32] font-semibold'
                                }
                              >
                                {rec.status}
                              </span>
                            </p>
                            {rec.note && (
                              <p className="text-[11px] text-[#78909C] mt-0.5">{rec.note}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {mod.allowed ? (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Edit setoran ${rec.studentName}`}
                                  onClick={() => {
                                    setEditingTahfizId(rec.id);
                                    setThfStudentId(rec.studentId);
                                    setThfActivityType(rec.activityType);
                                    setThfSurah(rec.surah);
                                    setThfSurahEnd(rec.surahEnd || rec.surah);
                                    setThfAyatStart(rec.ayatStart);
                                    setThfAyatEnd(rec.ayatEnd);
                                    setThfFluency(rec.fluency);
                                    setThfTajwid(rec.tajwid);
                                    setThfNote(rec.note || '');
                                    setTahfizTab('setoran');
                                  }}
                                  className="rounded p-1 text-[#546E7A] hover:bg-[#ECEFF1]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {onDeleteDoc && (
                                  <button
                                    type="button"
                                    aria-label={`Hapus setoran ${rec.studentName}`}
                                    onClick={() => void onDeleteDoc('tahfizRecords', rec.id)}
                                    className="rounded p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#546E7A]">
                                <Lock className="h-3 w-3" />
                                Terkunci
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
                </>
              )}
            </div>
          )}

          {/* ── GURU METODE UMMI ── */}
          {isUmmiWorkspace && (
            <div className="space-y-4">
              {myUmmiSchedulesToday.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#546E7A]">
                    Jadwal Metode Ummi Anda · {todayDay}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {myUmmiSchedulesToday.map((sch) => (
                      <div
                        key={sch.id}
                        className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#546E7A] font-mono">
                          <span>
                            {sch.startTime}–{sch.endTime}
                          </span>
                          <span className="font-sans font-semibold text-[#37474F]">
                            {sch.className}
                          </span>
                        </div>
                        <p className="font-semibold text-[#263238] mt-0.5 truncate">
                          {sch.subjectName}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-[#37474F]">
                <div className="flex flex-wrap items-center gap-2">
                  <span>Kelompok Diampu:</span>
                  {myUmmiGroups.length === 0 ? (
                    <strong className="text-[#E65100]">Belum Ada Kelompok Ditugaskan</strong>
                  ) : (
                    myUmmiGroups.map((g) => {
                      const active = activeUmmiGroup?.id === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedUmmiGroupId(g.id);
                            setUmmStudentId('');
                          }}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#546E7A] bg-[#546E7A] text-white'
                              : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                          }`}
                        >
                          {g.name} ({g.session || 'Sesi 1'}) · {g.studentIds.length}
                        </button>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('ummi')}
                  className="font-medium text-[#546E7A] hover:underline"
                >
                  Lihat Laporan Kelompok Saya →
                </button>
              </div>

              {myUmmiGroups.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#FFB74D] bg-[#FFF8E1] p-6 text-center text-xs text-[#5D4037]">
                  Belum ada kelompok Metode Ummi yang ditugaskan kepada Anda. Hubungi Administrator
                  untuk menambahkan Anda sebagai guru pengampu pada menu{' '}
                  <strong>Manajemen Akademik → Kelas Metode Ummi</strong>.
                </div>
              ) : (
                <>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setUmmiTab('setoran')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    ummiTab === 'setoran'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Input Perkembangan Ummi
                </button>
                <button
                  type="button"
                  onClick={() => setUmmiTab('attendance')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    ummiTab === 'attendance'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  Checklist Kehadiran Ummi
                </button>
                <button
                  type="button"
                  onClick={() => setUmmiTab('history')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    ummiTab === 'history'
                      ? 'border-[#546E7A] bg-[#546E7A] text-white'
                      : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Riwayat Hari Ini ({myTodayUmmiRecords.length})
                </button>
              </div>

              {ummiTab === 'setoran' && (
                <form
                  onSubmit={(e) => void handleSaveUmmiSubmit(e)}
                  className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA]/60 p-4 space-y-3"
                >
                  {ummError && (
                    <div className="rounded-md bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                      {ummError}
                    </div>
                  )}
                  {ummFeedback && (
                    <div className="rounded-md border border-[#66BB6A] bg-[#E8F5E9] px-3 py-2 text-xs text-[#1B5E20]">
                      {ummFeedback}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="text-xs text-[#546E7A] space-y-1 lg:col-span-2">
                      <span className="block font-medium">Siswa Kelompok Ummi (Cari) *</span>
                      <SearchableSelect
                        value={ummStudentId || myUmmiStudents[0]?.id || ''}
                        onChange={setUmmStudentId}
                        options={myUmmiStudentOptions}
                        placeholder="Cari & pilih siswa Ummi..."
                        searchPlaceholder="Ketik nama, NISN, atau kelas..."
                        ariaLabel="Pilih siswa metode ummi"
                      />
                    </div>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Jilid / Level *</span>
                      <select
                        value={ummVolume}
                        onChange={(e) => setUmmVolume(e.target.value)}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        {UMMI_VOLUMES.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Halaman *</span>
                      <input
                        type="number"
                        min={1}
                        max={604}
                        value={ummPage}
                        onChange={(e) => setUmmPage(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238] tabular-nums"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Kelancaran (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={ummFluency}
                        onChange={(e) => setUmmFluency(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-mono text-[#263238] tabular-nums"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Makhraj (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={ummMakhraj}
                        onChange={(e) => setUmmMakhraj(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-mono text-[#263238] tabular-nums"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Tajwid (0–100)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={ummTajwid}
                        onChange={(e) => setUmmTajwid(Number(e.target.value))}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-mono text-[#263238] tabular-nums"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Status Kelancaran</span>
                      <select
                        value={ummStatus}
                        onChange={(e) => setUmmStatus(e.target.value as UmmiStatus)}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        <option value="Lancar">Lancar</option>
                        <option value="Cukup Lancar">Cukup Lancar</option>
                        <option value="Belum Lancar">Belum Lancar</option>
                        <option value="Perlu Pengulangan">Perlu Pengulangan</option>
                        <option value="Siap Naik Jilid">Siap Naik Jilid</option>
                        <option value="Lulus">Lulus</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Materi Bacaan</span>
                      <input
                        type="text"
                        value={ummMaterial}
                        onChange={(e) => setUmmMaterial(e.target.value)}
                        placeholder="cth: Mad Asli & Ghunnah"
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      />
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Catatan Evaluasi Guru</span>
                      <input
                        type="text"
                        value={ummNote}
                        onChange={(e) => setUmmNote(e.target.value)}
                        placeholder="Saran latihan bacaan untuk wali murid..."
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-xs text-[#546E7A]">
                      Rata-rata Nilai:{' '}
                      <strong className="font-mono text-[#263238]">
                        {Math.round(((ummFluency + ummMakhraj + ummTajwid) / 3) * 10) / 10}
                      </strong>
                    </p>
                    <div className="flex gap-2">
                      {editingUmmiId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingUmmiId(null);
                            setUmmNote('');
                            setUmmMaterial('');
                          }}
                          className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#546E7A]"
                        >
                          Batal
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={savingUmm || myUmmiStudents.length === 0}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60 whitespace-nowrap"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingUmm
                          ? 'Menyimpan...'
                          : editingUmmiId
                            ? 'Perbarui Perkembangan Ummi'
                            : 'Simpan Perkembangan Ummi'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {ummiTab === 'attendance' &&
                (onSaveAttendanceBatch ? (
                  <SessionAttendanceChecklist
                    program="Ummi"
                    subjectOrGroup={activeUmmiGroup?.name || 'Kelompok Metode Ummi'}
                    date={workspaceDate}
                    students={myUmmiStudents}
                    existingRecords={allSessionAttendance}
                    teacherName={userName}
                    compact
                    onSaveBatch={onSaveAttendanceBatch}
                  />
                ) : (
                  <p className="text-xs text-[#78909C]">Checklist kehadiran belum tersedia.</p>
                ))}

              {ummiTab === 'history' && (
                <div className="rounded-lg border border-[#CFD8DC] divide-y divide-[#ECEFF1] overflow-hidden">
                  {myTodayUmmiRecords.length === 0 ? (
                    <p className="p-6 text-center text-xs text-[#78909C]">
                      Belum ada penilaian Metode Ummi pada tanggal {workspaceDate}.
                    </p>
                  ) : (
                    myTodayUmmiRecords.map((rec) => {
                      const mod = canModifyRecordWithin24Hours(rec, isAdmin);
                      return (
                        <div key={rec.id} className="p-3.5 flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-[#263238]">
                              {rec.studentName} · {rec.volume} Hal. {rec.page}
                            </p>
                            <p className="text-[11px] text-[#546E7A] mt-0.5">
                              {rec.material} · Nilai{' '}
                              <strong className="font-mono">{rec.score}</strong> ·{' '}
                              <span
                                className={
                                  rec.status === 'Siap Naik Jilid' || rec.status === 'Lulus'
                                    ? 'text-[#2E7D32] font-semibold'
                                    : rec.status === 'Perlu Pengulangan' || rec.status === 'Belum Lancar'
                                      ? 'text-[#C62828] font-semibold'
                                      : 'text-[#37474F] font-semibold'
                                }
                              >
                                {rec.status}
                              </span>
                            </p>
                            {rec.note && (
                              <p className="text-[11px] text-[#78909C] mt-0.5">{rec.note}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {mod.allowed ? (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Edit ummi ${rec.studentName}`}
                                  onClick={() => {
                                    setEditingUmmiId(rec.id);
                                    setUmmStudentId(rec.studentId);
                                    setUmmVolume(rec.volume);
                                    setUmmPage(rec.page);
                                    setUmmMaterial(rec.material || '');
                                    setUmmFluency(rec.fluency);
                                    setUmmMakhraj(rec.makhraj);
                                    setUmmTajwid(rec.tajwid);
                                    setUmmStatus(rec.status);
                                    setUmmNote(rec.note || '');
                                    setUmmiTab('setoran');
                                  }}
                                  className="rounded p-1 text-[#546E7A] hover:bg-[#ECEFF1]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {onDeleteDoc && (
                                  <button
                                    type="button"
                                    aria-label={`Hapus ummi ${rec.studentName}`}
                                    onClick={() => void onDeleteDoc('ummiRecords', rec.id)}
                                    className="rounded p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#546E7A]">
                                <Lock className="h-3 w-3" />
                                Terkunci
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
                </>
              )}
            </div>
          )}

          {/* ── GURU DINIYAH ── */}
          {isDiniyahWorkspace && (
            <div className="space-y-4">
              {myDiniyahSchedulesToday.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#546E7A]">
                    Jadwal Diniyah Anda · {todayDay}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {myDiniyahSchedulesToday.map((sch) => (
                      <button
                        key={sch.id}
                        type="button"
                        onClick={() => {
                          setDiniyahSelectedClass(sch.className);
                          if (sch.subjectName) setDiniyahSubject(sch.subjectName);
                        }}
                        className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                          activeDiniyahClass === sch.className
                            ? 'border-[#546E7A] bg-[#ECEFF1]/70'
                            : 'border-[#CFD8DC] bg-white hover:border-[#90A4AE]'
                        }`}
                      >
                        <p className="text-[11px] font-medium text-[#546E7A] tabular-nums">
                          {sch.startTime}–{sch.endTime} · {sch.className}
                        </p>
                        <p className="text-xs font-semibold text-[#263238] truncate mt-0.5">
                          {sch.subjectName}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!hasDiniyahScheduleToday ? (
                <div
                  role="status"
                  className="rounded-lg border border-dashed border-[#CFD8DC] bg-[#F5F7FA] p-5 text-center space-y-1.5"
                >
                  <Lock className="mx-auto h-5 w-5 text-[#78909C]" />
                  <p className="text-xs font-semibold text-[#37474F]">
                    Tidak ada jadwal mengajar Diniyah pada hari {todayDay}.
                  </p>
                  <p className="text-[11px] text-[#78909C]">
                    Kehadiran dan input jurnal dikunci otomatis untuk kelas yang tidak memiliki jadwal pada hari ini.
                    {diniyahAssignedSubjects.length > 0
                      ? ` Mapel penugasan Anda: ${diniyahAssignedSubjects.join(', ')}.`
                      : ' Pastikan Admin telah mengatur Penugasan Guru & Jadwal Pelajaran Anda.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Kelas Aktif Hari {todayDay}</span>
                      <select
                        aria-label="Kelas aktif Diniyah"
                        value={activeDiniyahClass}
                        onChange={(e) => {
                          const nextCls = e.target.value;
                          setDiniyahSelectedClass(nextCls);
                          const schForCls = myDiniyahSchedulesToday.find(
                            (s) => s.className === nextCls,
                          );
                          if (schForCls?.subjectName) {
                            setDiniyahSubject(schForCls.subjectName);
                          }
                        }}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        {diniyahActiveClasses.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Mata Pelajaran Diniyah (Sesuai Penugasan)</span>
                      <select
                        aria-label="Mata pelajaran Diniyah aktif"
                        value={effectiveDiniyahSubject}
                        onChange={(e) => setDiniyahSubject(e.target.value)}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        {diniyahAssignedSubjects.length === 0 ? (
                          <option value="">Belum ada mapel penugasan</option>
                        ) : (
                          diniyahAssignedSubjects.map((subj) => (
                            <option key={subj} value={subj}>
                              {subj}
                            </option>
                          ))
                        )}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDiniyahTab('attendance')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        diniyahTab === 'attendance'
                          ? 'border-[#546E7A] bg-[#546E7A] text-white'
                          : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                      }`}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Checklist Kehadiran ({activeDiniyahStudents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiniyahTab('journal')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        diniyahTab === 'journal'
                          ? 'border-[#546E7A] bg-[#546E7A] text-white'
                          : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                      }`}
                    >
                      <NotebookPen className="h-3.5 w-3.5" />
                      Input Jurnal Diniyah
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiniyahTab('students')}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        diniyahTab === 'students'
                          ? 'border-[#546E7A] bg-[#546E7A] text-white'
                          : 'border-[#CFD8DC] bg-white text-[#37474F] hover:bg-[#ECEFF1]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Daftar Siswa ({activeDiniyahStudents.length})
                    </button>
                  </div>

                  {diniyahTab === 'attendance' &&
                    (onSaveAttendanceBatch ? (
                      <SessionAttendanceChecklist
                        program="Diniyah"
                        subjectOrGroup={`${effectiveDiniyahSubject} (${activeDiniyahClass})`}
                        date={workspaceDate}
                        students={activeDiniyahStudents}
                        existingRecords={allSessionAttendance}
                        teacherName={userName}
                        compact
                        onSaveBatch={onSaveAttendanceBatch}
                      />
                    ) : (
                      <p className="text-xs text-[#78909C]">Checklist kehadiran belum tersedia.</p>
                    ))}

                  {diniyahTab === 'journal' && (
                    <form
                      onSubmit={(e) => void handleSaveJournalSubmit(e, 'diniyah')}
                      className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA]/60 p-4 space-y-3"
                    >
                      <p className="text-xs font-semibold text-[#263238]">
                        Jurnal Diniyah: {effectiveDiniyahSubject} — {activeDiniyahClass}
                      </p>
                      {journalFeedback && (
                        <div className="rounded-md border border-[#66BB6A] bg-[#E8F5E9] px-3 py-2 text-xs text-[#1B5E20]">
                          {journalFeedback}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="text-xs text-[#546E7A] space-y-1">
                          <span className="font-medium">Materi Pelajaran *</span>
                          <input
                            type="text"
                            required
                            value={journalMaterial}
                            onChange={(e) => setJournalMaterial(e.target.value)}
                            placeholder="Contoh: Tata Cara Wudhu"
                            className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                          />
                        </label>
                        <label className="text-xs text-[#546E7A] space-y-1">
                          <span className="font-medium">Tujuan Pembelajaran</span>
                          <input
                            type="text"
                            value={journalObjective}
                            onChange={(e) => setJournalObjective(e.target.value)}
                            className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                          />
                        </label>
                        <label className="text-xs text-[#546E7A] space-y-1 sm:col-span-2">
                          <span className="font-medium">Aktivitas / Ringkasan</span>
                          <input
                            type="text"
                            value={journalActivity}
                            onChange={(e) => setJournalActivity(e.target.value)}
                            className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingJournal || !effectiveDiniyahSubject}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingJournal ? 'Menyimpan...' : 'Simpan Jurnal Diniyah'}
                        </button>
                      </div>
                    </form>
                  )}

                  {diniyahTab === 'students' && (
                    <div className="rounded-lg border border-[#CFD8DC] divide-y divide-[#ECEFF1] overflow-hidden">
                      {activeDiniyahStudents.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[#78909C]">
                          Tidak ada siswa aktif di kelas {activeDiniyahClass}.
                        </p>
                      ) : (
                        activeDiniyahStudents.map((s) => (
                          <div key={s.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                            <div>
                              <p className="font-medium text-[#263238]">{s.name}</p>
                              <p className="text-[11px] text-[#78909C]">
                                NISN: {s.nisn || s.nis} · {s.className}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigate('diniyah')}
                              className="text-[11px] font-medium text-[#546E7A] hover:underline"
                            >
                              Input Nilai
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between text-[#546E7A]">
            <span className="text-xs font-medium">Siswa Aktif</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-[#263238] tabular-nums">
            {activeStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#78909C] tabular-nums">
            {data.classes.length} rombel · {data.teachers.length} guru
          </p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between text-[#546E7A]">
            <span className="text-xs font-medium">Hadir Hari Ini</span>
            <CheckCircle2 className="h-4 w-4 text-[#66BB6A]" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-[#263238] tabular-nums">{presentCount}</p>
          <p className="mt-1 text-xs text-[#78909C] tabular-nums">
            {lateCount} terlambat · {absentCount} belum hadir
          </p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between text-[#546E7A]">
            <span className="text-xs font-medium">Setoran Tahfiz</span>
            <BookOpen className="h-4 w-4 text-[#64B5F6]" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-[#263238] tabular-nums">
            {data.tahfizRecords.length}
          </p>
          <p className="mt-1 text-xs text-[#78909C] tabular-nums">{repeatTahfiz} mengulang</p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between text-[#546E7A]">
            <span className="text-xs font-medium">Laporan Guru</span>
            <FileText className="h-4 w-4 text-[#FFB74D]" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-[#263238] tabular-nums">
            {sentReports}/{Math.max(1, data.monthlyReports.length)}
          </p>
          <p className="mt-1 text-xs text-[#78909C] tabular-nums">
            {pendingReports} menunggu tinjauan
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#263238]">Perkembangan Skor Tahfiz</h2>
              <p className="text-xs text-[#78909C]">Rata-rata Kelancaran & Tajwid setoran terbaru</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tahfiz')}
              className="text-xs font-medium text-[#546E7A] hover:text-[#263238] whitespace-nowrap"
            >
              Lihat semua
            </button>
          </div>
          {tahfizChartData.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-lg bg-[#F5F7FA] text-xs text-[#78909C]">
              Belum ada data setoran tahfiz untuk ditampilkan.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tahfizChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF1" />
                  <XAxis dataKey="nama" tick={{ fontSize: 12, fill: '#546E7A' }} />
                  <YAxis domain={[50, 100]} tick={{ fontSize: 12, fill: '#546E7A' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="skor"
                    name="Rata-rata Skor"
                    stroke="#546E7A"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#64B5F6' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#263238]">
                {academicChartData.length > 0
                  ? 'Rata-Rata Nilai Akademik per Mapel'
                  : 'Distribusi Jilid Metode Ummi'}
              </h2>
              <p className="text-xs text-[#78909C]">Rekap capaian berdasarkan input guru</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(academicChartData.length > 0 ? 'academics' : 'ummi')}
              className="text-xs font-medium text-[#546E7A] hover:text-[#263238] whitespace-nowrap"
            >
              Kelola
            </button>
          </div>
          {academicChartData.length === 0 && ummiChartData.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-lg bg-[#F5F7FA] text-xs text-[#78909C]">
              Belum ada data nilai akademik atau Metode Ummi.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    academicChartData.length > 0
                      ? academicChartData.map((item) => ({ label: item.mapel, value: item.rata }))
                      : ummiChartData.map((item) => ({ label: item.volume, value: item.jumlah }))
                  }
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF1" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#546E7A' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#546E7A' }} />
                  <Tooltip />
                  <Bar
                    dataKey="value"
                    name={academicChartData.length > 0 ? 'Rata-rata Nilai' : 'Jumlah Siswa'}
                    fill="#546E7A"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#263238]">Laporan & Pesan Terbaru</h2>
            <button
              type="button"
              onClick={() => onNavigate('communication')}
              className="text-xs font-medium text-[#546E7A] hover:text-[#263238]"
            >
              Buka Komunikasi
            </button>
          </div>
          {data.messages.length === 0 && data.monthlyReports.length === 0 ? (
            <p className="text-xs text-[#78909C] py-6 text-center">
              Belum ada pesan atau laporan bulanan terbaru.
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFF1]">
              {data.messages.slice(0, 3).map((msg) => (
                <div key={msg.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[#263238] truncate">{msg.senderName}</p>
                    <span className="text-xs text-[#78909C] whitespace-nowrap">
                      {msg.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#546E7A] line-clamp-2">{msg.body}</p>
                </div>
              ))}
              {data.monthlyReports.slice(0, 2).map((rep) => (
                <div key={rep.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[#263238] truncate">
                      Laporan {rep.field} · {rep.teacherName}
                    </p>
                    <span className="text-xs font-medium text-[#546E7A] whitespace-nowrap">
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#78909C]">
                    {rep.month} {rep.year} · {rep.targetGroup}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#263238]">Agenda Sekolah Terdekat</h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-medium text-[#546E7A] hover:text-[#263238]"
            >
              Buka Kalender
            </button>
          </div>
          {data.calendarEvents.length === 0 ? (
            <p className="text-xs text-[#78909C] py-6 text-center">
              Belum ada agenda terjadwal. Tambahkan melalui menu Kalender Akademik.
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFF1]">
              {data.calendarEvents.slice(0, 4).map((ev) => (
                <div key={ev.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#263238] truncate">{ev.title}</p>
                    <p className="mt-0.5 text-xs text-[#78909C]">
                      {ev.location} · {ev.category}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-1 text-xs text-[#546E7A] tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{ev.date}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Lapor Harian (Umum + opsional kejadian siswa) */}
      {laporModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Lapor Harian"
        >
          <form
            onSubmit={(e) => void handleSaveLaporHarian(e)}
            className="w-full max-w-lg rounded-xl bg-white shadow-2xl border border-[#CFD8DC] overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-[#ECEFF1] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-[#263238]">
                  Lapor Harian — {workspaceDate}
                </h3>
                <p className="text-[11px] text-[#78909C]">
                  Catat perkembangan kelas secara umum. Pilih siswa hanya jika terdapat kejadian
                  khusus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLaporModalOpen(false)}
                aria-label="Tutup modal lapor harian"
                className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <label className="block text-xs text-[#546E7A] space-y-1">
                <span className="font-medium">Laporan Perkembangan Umum / Kronologi *</span>
                <textarea
                  required
                  rows={3}
                  value={laporNote}
                  onChange={(e) => setLaporNote(e.target.value)}
                  placeholder="Tuliskan perkembangan belajar, suasana kelas, atau catatan kejadian..."
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
                />
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-[#263238]">
                <input
                  type="checkbox"
                  checked={laporHasIncident}
                  onChange={(e) => setLaporHasIncident(e.target.checked)}
                />
                Ada kejadian khusus siswa? (Centang untuk memilih nama siswa)
              </label>

              {laporHasIncident && (
                <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3.5 space-y-3">
                  {isDiniyahWorkspace && (
                    <label className="block text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Pilih Kelas (Aktif Hari {todayDay})</span>
                      <select
                        value={laporEffectiveClass}
                        onChange={(e) => {
                          setLaporIncidentClass(e.target.value);
                          setLaporStudentId('');
                        }}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                      >
                        {diniyahActiveClasses.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block text-xs text-[#546E7A] space-y-1">
                    <span className="font-medium">Nama Siswa *</span>
                    <select
                      required
                      value={laporStudentId || laporStudentOptions[0]?.id || ''}
                      onChange={(e) => setLaporStudentId(e.target.value)}
                      className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                    >
                      {laporStudentOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.className})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Kategori Kejadian</span>
                      <select
                        value={laporCategory}
                        onChange={(e) => setLaporCategory(e.target.value as IncidentCategory)}
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs text-[#263238]"
                      >
                        <option>Prestasi</option>
                        <option>Perilaku Positif</option>
                        <option>Pelanggaran Kedisiplinan</option>
                        <option>Konflik Antarsiswa</option>
                        <option>Permasalahan Pembelajaran</option>
                        <option>Kesehatan / Keselamatan</option>
                        <option>Lainnya</option>
                      </select>
                    </label>
                    <label className="block text-xs text-[#546E7A] space-y-1">
                      <span className="font-medium">Tindakan Awal</span>
                      <input
                        type="text"
                        value={laporAction}
                        onChange={(e) => setLaporAction(e.target.value)}
                        placeholder="Pendampingan / teguran lisan..."
                        className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs text-[#263238]"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#37474F]">
                    <input
                      type="checkbox"
                      checked={laporSharedWithParent}
                      onChange={(e) => setLaporSharedWithParent(e.target.checked)}
                    />
                    Setujui untuk dibagikan kepada Orang Tua
                  </label>
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#ECEFF1] px-5 py-3.5 bg-[#F5F7FA]">
              <button
                type="button"
                onClick={() => setLaporModalOpen(false)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingLapor}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingLapor ? 'Menyimpan...' : 'Simpan Laporan Harian'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
