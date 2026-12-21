import React, { useEffect, useState } from 'react';
import { Lock, Pencil, Plus, Save, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  AssignmentRecord,
  DailyReport,
  GradeRecord,
  GradeWeights,
  IncidentCategory,
  IncidentRecord,
  LearningJournal,
  Student,
  Subject,
} from '../types';
import {
  buildGradeDescription,
  calculateFinalScore,
  canModifyRecordWithin24Hours,
  formatDueDateTime,
  mapScoreToPredicate,
} from '../utils/academic';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AcademicsViewProps {
  students: Student[];
  subjects: Subject[];
  grades: GradeRecord[];
  journals: LearningJournal[];
  dailyReports: DailyReport[];
  incidents: IncidentRecord[];
  assignments: AssignmentRecord[];
  weights: GradeWeights;
  classKey?: string;
  homeroomClassName?: string;
  availableClasses?: string[];
  teacherName: string;
  readOnly?: boolean;
  isAdmin?: boolean;
  assignedSubjects?: string[];
  hideHomeroomTabs?: boolean;
  onSaveGradeWeights?: (weights: GradeWeights, classKey?: string) => Promise<void>;
  onSaveDoc: (col: string, id: string, data: Record<string, unknown>) => Promise<void>;
  onDeleteDoc: (col: string, id: string) => Promise<void>;
}

const defaultDueDateTime = () => {
  const dt = new Date(Date.now() + 3 * 86400000);
  return `${dt.toISOString().slice(0, 10)}T23:59`;
};

