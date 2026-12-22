import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  MessageSquare,
  Moon,
  ScrollText,
  Search,
} from 'lucide-react';
import type { SchoolSnapshot } from '../lib/schoolStore';
import { computeTahfizAverage, mapScoreToLetterGrade } from '../utils/academic';
import { matchStudentsForPortal } from '../utils/schoolUtils';
import type { ModuleKey } from '../types';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

type PeriodFilter = 'harian' | 'bulanan' | 'semester' | 'tahunan';

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  harian: 'Harian',
  bulanan: 'Bulanan',
  semester: 'Semester',
  tahunan: 'Tahunan',
};

interface ParentPortalViewProps {
  data: SchoolSnapshot;
  schoolLogoUrl?: string;
  onNavigate: (module: ModuleKey) => void;
}

function matchesPeriod(dateStr: string, period: PeriodFilter, today: string): boolean {
  if (!dateStr) return true;
  if (period === 'tahunan') return true;
  if (period === 'harian') return dateStr.slice(0, 10) === today;
  if (period === 'bulanan') return dateStr.slice(0, 7) === today.slice(0, 7);
  // Semester: match records within the same half-year as today (Jan-Jun vs Jul-Dec)
  const month = parseInt(dateStr.slice(5, 7), 10);
  const currentMonth = parseInt(today.slice(5, 7), 10);
  if (!Number.isFinite(month) || !Number.isFinite(currentMonth)) return true;
  const sameYear = dateStr.slice(0, 4) === today.slice(0, 4);
  if (!sameYear) return false;
  return currentMonth <= 6 ? month <= 6 : month >= 7;
}

