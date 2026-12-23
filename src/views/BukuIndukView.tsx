import React, { useMemo, useState } from 'react';
import {
  Award,
  BookMarked,
  Calendar,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClassRoom,
  DailyReport,
  DiniyahRecord,
  EnrollmentHistoryRecord,
  GradeRecord,
  IncidentRecord,
  LearningDocument,
  LessonScheduleItem,
  ProgramGroup,
  SchoolSettings,
  Student,
  TahfizRecord,
  TeacherAssignment,
  UmmiRecord,
} from '../types';
import { computeTahfizAverage } from '../utils/academic';
import { summarizeAttendance } from '../utils/advancedSchool';
import { exportRowsToExcel } from '../utils/export';
import { buildStudentTeacherHistory } from '../utils/schoolUtils';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

interface BukuIndukViewProps {
  students: Student[];
  classes?: ClassRoom[];
  programGroups?: ProgramGroup[];
  lessonSchedules?: LessonScheduleItem[];
  settings: SchoolSettings;
  enrollmentHistory: EnrollmentHistoryRecord[];
  teacherAssignments: TeacherAssignment[];
  grades: GradeRecord[];
  tahfizRecords: TahfizRecord[];
  ummiRecords: UmmiRecord[];
  diniyahRecords: DiniyahRecord[];
  attendanceRecords: AttendanceRecord[];
  incidents: IncidentRecord[];
  dailyReports: DailyReport[];
  documents: LearningDocument[];
  schoolLogoUrl?: string;
  scopedClassName?: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const BukuIndukView: React.FC<BukuIndukViewProps> = ({
  students,
  classes = [],
  programGroups = [],
  lessonSchedules = [],
  settings,
  enrollmentHistory,
  teacherAssignments,
  grades,
  tahfizRecords,
  ummiRecords,
  diniyahRecords,
  attendanceRecords,
  incidents,
  dailyReports,
  documents,
  schoolLogoUrl,
  scopedClassName,
  onNotify,
}) => {
  const effectiveLogo = schoolLogoUrl || settings.schoolLogoUrl || schoolCrestLogo;
  const visibleStudents = useMemo(
    () =>
      scopedClassName
        ? students.filter((s) => s.className.toLowerCase() === scopedClassName.toLowerCase())
        : students,
    [students, scopedClassName],
  );
  const [selectedStudentId, setSelectedStudentId] = useState(visibleStudents[0]?.id ?? '');
  const [studentQuery, setStudentQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [yearFilter, setYearFilter] = useState<string>('ALL');

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return visibleStudents;
    return visibleStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q) ||
        (s.nis || '').toLowerCase().includes(q),
    );
  }, [visibleStudents, studentQuery]);

  const student =
    visibleStudents.find((s) => s.id === selectedStudentId) ?? filteredStudents[0] ?? visibleStudents[0];

  const availableYears = useMemo(() => {
    const yrs = new Set<string>();
    yrs.add(settings.activeAcademicYear);
    enrollmentHistory.forEach((e) => yrs.add(e.academicYear));
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  }, [enrollmentHistory, settings.activeAcademicYear]);

  const dossier = useMemo(() => {
    if (!student) return null;

    const studentEnrollments = enrollmentHistory
      .filter((e) => e.studentId === student.id)
      .filter((e) => yearFilter === 'ALL' || e.academicYear === yearFilter)
      .sort((a, b) => b.academicYear.localeCompare(a.academicYear));

    const matchYearDate = (dateStr?: string) => {
      if (yearFilter === 'ALL' || !dateStr) return true;
      const [startY, endY] = yearFilter.split('/').map((v) => v.trim());
      return dateStr.startsWith(startY) || (Boolean(endY) && dateStr.startsWith(endY));
    };

    const activeClasses = new Set(
      studentEnrollments.length > 0
        ? studentEnrollments.map((e) => e.className)
        : [student.className],
    );

    const stuTeachers = buildStudentTeacherHistory({
      student,
      classes,
      programGroups,
      teacherAssignments,
      lessonSchedules,
      activeAcademicYear: settings.activeAcademicYear,
      activeClasses,
      yearFilter,
    });

    const stuGrades = grades.filter((g) => g.studentId === student.id);
    const stuTahfiz = tahfizRecords.filter(
      (t) => t.studentId === student.id && matchYearDate(t.date),
    );
    const stuUmmi = ummiRecords.filter(
      (u) => u.studentId === student.id && matchYearDate(u.date),
    );
    const stuDiniyah = diniyahRecords.filter(
      (d) => d.studentId === student.id && matchYearDate(d.date),
    );
    const stuAttendance = attendanceRecords.filter(
      (a) => a.studentId === student.id && matchYearDate(a.date),
    );
    const attSummary = summarizeAttendance(stuAttendance);
    const stuIncidents = incidents.filter(
      (i) => i.studentId === student.id && matchYearDate(i.dateTime),
    );
    const achievements = stuIncidents.filter(
      (i) => i.category === 'Prestasi' || i.category === 'Perilaku Positif',
    );
    const guidance = stuIncidents.filter(
      (i) => i.category !== 'Prestasi' && i.category !== 'Perilaku Positif',
    );
    const stuDaily = dailyReports.filter(
      (d) => d.studentId === student.id && matchYearDate(d.date),
    );
    const stuDocs = documents.filter(
      (d) => yearFilter === 'ALL' || d.academicYear === yearFilter,
    );

    const avgGrade = stuGrades.length
      ? Math.round((stuGrades.reduce((s, g) => s + g.finalScore, 0) / stuGrades.length) * 10) / 10
      : 0;
    const avgTahfiz = stuTahfiz.length
      ? Math.round(
          (stuTahfiz.reduce(
            (s, t) => s + (typeof t.score === 'number' && Number.isFinite(t.score) ? t.score : computeTahfizAverage(t)),
            0,
          ) /
            stuTahfiz.length) *
            10,
        ) / 10
      : 0;
    const avgUmmi = stuUmmi.length
      ? Math.round((stuUmmi.reduce((s, u) => s + u.score, 0) / stuUmmi.length) * 10) / 10
      : 0;
    const avgDiniyah = stuDiniyah.length
      ? Math.round((stuDiniyah.reduce((s, d) => s + d.score, 0) / stuDiniyah.length) * 10) / 10
      : 0;

    return {
      studentEnrollments,
      stuTeachers,
      stuGrades,
      stuTahfiz,
      stuUmmi,
      stuDiniyah,
      stuAttendance,
      attSummary,
      achievements,
      guidance,
      stuDaily,
      stuDocs,
      avgGrade,
      avgTahfiz,
      avgUmmi,
      avgDiniyah,
    };
  }, [
    student,
    yearFilter,
    enrollmentHistory,
    teacherAssignments,
    grades,
    tahfizRecords,
    ummiRecords,
    diniyahRecords,
    attendanceRecords,
    incidents,
    dailyReports,
    documents,
  ]);

  const handleExportExcel = () => {
    if (!student || !dossier) return;
    const rows: Record<string, unknown>[] = [
      { Bagian: 'Identitas', Item: 'Nomor Induk Siswa (Permanen)', Nilai: student.nis },
      { Bagian: 'Identitas', Item: 'NISN', Nilai: student.nisn },
      { Bagian: 'Identitas', Item: 'Nama Lengkap', Nilai: student.name },
      { Bagian: 'Identitas', Item: 'Status', Nilai: student.status },
      { Bagian: 'Identitas', Item: 'Kelas Aktif', Nilai: student.className },
      { Bagian: 'Identitas', Item: 'Tahun Masuk', Nilai: `${student.entryYear} (${student.entryDate || '-'})` },
      { Bagian: 'Identitas', Item: 'Sekolah Asal', Nilai: student.previousSchool || '-' },
      { Bagian: 'Orang Tua', Item: 'Ayah / Ibu / Wali', Nilai: `${student.fatherName} / ${student.motherName} / ${student.guardianName || '-'}` },
      ...dossier.studentEnrollments.map((e) => ({
        Bagian: 'Riwayat Kelas',
        Item: `${e.academicYear} (${e.semester})`,
        Nilai: `${e.className} — Wali: ${e.homeroomTeacher} (${e.status})`,
      })),
      ...dossier.stuGrades.map((g) => ({
        Bagian: 'Akademik',
        Item: g.subject,
        Nilai: `${g.finalScore} (${g.predicate}) - ${g.description}`,
      })),
      ...dossier.stuTahfiz.map((t) => ({
        Bagian: 'Tahfiz',
        Item: `QS ${t.surah} (${t.ayatStart}-${t.ayatEnd})`,
        Nilai: `${computeTahfizAverage(t)} (${t.activityType} - ${t.status})`,
      })),
      ...dossier.stuUmmi.map((u) => ({
        Bagian: 'Metode Ummi',
        Item: `${u.volume} Hal ${u.page}`,
        Nilai: `${u.score} (${u.status})`,
      })),
      ...dossier.stuDiniyah.map((d) => ({
        Bagian: 'Diniyah',
        Item: d.subject,
        Nilai: `${d.score} - ${d.material}`,
      })),
      {
        Bagian: 'Kehadiran',
        Item: 'Rekapitulasi',
        Nilai: `Hadir ${dossier.attSummary.Hadir}, Terlambat ${dossier.attSummary.Terlambat}, Izin ${dossier.attSummary.Izin}, Sakit ${dossier.attSummary.Sakit}, Alpa ${dossier.attSummary.Alpa}`,
      },
      ...dossier.achievements.map((a) => ({
        Bagian: 'Prestasi',
        Item: a.category,
        Nilai: `${a.dateTime}: ${a.chronology}`,
      })),
      ...dossier.guidance.map((b) => ({
        Bagian: 'Pembinaan',
        Item: b.category,
        Nilai: `${b.dateTime}: ${b.chronology} -> ${b.actionTaken}`,
      })),
    ];
    exportRowsToExcel(
      rows,
      `buku-induk-${student.nis}-${student.name.toLowerCase().replace(/\s+/g, '-')}`,
      'Buku Induk Digital',
    );
    onNotify(`Buku Induk Digital ${student.name} berhasil diekspor ke Excel.`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 no-print">
        <div className="flex flex-col gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
                Buku Induk Digital Siswa
              </h2>
              {scopedClassName && (
                <span className="inline-flex items-center rounded-md border border-[#CFD8DC] bg-[#ECEFF1]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#37474F]">
                  Akses Wali Kelas dibatasi khusus: {scopedClassName} ({visibleStudents.length} siswa)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-[#546E7A]">
              Rekam jejak permanen siswa berdasarkan Nomor Induk unik lintas tahun ajaran, siap cetak/PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78909C]" />
              <input
                type="search"
                value={studentQuery}
                onFocus={() => {
                  if (studentQuery.trim()) setSearchDropdownOpen(true);
                }}
                onBlur={() => {
                  window.setTimeout(() => setSearchDropdownOpen(false), 150);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setStudentQuery(val);
                  setSearchDropdownOpen(Boolean(val.trim()));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchDropdownOpen(false);
                  } else if (e.key === 'Enter' && filteredStudents.length > 0) {
                    e.preventDefault();
                    setSelectedStudentId(filteredStudents[0].id);
                    setStudentQuery('');
                    setSearchDropdownOpen(false);
                  }
                }}
                placeholder="Cari Nama / NISN..."
                aria-label="Cari siswa Buku Induk berdasarkan nama atau NISN"
                className="w-52 sm:w-64 rounded-lg border border-[#CFD8DC] bg-white py-2 pl-8 pr-2.5 text-xs text-[#263238] focus:border-[#546E7A] focus:outline-none"
              />
              {searchDropdownOpen && studentQuery.trim().length > 0 && (
                <div
                  role="listbox"
                  aria-label="Hasil pencarian siswa"
                  className="absolute left-0 top-full z-30 mt-1 max-h-64 w-72 overflow-y-auto rounded-lg border border-[#CFD8DC] bg-white shadow-lg"
                >
                  {filteredStudents.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-[#78909C]">
                      Siswa tidak ditemukan.
                    </p>
                  ) : (
                    filteredStudents.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={student?.id === s.id}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSelectedStudentId(s.id);
                          setStudentQuery('');
                          setSearchDropdownOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 border-b border-[#ECEFF1] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#F5F7FA]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-[#263238]">
                            {s.name}
                          </span>
                          <span className="block text-[11px] text-[#78909C] font-mono">
                            {s.nisn || s.nis || '-'} · {s.className}
                          </span>
                        </span>
                        <span className="shrink-0 rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px] font-medium text-[#37474F]">
                          {s.status}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <select
              aria-label="Pilih Siswa"
              value={student?.id ?? ''}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setStudentQuery('');
                setSearchDropdownOpen(false);
              }}
              className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
            >
              {filteredStudents.length === 0 ? (
                <option value="">Tidak ditemukan</option>
              ) : (
                filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nisn || s.nis} — {s.name} ({s.status})
                  </option>
                ))
              )}
            </select>
            <select
              aria-label="Filter Tahun Ajaran"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
            >
              <option value="ALL">Semua Tahun Ajaran</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  TA {yr}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!student}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1] whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              type="button"
              disabled={!student}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak / PDF
            </button>
          </div>
        </div>
      </div>

      {!student || !dossier ? (
        <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center text-sm text-[#78909C]">
          Belum ada data siswa terdaftar untuk menampilkan Buku Induk Digital.
        </div>
      ) : (
        <div className="print-sheet rounded-xl border border-[#CFD8DC] bg-white p-6 sm:p-8 space-y-6">
          {/* Kop Resmi */}
          <div className="flex flex-col items-center gap-3 border-b-2 border-[#37474F] pb-4 text-center sm:flex-row sm:text-left">
            <img
              src={effectiveLogo}
              alt={`Logo ${settings.schoolName}`}
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl object-cover border border-[#CFD8DC]"
            />
            <div className="flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78909C]">
                Dokumen Resmi Buku Induk Peserta Didik
              </p>
              <h3 className="text-lg font-bold text-[#263238]">{settings.schoolName}</h3>
              <p className="text-xs text-[#546E7A]">
                {settings.schoolAddress} · Telp {settings.schoolPhone}
              </p>
            </div>
            <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-4 py-2 text-center">
              <p className="text-[10px] uppercase tracking-wider text-[#78909C]">
                Nomor Induk Permanen
              </p>
              <p className="text-base font-bold font-mono text-[#263238]">{student.nis}</p>
              <p className="text-[10px] font-medium text-[#546E7A]">
                Filter: {yearFilter === 'ALL' ? 'Seluruh Periode' : yearFilter}
              </p>
            </div>
          </div>

          {/* 1-3: Identitas, Orang Tua, Riwayat Masuk */}
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <BookMarked className="h-4 w-4 text-[#546E7A]" />
                1. Identitas Lengkap Siswa
              </div>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Nama Lengkap</dt>
                  <dd className="text-right font-medium text-[#263238]">{student.name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">NISN</dt>
                  <dd className="font-mono text-[#263238]">{student.nisn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Jenis Kelamin</dt>
                  <dd className="text-[#263238]">
                    {student.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">TTL</dt>
                  <dd className="text-right text-[#263238]">{student.birthPlaceDate}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Alamat</dt>
                  <dd className="text-right text-[#263238]">{student.address}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Status</dt>
                  <dd className="font-semibold text-[#263238]">{student.status}</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <Users className="h-4 w-4 text-[#546E7A]" />
                2. Data Orang Tua &amp; Wali
              </div>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Nama Ayah</dt>
                  <dd className="text-right font-medium text-[#263238]">{student.fatherName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Nama Ibu</dt>
                  <dd className="text-right font-medium text-[#263238]">{student.motherName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Nama Wali</dt>
                  <dd className="text-right text-[#263238]">{student.guardianName || '-'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">No. Telepon</dt>
                  <dd className="font-mono text-[#263238]">{student.parentPhone}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Email Wali</dt>
                  <dd className="text-right text-[#263238] truncate">{student.parentEmail}</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <GraduationCap className="h-4 w-4 text-[#546E7A]" />
                3. Riwayat Masuk &amp; Pendidikan
              </div>
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Tahun Masuk</dt>
                  <dd className="font-mono font-medium text-[#263238]">{student.entryYear}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Tanggal Diterima</dt>
                  <dd className="font-mono text-[#263238]">
                    {student.entryDate || `${student.entryYear}-07-15`}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Sekolah Asal</dt>
                  <dd className="text-right text-[#263238]">
                    {student.previousSchool || 'TK / PAUD Asal'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Kelas Saat Ini</dt>
                  <dd className="text-right font-medium text-[#263238]">{student.className}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Halaqah Tahfiz</dt>
                  <dd className="text-right text-[#263238]">{student.tahfizGroup || '-'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#78909C]">Kelompok Ummi</dt>
                  <dd className="text-right text-[#263238]">{student.ummiGroup || '-'}</dd>
                </div>
              </dl>
            </section>
          </div>

          {/* 4. Riwayat Kelas, Wali Kelas & Guru Pengampu */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <Calendar className="h-4 w-4 text-[#546E7A]" />
                4. Riwayat Kelas &amp; Wali Kelas per Tahun Ajaran
              </h4>
              <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#ECEFF1] text-[#37474F]">
                    <tr>
                      <th className="p-2">Tahun / Smt</th>
                      <th className="p-2">Kelas</th>
                      <th className="p-2">Wali Kelas</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF1]">
                    {dossier.studentEnrollments.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-3 text-center text-[#78909C]">
                          Belum ada riwayat penempatan kelas pada filter tahun ini.
                        </td>
                      </tr>
                    ) : (
                      dossier.studentEnrollments.map((enr) => (
                        <tr key={enr.id}>
                          <td className="p-2 font-mono whitespace-nowrap">
                            {enr.academicYear} ({enr.semester})
                          </td>
                          <td className="p-2 font-medium text-[#263238]">{enr.className}</td>
                          <td className="p-2 text-[#546E7A]">{enr.homeroomTeacher}</td>
                          <td className="p-2 font-medium text-[#37474F]">{enr.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h4 className="mb-2 text-sm font-semibold text-[#263238]">
                5. Riwayat Guru Pengampu
              </h4>
              <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#ECEFF1] text-[#37474F]">
                    <tr>
                      <th className="p-2">Nama Guru</th>
                      <th className="p-2">Penugasan</th>
                      <th className="p-2">Tahun</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF1]">
                    {dossier.stuTeachers.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-[#78909C]">
                          Data guru pengampu mengikuti penempatan kelas aktif.
                        </td>
                      </tr>
                    ) : (
                      dossier.stuTeachers.map((row) => (
                        <tr key={row.key}>
                          <td className="p-2 font-medium text-[#263238]">{row.teacherName}</td>
                          <td className="p-2 text-[#546E7A]">{row.roleLabel}</td>
                          <td className="p-2 font-mono text-[#78909C]">{row.academicYear}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Ringkasan Capaian */}
          <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#F5F7FA] p-4 sm:grid-cols-4 text-center">
            <div>
              <p className="text-[11px] text-[#78909C]">Rata-rata Akademik</p>
              <p className="text-xl font-semibold font-mono text-[#263238]">
                {dossier.avgGrade || '-'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#78909C]">Rata-rata Tahfiz</p>
              <p className="text-xl font-semibold font-mono text-[#263238]">
                {dossier.avgTahfiz || '-'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#78909C]">Rata-rata Ummi</p>
              <p className="text-xl font-semibold font-mono text-[#263238]">
                {dossier.avgUmmi || '-'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#78909C]">Rata-rata Diniyah</p>
              <p className="text-xl font-semibold font-mono text-[#263238]">
                {dossier.avgDiniyah || '-'}
              </p>
            </div>
          </div>

          {/* 6-9: Akademik, Tahfiz, Ummi, Diniyah */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section>
              <h4 className="mb-2 text-sm font-semibold text-[#263238]">
                6. Riwayat Nilai Akademik &amp; 9. Diniyah
              </h4>
              <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#ECEFF1] text-[#37474F]">
                    <tr>
                      <th className="p-2">Bidang / Mapel</th>
                      <th className="p-2 text-right">Nilai</th>
                      <th className="p-2">Catatan / Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF1]">
                    {dossier.stuGrades.map((g) => (
                      <tr key={g.id}>
                        <td className="p-2 font-medium text-[#263238]">{g.subject}</td>
                        <td className="p-2 text-right font-mono">{g.finalScore}</td>
                        <td className="p-2 text-[#546E7A]">
                          Predikat {g.predicate} · {g.description}
                        </td>
                      </tr>
                    ))}
                    {dossier.stuDiniyah.map((d) => (
                      <tr key={d.id}>
                        <td className="p-2 font-medium text-[#263238]">{d.subject} (Diniyah)</td>
                        <td className="p-2 text-right font-mono">{d.score}</td>
                        <td className="p-2 text-[#546E7A]">{d.material}</td>
                      </tr>
                    ))}
                    {dossier.stuGrades.length === 0 && dossier.stuDiniyah.length === 0 && (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-[#78909C]">
                          Belum ada catatan nilai akademik / diniyah.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="space-y-3">
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-[#263238]">
                  7. Riwayat Tahfiz &amp; 8. Metode Ummi
                </h4>
                <div className="divide-y divide-[#ECEFF1] rounded-lg border border-[#CFD8DC] text-xs">
                  {dossier.stuTahfiz.map((t) => (
                    <div key={t.id} className="p-2.5">
                      <div className="flex justify-between font-medium text-[#263238]">
                        <span>
                          Tahfiz: QS {t.surah} ({t.ayatStart}-{t.ayatEnd})
                        </span>
                        <span className="font-mono">{computeTahfizAverage(t)}</span>
                      </div>
                      <p className="text-[#78909C]">
                        {t.date} · {t.activityType} · {t.status}
                      </p>
                    </div>
                  ))}
                  {dossier.stuUmmi.map((u) => (
                    <div key={u.id} className="p-2.5">
                      <div className="flex justify-between font-medium text-[#263238]">
                        <span>
                          Ummi: {u.volume} Hal {u.page}
                        </span>
                        <span className="font-mono">{u.score}</span>
                      </div>
                      <p className="text-[#78909C]">
                        {u.date} · {u.material} · {u.status}
                      </p>
                    </div>
                  ))}
                  {dossier.stuTahfiz.length === 0 && dossier.stuUmmi.length === 0 && (
                    <p className="p-3 text-center text-[#78909C]">
                      Belum ada riwayat setoran Tahfiz atau Metode Ummi.
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* 10: Kehadiran */}
          <section>
            <h4 className="mb-2 text-sm font-semibold text-[#263238]">10. Riwayat Kehadiran</h4>
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              {(
                [
                  ['Hadir', dossier.attSummary.Hadir],
                  ['Terlambat', dossier.attSummary.Terlambat],
                  ['Izin', dossier.attSummary.Izin],
                  ['Sakit', dossier.attSummary.Sakit],
                  ['Alpa', dossier.attSummary.Alpa],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="rounded-lg border border-[#CFD8DC] p-2.5">
                  <p className="text-[#78909C]">{label}</p>
                  <p className="text-lg font-semibold font-mono text-[#263238]">{val}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 11-13: Prestasi, Pembinaan, Karakter */}
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <Award className="h-4 w-4 text-[#546E7A]" />
                11. Riwayat Prestasi
              </h4>
              {dossier.achievements.length === 0 ? (
                <p className="text-xs text-[#78909C]">Belum ada catatan prestasi tercatat.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dossier.achievements.map((a) => (
                    <li key={a.id} className="border-l-2 border-[#66BB6A] pl-2.5">
                      <p className="font-medium text-[#263238]">{a.chronology}</p>
                      <p className="text-[#78909C]">{a.dateTime}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                <HeartHandshake className="h-4 w-4 text-[#546E7A]" />
                12. Riwayat Pembinaan
              </h4>
              {dossier.guidance.length === 0 ? (
                <p className="text-xs text-[#78909C]">Tidak ada catatan pembinaan khusus.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dossier.guidance.map((g) => (
                    <li key={g.id} className="border-l-2 border-[#FFA726] pl-2.5">
                      <p className="font-medium text-[#263238]">{g.category}</p>
                      <p className="text-[#546E7A]">{g.chronology}</p>
                      <p className="text-[#78909C]">Tindak lanjut: {g.followUp || '-'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-[#CFD8DC] p-4 space-y-2">
              <h4 className="text-sm font-semibold text-[#263238]">13. Perkembangan Karakter</h4>
              {dossier.stuDaily.length === 0 ? (
                <p className="text-xs text-[#78909C]">
                  Belum ada catatan karakter harian pada periode terpilih.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dossier.stuDaily.map((d) => (
                    <li key={d.id} className="rounded-md bg-[#F5F7FA] p-2">
                      <p className="font-medium text-[#263238]">{d.date}</p>
                      <p className="text-[#546E7A]">
                        Akhlak: {d.behavior} · Disiplin: {d.discipline} · Mandiri: {d.independence}
                      </p>
                      <p className="text-[#78909C]">{d.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* 14: Dokumen Pendukung */}
          <section>
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#263238]">
              <FileText className="h-4 w-4 text-[#546E7A]" />
              14. Dokumen Pendukung Terkait
            </h4>
            {dossier.stuDocs.length === 0 ? (
              <p className="text-xs text-[#78909C]">Belum ada dokumen pendukung pada periode ini.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {dossier.stuDocs.map((doc) => (
                  <div key={doc.id} className="rounded-lg border border-[#CFD8DC] p-3 text-xs">
                    <p className="font-medium text-[#263238]">{doc.title}</p>
                    <p className="text-[#78909C]">
                      {doc.docType} · {doc.academicYear} ({doc.semester})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex justify-between pt-4 text-xs text-[#546E7A] border-t border-[#ECEFF1]">
            <span>Nomor Induk Permanen: {student.nis} (tidak berubah saat naik kelas)</span>
            <span>Dicetak dari Sistem Akademik Al Ikhlash</span>
          </div>
        </div>
      )}
    </div>
  );
};
