import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CheckCircle2, FileSpreadsheet, Printer, Search } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, SchoolSettings, Student } from '../types';
import { classifyArrivalStatus, hasDuplicateScan } from '../utils/academic';
import { makeId } from '../lib/schoolStore';
import { exportRowsToExcel } from '../utils/export';

interface AttendanceViewProps {
  students: Student[];
  records: AttendanceRecord[];
  settings: SchoolSettings;
  officerName: string;
  readOnly?: boolean;
  isDutyTeacher?: boolean;
  isScheduledToday?: boolean;
  scheduledDaysLabel?: string;
  dutyScheduleNote?: string;
  onSaveRecord: (rec: AttendanceRecord) => Promise<void>;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  records,
  settings,
  officerName,
  readOnly = false,
  isDutyTeacher = false,
  isScheduledToday = true,
  scheduledDaysLabel,
  dutyScheduleNote,
  onSaveRecord,
}) => {
  const [scanMode, setScanMode] = useState<'in' | 'out'>('in');
  const [nisInput, setNisInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().slice(0, 10));
  const [filterStatus, setFilterStatus] = useState('Semua');
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('Hadir');
  const [manualNote, setManualNote] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const recordsRef = useRef(records);
  const scanModeRef = useRef(scanMode);
  const studentsRef = useRef(students);

  useEffect(() => {
    recordsRef.current = records;
  }, [records]);
  useEffect(() => {
    scanModeRef.current = scanMode;
  }, [scanMode]);
  useEffect(() => {
    studentsRef.current = students;
  }, [students]);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setFeedback({
        type: 'ok',
        text: 'Kamera aktif. Jika browser mendukung BarcodeDetector, kode QR akan terbaca otomatis; Anda juga dapat mengetik NIS secara cepat.',
      });

      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (video: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;
      if (BarcodeDetectorCtor && videoRef.current) {
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code', 'code_128'] });
        const scanLoop = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const raw = codes[0].rawValue;
              let extracted = raw;
              try {
                const parsed = JSON.parse(raw) as { nis?: string };
                if (parsed.nis) extracted = parsed.nis;
              } catch {
                // plain text code
              }
              await processScan(extracted);
            }
          } catch {
            // ignore transient frame errors
          }
          if (streamRef.current) {
            scanTimerRef.current = window.setTimeout(scanLoop, 1200);
          }
        };
        scanTimerRef.current = window.setTimeout(scanLoop, 800);
      }
    } catch {
      setFeedback({
        type: 'err',
        text: 'Izin kamera tidak tersedia pada perangkat ini. Gunakan input scan NIS / pencarian manual di bawah.',
      });
    }
  };

  const processScan = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const currentStudents = studentsRef.current;
    const currentRecords = recordsRef.current;
    const currentMode = scanModeRef.current;
    const student = currentStudents.find(
      (s) => s.nis.toLowerCase() === code.toLowerCase() || s.id === code,
    );
    if (!student) {
      setFeedback({ type: 'err', text: `Siswa dengan kode/NIS "${code}" tidak ditemukan.` });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const nowHHMM = new Date().toTimeString().slice(0, 5);

    if (hasDuplicateScan(currentRecords, student.id, today, currentMode)) {
      setFeedback({
        type: 'err',
        text: `Scan ganda dicegah: ${student.name} sudah tercatat ${
          currentMode === 'in' ? 'datang' : 'pulang'
        } hari ini.`,
      });
      return;
    }

    const existing = currentRecords.find((r) => r.studentId === student.id && r.date === today);
    const record: AttendanceRecord = existing
      ? {
          ...existing,
          checkInTime: currentMode === 'in' ? nowHHMM : existing.checkInTime,
          checkOutTime: currentMode === 'out' ? nowHHMM : existing.checkOutTime,
          status:
            currentMode === 'in'
              ? classifyArrivalStatus(nowHHMM, settings.arrivalCutoff)
              : existing.status,
          recordedBy: officerName,
        }
      : {
          id: makeId('att'),
          studentId: student.id,
          studentName: student.name,
          nis: student.nis,
          className: student.className,
          date: today,
          checkInTime: currentMode === 'in' ? nowHHMM : '',
          checkOutTime: currentMode === 'out' ? nowHHMM : '',
          status:
            currentMode === 'in' ? classifyArrivalStatus(nowHHMM, settings.arrivalCutoff) : 'Hadir',
          recordedBy: officerName,
          note: '',
          ownerId: student.ownerId,
        };

    try {
      await onSaveRecord(record);
      setNisInput('');
      setFeedback({
        type: 'ok',
        text: `${student.name} (${student.className}) berhasil dicatat ${
          currentMode === 'in' ? `masuk pukul ${nowHHMM} (${record.status})` : `pulang pukul ${nowHHMM}`
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data absensi.',
      });
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.id === manualStudentId);
    if (!student) {
      setFeedback({ type: 'err', text: 'Pilih siswa terlebih dahulu.' });
      return;
    }
    const existing = records.find((r) => r.studentId === student.id && r.date === filterDate);
    const nowHHMM = new Date().toTimeString().slice(0, 5);
    try {
      await onSaveRecord({
        id: existing?.id || makeId('att'),
        studentId: student.id,
        studentName: student.name,
        nis: student.nis,
        className: student.className,
        date: filterDate,
        checkInTime:
          manualStatus === 'Hadir' || manualStatus === 'Terlambat'
            ? existing?.checkInTime || nowHHMM
            : '',
        checkOutTime: existing?.checkOutTime || '',
        status: manualStatus,
        recordedBy: officerName,
        note: manualNote,
        ownerId: student.ownerId,
      });
      setFeedback({ type: 'ok', text: `Absensi manual ${student.name} disimpan (${manualStatus}).` });
      setManualNote('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan absensi manual.',
      });
    }
  };

  const filtered = records.filter((r) => {
    const matchDate = !filterDate || r.date === filterDate;
    const matchStatus = filterStatus === 'Semua' || r.status === filterStatus;
    return matchDate && matchStatus;
  });

  const notCheckedOut = filtered.filter((r) => r.checkInTime && !r.checkOutTime).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#263238]">Absensi Siswa & Guru Piket</h1>
          <p className="text-xs text-[#78909C]">
            Batas masuk tepat waktu: {settings.arrivalCutoff} · Jam pulang: {settings.dismissalTime}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                filtered.map((r) => ({
                  Tanggal: r.date,
                  NIS: r.nis,
                  Nama: r.studentName,
                  Kelas: r.className,
                  Masuk: r.checkInTime || '-',
                  Pulang: r.checkOutTime || '-',
                  Status: r.status,
                  Petugas: r.recordedBy,
                  Catatan: r.note,
                })),
                `rekap-absensi-${filterDate}.xlsx`,
                'Absensi',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {isDutyTeacher && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            isScheduledToday
              ? 'border-[#64B5F6]/60 bg-[#64B5F6]/10 text-[#1565C0]'
              : 'border-[#FFB74D]/60 bg-[#FFF8E1] text-[#E65100]'
          }`}
        >
          <p className="font-semibold">
            {isScheduledToday
              ? `Guru Piket Aktif Sesuai Jadwal Tugas — Berlaku untuk Seluruh Siswa (${students.length} siswa)`
              : 'Di Luar Jadwal Tugas Piket Hari Ini'}
          </p>
          <p className="mt-0.5 text-[#37474F]">
            Petugas: <strong>{officerName}</strong>
            {scheduledDaysLabel ? ` · Hari Tugas: ${scheduledDaysLabel}` : ''}
            {dutyScheduleNote ? ` · Pos: ${dutyScheduleNote}` : ''}
            {isScheduledToday
              ? ' · Scan QR atau input manual tersedia untuk kedatangan dan kepulangan semua kelas.'
              : ' · Sesuai jadwal piket yang diatur administrator, Anda tidak terjadwal piket hari ini.'}
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#66BB6A]/50 bg-[#66BB6A]/10 text-[#1B5E20]'
              : 'border-[#EF5350]/50 bg-[#EF5350]/10 text-[#B71C1C]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {!readOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scanner Panel */}
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#263238]">Scan QR Code Siswa</h2>
            <div className="inline-flex rounded-lg bg-[#ECEFF1] p-1">
              <button
                type="button"
                onClick={() => setScanMode('in')}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  scanMode === 'in' ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
                }`}
              >
                Kedatangan
              </button>
              <button
                type="button"
                onClick={() => setScanMode('out')}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  scanMode === 'out' ? 'bg-white text-[#263238] shadow-sm' : 'text-[#546E7A]'
                }`}
              >
                Kepulangan
              </button>
            </div>
          </div>

          <div className="relative flex h-64 items-center justify-center overflow-hidden rounded-xl border border-[#CFD8DC] bg-[#263238]">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {/* Square QR Scanner Reticle Frame */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-44 w-44 rounded-lg">
                <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-lg border-l-4 border-t-4 border-[#81C784]" />
                <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-lg border-r-4 border-t-4 border-[#81C784]" />
                <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-lg border-b-4 border-l-4 border-[#81C784]" />
                <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-lg border-b-4 border-r-4 border-[#81C784]" />
                {cameraActive && (
                  <span className="absolute left-2 right-2 top-1/2 h-0.5 -translate-y-1/2 bg-[#81C784]/90 shadow-[0_0_8px_#81C784] animate-pulse" />
                )}
              </div>
            </div>
            {!cameraActive && (
              <div className="relative z-10 text-center px-6">
                <Camera className="mx-auto h-7 w-7 text-[#CFD8DC]" />
                <p className="mt-2 text-xs font-medium text-white">
                  Posisikan Kartu QR Code Siswa di Dalam Kotak
                </p>
                <p className="mt-1 text-[11px] text-[#B0BEC5]">
                  Klik &ldquo;Buka Kamera&rdquo; untuk memulai pemindaian otomatis
                </p>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCamera}
              className="inline-flex items-center gap-2 rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
            >
              {cameraActive ? (
                <>
                  <CameraOff className="h-4 w-4" />
                  Matikan Kamera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  Buka Kamera
                </>
              )}
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                processScan(nisInput);
              }}
              className="flex flex-1 gap-2"
            >
              <input
                value={nisInput}
                onChange={(e) => setNisInput(e.target.value)}
                placeholder="Atau ketik NIS lalu Enter..."
                aria-label="Input NIS untuk scan absensi"
                className="flex-1 rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap"
              >
                Catat
              </button>
            </form>
          </div>
        </div>

        {/* Manual Input Panel */}
        <form
          onSubmit={handleManualSave}
          className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-[#263238]">Absensi Manual</h2>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Pilih Siswa</label>
            <select
              value={manualStudentId}
              onChange={(e) => setManualStudentId(e.target.value)}
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nis} — {s.name} ({s.className})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Tanggal</label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">Keterangan</label>
              <select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm"
              >
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
                <option value="Tanpa Keterangan">Tanpa Keterangan</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">
              Catatan (Opsional)
            </label>
            <input
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Contoh: Surat izin dari wali murid"
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[#546E7A] py-2.5 text-sm font-medium text-white hover:bg-[#37474F]"
          >
            Simpan Absensi Manual
          </button>
        </form>
      </div>
      )}

      {/* Recap Table */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#CFD8DC] p-4">
          <div className="flex items-center gap-3 text-xs text-[#546E7A] tabular-nums">
            <span className="font-semibold text-[#263238]">Rekap Tanggal {filterDate}</span>
            <span>·</span>
            <span>{filtered.length} tercatat</span>
            <span>·</span>
            <span>{notCheckedOut} belum pulang</span>
          </div>
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-[#78909C]" />
            <select
              aria-label="Filter status kehadiran"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="Semua">Semua Status</option>
              <option value="Hadir">Hadir</option>
              <option value="Terlambat">Terlambat</option>
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Tanpa Keterangan">Tanpa Keterangan</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
              <tr>
                <th className="px-4 py-3">Siswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Datang</th>
                <th className="px-4 py-3">Pulang</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Petugas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF1]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#78909C]">
                    Belum ada catatan kehadiran pada tanggal ini.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F5F7FA]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#263238]">{rec.studentName}</p>
                      <p className="font-mono text-xs text-[#78909C]">{rec.nis}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#546E7A]">{rec.className}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {rec.checkInTime || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {rec.checkOutTime || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span
                        className={
                          rec.status === 'Hadir'
                            ? 'text-[#2E7D32]'
                            : rec.status === 'Terlambat'
                              ? 'text-[#E65100]'
                              : rec.status === 'Tanpa Keterangan'
                                ? 'text-[#C62828]'
                                : 'text-[#546E7A]'
                        }
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#78909C]">{rec.recordedBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
