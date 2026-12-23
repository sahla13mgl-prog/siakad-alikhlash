import React, { useMemo, useState } from 'react';
import { Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  AssignmentRecord,
  AttendanceStatus,
  DailyReport,
  DiniyahRecord,
  IncidentCategory,
  IncidentRecord,
  LearningJournal,
  ProgramSessionAttendance,
  Student,
} from '../types';
import {
  canModifyRecordWithin24Hours,
  DINIYAH_SUBJECT_OPTIONS,
  formatDueDateTime,
} from '../utils/academic';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SessionAttendanceChecklist } from '../components/SessionAttendanceChecklist';

interface DiniyahViewProps {
  students: Student[];
  records: DiniyahRecord[];
  journals?: LearningJournal[];
  assignments?: AssignmentRecord[];
  dailyReports?: DailyReport[];
  incidents?: IncidentRecord[];
  sessionAttendance?: ProgramSessionAttendance[];
  classes?: string[];
  assignedSubjects?: string[];
  assignedClasses?: string[];
  teacherName: string;
  readOnly?: boolean;
  isAdmin?: boolean;
  onSave: (rec: DiniyahRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveJournal?: (journal: LearningJournal) => Promise<void>;
  onDeleteJournal?: (id: string) => Promise<void>;
  onSaveAttendanceBatch?: (entries: ProgramSessionAttendance[]) => Promise<void>;
  onSaveDoc?: (col: string, id: string, data: Record<string, unknown>) => Promise<void>;
  onDeleteDoc?: (col: string, id: string) => Promise<void>;
}

const ALL_DINIYAH_SUBJECTS = Array.from(
  new Set([
    ...DINIYAH_SUBJECT_OPTIONS,
    'Fikih',
    'Akidah Akhlak',
    "Al-Qur'an Hadis",
    'Sejarah Kebudayaan Islam',
  ]),
);

const defaultDueDateTime = () => {
  const dt = new Date(Date.now() + 3 * 86400000);
  return `${dt.toISOString().slice(0, 10)}T23:59`;
};

export const DiniyahView: React.FC<DiniyahViewProps> = ({
  students,
  records,
  journals = [],
  assignments = [],
  dailyReports = [],
  incidents = [],
  sessionAttendance = [],
  classes = [],
  assignedSubjects,
  assignedClasses,
  teacherName,
  readOnly = false,
  isAdmin = false,
  onSave,
  onDelete,
  onSaveJournal,
  onDeleteJournal,
  onSaveAttendanceBatch,
  onSaveDoc,
  onDeleteDoc,
}) => {
  const effectiveSubjectOptions = useMemo(
    () => (assignedSubjects ? assignedSubjects : ALL_DINIYAH_SUBJECTS),
    [assignedSubjects],
  );
  const defaultSubject = effectiveSubjectOptions[0] || DINIYAH_SUBJECT_OPTIONS[0];
  const today = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<'grades' | 'attendance' | 'journal' | 'assignments' | 'reports'>(
    'grades',
  );
  const [attDate, setAttDate] = useState(today);
  const [attSubject, setAttSubject] = useState<string>(defaultSubject);
  const [attClass, setAttClass] = useState('ALL');

  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState<string>(defaultSubject);
  const [material, setMaterial] = useState('');
  const [competency, setCompetency] = useState('');
  const [score, setScore] = useState(86);
  const [attendance, setAttendance] = useState<AttendanceStatus>('Hadir');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DiniyahRecord | null>(null);

  const classOptions = useMemo(
    () =>
      assignedClasses
        ? assignedClasses
        : Array.from(
            new Set([...classes, ...students.map((s) => s.className).filter(Boolean)]),
          ),
    [assignedClasses, classes, students],
  );
  const effectiveAttSubject = effectiveSubjectOptions.includes(attSubject)
    ? attSubject
    : effectiveSubjectOptions[0] || '';
  const effectiveGradeSubject = effectiveSubjectOptions.includes(subject)
    ? subject
    : effectiveSubjectOptions[0] || '';

  // Journal state with edit/24h lock
  const [editingJournal, setEditingJournal] = useState<LearningJournal | null>(null);
  const [journalForm, setJournalForm] = useState({
    date: today,
    className: classOptions[0] || '',
    subject: DINIYAH_SUBJECT_OPTIONS[0] as string,
    material: '',
    objective: '',
    activity: '',
    obstacle: '',
    followUp: '',
  });
  const [journalSaved, setJournalSaved] = useState<string | null>(null);

  // Assignments state (with class selector & datetime-local deadline)
  const [assignForm, setAssignForm] = useState({
    title: '',
    subject: DINIYAH_SUBJECT_OPTIONS[0] as string,
    className: classOptions[0] || '',
    dueDate: defaultDueDateTime(),
    description: '',
  });
  const [assignFeedback, setAssignFeedback] = useState<string | null>(null);

  // Incident state (manual date input)
  const [editingIncident, setEditingIncident] = useState<IncidentRecord | null>(null);
  const [incForm, setIncForm] = useState({
    date: today,
    className: classOptions[0] || '',
    studentId: '',
    category: 'Permasalahan Pembelajaran' as IncidentCategory,
    chronology: '',
    actionTaken: '',
    sharedWithParent: true,
  });

  const diniyahJournals = useMemo(
    () =>
      journals.filter(
        (j) =>
          ALL_DINIYAH_SUBJECTS.some((s) => s.toLowerCase() === j.subject.toLowerCase()) ||
          j.subject.toLowerCase().includes('diniyah'),
      ),
    [journals],
  );

  const diniyahAssignments = useMemo(
    () =>
      assignments.filter(
        (a) =>
          ALL_DINIYAH_SUBJECTS.some((s) => s.toLowerCase() === a.subject.toLowerCase()) ||
          a.subject.toLowerCase().includes('diniyah'),
      ),
    [assignments],
  );

  const attendanceStudents = useMemo(
    () => (attClass === 'ALL' ? students : students.filter((s) => s.className === attClass)),
    [students, attClass],
  );

  const incidentStudentOptions = useMemo(
    () =>
      incForm.className
        ? students.filter((s) => s.className === incForm.className)
        : students,
    [students, incForm.className],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.id === studentId);
    if (!student || !material.trim()) return;
    const safeScore = Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;
    setErrorMsg(null);
    try {
      await onSave({
        id: makeId('din'),
        studentId: student.id,
        studentName: student.name,
        className: student.className,
        subject: effectiveGradeSubject || subject,
        date: today,
        material: material.trim(),
        competency: competency.trim(),
        score: safeScore,
        attendance,
        note: note.trim(),
        teacherName,
        ownerId: student.ownerId,
      });
      setMaterial('');
      setCompetency('');
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data diniyah.');
    }
  };