export const ParentPortalView: React.FC<ParentPortalViewProps> = ({ data, schoolLogoUrl, onNavigate }) => {
  const effectiveLogo = schoolLogoUrl || data.settings.schoolLogoUrl || schoolCrestLogo;
  const [selectedId, setSelectedId] = useState<string>(
    data.students.length === 1 ? data.students[0].id : '',
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [period, setPeriod] = useState<PeriodFilter>('bulanan');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().slice(0, 10));

  const portalClasses = useMemo(
    () => Array.from(new Set(data.students.map((s) => s.className).filter(Boolean))).sort(),
    [data.students],
  );

  const portalMatch = useMemo(
    () => matchStudentsForPortal(data.students, searchQuery),
    [data.students, searchQuery],
  );
  const matchedStudents = portalMatch.students;

  const student =
    data.students.length === 1
      ? data.students[0]
      : data.students.find((s) => s.id === selectedId) || null;

  const scopedData = useMemo(() => {
    if (!student) return null;
    const allAtt = data.attendanceRecords.filter((r) => r.studentId === student.id);
    const allTahfiz = data.tahfizRecords.filter((r) => r.studentId === student.id);
    const allUmmi = data.ummiRecords.filter((r) => r.studentId === student.id);
    const allDiniyah = data.diniyahRecords.filter((r) => r.studentId === student.id);
    const allGrades = data.grades.filter((r) => r.studentId === student.id);
    const allDailyReports = data.dailyReports.filter((r) => r.studentId === student.id);
    const allPositive = data.incidents.filter(
      (i) => i.studentId === student.id && i.sharedWithParent && !i.isSensitive,
    );

    const attendance = allAtt.filter((r) => matchesPeriod(r.date, period, selectedDate));
    const tahfiz = allTahfiz.filter((r) => matchesPeriod(r.date, period, selectedDate));
    const ummi = allUmmi.filter((r) => matchesPeriod(r.date, period, selectedDate));
    const diniyah = allDiniyah.filter((r) => matchesPeriod(r.date, period, selectedDate));
    const dailyReports = allDailyReports.filter((r) => matchesPeriod(r.date, period, selectedDate));
    const positiveEvents = allPositive.filter((r) => matchesPeriod(r.dateTime, period, selectedDate));

    return {
      allAtt,
      allTahfiz,
      allUmmi,
      attendance,
      tahfiz,
      ummi,
      diniyah,
      grades: allGrades,
      dailyReports,
      positiveEvents,
    };
  }, [data, student, period, selectedDate]);

  if (data.students.length === 0) {
    return (
      <div className="rounded-xl border border-[#CFD8DC] bg-white p-10 text-center">
        <p className="text-base font-semibold text-[#263238]">Belum Ada Data Anak Terhubung</p>
        <p className="mt-1 text-sm text-[#78909C]">
          Hubungi Administrator sekolah untuk menautkan akun orang tua Anda dengan profil siswa.
        </p>
      </div>
    );
  }

  if (!student || !scopedData) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <img
            src={effectiveLogo}
            alt={`Logo ${data.settings.schoolName}`}
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-xl border border-[#CFD8DC] bg-white object-cover p-0.5 shrink-0"
          />
          <div>
            <h1 className="text-xl font-semibold text-[#263238]">Portal Siswa / Orang Tua</h1>
            <p className="text-xs text-[#78909C]">
              Cari siswa berdasarkan <strong>Nama</strong>, <strong>NISN</strong>, atau{' '}
              <strong>Kelas</strong>. Pencarian kelas akan menampilkan seluruh siswa satu kelas.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78909C]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ketik nama siswa, NISN, NIS, atau nama kelas..."
              aria-label="Cari siswa berdasarkan nama, NISN, atau kelas"
              className="w-full rounded-lg border border-[#CFD8DC] py-2.5 pl-9 pr-3 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
            />
          </div>
          {portalClasses.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#78909C] mr-1">Filter Kelas:</span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                  !searchQuery.trim()
                    ? 'bg-[#546E7A] text-white'
                    : 'bg-[#ECEFF1] text-[#37474F] hover:bg-[#CFD8DC]'
                }`}
              >
                Semua ({data.students.length})
              </button>
              {portalClasses.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSearchQuery(cls)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    searchQuery.trim().toLowerCase() === cls.toLowerCase()
                      ? 'bg-[#546E7A] text-white'
                      : 'bg-[#ECEFF1] text-[#37474F] hover:bg-[#CFD8DC]'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          )}
          {portalMatch.matchedClass && (
            <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2 text-xs text-[#37474F]">
              Menampilkan seluruh siswa di <strong>{portalMatch.matchedClass}</strong> (
              <strong>{matchedStudents.length}</strong> siswa). Klik salah satu siswa untuk membuka
              laporan perkembangannya.
            </div>
          )}
          {matchedStudents.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#78909C]">
              Tidak ditemukan siswa atau kelas dengan kata kunci &ldquo;{searchQuery}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchedStudents.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => setSelectedId(child.id)}
                  className="rounded-xl border border-[#CFD8DC] bg-[#F5F7FA]/40 p-4 text-left hover:border-[#546E7A] hover:bg-[#ECEFF1]/60 transition-colors"
                >
                  <p className="text-sm font-semibold text-[#263238]">{child.name}</p>
                  <p className="text-xs text-[#546E7A] mt-0.5">{child.className}</p>
                  <p className="text-[11px] text-[#78909C] mt-1 font-mono tabular-nums">
                    NISN: {child.nisn || '-'} · NIS: {child.nis}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const tasks = data.assignments.filter(
    (a) => !a.className || a.className === student.className,
  );
  const latestAtt =
    scopedData.allAtt.find((a) => a.date === selectedDate) ?? scopedData.allAtt[0] ?? null;
  const latestTahfiz = scopedData.allTahfiz[0] ?? null;
  const latestUmmi = scopedData.allUmmi[0] ?? null;

  const attSummary = {
    hadir: scopedData.attendance.filter((a) => a.status === 'Hadir').length,
    izin: scopedData.attendance.filter((a) => a.status === 'Izin').length,
    sakit: scopedData.attendance.filter((a) => a.status === 'Sakit').length,
    alpa: scopedData.attendance.filter((a) => a.status === 'Tanpa Keterangan').length,
    terlambat: scopedData.attendance.filter((a) => a.status === 'Terlambat').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3">
          <img
            src={effectiveLogo}
            alt={`Logo ${data.settings.schoolName}`}
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-xl border border-[#CFD8DC] bg-white object-cover p-0.5 shrink-0"
          />
          <div>
            <h1 className="text-xl font-semibold text-[#263238]">Portal Orang Tua / Wali Murid</h1>
            <p className="text-xs text-[#78909C]">
              Laporan perkembangan khusus untuk ananda ({student.name}) ·{' '}
              {/^kelas\s/i.test(student.className) ? student.className : `Kelas ${student.className}`}.
            </p>
          </div>
        </div>

        {/* Period Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1">
            {(['harian', 'bulanan', 'semester', 'tahunan'] as PeriodFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  period === key
                    ? 'bg-[#546E7A] text-white'
                    : 'text-[#546E7A] hover:bg-[#ECEFF1]'
                }`}
              >
                {PERIOD_LABELS[key]}
              </button>
            ))}
          </div>
          {period === 'harian' && (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#546E7A]">
              <Calendar className="h-3.5 w-3.5" />
              <input
                type="date"
                aria-label="Pilih tanggal laporan harian"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs text-[#263238] focus:outline-none"
              />
            </label>
          )}
        </div>
      </div>

      {/* Selected Student Header (with quick search-switch when multiple students available) */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-[#263238]">{student.name}</p>
          <p className="text-xs text-[#546E7A]">
            {/^kelas\s/i.test(student.className)
              ? student.className
              : `Kelas ${student.className}`}{' '}
            · Tahfiz: {student.tahfizGroup || '-'} · Ummi: {student.ummiGroup || '-'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-left sm:text-right text-xs text-[#78909C] font-mono tabular-nums">
            <p>NISN: {student.nisn || '-'}</p>
            <p>NIS: {student.nis}</p>
          </div>
          {data.students.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedId('')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
            >
              <Search className="h-3.5 w-3.5" />
              Ganti Siswa
            </button>
          )}
        </div>
      </div>

      {/* Selected Child KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <div className="flex items-center justify-between text-[#546E7A] text-xs font-medium">
            <span>Status Absensi</span>
            <CheckCircle2 className="h-4 w-4 text-[#66BB6A]" />
          </div>
          <p className="mt-2 text-lg font-semibold text-[#263238]">
            {latestAtt ? latestAtt.status : 'Belum Tercatat'}
          </p>
          <p className="text-xs text-[#78909C] font-mono tabular-nums mt-0.5">
            {latestAtt ? `${latestAtt.date} · Masuk ${latestAtt.checkInTime || '-'}` : '-'}
          </p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <div className="flex items-center justify-between text-[#546E7A] text-xs font-medium">
            <span>Capaian Tahfiz</span>
            <BookOpen className="h-4 w-4 text-[#64B5F6]" />
          </div>
          <p className="mt-2 text-lg font-semibold text-[#263238] truncate">
            {latestTahfiz ? `QS. ${latestTahfiz.surah}` : 'Belum Ada'}
          </p>
          <p className="text-xs text-[#78909C] mt-0.5">
            {latestTahfiz
              ? `Nilai ${latestTahfiz.letterGrade || mapScoreToLetterGrade(computeTahfizAverage(latestTahfiz))} · ${latestTahfiz.status}`
              : '-'}
          </p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <div className="flex items-center justify-between text-[#546E7A] text-xs font-medium">
            <span>Metode Ummi</span>
            <ScrollText className="h-4 w-4 text-[#546E7A]" />
          </div>
          <p className="mt-2 text-lg font-semibold text-[#263238]">
            {latestUmmi ? latestUmmi.volume : 'Belum Ada'}
          </p>
          <p className="text-xs text-[#78909C] mt-0.5">
            {latestUmmi ? `Hal ${latestUmmi.page} · ${latestUmmi.status}` : '-'}
          </p>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <div className="flex items-center justify-between text-[#546E7A] text-xs font-medium">
            <span>Tugas & Komunikasi</span>
            <Clock className="h-4 w-4 text-[#FFB74D]" />
          </div>
          <p className="mt-2 text-lg font-semibold text-[#263238] tabular-nums">
            {tasks.length} Tugas Aktif
          </p>
          <button
            type="button"
            onClick={() => onNavigate('communication')}
            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#546E7A] hover:text-[#263238]"
          >
            <MessageSquare className="h-3 w-3" />
            Hubungi Wali Kelas
          </button>
        </div>
      </div>

      {/* Period Banner */}
      <div className="rounded-lg border border-[#CFD8DC] bg-[#ECEFF1]/60 px-4 py-2 text-xs text-[#37474F] flex flex-wrap items-center justify-between gap-2">
        <span>
          Menampilkan rekap periode <strong>{PERIOD_LABELS[period]}</strong>
          {period === 'harian' ? ` (${selectedDate})` : ''}
          {period === 'semester' ? ` (Semester ${data.settings.activeSemester})` : ''}
          {period === 'tahunan' ? ` (TA ${data.settings.activeAcademicYear})` : ''}.
        </span>
        <span className="text-[#546E7A]">
          Setiap aspek dilengkapi catatan perkembangan dari guru pengampu.
        </span>
      </div>

      {/* 1. Absensi Section */}
      <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#263238] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#66BB6A]" />
              Absensi & Kehadiran Anak ({PERIOD_LABELS[period]})
            </h2>
            <p className="text-xs text-[#78909C]">Ringkasan kehadiran dan catatan kedisiplinan waktu.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-medium tabular-nums">
            <span className="rounded-md bg-[#E8F5E9] px-2.5 py-1 text-[#2E7D32]">
              Hadir: {attSummary.hadir}
            </span>
            <span className="rounded-md bg-[#E3F2FD] px-2.5 py-1 text-[#1565C0]">
              Izin: {attSummary.izin}
            </span>
            <span className="rounded-md bg-[#FFF8E1] px-2.5 py-1 text-[#E65100]">
              Sakit: {attSummary.sakit}
            </span>
            <span className="rounded-md bg-[#FFEBEE] px-2.5 py-1 text-[#C62828]">
              Alpa: {attSummary.alpa}
            </span>
            <span className="rounded-md bg-[#ECEFF1] px-2.5 py-1 text-[#37474F]">
              Terlambat: {attSummary.terlambat}
            </span>
          </div>
        </div>
        {scopedData.attendance.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#78909C]">
            Belum ada catatan absensi pada periode {PERIOD_LABELS[period].toLowerCase()}.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEFF1] text-xs">
            {scopedData.attendance.map((att) => (
              <div key={att.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div>
                  <span className="font-semibold text-[#263238] tabular-nums">{att.date}</span>
                  <span className="ml-2 text-[#546E7A]">
                    Masuk {att.checkInTime || '-'} · Pulang {att.checkOutTime || '-'}
                  </span>
                  {att.note && <p className="text-[#78909C] mt-0.5">Catatan: {att.note}</p>}
                </div>
                <span className="font-semibold text-[#37474F]">{att.status}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Tahfiz & 3. Metode Ummi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#263238] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#64B5F6]" />
              Laporan Capaian Tahfiz Al-Qur'an
            </h2>
            <p className="text-xs text-[#78909C]">
              Hafalan baru (ziyadah), murajaah, surat, ayat, nilai abjad, dan catatan evaluasi guru.
            </p>
          </div>
          {scopedData.tahfiz.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#78909C]">
              Belum ada setoran tahfiz pada periode {PERIOD_LABELS[period].toLowerCase()}.
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFF1] text-xs">
              {scopedData.tahfiz.map((t) => {
                const avg = computeTahfizAverage(t);
                const letter = t.letterGrade || mapScoreToLetterGrade(avg);
                return (
                  <div key={t.id} className="py-3 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#263238]">
                          QS. {t.surah} (Ayat {t.ayatStart}–{t.ayatEnd})
                        </p>
                        <p className="text-[#546E7A]">
                          {t.activityType} · {t.status} · {t.date}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block rounded-md bg-[#ECEFF1] px-2 py-0.5 font-mono font-bold text-[#263238]">
                          {letter}
                        </span>
                        <p className="text-[11px] text-[#78909C] tabular-nums mt-0.5">Skor {avg}</p>
                      </div>
                    </div>
                    <p className="text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                      <span className="font-medium text-[#37474F]">Perkembangan: </span>
                      {t.note || 'Tidak ada catatan tambahan dari guru tahfiz.'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#263238] flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-[#546E7A]" />
              Laporan Capaian Metode Ummi
            </h2>
            <p className="text-xs text-[#78909C]">
              Perkembangan jilid, halaman, kelancaran bacaan, dan catatan pembimbing Ummi.
            </p>
          </div>
          {scopedData.ummi.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#78909C]">
              Belum ada catatan Metode Ummi pada periode {PERIOD_LABELS[period].toLowerCase()}.
            </p>
          ) : (
            <div className="divide-y divide-[#ECEFF1] text-xs">
              {scopedData.ummi.map((u) => (
                <div key={u.id} className="py-3 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#263238]">
                        {u.volume} · Halaman {u.page}
                      </p>
                      <p className="text-[#546E7A]">
                        {u.material || 'Bacaan harian'} · {u.status} · {u.date}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#263238] tabular-nums shrink-0">
                      Kelancaran {u.fluency}
                    </span>
                  </div>
                  <p className="text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                    <span className="font-medium text-[#37474F]">Perkembangan: </span>
                    {u.note || 'Tidak ada catatan tambahan dari guru Ummi.'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. Akademik Umum & Diniyah + Karakter */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#263238] flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#546E7A]" />
              Akademik Umum & Mata Pelajaran
            </h2>
            <p className="text-xs text-[#78909C]">
              Nilai akhir, predikat, dan deskripsi capaian kompetensi per mata pelajaran.
            </p>
          </div>
          {scopedData.grades.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#78909C]">Belum ada nilai akademik.</p>
          ) : (
            <div className="divide-y divide-[#ECEFF1] text-xs">
              {scopedData.grades.map((g) => (
                <div key={g.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#263238]">{g.subject}</p>
                    <span className="font-mono text-sm font-semibold text-[#263238] tabular-nums">
                      {g.finalScore} ({g.predicate})
                    </span>
                  </div>
                  <p className="text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                    <span className="font-medium text-[#37474F]">Perkembangan: </span>
                    {g.description || 'Kompetensi berkembang sesuai target.'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-[#263238] flex items-center gap-2">
              <Moon className="h-4 w-4 text-[#546E7A]" />
              Diniyah & Catatan Perkembangan Karakter
            </h2>
            <p className="text-xs text-[#78909C]">
              Capaian mata pelajaran diniyah, evaluasi harian wali kelas, dan catatan positif.
            </p>
          </div>
          <div className="divide-y divide-[#ECEFF1] text-xs">
            {scopedData.diniyah.map((d) => (
              <div key={d.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#263238]">
                    Diniyah · {d.subject} ({d.date})
                  </p>
                  <span className="font-mono font-semibold text-[#263238] tabular-nums">
                    {d.score}
                  </span>
                </div>
                <p className="text-[#546E7A]">Materi: {d.material || '-'}</p>
                <p className="text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                  <span className="font-medium text-[#37474F]">Perkembangan: </span>
                  {d.note || d.competency || 'Perkembangan baik.'}
                </p>
              </div>
            ))}
            {scopedData.dailyReports.map((rep) => (
              <div key={rep.id} className="py-3 space-y-1">
                <p className="font-semibold text-[#263238]">
                  Evaluasi Karakter Harian ({rep.date})
                </p>
                <p className="text-[#546E7A]">
                  Perilaku: {rep.behavior} · Disiplin: {rep.discipline} · Kemandirian:{' '}
                  {rep.independence} · Kerja Sama: {rep.cooperation}
                </p>
                <p className="text-[#546E7A] bg-[#F5F7FA] rounded-md px-2.5 py-1.5">
                  <span className="font-medium text-[#37474F]">Catatan Wali Kelas: </span>
                  {rep.note}
                </p>
              </div>
            ))}
            {scopedData.positiveEvents.map((ev) => (
              <div key={ev.id} className="py-3">
                <p className="font-semibold text-[#2E7D32]">
                  {ev.category} ({(ev.dateTime || '').slice(0, 10)})
                </p>
                <p className="text-[#546E7A] mt-0.5">{ev.chronology}</p>
              </div>
            ))}
            {scopedData.diniyah.length === 0 &&
              scopedData.dailyReports.length === 0 &&
              scopedData.positiveEvents.length === 0 && (
                <p className="py-6 text-center text-[#78909C]">
                  Belum ada laporan diniyah atau evaluasi karakter pada periode{' '}
                  {PERIOD_LABELS[period].toLowerCase()}.
                </p>
              )}
          </div>
        </section>
      </div>
    </div>
  );
};
