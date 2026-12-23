import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Lock, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import type {
  ProgramGroup,
  ProgramSessionAttendance,
  Student,
  TahfizActivityType,
  TahfizRecord,
} from '../types';
import {
  canModifyRecordWithin24Hours,
  computeTahfizAverage,
  evaluateTahfizTwoAspect,
  mapLetterGradeToQuranEvaluation,
  mapScoreToLetterGrade,
  QURAN_LETTER_GRADES,
  validateTahfizEntry,
} from '../utils/academic';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SearchableSelect, type SearchableOption } from '../components/SearchableSelect';
import { SessionAttendanceChecklist } from '../components/SessionAttendanceChecklist';
import {
  formatSurahJuzLabel,
  formatTahfizSurahRange,
  QURAN_SURAHS,
} from '../data/quranSurahs';

interface TahfizViewProps {
  students: Student[];
  records: TahfizRecord[];
  sessionAttendance?: ProgramSessionAttendance[];
  assignedGroups?: ProgramGroup[];
  strictEmptyMessage?: string;
  teacherName: string;
  readOnly?: boolean;
  isAdmin?: boolean;
  onSave: (rec: TahfizRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveAttendanceBatch?: (entries: ProgramSessionAttendance[]) => Promise<void>;
}

const SURAH_OPTIONS: SearchableOption[] = QURAN_SURAHS.map((s) => ({
  value: s.name,
  label: `${s.number}. ${s.name}`,
  sublabel: `${s.totalAyat} ayat · ${formatSurahJuzLabel(s)}`,
  keywords: `juz ${s.juzStart} ${s.juzEnd} ${s.number} ${s.name}`,
}));

function getDisplayScore(rec: TahfizRecord): number {
  if (typeof rec.score === 'number' && Number.isFinite(rec.score)) {
    return rec.score;
  }
  return computeTahfizAverage(rec);
}

function isRepeatingStatus(status: string): boolean {
  return status === 'Mengulang' || status === 'Harus Diulang';
}

export const TahfizView: React.FC<TahfizViewProps> = ({
  students,
  records,
  sessionAttendance = [],
  assignedGroups,
  strictEmptyMessage,
  teacherName,
  readOnly = false,
  isAdmin = false,
  onSave,
  onDelete,
  onSaveAttendanceBatch,
}) => {
  const [tab, setTab] = useState<'setoran' | 'attendance'>('setoran');
  const [inputMode, setInputMode] = useState<'table' | 'form'>('table');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedGroup, setSelectedGroup] = useState(() =>
    assignedGroups && assignedGroups.length > 0 ? assignedGroups[0].name : 'ALL',
  );

  // Bulk/individual halaqah table states
  const [bulkDate, setBulkDate] = useState(new Date().toISOString().slice(0, 10));
  const [bulkDefaultType, setBulkDefaultType] = useState<TahfizActivityType>('Ziyadah');
  const [bulkDefaultSurah, setBulkDefaultSurah] = useState('An-Naba');
  const [draftRows, setDraftRows] = useState<
    Record<
      string,
      {
        activityType: TahfizActivityType;
        surah: string;
        ayatStart: number;
        ayatEnd: number;
        letterGrade: string;
        note: string;
      }
    >
  >({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [savingBulk, setSavingBulk] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  const [editingRecord, setEditingRecord] = useState<TahfizRecord | null>(null);
  const [studentId, setStudentId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [surah, setSurah] = useState('An-Naba');
  const [surahEnd, setSurahEnd] = useState('An-Naba');
  const [ayatStart, setAyatStart] = useState(1);
  const [ayatEnd, setAyatEnd] = useState(10);
  const [activityType, setActivityType] = useState<TahfizActivityType>('Ziyadah');
  const [fluency, setFluency] = useState(88);
  const [tajwid, setTajwid] = useState(86);
  const [note, setNote] = useState('');
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TahfizRecord | null>(null);

  const studentOptions = useMemo<SearchableOption[]>(
    () =>
      students.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: s.className,
        keywords: `${s.nis} ${s.nisn} ${s.className} ${s.tahfizGroup || ''}`,
      })),
    [students],
  );

  const autoEval = evaluateTahfizTwoAspect(fluency, tajwid);

