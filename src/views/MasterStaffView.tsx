import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckSquare, MessageCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type {
  AcademicYear,
  ClassRoom,
  CoordinatorRole,
  DayOfWeek,
  DutyScheduleItem,
  LessonScheduleItem,
  ManagedUser,
  ProgramGroup,
  Student,
  Subject,
  Teacher,
  TeacherAccessType,
  TeacherAssignment,
  UserRole,
} from '../types';
import { ROLE_LABELS, TEACHER_ACCESS_LABELS } from '../types';
import {
  DINIYAH_SUBJECT_OPTIONS,
  UMMI_SESSIONS,
  WEEKDAY_COLUMNS,
  buildClassScheduleMatrix,
  detectScheduleConflict,
  findDuplicateProgramStudents,
  getAvailableStudentsForProgramGroup,
  matchesTeacherName,
  resolveDefaultTeacherForScheduleSubject,
} from '../utils/academic';
import {
  buildWhatsAppCredentialsMessage,
  buildWhatsAppDirectUrl,
  getTeacherCredentials,
  loadPreferredWhatsAppMode,
} from '../utils/schoolUtils';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { WhatsAppBulkModal, type WhatsAppRecipient } from '../components/WhatsAppBulkModal';

const DAYS_OF_WEEK: DayOfWeek[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const COORDINATOR_ROLE_OPTIONS: CoordinatorRole[] = [
  'koordinator_akademik',
  'koordinator_tahfiz',
  'koordinator_ummi',
  'koordinator_diniyah',
  'koordinator_kesiswaan',
];

const ASSIGNMENT_ROLE_OPTIONS: Array<{ key: TeacherAccessType; label: string; hint: string }> = [
  { key: 'guru_umum', label: 'Guru Kelas', hint: 'Pilih kelas yang diampu sebagai wali kelas' },
  { key: 'guru_mapel', label: 'Guru Mapel', hint: 'Isi/pilih mata pelajaran yang diajarkan' },
  { key: 'guru_diniyah', label: 'Guru Diniyah', hint: 'Pilih mapel Diniyah & kelas yang diajar' },
  { key: 'guru_tahfiz', label: 'Guru Tahfiz', hint: 'Pembagian siswa diatur di Manajemen Akademik' },
  { key: 'guru_ummi', label: 'Guru Metode Ummi', hint: 'Pembagian siswa diatur di Manajemen Akademik' },
  {
    key: 'koordinator',
    label: 'Koordinator (Tambahan)',
    hint: 'Mengikuti akun guru — pilih bidang koordinasi di bawah',
  },
];

const toggleItem = <T,>(arr: T[], item: T): T[] =>
  arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

interface MasterStaffViewProps {
  mode: 'teachers' | 'classes';
  teachers: Teacher[];
  students?: Student[];
  classes: ClassRoom[];
  subjects: Subject[];
  academicYears: AcademicYear[];
  assignments: TeacherAssignment[];
  lessonSchedules?: LessonScheduleItem[];
  programGroups?: ProgramGroup[];
  dutySchedules?: DutyScheduleItem[];
  managedUsers?: ManagedUser[];
  schoolName?: string;
  activeAcademicYear?: string;
  activeSemester?: 'Ganjil' | 'Genap';
  readOnly?: boolean;
  onSaveDoc: (col: string, id: string, data: Record<string, unknown>) => Promise<void>;
  onDeleteDoc: (col: string, id: string) => Promise<void>;
  onAssignStudentsToClass?: (classId: string, className: string, studentIds: string[]) => Promise<void>;
  onSaveProgramGroup?: (group: ProgramGroup) => Promise<void>;
  onSaveTeacherAssignment?: (assignment: TeacherAssignment) => Promise<void>;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const MasterStaffView: React.FC<MasterStaffViewProps> = ({
  mode,
  teachers,
  students = [],
  classes,
  subjects,
  academicYears,
  assignments,
  lessonSchedules = [],
  programGroups = [],
  dutySchedules = [],
  managedUsers = [],
  schoolName = 'SD Islam Al Ikhlash',
  activeAcademicYear,
  activeSemester = 'Ganjil',
  readOnly = false,
  onSaveDoc,
  onDeleteDoc,
  onAssignStudentsToClass,
  onSaveProgramGroup,
  onSaveTeacherAssignment,
  onNotify,
}) => {
  const effectiveYear =
    activeAcademicYear || academicYears.find((y) => y.isActive)?.name || '2026/2027';

  const [tab, setTab] = useState<
    'teachers' | 'assignments' | 'duty' | 'classes' | 'tahfiz_groups' | 'ummi_groups' | 'subjects' | 'schedules'
  >(mode === 'teachers' ? 'teachers' : 'classes');
  const [confirmDel, setConfirmDel] = useState<{ col: string; id: string; label: string } | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  useEffect(() => {
    setTab(mode === 'teachers' ? 'teachers' : 'classes');
    setFormError(null);
    setFormSuccess(null);
  }, [mode]);

  // 1. Data Guru (Identitas saja)
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    nip: '',
    name: '',
    email: '',
    phone: '',
    address: '',
    active: true,
  });

  // 2. Penugasan Guru (Dropdown guru + multi-checklist termasuk Koordinator)
  const [editingAssignId, setEditingAssignId] = useState<string | null>(null);
  const [assignForm, setAssignForm] = useState<{
    teacherId: string;
    selectedRoles: TeacherAccessType[];
    homeroomClassId: string;
    mapelInput: string;
    assignedSubjects: string[];
    diniyahSubjects: string[];
    diniyahClasses: string[];
    coordinatorRoles: CoordinatorRole[];
    period: string;
    active: boolean;
  }>({
    teacherId: teachers[0]?.id ?? '',
    selectedRoles: [],
    homeroomClassId: classes[0]?.id ?? '',
    mapelInput: '',
    assignedSubjects: [],
    diniyahSubjects: [],
    diniyahClasses: [],
    coordinatorRoles: ['koordinator_akademik'],
    period: `Semester ${activeSemester} ${effectiveYear}`,
    active: true,
  });

  // 3. Jadwal Piket
  const [editingDutyId, setEditingDutyId] = useState<string | null>(null);
  const [dutyForm, setDutyForm] = useState<{
    teacherId: string;
    days: DayOfWeek[];
    note: string;
    active: boolean;
  }>({
    teacherId: teachers[0]?.id ?? '',
    days: ['Senin'],
    note: '',
    active: true,
  });

  // 1. Data Guru WA modal
  const [showTeacherWaModal, setShowTeacherWaModal] = useState(false);

  // 4. Kelas / Rombel + Pilih Siswa (with search)
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [rombelStudentSearch, setRombelStudentSearch] = useState('');
  const [classForm, setClassForm] = useState({
    name: '',
    level: '1',
    homeroomTeacher: '',
    room: '',
    capacity: 28,
    studentIds: [] as string[],
  });

  const teacherWaRecipients = useMemo<WhatsAppRecipient[]>(
    () =>
      teachers.map((t) => {
        const creds = getTeacherCredentials(t, managedUsers);
        return {
          id: t.id,
          name: t.name,
          subtitle: t.nip ? `NIP: ${t.nip}` : (t.email || 'Guru'),
          phone: t.phone || '',
          username: creds.username,
          password: creds.password,
        };
      }),
    [teachers, managedUsers],
  );

  const filteredRombelStudents = useMemo(() => {
    const q = rombelStudentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q) ||
        (s.nis || '').toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q),
    );
  }, [students, rombelStudentSearch]);

  // 5. Kelompok Tahfiz & Metode Ummi
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupStudentSearch, setGroupStudentSearch] = useState('');
  const [groupForm, setGroupForm] = useState<{
    name: string;
    session: 'Sesi 1' | 'Sesi 2' | 'Sesi 3';
    teacherId: string;
    studentIds: string[];
    note: string;
  }>({
    name: '',
    session: 'Sesi 1',
    teacherId: teachers[0]?.id ?? '',
    studentIds: [],
    note: '',
  });

  // 6. Mata Pelajaran (Tambah & Edit)
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subjectForm, setSubjectForm] = useState({
    code: '',
    name: '',
    category: 'Umum' as Subject['category'],
    kkm: 75,
  });

  // 7. Jadwal Pelajaran Per Kelas (Tabel Harian Langsung Edit)
  const [selectedScheduleClassId, setSelectedScheduleClassId] = useState<string>(classes[0]?.id ?? '');
  const [extraTimeSlots, setExtraTimeSlots] = useState<Array<{ startTime: string; endTime: string }>>([]);
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedScheduleClassId && classes[0]?.id) {
      setSelectedScheduleClassId(classes[0].id);
    }
  }, [classes, selectedScheduleClassId]);

  const resetTeacherForm = () => {
    setEditingTeacherId(null);
    setTeacherForm({ nip: '', name: '', email: '', phone: '', address: '', active: true });
  };

  const resetAssignForm = () => {
    setEditingAssignId(null);
    setAssignForm({
      teacherId: teachers[0]?.id ?? '',
      selectedRoles: [],
      homeroomClassId: classes[0]?.id ?? '',
      mapelInput: '',
      assignedSubjects: [],
      diniyahSubjects: [],
      diniyahClasses: [],
      coordinatorRoles: ['koordinator_akademik'],
      period: `Semester ${activeSemester} ${effectiveYear}`,
      active: true,
    });
  };

  const resetDutyForm = () => {
    setEditingDutyId(null);
    setDutyForm({
      teacherId: teachers[0]?.id ?? '',
      days: ['Senin'],
      note: '',
      active: true,
    });
  };

  const resetClassForm = () => {
    setEditingClassId(null);
    setRombelStudentSearch('');
    setClassForm({ name: '', level: '1', homeroomTeacher: '', room: '', capacity: 28, studentIds: [] });
  };

  const resetGroupForm = () => {
    setEditingGroupId(null);
    setGroupStudentSearch('');
    setGroupForm({
      name: '',
      session: 'Sesi 1',
      teacherId: teachers[0]?.id ?? '',
      studentIds: [],
      note: '',
    });
  };

  const resetSubjectForm = () => {
    setEditingSubjectId(null);
    setSubjectForm({ code: '', name: '', category: 'Umum', kkm: 75 });
  };

  const flashSuccess = (msg: string) => {
    setFormError(null);
    setFormSuccess(msg);
    setTimeout(() => setFormSuccess(null), 3500);
  };

  const scheduleSubjectOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...subjects.map((s) => s.name),
          ...DINIYAH_SUBJECT_OPTIONS,
          "Tahfiz Al-Qur'an",
          'Metode Ummi',
          'Upacara / Pembiasaan',
          'Istirahat',
        ]),
      ),
    [subjects],
  );

  const tabs =
    mode === 'teachers'
      ? [
          { key: 'teachers', label: 'Data Guru' },
          { key: 'assignments', label: 'Penugasan Guru' },
          { key: 'duty', label: 'Jadwal Piket' },
        ]
      : [
          { key: 'classes', label: 'Kelas / Rombel' },
          { key: 'tahfiz_groups', label: 'Kelas Tahfiz' },
          { key: 'ummi_groups', label: 'Kelas Metode Ummi' },
          { key: 'subjects', label: 'Mata Pelajaran' },
          { key: 'schedules', label: 'Jadwal Pembelajaran' },
        ];

  const activeProgram: 'Tahfiz' | 'Ummi' | null =
    tab === 'tahfiz_groups' ? 'Tahfiz' : tab === 'ummi_groups' ? 'Ummi' : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#263238]">
          {mode === 'teachers' ? 'Data Guru & Penugasan' : 'Manajemen Akademik & Kelas'}
        </h1>
        <p className="text-xs text-[#78909C]">
          {mode === 'teachers'
            ? readOnly
              ? 'Tinjauan identitas guru, penugasan multi-peran, serta jadwal piket harian aktif.'
              : 'Kelola identitas guru, penugasan multi-peran (kelas, mapel, diniyah, tahfiz, ummi), dan jadwal piket harian.'
            : 'Kelola kelas/rombel beserta siswa, pembagian kelas Tahfiz & Metode Ummi, mata pelajaran, dan jadwal pembelajaran.'}
        </p>
      </div>

      {readOnly && (
        <div className="rounded-lg border border-[#90CAF9] bg-[#E3F2FD] px-3.5 py-2 text-xs text-[#0D47A1]">
          <strong>Mode Tinjauan Kepala Sekolah:</strong> Anda dapat melihat seluruh Data Guru,
          Penugasan Guru, dan Jadwal Piket aktif. Perubahan data dilakukan oleh Administrator.
        </div>
      )}

      {mode === 'classes' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2 text-xs text-[#37474F]">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-[#546E7A]" />
            Tahun Ajaran Aktif: <strong className="font-mono text-[#263238]">{effectiveYear}</strong> · Semester <strong>{activeSemester}</strong>
          </span>
          <span className="text-[#78909C]">
            Perubahan tahun ajaran aktif diatur di <strong>Buku Induk → Identitas Sekolah</strong>.
          </span>
        </div>
      )}

      <div className="flex flex-wrap rounded-lg bg-[#ECEFF1] p-1 gap-1 w-fit">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setTab(t.key as typeof tab);
              setFormError(null);
              resetGroupForm();
            }}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === t.key ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {formError && (
        <div role="alert" className="rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 px-3.5 py-2.5 text-xs text-[#B71C1C]">
          {formError}
        </div>
      )}
      {formSuccess && (
        <div className="rounded-lg border border-[#66BB6A]/40 bg-[#66BB6A]/10 px-3.5 py-2.5 text-xs text-[#2E7D32]">
          {formSuccess}
        </div>
      )}

      {/* ==================== 1. DATA GURU (IDENTITAS SAJA) ==================== */}
      {tab === 'teachers' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-3'} gap-6`}>
          {!readOnly && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!teacherForm.name.trim()) return;
              setFormError(null);
              try {
                const id = editingTeacherId || makeId('tch');
                const existing = teachers.find((t) => t.id === id);
                await onSaveDoc('teachers', id, {
                  id,
                  nip: teacherForm.nip.trim(),
                  name: teacherForm.name.trim(),
                  email: teacherForm.email.trim(),
                  phone: teacherForm.phone.trim(),
                  address: teacherForm.address.trim(),
                  active: teacherForm.active,
                  position: existing?.position ?? '',
                  teachingFields: existing?.teachingFields ?? '',
                });
                flashSuccess(editingTeacherId ? 'Data identitas guru diperbarui.' : 'Guru baru disimpan & akun login otomatis dibuat.');
                resetTeacherForm();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
              }
            }}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingTeacherId ? 'Ubah Identitas Guru' : 'Tambah Identitas Guru'}
              </h2>
              {editingTeacherId && (
                <button type="button" onClick={resetTeacherForm} className="text-xs font-medium text-[#546E7A] hover:underline">
                  Batal
                </button>
              )}
            </div>
            {!editingTeacherId && (
              <p className="rounded-lg bg-[#F5F7FA] border border-[#ECEFF1] px-2.5 py-2 text-[11px] text-[#546E7A]">
                Akun login guru dibuat otomatis dari <strong>nama pendek</strong> dengan password awal{' '}
                <span className="font-mono font-semibold text-[#263238]">alikhlash1</span>. Penugasan peran diatur di tab <strong>Penugasan Guru</strong>.
              </p>
            )}
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">NIP / ID Guru</label>
              <input
                placeholder="mis. 19870412-001"
                value={teacherForm.nip}
                onChange={(e) => setTeacherForm({ ...teacherForm, nip: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Nama Lengkap *</label>
              <input
                required
                placeholder="Nama lengkap beserta gelar"
                value={teacherForm.name}
                onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Email</label>
              <input
                type="email"
                placeholder="guru@sditalikhlash.sch.id"
                value={teacherForm.email}
                onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Nomor HP</label>
              <input
                placeholder="0812-xxxx-xxxx"
                value={teacherForm.phone}
                onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Alamat</label>
              <textarea
                rows={2}
                placeholder="Alamat tempat tinggal"
                value={teacherForm.address}
                onChange={(e) => setTeacherForm({ ...teacherForm, address: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            {editingTeacherId && (
              <label className="inline-flex items-center gap-2 text-xs text-[#37474F]">
                <input
                  type="checkbox"
                  checked={teacherForm.active}
                  onChange={(e) => setTeacherForm({ ...teacherForm, active: e.target.checked })}
                />
                Status Guru Aktif
              </label>
            )}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              {editingTeacherId ? 'Simpan Perubahan Identitas' : 'Simpan Guru & Buat Akun'}
            </button>
          </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-2'} space-y-3 h-fit`}>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CFD8DC] bg-white px-4 py-3">
              <p className="text-xs text-[#546E7A]">
                Total <strong>{teachers.length}</strong> guru terdaftar.
                {!readOnly && ' Akun login dibuat otomatis saat guru ditambahkan.'}
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setShowTeacherWaModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E7D32] bg-[#E8F5E9] px-3 py-1.5 text-xs font-semibold text-[#1B5E20] hover:bg-[#C8E6C9]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Kirim WA Akun Guru (Massal)
                </button>
              )}
            </div>
            <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                  <tr>
                    <th className="px-4 py-3">Guru &amp; NIP</th>
                    <th className="px-4 py-3">Kontak</th>
                    <th className="px-4 py-3">Alamat</th>
                    {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1]">
                  {teachers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#78909C]">
                        Belum ada data guru.
                      </td>
                    </tr>
                  ) : (
                    teachers.map((t) => {
                      const creds = getTeacherCredentials(t, managedUsers);
                      const waHref = buildWhatsAppDirectUrl(
                        t.phone || '',
                        buildWhatsAppCredentialsMessage({
                          recipientName: t.name,
                          username: creds.username,
                          password: creds.password,
                          schoolName,
                          roleLabel: 'Guru',
                        }),
                        loadPreferredWhatsAppMode(),
                      );
                      const isWaApp = waHref.startsWith('whatsapp://');
                      return (
                        <tr key={t.id} className="hover:bg-[#F5F7FA]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#263238]">
                              {t.name}{' '}
                              {!t.active && (
                                <span className="ml-1 rounded bg-[#EF5350]/15 px-1.5 py-0.5 text-[10px] text-[#C62828]">
                                  Nonaktif
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-xs text-[#78909C]">{t.nip || '-'}</p>
                            <p className="font-mono text-[10px] text-[#546E7A] mt-0.5">
                              User: <strong>{creds.username}</strong>
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#546E7A]">
                            <div>{t.email || '-'}</div>
                            <div className="font-mono text-[#78909C]">{t.phone || '-'}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#546E7A]">{t.address || '-'}</td>
                          {!readOnly && (
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <a
                              href={waHref}
                              {...(isWaApp ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                              title={`Kirim username, password & link login ke WA ${t.name}`}
                              aria-label={`Kirim WA akun ${t.name}`}
                              className="mr-1 inline-flex rounded-lg p-1.5 text-[#2E7D32] hover:bg-[#E8F5E9]"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTeacherId(t.id);
                                setTeacherForm({
                                  nip: t.nip || '',
                                  name: t.name || '',
                                  email: t.email || '',
                                  phone: t.phone || '',
                                  address: t.address || '',
                                  active: t.active !== false,
                                });
                              }}
                              aria-label={`Ubah ${t.name}`}
                              className="mr-1 rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDel({ col: 'teachers', id: t.id, label: t.name })}
                              aria-label={`Hapus ${t.name}`}
                              className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. PENUGASAN GURU (DROPDOWN + CHECKLIST) ==================== */}
      {tab === 'assignments' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const pickedTeacher = teachers.find((t) => t.id === assignForm.teacherId);
              if (!pickedTeacher) {
                setFormError('Pilih nama guru dari dropdown terlebih dahulu.');
                return;
              }
              if (assignForm.selectedRoles.length === 0) {
                setFormError('Pilih minimal satu jenis penugasan guru.');
                return;
              }
              const homeroomClass = classes.find((c) => c.id === assignForm.homeroomClassId);
              const parsedMapel = [
                ...assignForm.assignedSubjects,
                ...assignForm.mapelInput
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              ];
              const uniqueMapel = Array.from(new Set(parsedMapel));

              if (assignForm.selectedRoles.includes('guru_umum') && !homeroomClass) {
                setFormError('Pilih kelas yang diampu untuk penugasan Guru Kelas.');
                return;
              }
              if (assignForm.selectedRoles.includes('guru_mapel') && uniqueMapel.length === 0) {
                setFormError('Isi minimal satu mata pelajaran untuk Guru Mapel.');
                return;
              }
              if (
                assignForm.selectedRoles.includes('guru_diniyah') &&
                assignForm.diniyahSubjects.length === 0
              ) {
                setFormError('Pilih minimal satu mapel Diniyah.');
                return;
              }
              if (
                assignForm.selectedRoles.includes('koordinator') &&
                assignForm.coordinatorRoles.length === 0
              ) {
                setFormError('Pilih minimal satu bidang Koordinator.');
                return;
              }

              setFormError(null);
              try {
                const summaryParts: string[] = [];
                if (assignForm.selectedRoles.includes('guru_umum') && homeroomClass) {
                  summaryParts.push(`Wali ${homeroomClass.name}`);
                }
                if (assignForm.selectedRoles.includes('guru_mapel') && uniqueMapel.length) {
                  summaryParts.push(`Mapel: ${uniqueMapel.join(', ')}`);
                }
                if (assignForm.selectedRoles.includes('guru_diniyah')) {
                  summaryParts.push(
                    `Diniyah: ${assignForm.diniyahSubjects.join(', ')}${
                      assignForm.diniyahClasses.length
                        ? ` (${assignForm.diniyahClasses.join(', ')})`
                        : ''
                    }`,
                  );
                }
                if (assignForm.selectedRoles.includes('guru_tahfiz')) {
                  summaryParts.push('Tahfiz');
                }
                if (assignForm.selectedRoles.includes('guru_ummi')) {
                  summaryParts.push('Metode Ummi');
                }
                if (assignForm.selectedRoles.includes('koordinator')) {
                  summaryParts.push(
                    assignForm.coordinatorRoles.map((r) => ROLE_LABELS[r]).join(', '),
                  );
                }

                const primaryRole: UserRole = assignForm.selectedRoles.includes('guru_umum')
                  ? 'guru_kelas'
                  : assignForm.selectedRoles.includes('guru_mapel')
                    ? 'guru_mapel'
                    : assignForm.selectedRoles.includes('guru_diniyah')
                      ? 'guru_diniyah'
                      : assignForm.selectedRoles.includes('guru_tahfiz')
                        ? 'guru_tahfiz'
                        : assignForm.selectedRoles.includes('guru_ummi')
                          ? 'guru_ummi'
                          : (assignForm.coordinatorRoles[0] ?? 'koordinator_akademik');

                const id = editingAssignId || makeId('asg');
                const payload: TeacherAssignment = {
                  id,
                  teacherId: pickedTeacher.id,
                  teacherName: pickedTeacher.name,
                  roleType: primaryRole,
                  targetName: summaryParts.join(' · '),
                  selectedRoles: assignForm.selectedRoles,
                  homeroomClassId: assignForm.selectedRoles.includes('guru_umum')
                    ? homeroomClass?.id
                    : undefined,
                  homeroomClassName: assignForm.selectedRoles.includes('guru_umum')
                    ? homeroomClass?.name
                    : undefined,
                  assignedSubjects: assignForm.selectedRoles.includes('guru_mapel')
                    ? uniqueMapel
                    : [],
                  diniyahSubjects: assignForm.selectedRoles.includes('guru_diniyah')
                    ? assignForm.diniyahSubjects
                    : [],
                  assignedClasses: assignForm.selectedRoles.includes('guru_diniyah')
                    ? assignForm.diniyahClasses
                    : [],
                  coordinatorRoles: assignForm.selectedRoles.includes('koordinator')
                    ? assignForm.coordinatorRoles
                    : [],
                  academicYear: effectiveYear,
                  period: assignForm.period.trim() || `Semester ${activeSemester} ${effectiveYear}`,
                  active: assignForm.active,
                  ownerId: pickedTeacher.ownerId,
                };

                if (onSaveTeacherAssignment) {
                  await onSaveTeacherAssignment(payload);
                } else {
                  await onSaveDoc('teacherAssignments', id, payload as unknown as Record<string, unknown>);
                }
                flashSuccess(
                  editingAssignId
                    ? 'Penugasan guru & akses akun di Manajemen Pengguna otomatis diperbarui.'
                    : 'Penugasan guru disimpan & akses akun di Manajemen Pengguna otomatis diperbarui.',
                );
                resetAssignForm();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : 'Gagal menyimpan penugasan.');
              }
            }}
            className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingAssignId ? 'Ubah Penugasan Guru' : 'Tambah Penugasan Guru'}
              </h2>
              {editingAssignId && (
                <button type="button" onClick={resetAssignForm} className="text-xs text-[#546E7A] hover:underline">
                  Batal
                </button>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Nama Guru *</label>
              <select
                required
                value={assignForm.teacherId}
                onChange={(e) => setAssignForm({ ...assignForm, teacherId: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Guru --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-2">
                Pilih Penugasan (boleh lebih dari 1) *
              </label>
              <div className="space-y-2">
                {ASSIGNMENT_ROLE_OPTIONS.map((opt) => {
                  const checked = assignForm.selectedRoles.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#546E7A] bg-[#ECEFF1]/60'
                          : 'border-[#CFD8DC] bg-white hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAssignForm({
                            ...assignForm,
                            selectedRoles: toggleItem(assignForm.selectedRoles, opt.key),
                          })
                        }
                        className="mt-0.5 accent-[#546E7A]"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#263238]">{opt.label}</p>
                        <p className="text-[11px] text-[#78909C]">{opt.hint}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Sub-form Guru Kelas */}
            {assignForm.selectedRoles.includes('guru_umum') && (
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 space-y-2">
                <label className="block text-[11px] font-semibold text-[#37474F]">
                  Kelas yang Diampu (Guru Kelas) *
                </label>
                <select
                  value={assignForm.homeroomClassId}
                  onChange={(e) => setAssignForm({ ...assignForm, homeroomClassId: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Sub-form Guru Mapel */}
            {assignForm.selectedRoles.includes('guru_mapel') && (
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 space-y-2">
                <label className="block text-[11px] font-semibold text-[#37474F]">
                  Mata Pelajaran yang Diampu *
                </label>
                <input
                  placeholder="Ketik mapel (pisahkan koma, mis. Matematika, IPAS)"
                  value={assignForm.mapelInput}
                  onChange={(e) => setAssignForm({ ...assignForm, mapelInput: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs"
                />
                {subjects.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {subjects
                      .filter((s) => s.category !== 'Tahfiz')
                      .map((s) => {
                        const picked = assignForm.assignedSubjects.includes(s.name);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              setAssignForm({
                                ...assignForm,
                                assignedSubjects: toggleItem(assignForm.assignedSubjects, s.name),
                              })
                            }
                            className={`rounded border px-2 py-0.5 text-[11px] ${
                              picked
                                ? 'border-[#546E7A] bg-[#546E7A] text-white'
                                : 'border-[#CFD8DC] bg-white text-[#546E7A]'
                            }`}
                          >
                            {s.name}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* Sub-form Guru Diniyah */}
            {assignForm.selectedRoles.includes('guru_diniyah') && (
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#37474F] mb-1.5">
                    Mata Pelajaran Diniyah *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {DINIYAH_SUBJECT_OPTIONS.map((subj) => (
                      <label key={subj} className="inline-flex items-center gap-1.5 text-xs text-[#263238]">
                        <input
                          type="checkbox"
                          checked={assignForm.diniyahSubjects.includes(subj)}
                          onChange={() =>
                            setAssignForm({
                              ...assignForm,
                              diniyahSubjects: toggleItem(assignForm.diniyahSubjects, subj),
                            })
                          }
                          className="accent-[#546E7A]"
                        />
                        {subj}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#37474F] mb-1.5">
                    Mengajar di Kelas Mana Saja
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {classes.map((cls) => (
                      <label key={cls.id} className="inline-flex items-center gap-1.5 text-xs text-[#263238]">
                        <input
                          type="checkbox"
                          checked={assignForm.diniyahClasses.includes(cls.name)}
                          onChange={() =>
                            setAssignForm({
                              ...assignForm,
                              diniyahClasses: toggleItem(assignForm.diniyahClasses, cls.name),
                            })
                          }
                          className="accent-[#546E7A]"
                        />
                        {cls.name}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Sub-form Koordinator (Tambahan pada akun guru) */}
            {assignForm.selectedRoles.includes('koordinator') && (
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 space-y-2">
                <label className="block text-[11px] font-semibold text-[#37474F]">
                  Bidang Koordinator yang Diampu *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {COORDINATOR_ROLE_OPTIONS.map((cr) => (
                    <label key={cr} className="inline-flex items-center gap-1.5 text-xs text-[#263238]">
                      <input
                        type="checkbox"
                        checked={assignForm.coordinatorRoles.includes(cr)}
                        onChange={() =>
                          setAssignForm({
                            ...assignForm,
                            coordinatorRoles: toggleItem(assignForm.coordinatorRoles, cr),
                          })
                        }
                        className="accent-[#546E7A]"
                      />
                      {ROLE_LABELS[cr]}
                    </label>
                  ))}
                </div>
                <p className="text-[10px] text-[#78909C]">
                  Akses koordinator otomatis aktif pada akun guru terkait tanpa membuat akun baru.
                </p>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Periode Berlaku</label>
              <input
                value={assignForm.period}
                onChange={(e) => setAssignForm({ ...assignForm, period: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <CheckSquare className="h-4 w-4" />
              {editingAssignId ? 'Simpan Perubahan Penugasan' : 'Simpan Penugasan Guru'}
            </button>
          </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-7'} rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto h-fit`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">Guru</th>
                  <th className="px-4 py-3">Penugasan Aktif</th>
                  <th className="px-4 py-3">Rincian</th>
                  {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {assignments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#78909C]">
                      Belum ada penugasan guru.
                    </td>
                  </tr>
                ) : (
                  assignments.map((a) => {
                    const roleList =
                      a.selectedRoles && a.selectedRoles.length > 0
                        ? a.selectedRoles
                        : a.roleType === 'guru_kelas'
                          ? (['guru_umum'] as TeacherAccessType[])
                          : a.roleType === 'guru_mapel'
                            ? (['guru_mapel'] as TeacherAccessType[])
                            : a.roleType === 'guru_diniyah'
                              ? (['guru_diniyah'] as TeacherAccessType[])
                              : a.roleType === 'guru_tahfiz'
                                ? (['guru_tahfiz'] as TeacherAccessType[])
                                : a.roleType === 'guru_ummi'
                                  ? (['guru_ummi'] as TeacherAccessType[])
                                  : a.roleType.startsWith('koordinator')
                                    ? (['koordinator'] as TeacherAccessType[])
                                    : (['guru_piket'] as TeacherAccessType[]);
                    return (
                      <tr key={a.id} className="hover:bg-[#F5F7FA]">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#263238] text-xs">{a.teacherName}</p>
                          <p className="text-[11px] text-[#78909C]">{a.period}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {roleList.map((rk) => (
                              <span
                                key={rk}
                                className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] font-medium text-[#37474F]"
                              >
                                {TEACHER_ACCESS_LABELS[rk] || rk}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#546E7A]">
                          <div>{a.targetName}</div>
                          {(() => {
                            const linkedHalaqah = programGroups.filter(
                              (g) =>
                                (a.teacherId && g.teacherId && g.teacherId === a.teacherId) ||
                                matchesTeacherName(g.teacherName, a.teacherName),
                            );
                            if (linkedHalaqah.length === 0) return null;
                            return (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {linkedHalaqah.map((g) => (
                                  <span
                                    key={g.id}
                                    className="rounded border border-[#CFD8DC] bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] font-medium text-[#37474F]"
                                  >
                                    {g.program}: {g.name} ({g.studentIds.length} siswa)
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        {!readOnly && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              const foundTeacher =
                                teachers.find((t) => t.id === a.teacherId) ||
                                teachers.find((t) => t.name === a.teacherName);
                              setEditingAssignId(a.id);
                              setAssignForm({
                                teacherId: foundTeacher?.id ?? teachers[0]?.id ?? '',
                                selectedRoles: roleList.filter((r) => r !== 'guru_piket'),
                                homeroomClassId: a.homeroomClassId ?? classes.find((c) => c.name === a.homeroomClassName)?.id ?? classes[0]?.id ?? '',
                                mapelInput: '',
                                assignedSubjects: a.assignedSubjects ?? [],
                                diniyahSubjects: a.diniyahSubjects ?? [],
                                diniyahClasses: a.assignedClasses ?? [],
                                coordinatorRoles:
                                  a.coordinatorRoles && a.coordinatorRoles.length > 0
                                    ? a.coordinatorRoles
                                    : a.roleType.startsWith('koordinator_')
                                      ? [a.roleType as CoordinatorRole]
                                      : ['koordinator_akademik'],
                                period: a.period,
                                active: a.active !== false,
                              });
                            }}
                            aria-label={`Ubah penugasan ${a.teacherName}`}
                            className="mr-1 rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDel({
                                col: 'teacherAssignments',
                                id: a.id,
                                label: a.teacherName,
                              })
                            }
                            aria-label={`Hapus penugasan ${a.teacherName}`}
                            className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 3. JADWAL PIKET ==================== */}
      {tab === 'duty' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-3'} gap-6`}>
          {!readOnly && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const pickedTeacher = teachers.find((t) => t.id === dutyForm.teacherId);
              if (!pickedTeacher) {
                setFormError('Pilih guru piket terlebih dahulu.');
                return;
              }
              if (dutyForm.days.length === 0) {
                setFormError('Pilih minimal satu hari tugas piket.');
                return;
              }
              setFormError(null);
              try {
                const id = editingDutyId || makeId('duty');
                await onSaveDoc('dutySchedules', id, {
                  id,
                  teacherId: pickedTeacher.id,
                  teacherName: pickedTeacher.name,
                  days: dutyForm.days,
                  note: dutyForm.note.trim(),
                  active: dutyForm.active,
                });
                flashSuccess(
                  editingDutyId
                    ? 'Jadwal piket diperbarui.'
                    : 'Jadwal piket disimpan & disinkronkan dengan menu Guru Piket.',
                );
                resetDutyForm();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal piket.');
              }
            }}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingDutyId ? 'Ubah Jadwal Piket' : 'Tambah Jadwal Piket'}
              </h2>
              {editingDutyId && (
                <button type="button" onClick={resetDutyForm} className="text-xs text-[#546E7A] hover:underline">
                  Batal
                </button>
              )}
            </div>
            <p className="rounded-lg bg-[#F5F7FA] border border-[#ECEFF1] px-2.5 py-2 text-[11px] text-[#546E7A]">
              Menu <strong>Guru Piket (Absensi QR)</strong> otomatis aktif sesuai hari tugas yang ditetapkan di sini.
            </p>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Nama Guru *</label>
              <select
                required
                value={dutyForm.teacherId}
                onChange={(e) => setDutyForm({ ...dutyForm, teacherId: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Guru --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1.5">
                Hari Tugas Piket *
              </label>
              <div className="grid grid-cols-2 gap-2">
                {DAYS_OF_WEEK.map((d) => (
                  <label key={d} className="inline-flex items-center gap-1.5 text-xs text-[#263238]">
                    <input
                      type="checkbox"
                      checked={dutyForm.days.includes(d)}
                      onChange={() => setDutyForm({ ...dutyForm, days: toggleItem(dutyForm.days, d) })}
                      className="accent-[#546E7A]"
                    />
                    {d}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Pos / Catatan</label>
              <input
                placeholder="mis. Gerbang Utama - Pagi"
                value={dutyForm.note}
                onChange={(e) => setDutyForm({ ...dutyForm, note: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[#37474F]">
              <input
                type="checkbox"
                checked={dutyForm.active}
                onChange={(e) => setDutyForm({ ...dutyForm, active: e.target.checked })}
                className="accent-[#546E7A]"
              />
              Jadwal Piket Aktif
            </label>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              {editingDutyId ? 'Simpan Perubahan Piket' : 'Simpan Jadwal Piket'}
            </button>
          </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-2'} rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto h-fit`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">Guru Piket</th>
                  <th className="px-4 py-3">Hari Tugas</th>
                  <th className="px-4 py-3">Catatan / Pos</th>
                  {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {dutySchedules.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs text-[#78909C]">
                      Belum ada jadwal piket terdaftar.
                    </td>
                  </tr>
                ) : (
                  dutySchedules.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F5F7FA]">
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-[#263238]">{d.teacherName}</p>
                        {!d.active && (
                          <span className="text-[10px] text-[#C62828]">Nonaktif</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {d.days.map((day) => (
                            <span
                              key={day}
                              className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] font-medium text-[#37474F]"
                            >
                              {day}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#546E7A]">{d.note || '-'}</td>
                      {!readOnly && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDutyId(d.id);
                            setDutyForm({
                              teacherId:
                                d.teacherId ||
                                teachers.find((t) => t.name === d.teacherName)?.id ||
                                '',
                              days: d.days,
                              note: d.note || '',
                              active: d.active !== false,
                            });
                          }}
                          aria-label={`Ubah piket ${d.teacherName}`}
                          className="mr-1 rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDel({
                              col: 'dutySchedules',
                              id: d.id,
                              label: `Jadwal piket ${d.teacherName}`,
                            })
                          }
                          aria-label={`Hapus piket ${d.teacherName}`}
                          className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 4. KELAS / ROMBEL + PILIH SISWA ==================== */}
      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!classForm.name.trim()) return;
              setFormError(null);
              try {
                const id = editingClassId || makeId('cls');
                const clsName = classForm.name.trim();
                await onSaveDoc('classes', id, {
                  id,
                  name: clsName,
                  level: classForm.level.trim(),
                  homeroomTeacher: classForm.homeroomTeacher.trim(),
                  room: classForm.room.trim(),
                  capacity: Number(classForm.capacity) || 28,
                  academicYear: effectiveYear,
                });
                if (onAssignStudentsToClass) {
                  await onAssignStudentsToClass(id, clsName, classForm.studentIds);
                }
                flashSuccess(editingClassId ? 'Data rombel & siswa diperbarui.' : 'Kelas/rombel baru ditambahkan.');
                resetClassForm();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : 'Gagal menyimpan kelas.');
              }
            }}
            className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingClassId ? 'Ubah Kelas / Rombel' : 'Tambah Kelas / Rombel'}
              </h2>
              {editingClassId && (
                <button type="button" onClick={resetClassForm} className="text-xs text-[#546E7A] hover:underline">
                  Batal
                </button>
              )}
            </div>
            <input
              required
              placeholder="Nama Kelas * (mis. Kelas 4A)"
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Tingkat"
                value={classForm.level}
                onChange={(e) => setClassForm({ ...classForm, level: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <input
                placeholder="Ruang"
                value={classForm.room}
                onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                placeholder="Kapasitas"
                value={classForm.capacity}
                onChange={(e) => setClassForm({ ...classForm, capacity: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Wali Kelas</label>
              <select
                value={classForm.homeroomTeacher}
                onChange={(e) => setClassForm({ ...classForm, homeroomTeacher: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Wali Kelas --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-[#78909C]">
                Otomatis terintegrasi dengan <strong>Penugasan Guru (Guru Kelas)</strong>.
              </p>
            </div>
            {students.length > 0 && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium text-[#546E7A]">
                  Pilih Siswa dalam Rombel ({classForm.studentIds.length} dipilih)
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#78909C]" />
                  <input
                    type="search"
                    value={rombelStudentSearch}
                    onChange={(e) => setRombelStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NISN, atau kelas..."
                    aria-label="Cari siswa untuk rombel"
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#263238]"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-[#CFD8DC] divide-y divide-[#ECEFF1] bg-[#F5F7FA]/40">
                  {filteredRombelStudents.length === 0 ? (
                    <p className="p-3 text-xs text-[#78909C]">
                      Tidak ada siswa yang cocok dengan pencarian.
                    </p>
                  ) : (
                    filteredRombelStudents.map((s) => (
                      <label
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#ECEFF1]/60 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 text-[#263238]">
                          <input
                            type="checkbox"
                            checked={classForm.studentIds.includes(s.id)}
                            onChange={() =>
                              setClassForm({
                                ...classForm,
                                studentIds: toggleItem(classForm.studentIds, s.id),
                              })
                            }
                            className="accent-[#546E7A]"
                          />
                          {s.name}
                        </span>
                        <span className="text-[10px] text-[#78909C] shrink-0">
                          {s.className || 'Belum ada'}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              {editingClassId ? 'Simpan Perubahan Rombel' : 'Simpan Kelas / Rombel'}
            </button>
          </form>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {classes.length === 0 ? (
              <div className="sm:col-span-2 rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada rombongan belajar.
              </div>
            ) : (
              classes.map((c) => {
                const members = students.filter(
                  (s) => s.classId === c.id || s.className === c.name,
                );
                return (
                  <div key={c.id} className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#263238]">{c.name}</h3>
                        <p className="text-xs text-[#78909C] mt-0.5">
                          Tingkat {c.level} · Ruang {c.room || '-'} · {members.length}/{c.capacity} siswa
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClassId(c.id);
                            setClassForm({
                              name: c.name,
                              level: c.level,
                              homeroomTeacher: c.homeroomTeacher || '',
                              room: c.room || '',
                              capacity: c.capacity || 28,
                              studentIds: members.map((m) => m.id),
                            });
                          }}
                          aria-label={`Ubah kelas ${c.name}`}
                          className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDel({ col: 'classes', id: c.id, label: c.name })}
                          aria-label={`Hapus kelas ${c.name}`}
                          className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#546E7A]">
                      Wali Kelas: <span className="font-medium text-[#263238]">{c.homeroomTeacher || '-'}</span>
                    </p>
                    {members.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {members.slice(0, 6).map((m) => (
                          <span key={m.id} className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#37474F]">
                            {m.name}
                          </span>
                        ))}
                        {members.length > 6 && (
                          <span className="text-[10px] text-[#78909C]">+{members.length - 6} lainnya</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== 5. KELAS TAHFIZ & METODE UMMI (ANTI-DOUBLE + SESI + SEARCH) ==================== */}
      {activeProgram && (() => {
        const { available: availableStudents, hiddenCount } = getAvailableStudentsForProgramGroup(
          students,
          programGroups,
          activeProgram,
          editingGroupId,
          groupStudentSearch,
        );
        const filteredGroups = programGroups
          .filter((g) => g.program === activeProgram)
          .sort((a, b) => {
            if (activeProgram === 'Ummi') {
              const tCmp = a.teacherName.localeCompare(b.teacherName);
              if (tCmp !== 0) return tCmp;
              return (a.session || 'Sesi 1').localeCompare(b.session || 'Sesi 1');
            }
            return a.name.localeCompare(b.name);
          });

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!groupForm.name.trim()) return;
                const pickedTeacher = teachers.find((t) => t.id === groupForm.teacherId);
                if (!pickedTeacher) {
                  setFormError('Pilih guru pengampu terlebih dahulu.');
                  return;
                }
                const conflicts = findDuplicateProgramStudents(
                  programGroups,
                  activeProgram,
                  editingGroupId,
                  groupForm.studentIds,
                );
                if (conflicts.length > 0) {
                  const firstName =
                    students.find((s) => s.id === conflicts[0].studentId)?.name || 'Siswa';
                  setFormError(
                    `${firstName} sudah terdaftar di "${conflicts[0].groupName}". Siswa tidak dapat masuk ke dua halaqah ${activeProgram}.`,
                  );
                  return;
                }
                setFormError(null);
                try {
                  const id = editingGroupId || makeId(activeProgram === 'Tahfiz' ? 'pg_thf' : 'pg_umm');
                  const payload: ProgramGroup = {
                    id,
                    program: activeProgram,
                    name: groupForm.name.trim(),
                    session: activeProgram === 'Ummi' ? groupForm.session : undefined,
                    teacherId: pickedTeacher.id,
                    teacherName: pickedTeacher.name,
                    studentIds: groupForm.studentIds,
                    academicYear: effectiveYear,
                    note: groupForm.note.trim(),
                    ownerId: pickedTeacher.ownerId,
                  };
                  if (onSaveProgramGroup) {
                    await onSaveProgramGroup(payload);
                  } else {
                    await onSaveDoc('programGroups', id, payload as unknown as Record<string, unknown>);
                  }
                  flashSuccess(
                    editingGroupId
                      ? `Kelas ${activeProgram} diperbarui.`
                      : `Kelas ${activeProgram} berhasil dibuat.`,
                  );
                  resetGroupForm();
                } catch (err) {
                  setFormError(
                    err instanceof Error ? err.message : `Gagal menyimpan kelas ${activeProgram}.`,
                  );
                }
              }}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingGroupId ? `Ubah Kelas ${activeProgram}` : `Tambah Kelas ${activeProgram}`}
                </h2>
                {editingGroupId && (
                  <button type="button" onClick={resetGroupForm} className="text-xs text-[#546E7A] hover:underline">
                    Batal
                  </button>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                  Nama Kelompok / Halaqah {activeProgram} *
                </label>
                <input
                  required
                  placeholder={
                    activeProgram === 'Tahfiz'
                      ? 'mis. Halaqah Juz 30 A'
                      : 'mis. Ummi Jilid 3'
                  }
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>

              {activeProgram === 'Ummi' && (
                <div>
                  <label
                    htmlFor="ummi-session-select"
                    className="block text-[11px] font-medium text-[#546E7A] mb-1"
                  >
                    Sesi Metode Ummi *
                  </label>
                  <select
                    id="ummi-session-select"
                    value={groupForm.session}
                    onChange={(e) =>
                      setGroupForm({
                        ...groupForm,
                        session: e.target.value as 'Sesi 1' | 'Sesi 2' | 'Sesi 3',
                      })
                    }
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                  >
                    {UMMI_SESSIONS.map((ses) => (
                      <option key={ses} value={ses}>
                        {ses}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] text-[#78909C]">
                    Guru yang sama dapat mengampu Sesi 1, Sesi 2, dan Sesi 3 dengan daftar siswa berbeda.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                  Guru Pengampu *
                </label>
                <select
                  required
                  value={groupForm.teacherId}
                  onChange={(e) => setGroupForm({ ...groupForm, teacherId: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Guru Pengampu --</option>
                  {(() => {
                    const targetRole: TeacherAccessType =
                      activeProgram === 'Tahfiz' ? 'guru_tahfiz' : 'guru_ummi';
                    const hasRole = (t: Teacher) =>
                      assignments.some(
                        (a) =>
                          a.active !== false &&
                          ((a.teacherId && a.teacherId === t.id) ||
                            matchesTeacherName(a.teacherName, t.name)) &&
                          (a.roleType === targetRole ||
                            Boolean(a.selectedRoles?.includes(targetRole))),
                      );
                    const sortedTeachers = [...teachers].sort((a, b) => {
                      const ha = hasRole(a) ? 0 : 1;
                      const hb = hasRole(b) ? 0 : 1;
                      if (ha !== hb) return ha - hb;
                      return a.name.localeCompare(b.name);
                    });
                    return sortedTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {hasRole(t) ? ` — (${activeProgram} Aktif)` : ''}
                      </option>
                    ));
                  })()}
                </select>
                <p className="mt-1 text-[10px] text-[#78909C]">
                  Guru pengampu otomatis terhubung dengan akses{' '}
                  <strong>{activeProgram === 'Tahfiz' ? 'Guru Tahfiz' : 'Guru Metode Ummi'}</strong>{' '}
                  dan hanya melihat halaqahnya di meja harian.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-medium text-[#546E7A]">
                    Pilih Siswa yang Diampu ({groupForm.studentIds.length} dipilih)
                  </label>
                  {hiddenCount > 0 && (
                    <span className="text-[10px] text-[#78909C]">
                      {hiddenCount} siswa sudah di halaqah lain
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#78909C]" />
                  <input
                    type="search"
                    value={groupStudentSearch}
                    onChange={(e) => setGroupStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa, NISN, atau kelas..."
                    aria-label="Cari siswa untuk halaqah"
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#263238]"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-[#CFD8DC] divide-y divide-[#ECEFF1] bg-[#F5F7FA]/40">
                  {availableStudents.length === 0 ? (
                    <p className="p-3 text-xs text-[#78909C]">
                      {groupStudentSearch.trim()
                        ? 'Tidak ada siswa yang cocok dengan pencarian.'
                        : `Semua siswa sudah terdaftar pada halaqah ${activeProgram} lain.`}
                    </p>
                  ) : (
                    availableStudents.map((s) => (
                      <label
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#ECEFF1]/60 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 text-[#263238]">
                          <input
                            type="checkbox"
                            checked={groupForm.studentIds.includes(s.id)}
                            onChange={() =>
                              setGroupForm({
                                ...groupForm,
                                studentIds: toggleItem(groupForm.studentIds, s.id),
                              })
                            }
                            className="accent-[#546E7A]"
                          />
                          {s.name}
                        </span>
                        <span className="text-[10px] text-[#78909C]">{s.className}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Catatan</label>
                <input
                  placeholder="mis. Mushalla Utama - Pagi"
                  value={groupForm.note}
                  onChange={(e) => setGroupForm({ ...groupForm, note: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
              >
                <Plus className="h-4 w-4" />
                {editingGroupId ? `Simpan Perubahan ${activeProgram}` : `Simpan Kelas ${activeProgram}`}
              </button>
            </form>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
              {filteredGroups.length === 0 ? (
                <div className="sm:col-span-2 rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                  Belum ada pembagian kelas {activeProgram}.
                </div>
              ) : (
                filteredGroups.map((g) => {
                  const memberNames = g.studentIds
                    .map((sid) => students.find((s) => s.id === sid)?.name)
                    .filter((n): n is string => Boolean(n));
                  return (
                    <div key={g.id} className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-semibold text-[#263238]">{g.name}</h3>
                            {activeProgram === 'Ummi' && (
                              <span className="rounded bg-[#546E7A]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#263238]">
                                {g.session || 'Sesi 1'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#546E7A] mt-0.5">
                            Pengampu: <span className="font-medium text-[#263238]">{g.teacherName}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroupId(g.id);
                              setGroupStudentSearch('');
                              setGroupForm({
                                name: g.name,
                                session: g.session || 'Sesi 1',
                                teacherId:
                                  g.teacherId ||
                                  teachers.find((t) => t.name === g.teacherName)?.id ||
                                  '',
                                studentIds: [...g.studentIds],
                                note: g.note || '',
                              });
                            }}
                            aria-label={`Ubah kelompok ${g.name}`}
                            className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDel({ col: 'programGroups', id: g.id, label: g.name })}
                            aria-label={`Hapus kelompok ${g.name}`}
                            className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#78909C]">
                        {g.studentIds.length} siswa {g.note ? `· ${g.note}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {memberNames.map((mn) => (
                          <span key={mn} className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#37474F]">
                            {mn}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* ==================== 6. MATA PELAJARAN (TAMBAH & EDIT) ==================== */}
      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!subjectForm.name.trim()) return;
              setFormError(null);
              try {
                const id = editingSubjectId || makeId('sub');
                const safeKkm = Number.isFinite(subjectForm.kkm)
                  ? Math.min(100, Math.max(0, subjectForm.kkm))
                  : 75;
                await onSaveDoc('subjects', id, {
                  id,
                  code: subjectForm.code.trim().toUpperCase(),
                  name: subjectForm.name.trim(),
                  category: subjectForm.category,
                  kkm: safeKkm,
                });
                flashSuccess(editingSubjectId ? 'Mata pelajaran diperbarui.' : 'Mata pelajaran ditambahkan.');
                resetSubjectForm();
              } catch (err) {
                setFormError(err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.');
              }
            }}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingSubjectId ? 'Ubah Mata Pelajaran' : 'Tambah Mata Pelajaran'}
              </h2>
              {editingSubjectId && (
                <button type="button" onClick={resetSubjectForm} className="text-xs text-[#546E7A] hover:underline">
                  Batal
                </button>
              )}
            </div>
            <input
              placeholder="Kode (cth: MTK)"
              value={subjectForm.code}
              onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
            />
            <input
              required
              placeholder="Nama Mata Pelajaran *"
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <select
              value={subjectForm.category}
              onChange={(e) =>
                setSubjectForm({ ...subjectForm, category: e.target.value as Subject['category'] })
              }
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
            >
              <option value="Umum">Umum</option>
              <option value="Diniyah">Diniyah</option>
              <option value="Tahfiz">Tahfiz</option>
              <option value="Muatan Lokal">Muatan Lokal</option>
            </select>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">KKM</label>
              <input
                type="number"
                min={0}
                max={100}
                value={subjectForm.kkm}
                onChange={(e) => setSubjectForm({ ...subjectForm, kkm: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              {editingSubjectId ? 'Simpan Perubahan Mapel' : 'Simpan Mapel'}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto h-fit">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Mata Pelajaran</th>
                  <th className="px-4 py-3">Kelompok</th>
                  <th className="px-4 py-3 text-right">KKM</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {subjects.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#F5F7FA]">
                    <td className="px-4 py-3 font-mono text-xs text-[#546E7A]">{sub.code}</td>
                    <td className="px-4 py-3 font-medium text-[#263238]">{sub.name}</td>
                    <td className="px-4 py-3 text-xs text-[#546E7A]">{sub.category}</td>
                    <td className="px-4 py-3 text-right text-xs font-mono tabular-nums">{sub.kkm}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(sub.id);
                          setSubjectForm({
                            code: sub.code,
                            name: sub.name,
                            category: sub.category,
                            kkm: sub.kkm,
                          });
                        }}
                        aria-label={`Ubah mapel ${sub.name}`}
                        className="mr-1 rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDel({ col: 'subjects', id: sub.id, label: sub.name })}
                        aria-label={`Hapus mapel ${sub.name}`}
                        className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 7. JADWAL PELAJARAN PER KELAS (TABEL HARIAN LANGSUNG EDIT) ==================== */}
      {tab === 'schedules' && (() => {
        const currentClass =
          classes.find((c) => c.id === selectedScheduleClassId) ?? classes[0] ?? null;
        const matrixRows = currentClass
          ? buildClassScheduleMatrix(lessonSchedules, currentClass.id, currentClass.name, WEEKDAY_COLUMNS)
          : [];
        const existingSlotKeys = new Set(matrixRows.map((r) => r.slotKey));
        const mergedRows = [
          ...matrixRows,
          ...extraTimeSlots
            .filter((sl) => !existingSlotKeys.has(`${sl.startTime}|${sl.endTime}`))
            .map((sl) => ({
              slotKey: `${sl.startTime}|${sl.endTime}`,
              startTime: sl.startTime,
              endTime: sl.endTime,
              cells: {} as Partial<Record<DayOfWeek, LessonScheduleItem>>,
            })),
        ].sort((a, b) => `${a.startTime}-${a.endTime}`.localeCompare(`${b.startTime}-${b.endTime}`));

        const handleAddTimeRow = () => {
          const last = mergedRows[mergedRows.length - 1];
          const toMin = (hhmm: string) => {
            const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
            return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 7 * 60;
          };
          const toHHMM = (mins: number) => {
            const clamped = Math.min(mins, 17 * 60);
            const h = String(Math.floor(clamped / 60)).padStart(2, '0');
            const m = String(clamped % 60).padStart(2, '0');
            return `${h}:${m}`;
          };
          const start = last ? toHHMM(toMin(last.endTime)) : '07:15';
          const end = toHHMM(toMin(start) + 45);
          setExtraTimeSlots((prev) => [...prev, { startTime: start, endTime: end }]);
        };

        const handleCellChange = async (
          rowStart: string,
          rowEnd: string,
          day: DayOfWeek,
          nextSubject: string,
          nextTeacher: string,
          existing?: LessonScheduleItem,
        ) => {
          if (!currentClass) return;
          const cellKey = `${rowStart}|${rowEnd}|${day}`;
          setSavingCellKey(cellKey);
          setFormError(null);
          try {
            if (!nextSubject && !nextTeacher) {
              if (existing) {
                await onDeleteDoc('lessonSchedules', existing.id);
              }
              flashSuccess('Sel jadwal dikosongkan.');
              return;
            }
            const effectiveSubject = nextSubject || existing?.subjectName || 'Pelajaran';
            const conflict = detectScheduleConflict({
              candidate: {
                id: existing?.id,
                day,
                startTime: rowStart,
                endTime: rowEnd,
                classId: currentClass.id,
                className: currentClass.name,
                subjectName: effectiveSubject,
                teacherName: nextTeacher,
              },
              existingSchedules: lessonSchedules,
              classes,
            });
            if (conflict.severity === 'error') {
              setFormError(conflict.message);
              onNotify?.(conflict.message, 'error');
              return;
            }
            const id = existing?.id || makeId('sch');
            await onSaveDoc('lessonSchedules', id, {
              id,
              day,
              startTime: rowStart,
              endTime: rowEnd,
              classId: currentClass.id,
              className: currentClass.name,
              subjectName: effectiveSubject,
              teacherName: nextTeacher,
              room: existing?.room || currentClass.room || '',
              academicYear: effectiveYear,
              ownerId: existing?.ownerId || currentClass.ownerId,
            });
            if (conflict.severity === 'warning') {
              onNotify?.(conflict.message, 'info');
              flashSuccess(conflict.message);
            } else {
              flashSuccess(`Jadwal ${day} (${rowStart}–${rowEnd}) tersimpan.`);
            }
          } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
          } finally {
            setSavingCellKey(null);
          }
        };

        const handleTimeChange = async (
          oldStart: string,
          oldEnd: string,
          newStart: string,
          newEnd: string,
        ): Promise<boolean> => {
          if (!currentClass || !newStart || !newEnd) return false;
          setFormError(null);
          const row = mergedRows.find((r) => r.startTime === oldStart && r.endTime === oldEnd);
          const warnings: string[] = [];
          if (row) {
            for (const day of WEEKDAY_COLUMNS) {
              const item = row.cells[day];
              if (!item) continue;
              const conflict = detectScheduleConflict({
                candidate: {
                  id: item.id,
                  day,
                  startTime: newStart,
                  endTime: newEnd,
                  classId: item.classId || currentClass.id,
                  className: item.className || currentClass.name,
                  subjectName: item.subjectName,
                  teacherName: item.teacherName,
                },
                existingSchedules: lessonSchedules,
                classes,
              });
              if (conflict.severity === 'error') {
                setFormError(conflict.message);
                onNotify?.(conflict.message, 'error');
                return false;
              }
              if (conflict.severity === 'warning') {
                warnings.push(conflict.message);
              }
            }
          }
          setExtraTimeSlots((prev) =>
            prev.map((sl) =>
              sl.startTime === oldStart && sl.endTime === oldEnd
                ? { startTime: newStart, endTime: newEnd }
                : sl,
            ),
          );
          if (row) {
            for (const day of WEEKDAY_COLUMNS) {
              const item = row.cells[day];
              if (item) {
                await onSaveDoc('lessonSchedules', item.id, {
                  ...item,
                  startTime: newStart,
                  endTime: newEnd,
                });
              }
            }
            if (warnings.length > 0) {
              onNotify?.(warnings[0], 'info');
              flashSuccess(warnings[0]);
            } else {
              flashSuccess(`Waktu diubah menjadi ${newStart}–${newEnd}.`);
            }
          }
          return true;
        };

        const handleDeleteRow = async (startTime: string, endTime: string) => {
          const row = mergedRows.find((r) => r.startTime === startTime && r.endTime === endTime);
          if (row) {
            for (const day of WEEKDAY_COLUMNS) {
              const item = row.cells[day];
              if (item) await onDeleteDoc('lessonSchedules', item.id);
            }
          }
          setExtraTimeSlots((prev) =>
            prev.filter((sl) => !(sl.startTime === startTime && sl.endTime === endTime)),
          );
          flashSuccess('Baris waktu dihapus.');
        };

        return (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-[#CFD8DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label
                    htmlFor="schedule-class-select"
                    className="block text-[11px] font-medium text-[#546E7A] mb-1"
                  >
                    Pilih Kelas / Rombel
                  </label>
                  <select
                    id="schedule-class-select"
                    value={currentClass?.id ?? ''}
                    onChange={(e) => {
                      setSelectedScheduleClassId(e.target.value);
                      setExtraTimeSlots([]);
                    }}
                    className="min-w-[210px] rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs font-semibold text-[#263238]"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-[11px] text-[#546E7A] max-w-md pt-1">
                  Pilih mata pelajaran &amp; guru pengampu langsung per sel untuk hari{' '}
                  <strong>Senin–Jumat</strong>. Guru terisi otomatis dari{' '}
                  <strong>Penugasan Guru</strong> / <strong>Halaqah</strong> dan langsung aktif di
                  Meja Kerja Guru Harian.
                </div>
              </div>
              <button
                type="button"
                disabled={!currentClass}
                onClick={handleAddTimeRow}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] whitespace-nowrap disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Tambah Baris Waktu
              </button>
            </div>

            {!currentClass ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-10 text-center text-xs text-[#78909C]">
                Tambahkan minimal satu Kelas/Rombel terlebih dahulu untuk menyusun jadwal pelajaran.
              </div>
            ) : (
              <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-xs border-collapse">
                  <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/70 text-[#263238]">
                    <tr>
                      <th className="w-36 px-3 py-3 font-semibold border-r border-[#CFD8DC]">
                        Waktu
                      </th>
                      {WEEKDAY_COLUMNS.map((d) => (
                        <th
                          key={d}
                          className="px-2.5 py-3 font-semibold border-r border-[#CFD8DC] last:border-r-0"
                        >
                          {d}
                        </th>
                      ))}
                      <th className="w-12 px-2 py-3 text-center font-semibold">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#CFD8DC]">
                    {mergedRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-xs text-[#78909C]"
                        >
                          Belum ada baris waktu pada <strong>{currentClass.name}</strong>. Klik{' '}
                          <strong>Tambah Baris Waktu</strong> untuk mulai menyusun jadwal Senin–Jumat.
                        </td>
                      </tr>
                    ) : (
                      mergedRows.map((row) => (
                        <tr key={row.slotKey} className="align-top hover:bg-[#F5F7FA]/40">
                          <td className="px-2.5 py-2.5 border-r border-[#CFD8DC] bg-[#F5F7FA]/60">
                            <div className="space-y-1.5">
                              <input
                                key={`${currentClass.id}-${row.slotKey}-start`}
                                type="time"
                                defaultValue={row.startTime}
                                aria-label={`Jam mulai ${row.startTime}`}
                                onBlur={async (e) => {
                                  const input = e.currentTarget;
                                  const nextVal = input.value;
                                  if (nextVal && nextVal !== row.startTime) {
                                    const ok = await handleTimeChange(
                                      row.startTime,
                                      row.endTime,
                                      nextVal,
                                      row.endTime,
                                    );
                                    if (!ok) input.value = row.startTime;
                                  }
                                }}
                                className="w-full rounded border border-[#CFD8DC] bg-white px-1.5 py-1 font-mono text-[11px]"
                              />
                              <input
                                key={`${currentClass.id}-${row.slotKey}-end`}
                                type="time"
                                defaultValue={row.endTime}
                                aria-label={`Jam selesai ${row.endTime}`}
                                onBlur={async (e) => {
                                  const input = e.currentTarget;
                                  const nextVal = input.value;
                                  if (nextVal && nextVal !== row.endTime) {
                                    const ok = await handleTimeChange(
                                      row.startTime,
                                      row.endTime,
                                      row.startTime,
                                      nextVal,
                                    );
                                    if (!ok) input.value = row.endTime;
                                  }
                                }}
                                className="w-full rounded border border-[#CFD8DC] bg-white px-1.5 py-1 font-mono text-[11px]"
                              />
                            </div>
                          </td>
                          {WEEKDAY_COLUMNS.map((day) => {
                            const cell = row.cells[day];
                            const cellKey = `${row.startTime}|${row.endTime}|${day}`;
                            const isTahfizOrUmmi =
                              cell?.subjectName === "Tahfiz Al-Qur'an" ||
                              cell?.subjectName === 'Metode Ummi';
                            const isBreak = /\b(istirahat|ishoma|break)\b/i.test(cell?.subjectName || '');
                            const cellConflict = cell
                              ? detectScheduleConflict({
                                  candidate: {
                                    id: cell.id,
                                    day,
                                    startTime: row.startTime,
                                    endTime: row.endTime,
                                    classId: currentClass.id,
                                    className: currentClass.name,
                                    subjectName: cell.subjectName,
                                    teacherName: cell.teacherName,
                                  },
                                  existingSchedules: lessonSchedules,
                                  classes,
                                })
                              : null;
                            return (
                              <td
                                key={day}
                                className={`px-2 py-2.5 align-top border-r border-[#CFD8DC] ${
                                  cellConflict?.severity === 'error'
                                    ? 'bg-[#FFEBEE]/70'
                                    : cellConflict?.severity === 'warning'
                                      ? 'bg-[#FFF8E1]/80'
                                      : isTahfizOrUmmi
                                        ? 'bg-[#ECEFF1]/40'
                                        : ''
                                } ${savingCellKey === cellKey ? 'opacity-60' : ''}`}
                              >
                                <div className="space-y-1.5">
                                  {cellConflict?.severity === 'warning' && (
                                    <p className="rounded bg-[#FFB74D]/25 px-1.5 py-0.5 text-[9px] font-semibold text-[#E65100]">
                                      PJOK bersamaan (1 jenjang)
                                    </p>
                                  )}
                                  {cellConflict?.severity === 'error' && (
                                    <p className="rounded bg-[#EF5350]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#C62828]">
                                      Jadwal bentrok!
                                    </p>
                                  )}
                                  <select
                                    aria-label={`Mapel ${day} ${row.startTime}`}
                                    value={cell?.subjectName ?? ''}
                                    onChange={(e) => {
                                      const nextSubj = e.target.value;
                                      const autoTeacher = nextSubj
                                        ? resolveDefaultTeacherForScheduleSubject({
                                            subjectName: nextSubj,
                                            className: currentClass.name,
                                            assignments,
                                            programGroups,
                                            classes,
                                          })
                                        : '';
                                      void handleCellChange(
                                        row.startTime,
                                        row.endTime,
                                        day,
                                        nextSubj,
                                        nextSubj ? autoTeacher || cell?.teacherName || '' : '',
                                        cell,
                                      );
                                    }}
                                    className="w-full rounded border border-[#CFD8DC] bg-white px-2 py-1.5 text-xs font-medium text-[#263238]"
                                  >
                                    <option value="">— Kosong —</option>
                                    {scheduleSubjectOptions.map((subj) => (
                                      <option key={subj} value={subj}>
                                        {subj}
                                      </option>
                                    ))}
                                  </select>
                                  {cell?.subjectName && !isBreak && (
                                    <select
                                      aria-label={`Guru ${day} ${row.startTime}`}
                                      value={cell.teacherName || ''}
                                      onChange={(e) =>
                                        void handleCellChange(
                                          row.startTime,
                                          row.endTime,
                                          day,
                                          cell.subjectName,
                                          e.target.value,
                                          cell,
                                        )
                                      }
                                      className={`w-full rounded border px-1.5 py-1 text-[10px] ${
                                        cell.teacherName
                                          ? 'border-[#CFD8DC] bg-[#F5F7FA] text-[#37474F]'
                                          : 'border-[#FFB74D] bg-[#FFF8E1] text-[#E65100]'
                                      }`}
                                    >
                                      <option value="">Pilih guru...</option>
                                      {teachers.map((t) => (
                                        <option key={t.id} value={t.name}>
                                          {t.name}
                                        </option>
                                      ))}
                                      {cell.teacherName &&
                                        !teachers.some((t) => t.name === cell.teacherName) && (
                                          <option value={cell.teacherName}>
                                            {cell.teacherName}
                                          </option>
                                        )}
                                    </select>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                          <td className="px-2 py-2 text-center align-middle">
                            <button
                              type="button"
                              onClick={() => void handleDeleteRow(row.startTime, row.endTime)}
                              aria-label={`Hapus baris waktu ${row.startTime}-${row.endTime}`}
                              className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      <ConfirmDialog
        open={Boolean(confirmDel)}
        destructive
        title="Hapus Data?"
        description={`Hapus "${confirmDel?.label}" secara permanen dari database?`}
        confirmLabel="Hapus"
        onCancel={() => setConfirmDel(null)}
        onConfirm={async () => {
          if (confirmDel) {
            try {
              await onDeleteDoc(confirmDel.col, confirmDel.id);
            } catch (err) {
              setFormError(err instanceof Error ? err.message : 'Gagal menghapus data.');
            } finally {
              setConfirmDel(null);
            }
          }
        }}
      />

      <WhatsAppBulkModal
        open={showTeacherWaModal}
        title="Kirim Akun Guru via WhatsApp (Satuan / Massal)"
        schoolName={schoolName}
        roleLabel="Guru"
        recipients={teacherWaRecipients}
        onClose={() => setShowTeacherWaModal(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