export const AcademicsView: React.FC<AcademicsViewProps> = ({
  students,
  subjects,
  grades,
  journals,
  dailyReports,
  incidents,
  assignments,
  weights,
  classKey,
  homeroomClassName,
  availableClasses = [],
  teacherName,
  readOnly = false,
  isAdmin = false,
  assignedSubjects,
  hideHomeroomTabs = false,
  onSaveGradeWeights,
  onSaveDoc,
  onDeleteDoc,
}) => {
  const [tab, setTab] = useState<
    'grades' | 'journals' | 'daily' | 'incidents' | 'assignments' | 'weights'
  >('grades');
  const [weightForm, setWeightForm] = useState<GradeWeights>({ ...weights });
  const [savingWeights, setSavingWeights] = useState(false);
  const [weightMsg, setWeightMsg] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ col: string; id: string; label: string } | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setWeightForm({ ...weights });
  }, [weights.task, weights.daily, weights.practice, weights.exam, classKey]);

  const today = new Date().toISOString().slice(0, 10);

  // Forms & Edit state
  const [gradeForm, setGradeForm] = useState({
    studentId: '',
    subject: 'Matematika',
    taskScore: 85,
    dailyScore: 85,
    practiceScore: 85,
    examScore: 85,
  });

  const [editingJournal, setEditingJournal] = useState<LearningJournal | null>(null);
  const [journalForm, setJournalForm] = useState({
    className: homeroomClassName || '',
    subject: 'Matematika',
    date: today,
    material: '',
    objective: '',
    activity: '',
    method: 'Diskusi & Latihan Terbimbing',
    result: '',
    obstacle: '',
    followUp: '',
  });

  const [editingDaily, setEditingDaily] = useState<DailyReport | null>(null);
  const [dailyForm, setDailyForm] = useState({
    studentId: '',
    date: today,
    behavior: 'Sangat Baik',
    discipline: 'Baik',
    independence: 'Baik',
    cooperation: 'Baik',
    note: '',
  });

  const [editingIncident, setEditingIncident] = useState<IncidentRecord | null>(null);
  const [incidentForm, setIncidentForm] = useState({
    studentId: '',
    date: today,
    category: 'Prestasi' as IncidentCategory,
    chronology: '',
    actionTaken: '',
    followUp: '',
    isSensitive: false,
    sharedWithParent: true,
  });

  const [editingAssignment, setEditingAssignment] = useState<AssignmentRecord | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    subject: 'Matematika',
    className: homeroomClassName || '',
    description: '',
    dueDate: defaultDueDateTime(),
  });

  useEffect(() => {
    if (homeroomClassName) {
      setAssignmentForm((prev) => ({ ...prev, className: homeroomClassName }));
      setJournalForm((prev) => (prev.className ? prev : { ...prev, className: homeroomClassName }));
    }
  }, [homeroomClassName]);

  const hasSubjectScope = Boolean(assignedSubjects && assignedSubjects.length > 0);
  const subjectNames = hasSubjectScope
    ? Array.from(new Set(assignedSubjects))
    : Array.from(
        new Set([
          'Matematika',
          'Bahasa Indonesia',
          'IPAS',
          'Bahasa Inggris',
          ...subjects.map((s) => s.name),
        ]),
      );

  const classOptions = Array.from(
    new Set([
      ...(homeroomClassName ? [homeroomClassName] : []),
      ...availableClasses,
      ...students.map((s) => s.className).filter(Boolean),
    ]),
  );

  const visibleGrades = hasSubjectScope
    ? grades.filter((g) => assignedSubjects!.includes(g.subject))
    : grades;
  const visibleJournals = hasSubjectScope
    ? journals.filter((j) => assignedSubjects!.includes(j.subject))
    : journals;
  const visibleAssignments = hasSubjectScope
    ? assignments.filter((a) => assignedSubjects!.includes(a.subject))
    : assignments;

  const defaultSubject = subjectNames[0] || 'Matematika';
  const availableTabs: Array<{ key: typeof tab; label: string }> = [
    { key: 'grades', label: 'Nilai Akademik' },
    { key: 'journals', label: 'Jurnal Mengajar' },
    ...(hideHomeroomTabs
      ? []
      : [
          { key: 'daily' as const, label: 'Laporan Harian' },
          { key: 'incidents' as const, label: 'Kejadian Siswa' },
        ]),
    { key: 'assignments', label: 'Penugasan' },
    ...(!readOnly && !hideHomeroomTabs && onSaveGradeWeights
      ? [{ key: 'weights' as const, label: 'Bobot Penilaian' }]
      : []),
  ];

  const activeTab = availableTabs.some((t) => t.key === tab) ? tab : 'grades';

  const renderLockOrActions = (
    item: { createdAt?: string; updatedAt?: string; date?: string; dateTime?: string },
    onEdit: () => void,
    onDelete: () => void,
    label: string,
  ) => {
    if (readOnly) return null;
    const mod = canModifyRecordWithin24Hours(item, isAdmin);
    if (!mod.allowed) {
      return (
        <span
          title="Terkunci karena melewati 24 jam. Hubungi Admin untuk perubahan."
          className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-1 text-[10px] font-medium text-[#546E7A] shrink-0"
        >
          <Lock className="h-3 w-3" />
          Terkunci (&gt;24 jam)
        </span>
      );
    }
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${label}`}
          title="Edit"
          className="rounded-lg p-1 text-[#546E7A] hover:bg-[#ECEFF1]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Hapus ${label}`}
          title="Hapus"
          className="rounded-lg p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#263238]">
          Akademik, Jurnal, Karakter &amp; Penugasan
        </h1>
        <p className="text-xs text-[#78909C]">
          Bobot nilai aktif: Tugas {weights.task}% · Harian {weights.daily}% · Praktik{' '}
          {weights.practice}% · Ujian {weights.exam}% · Edit/hapus laporan terbuka 24 jam (setelah
          itu khusus Admin).
        </p>
      </div>

      {hasSubjectScope && (
        <div className="rounded-lg border border-[#CFD8DC] bg-[#ECEFF1]/60 px-3.5 py-2 text-xs text-[#37474F]">
          Akses Guru Mapel dibatasi ke mata pelajaran: <strong>{subjectNames.join(', ')}</strong>.
        </div>
      )}

      <div className="flex flex-wrap rounded-lg bg-[#ECEFF1] p-1 gap-1 w-fit">
        {availableTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              activeTab === t.key ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 px-3.5 py-2.5 text-xs text-[#B71C1C]"
        >
          {formError}
        </div>
      )}

      {/* Grades */}
      {activeTab === 'grades' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const stu = students.find((s) => s.id === gradeForm.studentId);
                if (!stu) return;
                const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);
                const taskScore = clamp(gradeForm.taskScore);
                const dailyScore = clamp(gradeForm.dailyScore);
                const practiceScore = clamp(gradeForm.practiceScore);
                const examScore = clamp(gradeForm.examScore);
                setFormError(null);
                try {
                  const finalScore = calculateFinalScore(
                    {
                      task: taskScore,
                      daily: dailyScore,
                      practice: practiceScore,
                      exam: examScore,
                    },
                    weights,
                  );
                  const predicate = mapScoreToPredicate(finalScore);
                  const id = makeId('grd');
                  const effectiveSubject = subjectNames.includes(gradeForm.subject)
                    ? gradeForm.subject
                    : defaultSubject;
                  await onSaveDoc('grades', id, {
                    id,
                    studentId: stu.id,
                    studentName: stu.name,
                    className: stu.className,
                    subject: effectiveSubject,
                    taskScore,
                    dailyScore,
                    practiceScore,
                    examScore,
                    finalScore,
                    predicate,
                    description: buildGradeDescription(predicate, effectiveSubject),
                    teacherName,
                  });
                } catch (err) {
                  setFormError(err instanceof Error ? err.message : 'Gagal menyimpan nilai.');
                }
              }}
              className="lg:col-span-4 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <h2 className="text-sm font-semibold text-[#263238]">Input Nilai Siswa</h2>
              <select
                required
                value={gradeForm.studentId}
                onChange={(e) => setGradeForm({ ...gradeForm, studentId: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Siswa --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.className})
                  </option>
                ))}
              </select>
              <select
                value={gradeForm.subject}
                onChange={(e) => setGradeForm({ ...gradeForm, subject: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                {subjectNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { k: 'taskScore', l: 'Tugas' },
                  { k: 'dailyScore', l: 'Harian' },
                  { k: 'practiceScore', l: 'Praktik' },
                  { k: 'examScore', l: 'Ujian' },
                ].map((f) => (
                  <div key={f.k}>
                    <label className="block text-[11px] text-[#546E7A] mb-1">{f.l}</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={gradeForm[f.k as keyof typeof gradeForm] as number}
                      onChange={(e) =>
                        setGradeForm({ ...gradeForm, [f.k]: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                <Plus className="h-4 w-4" />
                Hitung &amp; Simpan Nilai
              </button>
            </form>
          )}
          <div className={`${readOnly ? '' : 'lg:col-span-8'} rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Mapel</th>
                  <th className="px-4 py-3 text-right">Akhir</th>
                  <th className="px-4 py-3">Predikat</th>
                  {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {visibleGrades.length === 0 ? (
                  <tr>
                    <td colSpan={readOnly ? 4 : 5} className="px-4 py-8 text-center text-xs text-[#78909C]">
                      Belum ada nilai akademik.
                    </td>
                  </tr>
                ) : (
                  visibleGrades.map((g) => (
                    <tr key={g.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#263238]">{g.studentName}</p>
                        <p className="text-xs text-[#78909C]">{g.className}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#546E7A]">
                        <div className="font-medium text-[#37474F]">{g.subject}</div>
                        <div className="text-[#78909C] line-clamp-1">{g.description}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums">
                        {g.finalScore}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-[#2E7D32]">
                        {g.predicate}
                      </td>
                      {!readOnly && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDel({ col: 'grades', id: g.id, label: g.studentName })
                            }
                            aria-label={`Hapus nilai ${g.studentName}`}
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

      {/* Journals */}
      {activeTab === 'journals' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!journalForm.material.trim()) return;
                setFormError(null);
                const nowIso = new Date().toISOString();
                try {
                  const id = editingJournal ? editingJournal.id : makeId('jrn');
                  const effectiveSubject = subjectNames.includes(journalForm.subject)
                    ? journalForm.subject
                    : defaultSubject;
                  await onSaveDoc('journals', id, {
                    ...journalForm,
                    id,
                    subject: effectiveSubject,
                    date: journalForm.date || today,
                    teacherName: editingJournal?.teacherName || teacherName,
                    createdAt: editingJournal?.createdAt || nowIso,
                    updatedAt: nowIso,
                  });
                  setEditingJournal(null);
                  setJournalForm({
                    ...journalForm,
                    date: today,
                    material: '',
                    objective: '',
                    result: '',
                    obstacle: '',
                    followUp: '',
                  });
                } catch (err) {
                  setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jurnal.');
                }
              }}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingJournal ? 'Edit Jurnal Pembelajaran' : 'Isi Jurnal Pembelajaran'}
                </h2>
                {editingJournal && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingJournal(null);
                      setJournalForm({ ...journalForm, material: '', objective: '', result: '' });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A]"
                  >
                    <X className="h-3 w-3" />
                    Batal
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={journalForm.date}
                  onChange={(e) => setJournalForm({ ...journalForm, date: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Kelas *"
                  value={journalForm.className}
                  onChange={(e) => setJournalForm({ ...journalForm, className: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <select
                required
                value={subjectNames.includes(journalForm.subject) ? journalForm.subject : defaultSubject}
                onChange={(e) => setJournalForm({ ...journalForm, subject: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                {subjectNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Materi Pembelajaran *"
                value={journalForm.material}
                onChange={(e) => setJournalForm({ ...journalForm, material: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <input
                placeholder="Tujuan Pembelajaran"
                value={journalForm.objective}
                onChange={(e) => setJournalForm({ ...journalForm, objective: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Hasil & tindak lanjut..."
                value={journalForm.result}
                onChange={(e) => setJournalForm({ ...journalForm, result: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                {editingJournal ? 'Perbarui Jurnal' : 'Simpan Jurnal'}
              </button>
            </form>
          )}
          <div className={`${readOnly ? '' : 'lg:col-span-7'} space-y-3`}>
            {visibleJournals.length === 0 ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada jurnal pembelajaran.
              </div>
            ) : (
              visibleJournals.map((j) => (
                <div key={j.id} className="rounded-xl border border-[#CFD8DC] bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#263238]">{j.material}</p>
                      <p className="text-xs text-[#78909C]">
                        {j.subject} · {j.className} · {j.date} · {j.teacherName}
                      </p>
                    </div>
                    {renderLockOrActions(
                      j,
                      () => {
                        setEditingJournal(j);
                        setJournalForm({
                          className: j.className,
                          subject: j.subject,
                          date: j.date,
                          material: j.material,
                          objective: j.objective || '',
                          activity: j.activity || '',
                          method: j.method || 'Diskusi',
                          result: j.result || '',
                          obstacle: j.obstacle || '',
                          followUp: j.followUp || '',
                        });
                      },
                      () => setConfirmDel({ col: 'journals', id: j.id, label: j.material }),
                      `jurnal ${j.material}`,
                    )}
                  </div>
                  {j.objective && <p className="mt-2 text-xs text-[#546E7A]">Tujuan: {j.objective}</p>}
                  {j.result && <p className="mt-1 text-xs text-[#37474F]">Hasil: {j.result}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Daily Character / General Reports */}
      {activeTab === 'daily' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dailyForm.note.trim() && !dailyForm.studentId) return;
                const stu = students.find((s) => s.id === dailyForm.studentId);
                setFormError(null);
                const nowIso = new Date().toISOString();
                try {
                  const id = editingDaily ? editingDaily.id : makeId('dlr');
                  await onSaveDoc('dailyReports', id, {
                    id,
                    studentId: stu?.id || '',
                    studentName: stu ? stu.name : `Perkembangan Umum (${homeroomClassName || 'Kelas'})`,
                    className: stu?.className || homeroomClassName || 'Semua Kelas',
                    isGeneral: !stu,
                    date: dailyForm.date || today,
                    behavior: dailyForm.behavior,
                    discipline: dailyForm.discipline,
                    independence: dailyForm.independence,
                    cooperation: dailyForm.cooperation,
                    note: dailyForm.note.trim(),
                    teacherName: editingDaily?.teacherName || teacherName,
                    createdAt: editingDaily?.createdAt || nowIso,
                    updatedAt: nowIso,
                  });
                  setEditingDaily(null);
                  setDailyForm({ ...dailyForm, date: today, note: '' });
                } catch (err) {
                  setFormError(
                    err instanceof Error ? err.message : 'Gagal menyimpan laporan harian.',
                  );
                }
              }}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingDaily ? 'Edit Laporan Harian' : 'Catatan Perkembangan Harian'}
                </h2>
                {editingDaily && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDaily(null);
                      setDailyForm({ ...dailyForm, note: '' });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A]"
                  >
                    <X className="h-3 w-3" />
                    Batal
                  </button>
                )}
              </div>
              <input
                type="date"
                aria-label="Tanggal laporan harian"
                value={dailyForm.date}
                onChange={(e) => setDailyForm({ ...dailyForm, date: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
              <select
                value={dailyForm.studentId}
                onChange={(e) => setDailyForm({ ...dailyForm, studentId: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Laporan Umum Kelas (Tanpa Siswa Spesifik) --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.className})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                {['behavior', 'discipline', 'independence', 'cooperation'].map((k) => (
                  <div key={k}>
                    <label className="block text-[11px] text-[#546E7A] mb-1">
                      {k === 'behavior'
                        ? 'Perilaku'
                        : k === 'discipline'
                          ? 'Kedisiplinan'
                          : k === 'independence'
                            ? 'Kemandirian'
                            : 'Kerja Sama'}
                    </label>
                    <select
                      value={dailyForm[k as keyof typeof dailyForm]}
                      onChange={(e) => setDailyForm({ ...dailyForm, [k]: e.target.value })}
                      className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2 py-1.5 text-xs"
                    >
                      <option>Sangat Baik</option>
                      <option>Baik</option>
                      <option>Cukup</option>
                      <option>Perlu Pembinaan</option>
                    </select>
                  </div>
                ))}
              </div>
              <textarea
                required
                rows={2}
                placeholder="Perkembangan umum / catatan khusus..."
                value={dailyForm.note}
                onChange={(e) => setDailyForm({ ...dailyForm, note: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                {editingDaily ? 'Perbarui Laporan Harian' : 'Simpan Laporan Harian'}
              </button>
            </form>
          )}
          <div className={`${readOnly ? '' : 'lg:col-span-7'} space-y-3`}>
            {dailyReports.length === 0 ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada laporan karakter harian.
              </div>
            ) : (
              dailyReports.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#CFD8DC] bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#263238]">
                        {d.studentName}{' '}
                        <span className="text-xs font-normal text-[#78909C]">· {d.date}</span>
                      </p>
                      <p className="mt-1 text-xs text-[#546E7A]">
                        Perilaku: {d.behavior} · Disiplin: {d.discipline} · Mandiri: {d.independence} ·
                        Kerja sama: {d.cooperation}
                      </p>
                    </div>
                    {renderLockOrActions(
                      d,
                      () => {
                        setEditingDaily(d);
                        setDailyForm({
                          studentId: d.studentId || '',
                          date: d.date,
                          behavior: d.behavior,
                          discipline: d.discipline,
                          independence: d.independence,
                          cooperation: d.cooperation,
                          note: d.note || '',
                        });
                      },
                      () => setConfirmDel({ col: 'dailyReports', id: d.id, label: d.studentName }),
                      `laporan ${d.studentName}`,
                    )}
                  </div>
                  {d.note && <p className="mt-1.5 text-xs text-[#37474F]">{d.note}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Incidents (with manual date input & 24h edit/delete lock) */}
      {activeTab === 'incidents' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const stu = students.find((s) => s.id === incidentForm.studentId);
                if (!stu || !incidentForm.chronology.trim()) return;
                setFormError(null);
                const nowIso = new Date().toISOString();
                try {
                  const id = editingIncident ? editingIncident.id : makeId('inc');
                  const timePart = editingIncident?.dateTime?.slice(11, 16) || nowIso.slice(11, 16);
                  await onSaveDoc('incidents', id, {
                    id,
                    studentId: stu.id,
                    studentName: stu.name,
                    className: stu.className,
                    dateTime: `${incidentForm.date || today} ${timePart}`,
                    category: incidentForm.category,
                    chronology: incidentForm.chronology.trim(),
                    actionTaken: incidentForm.actionTaken.trim(),
                    followUp: incidentForm.followUp.trim(),
                    isSensitive: incidentForm.isSensitive,
                    sharedWithParent: incidentForm.sharedWithParent,
                    reporterName: editingIncident?.reporterName || teacherName,
                    status: editingIncident?.status || 'Terbuka',
                    createdAt: editingIncident?.createdAt || nowIso,
                    updatedAt: nowIso,
                  });
                  setEditingIncident(null);
                  setIncidentForm({
                    ...incidentForm,
                    date: today,
                    chronology: '',
                    actionTaken: '',
                    followUp: '',
                  });
                } catch (err) {
                  setFormError(
                    err instanceof Error ? err.message : 'Gagal menyimpan kejadian siswa.',
                  );
                }
              }}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingIncident ? 'Edit Kejadian Siswa' : 'Laporan Kejadian Siswa'}
                </h2>
                {editingIncident && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingIncident(null);
                      setIncidentForm({ ...incidentForm, chronology: '', actionTaken: '' });
                    }}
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
                  aria-label="Tanggal Kejadian"
                  value={incidentForm.date}
                  onChange={(e) => setIncidentForm({ ...incidentForm, date: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <select
                required
                value={incidentForm.studentId}
                onChange={(e) => setIncidentForm({ ...incidentForm, studentId: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Siswa --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.className})
                  </option>
                ))}
              </select>
              <select
                value={incidentForm.category}
                onChange={(e) =>
                  setIncidentForm({
                    ...incidentForm,
                    category: e.target.value as IncidentCategory,
                  })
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
                value={incidentForm.chronology}
                onChange={(e) => setIncidentForm({ ...incidentForm, chronology: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <input
                placeholder="Tindakan yang dilakukan"
                value={incidentForm.actionTaken}
                onChange={(e) => setIncidentForm({ ...incidentForm, actionTaken: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-[#37474F]">
                <input
                  type="checkbox"
                  checked={incidentForm.sharedWithParent}
                  onChange={(e) =>
                    setIncidentForm({ ...incidentForm, sharedWithParent: e.target.checked })
                  }
                />
                Setujui untuk dibagikan kepada Orang Tua
              </label>
              <label className="flex items-center gap-2 text-xs text-[#37474F]">
                <input
                  type="checkbox"
                  checked={incidentForm.isSensitive}
                  onChange={(e) =>
                    setIncidentForm({ ...incidentForm, isSensitive: e.target.checked })
                  }
                />
                Tandai sebagai catatan sensitif (akses terbatas)
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                {editingIncident ? 'Perbarui Kejadian' : 'Simpan Kejadian'}
              </button>
            </form>
          )}
          <div className={`${readOnly ? '' : 'lg:col-span-7'} space-y-3`}>
            {incidents.length === 0 ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada laporan kejadian siswa.
              </div>
            ) : (
              incidents.map((inc) => (
                <div key={inc.id} className="rounded-xl border border-[#CFD8DC] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#263238]">
                        {inc.studentName} · {inc.category}
                      </p>
                      <p className="text-[11px] text-[#78909C]">
                        {inc.dateTime} · {inc.status} ·{' '}
                        {inc.sharedWithParent ? 'Dibagikan ke Ortu' : 'Internal saja'}
                        {inc.isSensitive ? ' · Sensitif' : ''}
                      </p>
                    </div>
                    {renderLockOrActions(
                      inc,
                      () => {
                        setEditingIncident(inc);
                        setIncidentForm({
                          studentId: inc.studentId,
                          date: inc.dateTime.slice(0, 10) || today,
                          category: inc.category,
                          chronology: inc.chronology,
                          actionTaken: inc.actionTaken || '',
                          followUp: inc.followUp || '',
                          isSensitive: inc.isSensitive,
                          sharedWithParent: inc.sharedWithParent,
                        });
                      },
                      () =>
                        setConfirmDel({
                          col: 'incidents',
                          id: inc.id,
                          label: `kejadian ${inc.studentName}`,
                        }),
                      `kejadian ${inc.studentName}`,
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-[#37474F]">{inc.chronology}</p>
                  {inc.actionTaken && (
                    <p className="mt-1 text-[11px] text-[#546E7A]">Tindakan: {inc.actionTaken}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Assignments (with datetime-local deadline & auto-locked homeroom class) */}
      {activeTab === 'assignments' && (
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!assignmentForm.title.trim()) return;
                setFormError(null);
                const nowIso = new Date().toISOString();
                try {
                  const id = editingAssignment ? editingAssignment.id : makeId('tsk');
                  const effectiveSubject = subjectNames.includes(assignmentForm.subject)
                    ? assignmentForm.subject
                    : defaultSubject;
                  const effectiveClass = homeroomClassName || assignmentForm.className;
                  await onSaveDoc('assignments', id, {
                    ...assignmentForm,
                    id,
                    className: effectiveClass,
                    subject: effectiveSubject,
                    status: editingAssignment?.status || 'Aktif',
                    teacherName: editingAssignment?.teacherName || teacherName,
                    createdAt: editingAssignment?.createdAt || nowIso,
                    updatedAt: nowIso,
                  });
                  setEditingAssignment(null);
                  setAssignmentForm({
                    title: '',
                    subject: effectiveSubject,
                    className: homeroomClassName || '',
                    description: '',
                    dueDate: defaultDueDateTime(),
                  });
                } catch (err) {
                  setFormError(err instanceof Error ? err.message : 'Gagal menyimpan penugasan.');
                }
              }}
              className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingAssignment ? 'Edit Penugasan Siswa' : 'Buat Penugasan Siswa'}
                </h2>
                {editingAssignment && (
                  <button
                    type="button"
                    onClick={() => setEditingAssignment(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A]"
                  >
                    <X className="h-3 w-3" />
                    Batal
                  </button>
                )}
              </div>
              <input
                required
                placeholder="Judul Tugas *"
                value={assignmentForm.title}
                onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={
                    subjectNames.includes(assignmentForm.subject)
                      ? assignmentForm.subject
                      : defaultSubject
                  }
                  onChange={(e) =>
                    setAssignmentForm({ ...assignmentForm, subject: e.target.value })
                  }
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                >
                  {subjectNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                {homeroomClassName ? (
                  <input
                    readOnly
                    aria-label="Kelas penerima otomatis"
                    value={homeroomClassName}
                    title="Otomatis terkunci ke kelas binaan Anda"
                    className="rounded-lg border border-[#CFD8DC] bg-[#ECEFF1] px-3 py-2 text-sm font-medium text-[#37474F] cursor-not-allowed"
                  />
                ) : (
                  <select
                    aria-label="Kelas Penerima"
                    value={assignmentForm.className}
                    onChange={(e) =>
                      setAssignmentForm({ ...assignmentForm, className: e.target.value })
                    }
                    className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Semua Kelas</option>
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                  Waktu Tenggat Pengumpulan Tugas *
                </label>
                <input
                  type="datetime-local"
                  required
                  aria-label="Waktu Tenggat Pengumpulan Tugas"
                  value={assignmentForm.dueDate}
                  onChange={(e) =>
                    setAssignmentForm({ ...assignmentForm, dueDate: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Instruksi tugas..."
                value={assignmentForm.description}
                onChange={(e) =>
                  setAssignmentForm({ ...assignmentForm, description: e.target.value })
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#546E7A] py-2 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                {editingAssignment ? 'Perbarui Tugas' : 'Publikasikan Tugas'}
              </button>
            </form>
          )}
          <div className={`${readOnly ? '' : 'lg:col-span-7'} space-y-3`}>
            {visibleAssignments.length === 0 ? (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-8 text-center text-xs text-[#78909C]">
                Belum ada penugasan aktif.
              </div>
            ) : (
              visibleAssignments.map((tsk) => (
                <div key={tsk.id} className="rounded-xl border border-[#CFD8DC] bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#263238]">{tsk.title}</p>
                      <p className="text-xs text-[#78909C]">
                        {tsk.subject} · {tsk.className || 'Semua Kelas'} · Tenggat{' '}
                        {formatDueDateTime(tsk.dueDate)}
                      </p>
                    </div>
                    {!readOnly && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssignment(tsk);
                            setAssignmentForm({
                              title: tsk.title,
                              subject: tsk.subject,
                              className: homeroomClassName || tsk.className,
                              description: tsk.description,
                              dueDate: tsk.dueDate.includes('T')
                                ? tsk.dueDate.slice(0, 16)
                                : `${tsk.dueDate}T23:59`,
                            });
                          }}
                          aria-label={`Edit tugas ${tsk.title}`}
                          className="rounded-lg p-1 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDel({ col: 'assignments', id: tsk.id, label: tsk.title })
                          }
                          aria-label={`Hapus tugas ${tsk.title}`}
                          className="rounded-lg p-1 text-[#EF5350] hover:bg-[#EF5350]/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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

      {/* Grade Weights (Guru Kelas) */}
      {activeTab === 'weights' && onSaveGradeWeights && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const total =
              Number(weightForm.task) +
              Number(weightForm.daily) +
              Number(weightForm.practice) +
              Number(weightForm.exam);
            if (total !== 100) {
              setFormError(`Total bobot penilaian harus 100% (saat ini ${total}%).`);
              setWeightMsg(null);
              return;
            }
            setFormError(null);
            setSavingWeights(true);
            try {
              await onSaveGradeWeights(
                {
                  task: Number(weightForm.task),
                  daily: Number(weightForm.daily),
                  practice: Number(weightForm.practice),
                  exam: Number(weightForm.exam),
                },
                classKey,
              );
              setWeightMsg(
                `Bobot penilaian ${classKey ? `untuk ${classKey}` : 'default'} berhasil disimpan.`,
              );
            } catch (err) {
              setFormError(err instanceof Error ? err.message : 'Gagal menyimpan bobot penilaian.');
            } finally {
              setSavingWeights(false);
            }
          }}
          className="max-w-2xl rounded-xl border border-[#CFD8DC] bg-white p-6 space-y-5"
        >
          <div className="flex items-start gap-3">
            <SlidersHorizontal className="mt-0.5 h-5 w-5 text-[#546E7A] shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[#263238]">
                Pengaturan Bobot Penilaian {classKey ? `— ${classKey}` : '(Standar)'}
              </h2>
              <p className="text-xs text-[#546E7A]">
                Atur persentase komponen nilai akhir siswa. Pastikan total keempat komponen tepat{' '}
                <strong>100%</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {(
              [
                ['task', 'Tugas (%)'],
                ['daily', 'Ulangan Harian (%)'],
                ['practice', 'Praktik (%)'],
                ['exam', 'Ujian (%)'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-[#37474F] mb-1">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weightForm[key]}
                  onChange={(e) =>
                    setWeightForm({ ...weightForm, [key]: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFF1] pt-4">
            <p className="text-xs text-[#546E7A]">
              Total saat ini:{' '}
              <strong
                className={`font-mono ${
                  weightForm.task + weightForm.daily + weightForm.practice + weightForm.exam === 100
                    ? 'text-[#2E7D32]'
                    : 'text-[#C62828]'
                }`}
              >
                {weightForm.task + weightForm.daily + weightForm.practice + weightForm.exam}%
              </strong>
            </p>
            <button
              type="submit"
              disabled={savingWeights}
              className="inline-flex items-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingWeights ? 'Menyimpan...' : 'Simpan Bobot Penilaian'}
            </button>
          </div>
          {weightMsg && (
            <div className="rounded-lg border border-[#66BB6A]/40 bg-[#66BB6A]/10 px-3 py-2 text-xs text-[#2E7D32]">
              {weightMsg}
            </div>
          )}
        </form>
      )}

      <ConfirmDialog
        open={Boolean(confirmDel)}
        destructive
        title="Hapus Data Akademik?"
        description={`Hapus "${confirmDel?.label}" dari database?`}
        confirmLabel="Hapus"
        onCancel={() => setConfirmDel(null)}
        onConfirm={async () => {
          if (confirmDel) {
            try {
              await onDeleteDoc(confirmDel.col, confirmDel.id);
            } catch (err) {
              setFormError(err instanceof Error ? err.message : 'Gagal menghapus data akademik.');
            } finally {
              setConfirmDel(null);
            }
          }
        }}
      />
    </div>
  );
};