  const handleJournalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveJournal || !journalForm.material.trim()) return;
    setJournalSaved(null);
    const nowIso = new Date().toISOString();
    try {
      const id = editingJournal ? editingJournal.id : makeId('jrnd');
      await onSaveJournal({
        id,
        date: journalForm.date || today,
        className: journalForm.className || classOptions[0] || 'Umum',
        subject: effectiveSubjectOptions.includes(journalForm.subject)
          ? journalForm.subject
          : effectiveSubjectOptions[0] || journalForm.subject,
        material: journalForm.material.trim(),
        objective: journalForm.objective.trim(),
        activity: journalForm.activity.trim(),
        method: 'Talaqqi & Diskusi',
        result: '',
        obstacle: journalForm.obstacle.trim(),
        followUp: journalForm.followUp.trim(),
        teacherName: editingJournal?.teacherName || teacherName,
        ownerId: '',
        createdAt: editingJournal?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      setEditingJournal(null);
      setJournalForm({
        ...journalForm,
        date: today,
        material: '',
        objective: '',
        activity: '',
        obstacle: '',
        followUp: '',
      });
      setJournalSaved('Jurnal pelajaran diniyah berhasil disimpan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan jurnal diniyah.');
    }
  };

  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDoc || !assignForm.title.trim()) return;
    const nowIso = new Date().toISOString();
    const id = makeId('tskd');
    await onSaveDoc('assignments', id, {
      id,
      title: assignForm.title.trim(),
      subject: effectiveSubjectOptions.includes(assignForm.subject)
        ? assignForm.subject
        : effectiveSubjectOptions[0] || assignForm.subject,
      className: assignForm.className || classOptions[0] || '',
      dueDate: assignForm.dueDate,
      description: assignForm.description.trim(),
      status: 'Aktif',
      teacherName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setAssignForm({ ...assignForm, title: '', description: '', dueDate: defaultDueDateTime() });
    setAssignFeedback('Penugasan diniyah berhasil dipublikasikan.');
  };

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDoc || !incForm.chronology.trim()) return;
    const stu =
      incidentStudentOptions.find((s) => s.id === incForm.studentId) ?? incidentStudentOptions[0];
    if (!stu) return;
    const nowIso = new Date().toISOString();
    const id = editingIncident ? editingIncident.id : makeId('inc');
    await onSaveDoc('incidents', id, {
      id,
      studentId: stu.id,
      studentName: stu.name,
      className: stu.className,
      dateTime: `${incForm.date || today} ${nowIso.slice(11, 16)}`,
      category: incForm.category,
      chronology: incForm.chronology.trim(),
      actionTaken: incForm.actionTaken.trim(),
      followUp: '',
      reporterName: editingIncident?.reporterName || teacherName,
      isSensitive: false,
      sharedWithParent: incForm.sharedWithParent,
      status: editingIncident?.status || 'Terbuka',
      createdAt: editingIncident?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    setEditingIncident(null);
    setIncForm({ ...incForm, date: today, chronology: '', actionTaken: '' });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#263238]">Pembelajaran Diniyah</h1>
        <p className="text-xs text-[#78909C]">
          Nilai kompetensi, checklist kehadiran, jurnal pelajaran, penugasan dengan tenggat waktu,
          serta laporan kejadian siswa. Edit/hapus terbuka 24 jam (setelah itu khusus Admin).
        </p>
      </div>

      {!readOnly && (
        <div className="inline-flex flex-wrap rounded-lg bg-[#ECEFF1] p-1 gap-1">
          {[
            { key: 'grades', label: 'Nilai & Evaluasi' },
            { key: 'attendance', label: 'Checklist Kehadiran' },
            { key: 'journal', label: `Jurnal Pelajaran (${diniyahJournals.length})` },
            ...(onSaveDoc
              ? [
                  { key: 'assignments', label: `Penugasan (${diniyahAssignments.length})` },
                  { key: 'reports', label: `Laporan & Kejadian (${incidents.length})` },
                ]
              : []),
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as typeof tab)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
                tab === item.key ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'attendance' && !readOnly && (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#263238]">Checklist Kehadiran Diniyah</h2>
              <p className="text-xs text-[#78909C]">
                Pilih status Hadir, Izin, Sakit, Alpa, atau Terlambat per mata pelajaran diniyah.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Mata pelajaran diniyah"
                value={effectiveAttSubject}
                onChange={(e) => setAttSubject(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs"
              >
                {effectiveSubjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter kelas diniyah"
                value={attClass}
                onChange={(e) => setAttClass(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">Semua Kelas ({students.length})</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Tanggal kehadiran diniyah"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <SessionAttendanceChecklist
            program="Diniyah"
            subjectOrGroup={effectiveAttSubject}
            date={attDate}
            students={attendanceStudents}
            existingRecords={sessionAttendance}
            teacherName={teacherName}
            onSaveBatch={onSaveAttendanceBatch ?? (async () => {})}
          />
        </div>
      )}

      {tab === 'journal' && !readOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleJournalSubmit}
            className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingJournal ? 'Edit Jurnal Diniyah' : 'Input Jurnal Pelajaran Diniyah'}
              </h2>
              {editingJournal && (
                <button
                  type="button"
                  onClick={() => setEditingJournal(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A]"
                >
                  <X className="h-3 w-3" />
                  Batal
                </button>
              )}
            </div>
            {journalSaved && (
              <div role="status" className="rounded-lg bg-[#66BB6A]/15 px-3 py-2 text-xs text-[#1B5E20]">
                {journalSaved}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Tanggal</label>
                <input
                  type="date"
                  value={journalForm.date}
                  onChange={(e) => setJournalForm({ ...journalForm, date: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Mata Pelajaran</label>
                <select
                  value={
                    effectiveSubjectOptions.includes(journalForm.subject)
                      ? journalForm.subject
                      : effectiveSubjectOptions[0] || ''
                  }
                  onChange={(e) => setJournalForm({ ...journalForm, subject: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs"
                >
                  {effectiveSubjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Kelas</label>
              <select
                value={journalForm.className}
                onChange={(e) => setJournalForm({ ...journalForm, className: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Materi Pembelajaran *</label>
              <input
                required
                value={journalForm.material}
                onChange={(e) => setJournalForm({ ...journalForm, material: e.target.value })}
                placeholder="cth: Tata Cara Wudhu & Tayammum"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Tujuan Pembelajaran</label>
              <input
                value={journalForm.objective}
                onChange={(e) => setJournalForm({ ...journalForm, objective: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Aktivitas / Ringkasan</label>
              <textarea
                rows={2}
                value={journalForm.activity}
                onChange={(e) => setJournalForm({ ...journalForm, activity: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              {editingJournal ? 'Perbarui Jurnal Diniyah' : 'Simpan Jurnal Diniyah'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
            <div className="border-b border-[#CFD8DC] px-4 py-3">
              <h2 className="text-sm font-semibold text-[#263238]">Riwayat Jurnal Pelajaran Diniyah</h2>
            </div>
            <div className="divide-y divide-[#ECEFF1]">
              {diniyahJournals.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#78909C]">
                  Belum ada jurnal pelajaran diniyah.
                </p>
              ) : (
                diniyahJournals.map((j) => {
                  const mod = canModifyRecordWithin24Hours(j, isAdmin);
                  return (
                    <div key={j.id} className="p-4 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#263238]">
                          {j.subject} · {j.material}
                        </p>
                        <p className="text-xs text-[#78909C] mt-0.5">
                          {j.date} · {j.className} · {j.teacherName}
                        </p>
                        {j.objective && (
                          <p className="text-xs text-[#546E7A] mt-1">Tujuan: {j.objective}</p>
                        )}
                        {j.activity && (
                          <p className="text-xs text-[#546E7A] mt-0.5">Aktivitas: {j.activity}</p>
                        )}
                      </div>
                      {mod.allowed ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingJournal(j);
                              setJournalForm({
                                date: j.date,
                                className: j.className,
                                subject: j.subject,
                                material: j.material,
                                objective: j.objective || '',
                                activity: j.activity || '',
                                obstacle: j.obstacle || '',
                                followUp: j.followUp || '',
                              });
                            }}
                            aria-label={`Edit jurnal ${j.material}`}
                            className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {onDeleteJournal && (
                            <button
                              type="button"
                              onClick={() => void onDeleteJournal(j.id)}
                              aria-label={`Hapus jurnal ${j.material}`}
                              className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-1 text-[10px] font-medium text-[#546E7A] shrink-0">
                          <Lock className="h-3 w-3" />
                          Terkunci (&gt;24 jam)
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'assignments' && !readOnly && onSaveDoc && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleAssignmentSubmit(e)}
            className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-[#263238]">Buat Penugasan Diniyah</h2>
            {assignFeedback && (
              <div role="status" className="rounded-lg bg-[#66BB6A]/15 px-3 py-2 text-xs text-[#1B5E20]">
                {assignFeedback}
              </div>
            )}
            <input
              required
              placeholder="Judul Tugas *"
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={
                  effectiveSubjectOptions.includes(assignForm.subject)
                    ? assignForm.subject
                    : effectiveSubjectOptions[0] || ''
                }
                onChange={(e) => setAssignForm({ ...assignForm, subject: e.target.value })}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs"
              >
                {effectiveSubjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih Kelas Tugas Diniyah"
                value={assignForm.className}
                onChange={(e) => setAssignForm({ ...assignForm, className: e.target.value })}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                Waktu Tenggat Pengumpulan Tugas *
              </label>
              <input
                type="datetime-local"
                required
                aria-label="Waktu Tenggat Tugas Diniyah"
                value={assignForm.dueDate}
                onChange={(e) => setAssignForm({ ...assignForm, dueDate: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Instruksi tugas diniyah..."
              value={assignForm.description}
              onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
            >
              Publikasikan Tugas Diniyah
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {diniyahAssignments.length === 0 ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada penugasan diniyah.
              </div>
            ) : (
              diniyahAssignments.map((tsk) => (
                <div key={tsk.id} className="rounded-xl border border-[#CFD8DC] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#263238]">{tsk.title}</p>
                      <p className="text-xs text-[#78909C]">
                        {tsk.subject} · {tsk.className || 'Semua Kelas'} · Tenggat{' '}
                        {formatDueDateTime(tsk.dueDate)}
                      </p>
                    </div>
                    {onDeleteDoc && (
                      <button
                        type="button"
                        onClick={() => void onDeleteDoc('assignments', tsk.id)}
                        aria-label={`Hapus tugas ${tsk.title}`}
                        className="rounded-lg p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {tsk.description && (
                    <p className="mt-1.5 text-xs text-[#546E7A]">{tsk.description}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'reports' && !readOnly && onSaveDoc && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleIncidentSubmit(e)}
            className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#263238]">
                {editingIncident ? 'Edit Kejadian Siswa' : 'Tambah Laporan Kejadian Siswa'}
              </h2>
              {editingIncident && (
                <button
                  type="button"
                  onClick={() => setEditingIncident(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A]"
                >
                  <X className="h-3 w-3" />
                  Batal
                </button>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                Tanggal Kejadian *
              </label>
              <input
                type="date"
                required
                value={incForm.date}
                onChange={(e) => setIncForm({ ...incForm, date: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incForm.className}
                onChange={(e) => setIncForm({ ...incForm, className: e.target.value, studentId: '' })}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                required
                value={incForm.studentId || incidentStudentOptions[0]?.id || ''}
                onChange={(e) => setIncForm({ ...incForm, studentId: e.target.value })}
                className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-2 text-xs"
              >
                {incidentStudentOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={incForm.category}
              onChange={(e) =>
                setIncForm({ ...incForm, category: e.target.value as IncidentCategory })
              }
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
            >
              <option>Prestasi</option>
              <option>Perilaku Positif</option>
              <option>Pelanggaran Kedisiplinan</option>
              <option>Konflik Antarsiswa</option>
              <option>Permasalahan Pembelajaran</option>
              <option>Kesehatan / Keselamatan</option>
              <option>Lainnya</option>
            </select>
            <textarea
              required
              rows={2}
              placeholder="Kronologi kejadian *"
              value={incForm.chronology}
              onChange={(e) => setIncForm({ ...incForm, chronology: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <input
              placeholder="Tindakan yang dilakukan"
              value={incForm.actionTaken}
              onChange={(e) => setIncForm({ ...incForm, actionTaken: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
            >
              {editingIncident ? 'Perbarui Kejadian' : 'Simpan Kejadian Siswa'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
              <div className="border-b border-[#CFD8DC] px-4 py-3 text-sm font-semibold text-[#263238]">
                Riwayat Kejadian Siswa ({incidents.length})
              </div>
              <div className="divide-y divide-[#ECEFF1]">
                {incidents.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#78909C]">
                    Belum ada kejadian siswa tercatat.
                  </p>
                ) : (
                  incidents.map((inc) => {
                    const mod = canModifyRecordWithin24Hours(inc, isAdmin);
                    return (
                      <div key={inc.id} className="p-4 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#263238]">
                            {inc.studentName} ({inc.className}) · {inc.category}
                          </p>
                          <p className="text-[11px] text-[#78909C]">{inc.dateTime}</p>
                          <p className="text-xs text-[#37474F] mt-1">{inc.chronology}</p>
                        </div>
                        {mod.allowed ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIncident(inc);
                                setIncForm({
                                  date: inc.dateTime.slice(0, 10) || today,
                                  className: inc.className,
                                  studentId: inc.studentId,
                                  category: inc.category,
                                  chronology: inc.chronology,
                                  actionTaken: inc.actionTaken || '',
                                  sharedWithParent: inc.sharedWithParent,
                                });
                              }}
                              className="rounded-lg p-1 text-[#546E7A] hover:bg-[#ECEFF1]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {onDeleteDoc && (
                              <button
                                type="button"
                                onClick={() => void onDeleteDoc('incidents', inc.id)}
                                className="rounded-lg p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#546E7A] shrink-0">
                            <Lock className="h-3 w-3" />
                            Terkunci
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {dailyReports.length > 0 && (
              <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
                <div className="border-b border-[#CFD8DC] px-4 py-3 text-sm font-semibold text-[#263238]">
                  Laporan Perkembangan Harian ({dailyReports.length})
                </div>
                <div className="divide-y divide-[#ECEFF1]">
                  {dailyReports.slice(0, 10).map((d) => (
                    <div key={d.id} className="p-3.5 text-xs">
                      <p className="font-semibold text-[#263238]">
                        {d.studentName}{' '}
                        <span className="font-normal text-[#78909C]">· {d.date}</span>
                      </p>
                      <p className="text-[#546E7A] mt-0.5">{d.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {(tab === 'grades' || readOnly) && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <h2 className="text-sm font-semibold text-[#263238]">Input Nilai &amp; Evaluasi Diniyah</h2>
              {errorMsg && (
                <div role="alert" className="rounded-lg bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Siswa *</label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.className})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Mata Pelajaran</label>
                  <select
                    value={effectiveGradeSubject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                  >
                    {effectiveSubjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Kehadiran</label>
                  <select
                    value={attendance}
                    onChange={(e) => setAttendance(e.target.value as AttendanceStatus)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                  >
                    <option value="Hadir">Hadir</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Tanpa Keterangan">Tanpa Keterangan</option>
                    <option value="Terlambat">Terlambat</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Materi Pembelajaran *</label>
                <input
                  required
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Materi pembelajaran *"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Kompetensi</label>
                <input
                  value={competency}
                  onChange={(e) => setCompetency(e.target.value)}
                  placeholder="Kompetensi yang dicapai"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Nilai (0–100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={score}
                  onChange={(e) => setScore(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Catatan Evaluasi</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan evaluasi pembelajaran..."
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                <Plus className="h-4 w-4" />
                Simpan Data Diniyah
              </button>
            </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-7'} rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">Siswa &amp; Mapel</th>
                  <th className="px-4 py-3">Materi &amp; Kompetensi</th>
                  <th className="px-4 py-3 text-right">Nilai</th>
                  {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={readOnly ? 3 : 4} className="px-4 py-8 text-center text-xs text-[#78909C]">
                      Belum ada catatan pembelajaran diniyah.
                    </td>
                  </tr>
                ) : (
                  records.map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#263238]">{rec.studentName}</p>
                        <p className="text-xs text-[#78909C]">
                          {rec.subject} · {rec.date} · {rec.attendance}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#546E7A]">
                        <div className="font-medium text-[#37474F]">{rec.material}</div>
                        {rec.competency && <div className="text-[#78909C]">{rec.competency}</div>}
                        {rec.note && <div className="mt-1 text-[11px] text-[#546E7A]">{rec.note}</div>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums">
                        {rec.score}
                      </td>
                      {!readOnly && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleting(rec)}
                            aria-label={`Hapus diniyah ${rec.studentName}`}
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

      <ConfirmDialog
        open={Boolean(deleting)}
        destructive
        title="Hapus Data Diniyah?"
        description={`Hapus nilai ${deleting?.subject} milik ${deleting?.studentName}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            try {
              await onDelete(deleting.id);
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data diniyah.');
            } finally {
              setDeleting(null);
            }
          }
        }}
      />
    </div>
  );
};
