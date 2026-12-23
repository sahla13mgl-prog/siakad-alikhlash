import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Save } from 'lucide-react';
import type {
  AttendanceStatus,
  ProgramSessionAttendance,
  SessionAttendanceProgram,
  Student,
} from '../types';

const STATUS_OPTIONS: Array<{
  value: AttendanceStatus;
  shortLabel: string;
  activeClass: string;
}> = [
  { value: 'Hadir', shortLabel: 'Hadir', activeClass: 'bg-[#66BB6A] text-white border-[#66BB6A]' },
  { value: 'Izin', shortLabel: 'Izin', activeClass: 'bg-[#64B5F6] text-white border-[#64B5F6]' },
  { value: 'Sakit', shortLabel: 'Sakit', activeClass: 'bg-[#FFB74D] text-[#263238] border-[#FFB74D]' },
  {
    value: 'Tanpa Keterangan',
    shortLabel: 'Alpa',
    activeClass: 'bg-[#EF5350] text-white border-[#EF5350]',
  },
  { value: 'Terlambat', shortLabel: 'Terlambat', activeClass: 'bg-[#78909C] text-white border-[#78909C]' },
];

interface SessionAttendanceChecklistProps {
  program: SessionAttendanceProgram;
  subjectOrGroup: string;
  date: string;
  students: Student[];
  existingRecords: ProgramSessionAttendance[];
  teacherName: string;
  readOnly?: boolean;
  compact?: boolean;
  onSaveBatch: (entries: ProgramSessionAttendance[]) => Promise<void>;
}

export const SessionAttendanceChecklist: React.FC<SessionAttendanceChecklistProps> = ({
  program,
  subjectOrGroup,
  date,
  students,
  existingRecords,
  teacherName,
  readOnly = false,
  compact = false,
  onSaveBatch,
}) => {
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const sessionKey = `${program}|${date}|${subjectOrGroup}`;

  useEffect(() => {
    const nextStatus: Record<string, AttendanceStatus> = {};
    const nextNotes: Record<string, string> = {};
    students.forEach((stu) => {
      const found = existingRecords.find(
        (r) =>
          r.program === program &&
          r.date === date &&
          r.subjectOrGroup.toLowerCase() === subjectOrGroup.toLowerCase() &&
          r.studentId === stu.id,
      );
      nextStatus[stu.id] = found?.status ?? 'Hadir';
      nextNotes[stu.id] = found?.note ?? '';
    });
    setDraftStatuses(nextStatus);
    setDraftNotes(nextNotes);
    setSavedNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, students.length, existingRecords.length]);

  const counts = useMemo(() => {
    const res: Record<AttendanceStatus, number> = {
      Hadir: 0,
      Izin: 0,
      Sakit: 0,
      'Tanpa Keterangan': 0,
      Terlambat: 0,
    };
    students.forEach((stu) => {
      const st = draftStatuses[stu.id] ?? 'Hadir';
      res[st] += 1;
    });
    return res;
  }, [students, draftStatuses]);

  const markAllPresent = () => {
    const all: Record<string, AttendanceStatus> = {};
    students.forEach((stu) => {
      all[stu.id] = 'Hadir';
    });
    setDraftStatuses(all);
    setSavedNotice(null);
  };

  const handleSave = async () => {
    if (students.length === 0) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      const safeKey =
        subjectOrGroup.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 48) || 'sesi';
      const nowIso = new Date().toISOString();
      const entries: ProgramSessionAttendance[] = students.map((stu) => {
        const existing = existingRecords.find(
          (r) =>
            r.program === program &&
            r.date === date &&
            r.subjectOrGroup.toLowerCase() === subjectOrGroup.toLowerCase() &&
            r.studentId === stu.id,
        );
        return {
          id: existing?.id || `la_${program.toLowerCase()}_${date.replace(/-/g, '')}_${safeKey}_${stu.id}`,
          program,
          date,
          subjectOrGroup,
          className: stu.className,
          studentId: stu.id,
          studentName: stu.name,
          status: draftStatuses[stu.id] ?? 'Hadir',
          note: (draftNotes[stu.id] ?? '').trim(),
          teacherName,
          ownerId: stu.ownerId,
          updatedAt: nowIso,
        };
      });
      await onSaveBatch(entries);
      setSavedNotice(
        `Checklist kehadiran ${subjectOrGroup} (${date}) berhasil disimpan untuk ${entries.length} siswa.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          <span className="rounded bg-[#66BB6A]/15 px-2 py-0.5 text-[#1B5E20]">
            Hadir: {counts.Hadir}
          </span>
          <span className="rounded bg-[#64B5F6]/20 px-2 py-0.5 text-[#1565C0]">
            Izin: {counts.Izin}
          </span>
          <span className="rounded bg-[#FFB74D]/25 px-2 py-0.5 text-[#E65100]">
            Sakit: {counts.Sakit}
          </span>
          <span className="rounded bg-[#EF5350]/15 px-2 py-0.5 text-[#B71C1C]">
            Alpa: {counts['Tanpa Keterangan']}
          </span>
          <span className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[#37474F]">
            Terlambat: {counts.Terlambat}
          </span>
        </div>

        {!readOnly && students.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Semua Hadir
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Kehadiran'}
            </button>
          </div>
        )}
      </div>

      {savedNotice && (
        <div
          role="status"
          className="rounded-lg border border-[#66BB6A]/50 bg-[#66BB6A]/10 px-3 py-2 text-xs text-[#1B5E20]"
        >
          {savedNotice}
        </div>
      )}

      {students.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CFD8DC] bg-[#F5F7FA] p-6 text-center text-xs text-[#78909C]">
          Belum ada siswa pada kelas / kelompok ini.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#CFD8DC] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 font-semibold text-[#37474F]">
              <tr>
                <th className="px-3 py-2.5">Siswa</th>
                <th className="px-3 py-2.5">Status Kehadiran</th>
                {!compact && <th className="px-3 py-2.5">Catatan</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF1]">
              {students.map((stu) => {
                const current = draftStatuses[stu.id] ?? 'Hadir';
                return (
                  <tr key={stu.id} className="hover:bg-[#F5F7FA]/70">
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[#263238]">{stu.name}</p>
                      <p className="text-[11px] text-[#78909C]">
                        {stu.className} · <span className="font-mono">{stu.nis}</span>
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1" role="group" aria-label={`Kehadiran ${stu.name}`}>
                        {STATUS_OPTIONS.map((opt) => {
                          const active = current === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              disabled={readOnly}
                              aria-pressed={active}
                              onClick={() => {
                                setDraftStatuses((prev) => ({ ...prev, [stu.id]: opt.value }));
                                setSavedNotice(null);
                              }}
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? opt.activeClass
                                  : 'border-[#CFD8DC] bg-white text-[#546E7A] hover:bg-[#ECEFF1]'
                              } disabled:cursor-default`}
                            >
                              {opt.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    {!compact && (
                      <td className="px-3 py-2.5 min-w-[160px]">
                        <input
                          type="text"
                          disabled={readOnly}
                          value={draftNotes[stu.id] ?? ''}
                          onChange={(e) => {
                            setDraftNotes((prev) => ({ ...prev, [stu.id]: e.target.value }));
                            setSavedNotice(null);
                          }}
                          placeholder="Opsional..."
                          className="w-full rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] text-[#263238] disabled:bg-[#F5F7FA]"
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
