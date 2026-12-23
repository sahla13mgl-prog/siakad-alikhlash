import React, { useMemo, useState } from 'react';
import { Lock, Plus, Save, Trash2 } from 'lucide-react';
import type {
  ProgramGroup,
  ProgramSessionAttendance,
  Student,
  UmmiRecord,
  UmmiStatus,
} from '../types';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SessionAttendanceChecklist } from '../components/SessionAttendanceChecklist';
import {
  canModifyRecordWithin24Hours,
  mapLetterGradeToQuranEvaluation,
  mapScoreToLetterGrade,
  QURAN_LETTER_GRADES,
} from '../utils/academic';

interface UmmiViewProps {
  students: Student[];
  records: UmmiRecord[];
  sessionAttendance?: ProgramSessionAttendance[];
  assignedGroups?: ProgramGroup[];
  strictEmptyMessage?: string;
  teacherName: string;
  readOnly?: boolean;
  isAdmin?: boolean;
  onSave: (rec: UmmiRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveAttendanceBatch?: (entries: ProgramSessionAttendance[]) => Promise<void>;
}

const VOLUMES = [
  'Jilid 1', 'Jilid 2', 'Jilid 3', 'Jilid 4', 'Jilid 5', 'Jilid 6',
  'Gharib', 'Tajwid', "Al-Qur'an",
];

export const UmmiView: React.FC<UmmiViewProps> = ({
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
  const [bulkDefaultVolume, setBulkDefaultVolume] = useState('Jilid 1');
  const [draftRows, setDraftRows] = useState<
    Record<
      string,
      {
        volume: string;
        page: number;
        material: string;
        letterGrade: string;
        note: string;
      }
    >
  >({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [savingBulk, setSavingBulk] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  const [studentId, setStudentId] = useState('');
  const [volume, setVolume] = useState('Jilid 1');
  const [page, setPage] = useState(1);
  const [material, setMaterial] = useState('');
  const [fluency, setFluency] = useState(85);
  const [makhraj, setMakhraj] = useState(85);
  const [tajwid, setTajwid] = useState(85);
  const [status, setStatus] = useState<UmmiStatus>('Lancar');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<UmmiRecord | null>(null);

  const groups = useMemo(
    () =>
      assignedGroups
        ? assignedGroups.map((g) => g.name).filter(Boolean)
        : Array.from(new Set(students.map((s) => s.ummiGroup || 'Ummi Umum').filter(Boolean))),
    [assignedGroups, students],
  );

  const attendanceStudents = useMemo(
    () =>
      selectedGroup === 'ALL'
        ? students
        : students.filter((s) => {
            const grpMatch = assignedGroups?.find((g) => g.name === selectedGroup);
            if (grpMatch) return grpMatch.studentIds.includes(s.id) || s.ummiGroup === selectedGroup;
            return (s.ummiGroup || 'Ummi Umum') === selectedGroup;
          }),
    [students, selectedGroup, assignedGroups],
  );

  const existingForDateMap = useMemo(() => {
    const map = new Map<string, UmmiRecord>();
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
      return {
        volume: existing.volume,
        page: existing.page,
        material: existing.material || '',
        letterGrade: existing.letterGrade || mapScoreToLetterGrade(existing.score),
        note: existing.note || '',
      };
    }
    return {
      volume: bulkDefaultVolume,
      page: 1,
      material: '',
      letterGrade: '',
      note: '',
    };
  };

  const updateRowField = (
    stu: Student,
    patch: Partial<{
      volume: string;
      page: number;
      material: string;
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

  const applyVolumeToAllRows = () => {
    setDraftRows((prev) => {
      const next = { ...prev };
      attendanceStudents.forEach((stu) => {
        const current = prev[stu.id] ?? getRowValues(stu);
        next[stu.id] = {
          ...current,
          volume: bulkDefaultVolume,
        };
      });
      return next;
    });
    setBulkNotice(`Jilid ${bulkDefaultVolume} diterapkan ke ${attendanceStudents.length} siswa.`);
  };

  const buildUmmiRecordFromRow = (stu: Student): UmmiRecord | null => {
    const row = getRowValues(stu);
    const evalRes = mapLetterGradeToQuranEvaluation(row.letterGrade);
    if (!evalRes) return null;
    const existing = existingForDateMap.get(stu.id);
    const safeVolume = row.volume || bulkDefaultVolume;
    const safePage = Number.isFinite(row.page) ? Math.min(604, Math.max(1, Math.floor(row.page))) : 1;
    const nowIso = new Date().toISOString();
    return {
      id: existing ? existing.id : makeId('umm'),
      studentId: stu.id,
      studentName: stu.name,
      groupName: stu.ummiGroup || (selectedGroup !== 'ALL' ? selectedGroup : `Ummi ${safeVolume}`),
      date: bulkDate || nowIso.slice(0, 10),
      volume: safeVolume,
      page: safePage,
      material: row.material.trim() || `Latihan ${safeVolume} halaman ${safePage}`,
      fluency: evalRes.score,
      makhraj: evalRes.score,
      tajwid: evalRes.score,
      score: evalRes.score,
      letterGrade: evalRes.letterGrade,
      status: evalRes.ummiStatus,
      note: row.note.trim(),
      teacherName: existing?.teacherName || teacherName,
      ownerId: stu.ownerId,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSaveSingleRow = async (stu: Student) => {
    const rec = buildUmmiRecordFromRow(stu);
    if (!rec) {
      setErrorMsg(`Pilih nilai huruf untuk ${stu.name} terlebih dahulu.`);
      return;
    }
    setErrorMsg(null);
    setBulkNotice(null);
    setSavingStudentId(stu.id);
    try {
      await onSave(rec);
      const label = rec.status === 'Perlu Pengulangan' ? 'Mengulang' : 'Lulus';
      setBulkNotice(
        `Setoran Ummi ${stu.name} berhasil disimpan (${rec.letterGrade} — ${label}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan penilaian Ummi.');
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
    [attendanceStudents, draftRows, existingForDateMap, bulkDefaultVolume],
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
        const rec = buildUmmiRecordFromRow(stu);
        if (rec) {
          await onSave(rec);
          savedCount += 1;
        }
      }
      setBulkNotice(`Berhasil menyimpan ${savedCount} setoran Metode Ummi secara kolektif.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan setoran kolektif.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    const clamp = (n: number) => (Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0);
    const f = clamp(fluency);
    const m = clamp(makhraj);
    const t = clamp(tajwid);
    const safePage = Number.isFinite(page) ? Math.min(604, Math.max(1, Math.floor(page))) : 1;
    const score = Math.round(((f + m + t) / 3) * 10) / 10;
    setErrorMsg(null);
    const nowIso = new Date().toISOString();
    try {
      await onSave({
        id: makeId('umm'),
        studentId: student.id,
        studentName: student.name,
        groupName: student.ummiGroup || `Ummi ${volume}`,
        date: nowIso.slice(0, 10),
        volume,
        page: safePage,
        material: material.trim() || `Latihan ${volume} halaman ${safePage}`,
        fluency: f,
        makhraj: m,
        tajwid: t,
        score,
        status,
        note: note.trim(),
        teacherName,
        ownerId: student.ownerId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setMaterial('');
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan penilaian Ummi.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#263238]">Perkembangan Metode Ummi</h1>
        <p className="text-xs text-[#78909C]">
          Catat setoran jilid, halaman, kelancaran, catatan evaluasi, dan checklist kehadiran siswa
          Metode Ummi.
        </p>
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
            Setoran &amp; Evaluasi Ummi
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
              <h2 className="text-sm font-semibold text-[#263238]">Checklist Kehadiran Metode Ummi</h2>
              <p className="text-xs text-[#78909C]">
                Pilih status Hadir, Izin, Sakit, Alpa, atau Terlambat untuk setiap siswa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter kelompok ummi"
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">Semua Kelompok ({students.length})</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label="Tanggal kehadiran ummi"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <SessionAttendanceChecklist
            program="Ummi"
            subjectOrGroup={selectedGroup === 'ALL' ? 'Kelompok Metode Ummi' : selectedGroup}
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
                    Input Setoran Metode Ummi (Kolektif &amp; Individu)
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded-lg border border-[#ECEFF1] bg-[#F5F7FA] p-3">
                <label className="text-[11px] text-[#546E7A] space-y-1">
                  <span className="font-medium">Kelompok / Halaqah</span>
                  <select
                    aria-label="Pilih kelompok setoran ummi"
                    value={selectedGroup}
                    onChange={(e) => setSelectedGroup(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  >
                    <option value="ALL">Semua Kelompok ({students.length})</option>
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
                    aria-label="Tanggal setoran kolektif ummi"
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
                  <span className="font-medium">Jilid Default</span>
                  <select
                    aria-label="Jilid default ummi"
                    value={bulkDefaultVolume}
                    onChange={(e) => setBulkDefaultVolume(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
                  >
                    {VOLUMES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={applyVolumeToAllRows}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    Terapkan Jilid
                  </button>
                </div>
              </div>

              {attendanceStudents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CFD8DC] bg-[#F5F7FA] p-8 text-center text-xs text-[#78909C]">
                  Belum ada siswa pada kelompok Ummi ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                  <table className="w-full text-left text-xs min-w-[780px]">
                    <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/70 font-semibold text-[#37474F]">
                      <tr>
                        <th className="px-3 py-2.5">Siswa</th>
                        <th className="px-2 py-2.5">Jilid</th>
                        <th className="px-2 py-2.5">Halaman</th>
                        <th className="px-2 py-2.5">Materi</th>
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
                                aria-label={`Jilid ${stu.name}`}
                                value={row.volume}
                                onChange={(e) => updateRowField(stu, { volume: e.target.value })}
                                className="rounded border border-[#CFD8DC] bg-white px-2 py-1 text-xs"
                              >
                                {VOLUMES.map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={1}
                                max={604}
                                aria-label={`Halaman ${stu.name}`}
                                value={row.page}
                                onChange={(e) =>
                                  updateRowField(stu, { page: Number(e.target.value) })
                                }
                                className="w-16 rounded border border-[#CFD8DC] px-2 py-1 text-xs tabular-nums"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="text"
                                aria-label={`Materi ${stu.name}`}
                                value={row.material}
                                onChange={(e) => updateRowField(stu, { material: e.target.value })}
                                placeholder="Materi bacaan..."
                                className="w-36 rounded border border-[#CFD8DC] px-2 py-1 text-xs"
                              />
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
                <h2 className="text-sm font-semibold text-[#263238]">Catat Penilaian Ummi</h2>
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
                      {s.name} ({s.ummiGroup || s.className})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Jilid *</label>
                  <select
                    value={volume}
                    onChange={(e) => setVolume(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                  >
                    {VOLUMES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Halaman *</label>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={page}
                    onChange={(e) => setPage(Number(e.target.value))}
                    placeholder="Halaman"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Materi Bacaan</label>
                <input
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="cth: Mad Asli & Ghunnah"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-[#546E7A] mb-1">Kelancaran</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={fluency}
                    onChange={(e) => setFluency(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#546E7A] mb-1">Makhraj</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={makhraj}
                    onChange={(e) => setMakhraj(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#546E7A] mb-1">Tajwid</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={tajwid}
                    onChange={(e) => setTajwid(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2 py-1.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Kelancaran / Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as UmmiStatus)}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
                >
                  <option value="Lancar">Lancar</option>
                  <option value="Cukup Lancar">Cukup Lancar</option>
                  <option value="Belum Lancar">Belum Lancar</option>
                  <option value="Perlu Pengulangan">Perlu Pengulangan</option>
                  <option value="Siap Naik Jilid">Siap Naik Jilid</option>
                  <option value="Lulus">Lulus</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#546E7A] mb-1">Catatan Evaluasi</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan evaluasi bacaan untuk wali murid..."
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                <Plus className="h-4 w-4" />
                Simpan Penilaian Ummi
              </button>
            </form>
          )}

          <div className={`${readOnly ? '' : 'lg:col-span-7'} rounded-xl border border-[#CFD8DC] bg-white overflow-hidden`}>
            <div className="border-b border-[#CFD8DC] px-4 py-3">
              <h2 className="text-sm font-semibold text-[#263238]">Riwayat Jilid &amp; Bacaan</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                  <tr>
                    <th className="px-4 py-3">Siswa &amp; Evaluasi</th>
                    <th className="px-4 py-3">Jilid / Hal</th>
                    <th className="px-4 py-3">Nilai</th>
                    <th className="px-4 py-3">Kelancaran</th>
                    {!readOnly && <th className="px-4 py-3 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1]">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 4 : 5} className="px-4 py-8 text-center text-xs text-[#78909C]">
                        Belum ada catatan Metode Ummi.
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => (
                      <tr key={rec.id} className="hover:bg-[#F5F7FA]">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#263238]">{rec.studentName}</p>
                          <p className="text-xs text-[#78909C]">{rec.material}</p>
                          {rec.note && (
                            <p className="mt-1 rounded bg-[#F5F7FA] px-2 py-1 text-[11px] text-[#546E7A]">
                              {rec.note}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#37474F] tabular-nums whitespace-nowrap">
                          {rec.volume} · Hal {rec.page}
                          <div className="text-[#78909C]">{rec.date}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                          {rec.score} ({rec.letterGrade || mapScoreToLetterGrade(rec.score)})
                        </td>
                        <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              rec.status === 'Siap Naik Jilid' || rec.status === 'Lulus'
                                ? 'text-[#2E7D32]'
                                : rec.status === 'Perlu Pengulangan'
                                  ? 'text-[#C62828]'
                                  : 'text-[#546E7A]'
                            }
                          >
                            {rec.status === 'Perlu Pengulangan' ? 'Mengulang' : rec.status}
                          </span>
                        </td>
                        {!readOnly && (
                          <td className="px-4 py-3 text-right">
                            {canModifyRecordWithin24Hours(rec, isAdmin).allowed ? (
                              <button
                                type="button"
                                onClick={() => setDeleting(rec)}
                                aria-label={`Hapus Ummi ${rec.studentName}`}
                                className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] text-[#546E7A]">
                                <Lock className="h-3 w-3" />
                                Terkunci
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        destructive
        title="Hapus Riwayat Ummi?"
        description={`Hapus penilaian Metode Ummi milik ${deleting?.studentName}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            try {
              await onDelete(deleting.id);
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus riwayat Ummi.');
            } finally {
              setDeleting(null);
            }
          }
        }}
      />
    </div>
  );
};
