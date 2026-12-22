import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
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
  mapScoreToLetterGrade,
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
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedGroup, setSelectedGroup] = useState('ALL');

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

  const resetForm = () => {
    setEditingRecord(null);
    setDate(new Date().toISOString().slice(0, 10));
    setSurahEnd(surah);
    setNote('');
    setErrorMsg(null);
  };

  const startEdit = (rec: TahfizRecord) => {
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
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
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