  const groups = useMemo(
    () =>
      assignedGroups
        ? assignedGroups.map((g) => g.name).filter(Boolean)
        : Array.from(
            new Set(students.map((s) => s.tahfizGroup || 'Halaqah Umum').filter(Boolean)),
          ),
    [assignedGroups, students],
  );

  const attendanceStudents = useMemo(
    () =>
      selectedGroup === 'ALL'
        ? students
        : students.filter((s) => {
            const grpMatch = assignedGroups?.find((g) => g.name === selectedGroup);
            if (grpMatch) return grpMatch.studentIds.includes(s.id) || s.tahfizGroup === selectedGroup;
            return (s.tahfizGroup || 'Halaqah Umum') === selectedGroup;
          }),
    [students, selectedGroup, assignedGroups],
  );

  const existingForDateMap = useMemo(() => {
    const map = new Map<string, TahfizRecord>();
    records.forEach((rec) => {
      if (rec.date === bulkDate && !map.has(rec.studentId)) {
        map.set(rec.studentId, rec);
      }
    });
    return map;
  }, [records, bulkDate]);

  const getRowValues = (stu: Student) => {
    const draft = draftRows[stu.id];
    if (draft) return draft;
    const existing = existingForDateMap.get(stu.id);
    if (existing) {
      const derivedGrade =
        existing.letterGrade || mapScoreToLetterGrade(getDisplayScore(existing));
      return {
        activityType: existing.activityType,
        surah: existing.surah,
        ayatStart: existing.ayatStart,
        ayatEnd: existing.ayatEnd,
        letterGrade: derivedGrade,
        note: existing.note || '',
      };
    }
    return {
      activityType: bulkDefaultType,
      surah: bulkDefaultSurah,
      ayatStart: 1,
      ayatEnd: 10,
      letterGrade: '',
      note: '',
    };
  };

  const updateRowField = (
    stu: Student,
    patch: Partial<{
      activityType: TahfizActivityType;
      surah: string;
      ayatStart: number;
      ayatEnd: number;
      letterGrade: string;
      note: string;
    }>,
  ) => {
    const base = getRowValues(stu);
    setDraftRows((prev) => ({
      ...prev,
      [stu.id]: { ...base, ...patch },
    }));
    setBulkNotice(null);
    setErrorMsg(null);
  };

  const applyDefaultsToAllRows = () => {
    setDraftRows((prev) => {
      const next = { ...prev };
      attendanceStudents.forEach((stu) => {
        const current = prev[stu.id] ?? getRowValues(stu);
        next[stu.id] = {
          ...current,
          activityType: bulkDefaultType,
          surah: bulkDefaultSurah,
        };
      });
      return next;
    });
    setBulkNotice(
      `Jenis (${bulkDefaultType}) & Surat (${bulkDefaultSurah}) diterapkan ke ${attendanceStudents.length} siswa.`,
    );
  };

