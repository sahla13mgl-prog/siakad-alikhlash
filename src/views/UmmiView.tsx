import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
import { canModifyRecordWithin24Hours } from '../utils/academic';
import { Lock } from 'lucide-react';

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
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedGroup, setSelectedGroup] = useState('ALL');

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
        <div className={`grid grid-cols-1 ${readOnly ? '' : 'lg:grid-cols-12'} gap-6`}>
          {!readOnly && (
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
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums">
                          {rec.score}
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
                            {rec.status}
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