  const buildTahfizRecordFromRow = (stu: Student): TahfizRecord | null => {
    const row = getRowValues(stu);
    const evalRes = mapLetterGradeToQuranEvaluation(row.letterGrade);
    if (!evalRes) return null;
    const existing = existingForDateMap.get(stu.id);
    const safeSurah = row.surah.trim() || bulkDefaultSurah;
    const safeStart = Number.isFinite(row.ayatStart) ? Math.max(1, Math.floor(row.ayatStart)) : 1;
    const safeEnd = Number.isFinite(row.ayatEnd)
      ? Math.max(safeStart, Math.floor(row.ayatEnd))
      : safeStart;
    const nowIso = new Date().toISOString();
    return {
      id: existing ? existing.id : makeId('thf'),
      studentId: stu.id,
      studentName: stu.name,
      groupName: stu.tahfizGroup || (selectedGroup !== 'ALL' ? selectedGroup : 'Halaqah Umum'),
      date: bulkDate || nowIso.slice(0, 10),
      surah: safeSurah,
      ayatStart: safeStart,
      ayatEnd: safeEnd,
      activityType: row.activityType,
      fluency: evalRes.score,
      accuracy: evalRes.score,
      tajwid: evalRes.score,
      makhraj: evalRes.score,
      independence: evalRes.score,
      score: evalRes.score,
      letterGrade: evalRes.letterGrade,
      status: evalRes.tahfizStatus,
      note: row.note.trim(),
      teacherName: existing?.teacherName || teacherName,
      ownerId: stu.ownerId,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSaveSingleRow = async (stu: Student) => {
    const rec = buildTahfizRecordFromRow(stu);
    if (!rec) {
      setErrorMsg(`Pilih nilai huruf untuk ${stu.name} terlebih dahulu.`);
      return;
    }
    setErrorMsg(null);
    setBulkNotice(null);
    setSavingStudentId(stu.id);
    try {
      await onSave(rec);
      const label = rec.status === 'Lulus dan Melanjutkan' ? 'Lulus' : 'Mengulang';
      setBulkNotice(
        `Setoran ${stu.name} berhasil disimpan (${rec.letterGrade} — ${label}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan setoran tahfiz.');
    } finally {
      setSavingStudentId(null);
    }
  };

  const filledBulkEntries = useMemo(
    () =>
      attendanceStudents
        .map((stu) => {
          const row = getRowValues(stu);
          const evalRes = mapLetterGradeToQuranEvaluation(row.letterGrade);
          return evalRes ? { stu, evalRes } : null;
        })
        .filter((x): x is { stu: Student; evalRes: NonNullable<ReturnType<typeof mapLetterGradeToQuranEvaluation>> } => Boolean(x)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attendanceStudents, draftRows, existingForDateMap, bulkDefaultType, bulkDefaultSurah],
  );

  const handleSaveAllRows = async () => {
    if (filledBulkEntries.length === 0) {
      setErrorMsg('Pilih nilai huruf minimal untuk 1 siswa sebelum menyimpan kolektif.');
      return;
    }
    setErrorMsg(null);
    setBulkNotice(null);
    setSavingBulk(true);
    let savedCount = 0;
    try {
      for (const { stu } of filledBulkEntries) {
        const rec = buildTahfizRecordFromRow(stu);
        if (rec) {
          await onSave(rec);
          savedCount += 1;
        }
      }
      setBulkNotice(`Berhasil menyimpan ${savedCount} setoran halaqah secara kolektif.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan setoran kolektif.');
    } finally {
      setSavingBulk(false);
    }
  };

  const resetForm = () => {
    setEditingRecord(null);
    setDate(new Date().toISOString().slice(0, 10));
    setSurahEnd(surah);
    setNote('');
    setErrorMsg(null);
  };

  const startEdit = (rec: TahfizRecord) => {
    setInputMode('form');
    setEditingRecord(rec);
    setStudentId(rec.studentId);
    setDate(rec.date);
    setSurah(rec.surah);
    setSurahEnd(rec.surahEnd || rec.surah);
    setAyatStart(rec.ayatStart);
    setAyatEnd(rec.ayatEnd);
    setActivityType(rec.activityType);
    setFluency(rec.fluency);
    setTajwid(rec.tajwid);
    setNote(rec.note || '');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateTahfizEntry({
      studentId,
      surah,
      ayatStart,
      ayatEnd,
      status: autoEval.status,
      note,
    });
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    setErrorMsg(null);
    const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);
    const isMurajaah = activityType === 'Murajaah';
    const effectiveEndSurah = isMurajaah ? (surahEnd.trim() || surah.trim()) : surah.trim();
    const isCrossSurah =
      isMurajaah && effectiveEndSurah.toLowerCase() !== surah.trim().toLowerCase();
    const safeStart = Number.isFinite(ayatStart) ? Math.max(1, Math.floor(ayatStart)) : 1;
    const safeEnd = Number.isFinite(ayatEnd)
      ? isCrossSurah
        ? Math.max(1, Math.floor(ayatEnd))
        : Math.max(safeStart, Math.floor(ayatEnd))
      : safeStart;
    const safeFluency = clamp(fluency);
    const safeTajwid = clamp(tajwid);
    const computed = evaluateTahfizTwoAspect(safeFluency, safeTajwid);
    const nowIso = new Date().toISOString();

    try {
      await onSave({
        id: editingRecord ? editingRecord.id : makeId('thf'),
        studentId: student.id,
        studentName: student.name,
        groupName: student.tahfizGroup || 'Halaqah Umum',
        date: date || nowIso.slice(0, 10),
        surah: surah.trim(),
        surahEnd: isMurajaah ? effectiveEndSurah : undefined,
        ayatStart: safeStart,
        ayatEnd: safeEnd,
        activityType,
        fluency: safeFluency,
        accuracy: computed.score,
        tajwid: safeTajwid,
        makhraj: computed.score,
        independence: computed.score,
        score: computed.score,
        letterGrade: computed.letterGrade,
        status: computed.status,
        note: note.trim(),
        teacherName: editingRecord?.teacherName || teacherName,
        ownerId: student.ownerId,
        createdAt: editingRecord?.createdAt || nowIso,
        updatedAt: nowIso,
      });
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan setoran tahfiz.');
    }
  };

  const filtered = records.filter((r) => {
    if (filterStatus === 'Semua') return true;
    if (filterStatus === 'Mengulang') return isRepeatingStatus(r.status);
    if (filterStatus === 'Lulus dan Melanjutkan') {
      return r.status === 'Lulus dan Melanjutkan' || (!isRepeatingStatus(r.status) && r.status !== 'Perlu Bimbingan');
    }
    return r.status === filterStatus;
  });
  const repeatCount = records.filter((r) => isRepeatingStatus(r.status)).length;
  const murajaahCount = records.filter((r) => r.activityType === 'Murajaah').length;

  const chartData = records.slice(0, 8).map((r) => ({
    nama: `${r.studentName.split(' ')[0]} (${r.surah.slice(0, 6)})`,
    skor: getDisplayScore(r),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#263238]">Perkembangan Tahfiz Al-Qur'an</h1>
          <p className="text-xs text-[#78909C]">
            Nilai setoran dihitung otomatis dari Kelancaran dan Tajwid. Nilai A+ hingga B- otomatis
            Lulus dan Melanjutkan; C ke bawah otomatis Mengulang.
          </p>
        </div>
        <div className="text-xs text-[#546E7A] tabular-nums">
          Total {records.length} setoran · {murajaahCount} murajaah · {repeatCount} mengulang
        </div>
      </div>

      {strictEmptyMessage && students.length === 0 && (
        <div className="rounded-xl border border-dashed border-[#FFB74D] bg-[#FFF8E1] p-6 text-center text-xs text-[#5D4037]">
          {strictEmptyMessage}
        </div>
      )}

      {!readOnly && (
        <div className="inline-flex rounded-lg bg-[#ECEFF1] p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('setoran')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
              tab === 'setoran' ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
            }`}
          >
            Setoran Hafalan
          </button>
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
              tab === 'attendance' ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
            }`}
          >
            Checklist Kehadiran
          </button>
        </div>
      )}

      {tab === 'attendance' && !readOnly ? (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#263238]">Checklist Kehadiran Halaqah Tahfiz</h2>
              <p className="text-xs text-[#78909C]">
                Pilih status Hadir, Izin, Sakit, Alpa, atau Terlambat untuk setiap siswa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter halaqah"
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">Semua Halaqah ({students.length})</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Tanggal kehadiran tahfiz"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <SessionAttendanceChecklist
            program="Tahfiz"
            subjectOrGroup={selectedGroup === 'ALL' ? 'Halaqah Tahfiz' : selectedGroup}
            date={attDate}
            students={attendanceStudents}
            existingRecords={sessionAttendance}
            teacherName={teacherName}
            onSaveBatch={onSaveAttendanceBatch ?? (async () => {})}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {!readOnly && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setInputMode('table')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    inputMode === 'table'
                      ? 'bg-[#546E7A] text-white'
                      : 'text-[#546E7A] hover:bg-[#ECEFF1]'
                  }`}
                >
                  Tabel Halaqah (Kolektif / Individu)
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('form')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    inputMode === 'form'
                      ? 'bg-[#546E7A] text-white'
                      : 'text-[#546E7A] hover:bg-[#ECEFF1]'
                  }`}
                >
                  Form Satuan (Detail)
                </button>
              </div>
              {inputMode === 'table' && (
                <div className="text-[11px] text-[#546E7A] tabular-nums">
                  {attendanceStudents.length} siswa · {filledBulkEntries.length} terisi ·{' '}
                  {filledBulkEntries.filter((x) => x.evalRes.statusLabel === 'Lulus').length} lulus ·{' '}
                  {filledBulkEntries.filter((x) => x.evalRes.statusLabel === 'Mengulang').length} mengulang
                </div>
              )}
            </div>
          )}

          {!readOnly && inputMode === 'table' && (
            <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#263238]">
                    Input Setoran Hafalan Halaqah (Kolektif &amp; Individu)
                  </h2>
                  <p className="text-xs text-[#78909C]">
                    Pilih nilai huruf langsung untuk setiap anak di halaqah. Status{' '}
                    <strong>Lulus</strong> (A+ s.d. B-) atau <strong>Mengulang</strong> (C &amp; D)
                    terisi otomatis.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingBulk || filledBulkEntries.length === 0}
                  onClick={() => void handleSaveAllRows()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingBulk
                    ? 'Menyimpan...'
                    : `Simpan Kolektif (${filledBulkEntries.length})`}
                </button>
              </div>

              {errorMsg && (
                <div role="alert" className="rounded-lg bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                  {errorMsg}
                </div>
              )}
              {bulkNotice && (
                <div role="status" className="rounded-lg border border-[#66BB6A]/50 bg-[#E8F5E9] px-3 py-2 text-xs text-[#1B5E20]">
                  {bulkNotice}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 rounded-lg border border-[#ECEFF1] bg-[#F5F7FA] p-3">
                <label className="text-[11px] text-[#546E7A] space-y-1">
                  <span className="font-medium">Halaqah</span>
                  <select
                    aria-label="Pilih halaqah setoran tahfiz"
                    value={selectedGroup}
                    onChange={(e) => setSelectedGroup(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  >
                    <option value="ALL">Semua Halaqah ({students.length})</option>
                    {groups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[11px] text-[#546E7A] space-y-1">
                  <span className="font-medium">Tanggal Setoran</span>
                  <input
                    type="date"
                    aria-label="Tanggal setoran kolektif tahfiz"
                    value={bulkDate}
                    onChange={(e) => {
                      setBulkDate(e.target.value);
                      setDraftRows({});
                      setBulkNotice(null);
                    }}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  />
                </label>
                <label className="text-[11px] text-[#546E7A] space-y-1">
                  <span className="font-medium">Jenis Default</span>
                  <select
                    aria-label="Jenis setoran default tahfiz"
                    value={bulkDefaultType}
                    onChange={(e) => setBulkDefaultType(e.target.value as TahfizActivityType)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  >
                    <option value="Ziyadah">Ziyadah</option>
                    <option value="Murajaah">Murajaah</option>
                    <option value="Tasmi'">Tasmi'</option>
                    <option value="Pengulangan">Pengulangan</option>
                    <option value="Evaluasi">Evaluasi</option>
                  </select>
                </label>
                <label className="text-[11px] text-[#546E7A] space-y-1">
                  <span className="font-medium">Surat Default</span>
                  <select
                    aria-label="Surat default tahfiz"
                    value={bulkDefaultSurah}
                    onChange={(e) => setBulkDefaultSurah(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  >
                    {QURAN_SURAHS.map((s) => (
                      <option key={s.number} value={s.name}>
                        {s.number}. {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={applyDefaultsToAllRows}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    Terapkan ke Semua
                  </button>
                </div>
              </div>

              {attendanceStudents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CFD8DC] bg-[#F5F7FA] p-8 text-center text-xs text-[#78909C]">
                  Belum ada siswa pada halaqah ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                  <table className="w-full text-left text-xs min-w-[820px]">
                    <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/70 font-semibold text-[#37474F]">
                      <tr>
                        <th className="px-3 py-2.5">Siswa</th>
                        <th className="px-2 py-2.5">Jenis</th>
                        <th className="px-2 py-2.5">Surat</th>
                        <th className="px-2 py-2.5">Ayat</th>
                        <th className="px-2 py-2.5">Nilai Huruf</th>
                        <th className="px-2 py-2.5">Status Otomatis</th>
                        <th className="px-2 py-2.5">Catatan</th>
                        <th className="px-3 py-2.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFF1]">
                      {attendanceStudents.map((stu) => {
                        const row = getRowValues(stu);
                        const existing = existingForDateMap.get(stu.id);
                        const evalRes = mapLetterGradeToQuranEvaluation(row.letterGrade);
                        const isSavingThis = savingStudentId === stu.id;
                        return (
                          <tr key={stu.id} className="hover:bg-[#F5F7FA]/60">
                            <td className="px-3 py-2">
                              <p className="font-medium text-[#263238] whitespace-nowrap">
                                {stu.name}
                              </p>
                              <p className="text-[11px] text-[#78909C]">
                                {stu.className}
                                {existing && (
                                  <span className="ml-1.5 rounded bg-[#E8F5E9] px-1.5 py-0.5 text-[10px] font-medium text-[#1B5E20]">
                                    Tersimpan
                                  </span>
                                )}
                              </p>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                aria-label={`Jenis setoran ${stu.name}`}
                                value={row.activityType}
                                onChange={(e) =>
                                  updateRowField(stu, {
                                    activityType: e.target.value as TahfizActivityType,
                                  })
                                }
                                className="rounded border border-[#CFD8DC] bg-white px-2 py-1 text-xs"
                              >
                                <option value="Ziyadah">Ziyadah</option>
                                <option value="Murajaah">Murajaah</option>
                                <option value="Tasmi'">Tasmi'</option>
                                <option value="Pengulangan">Pengulangan</option>
                                <option value="Evaluasi">Evaluasi</option>
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                aria-label={`Surat ${stu.name}`}
                                value={row.surah}
                                onChange={(e) => updateRowField(stu, { surah: e.target.value })}
                                className="w-36 rounded border border-[#CFD8DC] bg-white px-2 py-1 text-xs"
                              >
                                {QURAN_SURAHS.map((s) => (
                                  <option key={s.number} value={s.name}>
                                    {s.number}. {s.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={`Ayat awal ${stu.name}`}
                                  value={row.ayatStart}
                                  onChange={(e) =>
                                    updateRowField(stu, { ayatStart: Number(e.target.value) })
                                  }
                                  className="w-12 rounded border border-[#CFD8DC] px-1.5 py-1 text-xs tabular-nums"
                                />
                                <span className="text-[#78909C]">–</span>
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={`Ayat akhir ${stu.name}`}
                                  value={row.ayatEnd}
                                  onChange={(e) =>
                                    updateRowField(stu, { ayatEnd: Number(e.target.value) })
                                  }
                                  className="w-12 rounded border border-[#CFD8DC] px-1.5 py-1 text-xs tabular-nums"
                                />
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                aria-label={`Nilai huruf ${stu.name}`}
                                value={row.letterGrade}
                                onChange={(e) =>
                                  updateRowField(stu, { letterGrade: e.target.value })
                                }
                                className="rounded border border-[#CFD8DC] bg-white px-2 py-1 text-xs font-semibold text-[#263238]"
                              >
                                <option value="">— Pilih —</option>
                                {QURAN_LETTER_GRADES.map((g) => (
                                  <option key={g} value={g}>
                                    {g}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">
                              {evalRes ? (
                                <span
                                  className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
                                    evalRes.statusLabel === 'Lulus'
                                      ? 'bg-[#66BB6A]/20 text-[#1B5E20]'
                                      : 'bg-[#EF5350]/15 text-[#C62828]'
                                  }`}
                                >
                                  {evalRes.statusLabel}
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#90A4AE]">—</span>
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                aria-label={`Catatan ${stu.name}`}
                                value={row.note}
                                onChange={(e) => updateRowField(stu, { note: e.target.value })}
                                placeholder="Catatan singkat..."
                                className="w-36 rounded border border-[#CFD8DC] px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                disabled={isSavingThis || savingBulk || !evalRes}
                                onClick={() => void handleSaveSingleRow(stu)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#546E7A] bg-white px-2.5 py-1 text-[11px] font-medium text-[#546E7A] hover:bg-[#546E7A] hover:text-white disabled:opacity-40"
                              >
                                <Save className="h-3 w-3" />
                                {isSavingThis ? '...' : existing ? 'Perbarui' : 'Simpan'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className={`grid grid-cols-1 ${readOnly || inputMode === 'table' ? '' : 'lg:grid-cols-12'} gap-6`}>
            {!readOnly && inputMode === 'form' && (
              <form
                onSubmit={handleSubmit}
                className="lg:col-span-5 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
              >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#263238]">
                  {editingRecord ? 'Edit Setoran Hafalan' : 'Input Setoran Hafalan'}
                </h2>
                {editingRecord && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#546E7A] hover:bg-[#ECEFF1]"
                  >
                    <X className="h-3 w-3" />
                    Batal
                  </button>
                )}
              </div>
              {errorMsg && (
                <div className="rounded-lg bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                  {errorMsg}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                    Siswa Halaqah (Cari) *
                  </label>
                  <SearchableSelect
                    value={studentId}
                    onChange={setStudentId}
                    options={studentOptions}
                    placeholder="-- Cari & Pilih Siswa Halaqah --"
                    searchPlaceholder="Ketik nama, NISN, atau kelas..."
                    ariaLabel="Pilih siswa halaqah"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Jenis Setoran</label>
                <select
                  value={activityType}
                  onChange={(e) => {
                    const nextType = e.target.value as TahfizActivityType;
                    setActivityType(nextType);
                    if (nextType === 'Murajaah' && !surahEnd) setSurahEnd(surah);
                  }}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                >
                  <option value="Ziyadah">Hafalan Baru (Ziyadah)</option>
                  <option value="Murajaah">Murajaah (Bisa Lintas Surat)</option>
                  <option value="Tasmi'">Tasmi'</option>
                  <option value="Pengulangan">Pengulangan</option>
                  <option value="Evaluasi">Evaluasi</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                    {activityType === 'Murajaah' ? 'Surat Awal (114 Surat) *' : 'Surat (114 Surat / 30 Juz) *'}
                  </label>
                  <SearchableSelect
                    value={surah}
                    onChange={(val) => {
                      setSurah(val);
                      if (activityType !== 'Murajaah') setSurahEnd(val);
                    }}
                    options={SURAH_OPTIONS}
                    placeholder="Cari nama, nomor, atau juz..."
                    searchPlaceholder="cth: Al-Mulk, 78, atau Juz 30..."
                    ariaLabel="Pilih surat Al-Qur'an"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Ayat Awal</label>
                  <input
                    type="number"
                    min={1}
                    value={ayatStart}
                    onChange={(e) => setAyatStart(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              {activityType === 'Murajaah' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#37474F] mb-1">
                      Sampai Surat (Akhir) *
                    </label>
                    <SearchableSelect
                      value={surahEnd}
                      onChange={setSurahEnd}
                      options={SURAH_OPTIONS}
                      placeholder="Cari surat akhir murajaah..."
                      searchPlaceholder="cth: An-Nas, 114, atau Juz 30..."
                      ariaLabel="Pilih surat akhir murajaah"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#37474F] mb-1">Ayat Akhir</label>
                    <input
                      type="number"
                      min={1}
                      value={ayatEnd}
                      onChange={(e) => setAyatEnd(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Ayat Akhir</label>
                  <input
                    type="number"
                    min={1}
                    value={ayatEnd}
                    onChange={(e) => setAyatEnd(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-sm tabular-nums"
                  />
                </div>
              )}

              {/* 2-aspect scoring inputs */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                    Nilai Kelancaran (0–100) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="Nilai Kelancaran"
                    value={fluency}
                    onChange={(e) => setFluency(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                    Nilai Tajwid (0–100) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="Nilai Tajwid"
                    value={tajwid}
                    onChange={(e) => setTajwid(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Automatic read-only evaluation summary */}
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[10px] text-[#78909C]">Nilai Angka</p>
                  <p className="text-base font-bold font-mono text-[#263238] tabular-nums">
                    {autoEval.score}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#78909C]">Nilai Huruf</p>
                  <p className="text-base font-bold font-mono text-[#263238]">
                    {autoEval.letterGrade}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center">
                  <p className="text-[10px] text-[#78909C]">Status Otomatis</p>
                  <span
                    className={`mt-0.5 rounded px-2 py-0.5 text-[10px] font-semibold leading-tight ${
                      autoEval.status === 'Lulus dan Melanjutkan'
                        ? 'bg-[#66BB6A]/20 text-[#1B5E20]'
                        : 'bg-[#EF5350]/15 text-[#C62828]'
                    }`}
                  >
                    {autoEval.status}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">
                  Catatan Evaluasi Guru
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan tajwid, kelancaran, atau saran latihan..."
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                <Plus className="h-4 w-4" />
                {editingRecord ? 'Perbarui Setoran Tahfiz' : 'Simpan Setoran Tahfiz'}
              </button>
            </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-7'} space-y-5`}>
            {chartData.length > 0 && (
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
                <h2 className="text-sm font-semibold text-[#263238] mb-3">Grafik Capaian Hafalan</h2>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF1" />
                      <XAxis dataKey="nama" tick={{ fontSize: 11, fill: '#546E7A' }} />
                      <YAxis domain={[50, 100]} tick={{ fontSize: 11, fill: '#546E7A' }} />
                      <Tooltip />
                      <Bar dataKey="skor" fill="#546E7A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#CFD8DC] px-4 py-3">
                <h2 className="text-sm font-semibold text-[#263238]">Riwayat Setoran</h2>
                <select
                  aria-label="Filter status tahfiz"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1 text-xs"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Lulus dan Melanjutkan">Lulus dan Melanjutkan</option>
                  <option value="Mengulang">Mengulang</option>
                </select>
              </div>
              <div className="divide-y divide-[#ECEFF1]">
                {filtered.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#78909C]">
                    Belum ada catatan tahfiz yang sesuai.
                  </p>
                ) : (
                  filtered.map((rec) => {
                    const displayScore = getDisplayScore(rec);
                    const grade = rec.letterGrade || mapScoreToLetterGrade(displayScore);
                    const modAccess = canModifyRecordWithin24Hours(rec, isAdmin);
                    const repeating = isRepeatingStatus(rec.status);
                    return (
                      <div key={rec.id} className="p-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-[#263238]">{rec.studentName}</p>
                            <span className="rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px] font-medium text-[#37474F]">
                              {rec.activityType === 'Ziyadah' ? 'Hafalan Baru (Ziyadah)' : rec.activityType}
                            </span>
                            <span className="rounded bg-[#546E7A] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                              {displayScore} ({grade})
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#37474F]">
                            {formatTahfizSurahRange(rec)} · Kelancaran{' '}
                            <span className="font-mono font-semibold tabular-nums">{rec.fluency}</span> · Tajwid{' '}
                            <span className="font-mono font-semibold tabular-nums">{rec.tajwid}</span>
                          </p>
                          <p className="mt-1 text-xs text-[#78909C]">
                            {rec.date} · Status:{' '}
                            <span
                              className={
                                repeating
                                  ? 'font-semibold text-[#C62828]'
                                  : 'font-semibold text-[#2E7D32]'
                              }
                            >
                              {rec.status}
                            </span>
                          </p>
                          {rec.note && (
                            <p className="mt-1.5 text-xs text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                              {rec.note}
                            </p>
                          )}
                        </div>
                        {!readOnly && (
                          <div className="flex items-center gap-1 shrink-0">
                            {modAccess.allowed ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEdit(rec)}
                                  aria-label={`Edit setoran ${rec.studentName}`}
                                  title="Edit setoran"
                                  className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleting(rec)}
                                  aria-label={`Hapus setoran ${rec.studentName}`}
                                  title="Hapus setoran"
                                  className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : (
                              <span
                                title="Terkunci karena melewati 24 jam. Hubungi Admin untuk perubahan."
                                className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-1 text-[10px] font-medium text-[#546E7A]"
                              >
                                <Lock className="h-3 w-3" />
                                Terkunci (&gt;24 jam)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        destructive
        title="Hapus Catatan Tahfiz?"
        description={`Hapus setoran QS. ${deleting?.surah} milik ${deleting?.studentName}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            try {
              await onDelete(deleting.id);
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus catatan tahfiz.');
            } finally {
              setDeleting(null);
            }
          }
        }}
      />
    </div>
  );
};
