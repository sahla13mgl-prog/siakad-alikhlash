import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileSpreadsheet,
  Printer,
  Settings2,
  Sparkles,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClassRoom,
  DailyReport,
  DiniyahRecord,
  GradeRecord,
  ReportApprovalStatus,
  ReportCardApprovalRecord,
  ReportCardTemplate,
  SchoolSettings,
  Student,
  TahfizRecord,
  TeacherAssignment,
  UmmiRecord,
  UserRole,
} from '../types';
import {
  computeTahfizAverage,
  formatIndonesianLongDate,
  resolveHomeroomTeacherForClass,
} from '../utils/academic';
import { DEFAULT_REPORT_TEMPLATE, summarizeAttendance } from '../utils/advancedSchool';
import { exportRowsToCSV, exportRowsToExcel } from '../utils/export';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

interface ReportsViewProps {
  students: Student[];
  classes: ClassRoom[];
  teacherAssignments?: TeacherAssignment[];
  settings: SchoolSettings;
  grades: GradeRecord[];
  diniyahRecords: DiniyahRecord[];
  tahfizRecords: TahfizRecord[];
  ummiRecords: UmmiRecord[];
  attendanceRecords: AttendanceRecord[];
  dailyReports: DailyReport[];
  reportApprovals: ReportCardApprovalRecord[];
  activeRole: UserRole;
  assignedRoles: UserRole[];
  schoolLogoUrl?: string;
  onSaveApproval: (record: ReportCardApprovalRecord) => Promise<void>;
  onSaveTemplate: (template: ReportCardTemplate) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const APPROVAL_STAGES: ReportApprovalStatus[] = [
  'Draft',
  'Diperiksa Wali Kelas',
  'Diverifikasi Koordinator',
  'Disetujui Kepala Sekolah',
  'Diarsipkan',
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  students,
  classes,
  teacherAssignments = [],
  settings,
  grades,
  diniyahRecords,
  tahfizRecords,
  ummiRecords,
  attendanceRecords,
  dailyReports,
  reportApprovals,
  activeRole,
  assignedRoles,
  schoolLogoUrl,
  onSaveApproval,
  onSaveTemplate,
  onNotify,
}) => {
  const effectiveLogo = schoolLogoUrl || settings.schoolLogoUrl || schoolCrestLogo;
  const [tab, setTab] = useState<'rapor' | 'arsip' | 'template'>('rapor');
  const [mode, setMode] = useState<'individual' | 'kelas'>('individual');
  const [periodType, setPeriodType] = useState<'Semester' | 'Tahunan'>('Semester');
  const [academicYear, setAcademicYear] = useState(settings.activeAcademicYear);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(settings.activeSemester);
  const [selectedId, setSelectedId] = useState(students[0]?.id ?? '');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? '');
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const template: ReportCardTemplate = useMemo(
    () => ({ ...DEFAULT_REPORT_TEMPLATE, ...(settings.reportTemplate || {}) }),
    [settings.reportTemplate],
  );
  const [draftTemplate, setDraftTemplate] = useState<ReportCardTemplate>(template);
  const [approvalNote, setApprovalNote] = useState('');
  const [savingApproval, setSavingApproval] = useState(false);

  useEffect(() => {
    setDraftTemplate(template);
  }, [template]);

  useEffect(() => {
    if (settings.activeAcademicYear) setAcademicYear(settings.activeAcademicYear);
    if (settings.activeSemester) setSemester(settings.activeSemester);
  }, [settings.activeAcademicYear, settings.activeSemester]);

  useEffect(() => {
    if (students.length > 0 && !students.some((s) => s.id === selectedId)) {
      setSelectedId(students[0].id);
    }
  }, [students, selectedId]);

  useEffect(() => {
    if (classes.length > 0 && !classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const isParent = activeRole === 'orang_tua';
  const effectiveMode: 'individual' | 'kelas' = isParent ? 'individual' : mode;
  const isAdmin = activeRole === 'administrator' || assignedRoles.includes('administrator');
  const canHomeroomApprove =
    isAdmin ||
    assignedRoles.some((r) => r === 'guru_kelas' || r === 'kepala_sekolah');
  const canCoordinatorApprove =
    isAdmin ||
    assignedRoles.some((r) => r.startsWith('koordinator_') || r === 'kepala_sekolah');
  const canHeadmasterApprove =
    isAdmin || assignedRoles.includes('kepala_sekolah');

  useEffect(() => {
    if (isParent && mode !== 'individual') {
      setMode('individual');
    }
  }, [isParent, mode]);

  const effectiveReportCity = settings.reportCity?.trim() || template.city || 'Jakarta';
  const effectiveReportDateFormatted = formatIndonesianLongDate(
    settings.reportDate?.trim() || template.reportDate?.trim() || '',
  );
  const effectiveHeadmasterName =
    settings.principalName?.trim() || template.headmasterName || 'Kepala Sekolah';
  const effectiveHeadmasterNip =
    settings.principalNip?.trim() || template.headmasterNip || '-';

  const selectedStudent = students.find((s) => s.id === selectedId) ?? students[0];
  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? classes[0];

  const targetStudents = useMemo(() => {
    if (effectiveMode === 'kelas' && selectedClass) {
      return students.filter((s) => s.classId === selectedClass.id);
    }
    return selectedStudent ? [selectedStudent] : [];
  }, [effectiveMode, selectedClass, selectedStudent, students]);

  const buildStudentReportData = (student: Student) => {
    const stuGrades = grades.filter((g) => g.studentId === student.id);
    const stuDiniyah = diniyahRecords.filter((d) => d.studentId === student.id);
    const stuTahfiz = tahfizRecords.filter((t) => t.studentId === student.id);
    const stuUmmi = ummiRecords.filter((u) => u.studentId === student.id);
    const stuAtt = attendanceRecords.filter((a) => a.studentId === student.id);
    const stuDaily = dailyReports.filter((d) => d.studentId === student.id);

    const attCount = summarizeAttendance(stuAtt);
    const avgGrade = stuGrades.length
      ? Math.round((stuGrades.reduce((s, g) => s + g.finalScore, 0) / stuGrades.length) * 10) / 10
      : 0;
    const avgTahfiz = stuTahfiz.length
      ? Math.round(
          (stuTahfiz.reduce((s, t) => s + computeTahfizAverage(t), 0) / stuTahfiz.length) * 10,
        ) / 10
      : 0;
    const avgUmmi = stuUmmi.length
      ? Math.round((stuUmmi.reduce((s, u) => s + u.score, 0) / stuUmmi.length) * 10) / 10
      : 0;
    const avgDiniyah = stuDiniyah.length
      ? Math.round((stuDiniyah.reduce((s, d) => s + d.score, 0) / stuDiniyah.length) * 10) / 10
      : 0;

    return {
      stuGrades,
      stuDiniyah,
      stuTahfiz,
      stuUmmi,
      stuDaily,
      attCount,
      avgGrade,
      avgTahfiz,
      avgUmmi,
      avgDiniyah,
    };
  };

  const currentApproval = useMemo(() => {
    if (!selectedStudent) return null;
    return (
      reportApprovals.find(
        (r) =>
          r.studentId === selectedStudent.id &&
          r.academicYear === academicYear &&
          r.semester === semester &&
          r.periodType === periodType,
      ) ?? null
    );
  }, [reportApprovals, selectedStudent, academicYear, semester, periodType]);

  const handleAdvanceApproval = async (nextStatus: ReportApprovalStatus) => {
    if (!selectedStudent) return;
    const rep = buildStudentReportData(selectedStudent);
    const nowIso = new Date().toISOString();
    setSavingApproval(true);
    try {
      const record: ReportCardApprovalRecord = {
        id:
          currentApproval?.id ||
          `rap_${academicYear.replace('/', '')}_${semester}_${periodType}_${selectedStudent.id}`,
        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        nis: selectedStudent.nis,
        className: selectedStudent.className,
        academicYear,
        semester,
        periodType,
        status: nextStatus,
        homeroomNote:
          nextStatus === 'Diperiksa Wali Kelas'
            ? approvalNote.trim() || currentApproval?.homeroomNote || 'Telah diperiksa wali kelas.'
            : currentApproval?.homeroomNote || '',
        coordinatorNote:
          nextStatus === 'Diverifikasi Koordinator'
            ? approvalNote.trim() ||
              currentApproval?.coordinatorNote ||
              'Capaian tahfiz, Ummi & diniyah telah diverifikasi.'
            : currentApproval?.coordinatorNote || '',
        headmasterNote:
          nextStatus === 'Disetujui Kepala Sekolah' || nextStatus === 'Diarsipkan'
            ? approvalNote.trim() ||
              currentApproval?.headmasterNote ||
              'Disetujui oleh Kepala Sekolah.'
            : currentApproval?.headmasterNote || '',
        approvedByHomeroomAt:
          nextStatus === 'Diperiksa Wali Kelas' ? nowIso : currentApproval?.approvedByHomeroomAt,
        approvedByCoordinatorAt:
          nextStatus === 'Diverifikasi Koordinator'
            ? nowIso
            : currentApproval?.approvedByCoordinatorAt,
        approvedByHeadmasterAt:
          nextStatus === 'Disetujui Kepala Sekolah'
            ? nowIso
            : currentApproval?.approvedByHeadmasterAt,
        archivedAt: nextStatus === 'Diarsipkan' ? nowIso : currentApproval?.archivedAt,
        snapshotSummary: {
          avgGrade: rep.avgGrade,
          avgTahfiz: rep.avgTahfiz,
          avgUmmi: rep.avgUmmi,
          avgDiniyah: rep.avgDiniyah,
          attHadir: rep.attCount.Hadir,
          attLate: rep.attCount.Terlambat,
          attIzin: rep.attCount.Izin,
          attSakit: rep.attCount.Sakit,
          attAlpa: rep.attCount.Alpa,
        },
        ownerId: settings.ownerId,
        updatedAt: nowIso,
      };
      await onSaveApproval(record);
      setApprovalNote('');
      onNotify(`Status rapor ${selectedStudent.name} diperbarui menjadi "${nextStatus}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status rapor.', 'error');
    } finally {
      setSavingApproval(false);
    }
  };

  const handleGenerateNarrative = async () => {
    if (!selectedStudent) return;
    const report = buildStudentReportData(selectedStudent);
    setAiLoading(true);
    setAiNarrative(null);
    try {
      const dataSummary = [
        `Nama: ${selectedStudent.name} (${selectedStudent.className})`,
        `Periode: ${periodType} ${academicYear} ${semester}`,
        `Rata-rata Akademik: ${report.avgGrade}`,
        `Rata-rata Tahfiz: ${report.avgTahfiz}`,
        `Rata-rata Metode Ummi: ${report.avgUmmi}`,
        `Rata-rata Diniyah: ${report.avgDiniyah}`,
        `Kehadiran: Hadir ${report.attCount.Hadir}, Terlambat ${report.attCount.Terlambat}, Izin ${report.attCount.Izin}, Sakit ${report.attCount.Sakit}, Alpa ${report.attCount.Alpa}`,
      ].join('\n');

      const res = await fetch('/api/ai/summarize-academic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextTitle: `Narasi Rapor Terpadu ${selectedStudent.name}`,
          dataSummary,
          instruction:
            'Tuliskan catatan narasi perkembangan siswa yang hangat, jujur sesuai data, dan memotivasi untuk kolom Catatan Wali Kelas pada rapor (1 paragraf 3-4 kalimat).',
        }),
      });
      const json = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menyusun narasi rapor.');
      setAiNarrative(json.summary ?? '');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyusun narasi.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    const rows: Record<string, unknown>[] = [];
    targetStudents.forEach((stu) => {
      const rep = buildStudentReportData(stu);
      rep.stuGrades.forEach((g) => {
        rows.push({
          NIS: stu.nis,
          Nama: stu.name,
          Kelas: stu.className,
          Periode: `${periodType} ${academicYear} ${semester}`,
          Bagian: 'Akademik Umum',
          Materi: g.subject,
          Pengetahuan: Math.round((g.taskScore + g.dailyScore + g.examScore) / 3),
          Keterampilan: g.practiceScore,
          NilaiAkhir: g.finalScore,
          Predikat: g.predicate,
          Keterangan: g.description,
        });
      });
      rep.stuTahfiz.forEach((t) => {
        rows.push({
          NIS: stu.nis,
          Nama: stu.name,
          Kelas: stu.className,
          Periode: `${periodType} ${academicYear} ${semester}`,
          Bagian: 'Tahfiz',
          Materi: `${t.activityType} QS ${t.surah} (${t.ayatStart}-${t.ayatEnd})`,
          Pengetahuan: t.fluency,
          Keterampilan: t.accuracy,
          NilaiAkhir: computeTahfizAverage(t),
          Predikat: t.status,
          Keterangan: t.note,
        });
      });
      rep.stuUmmi.forEach((u) => {
        rows.push({
          NIS: stu.nis,
          Nama: stu.name,
          Kelas: stu.className,
          Periode: `${periodType} ${academicYear} ${semester}`,
          Bagian: 'Metode Ummi',
          Materi: `${u.volume} Hal ${u.page}`,
          Pengetahuan: u.fluency,
          Keterampilan: u.tajwid,
          NilaiAkhir: u.score,
          Predikat: u.status,
          Keterangan: u.note,
        });
      });
      rep.stuDiniyah.forEach((d) => {
        rows.push({
          NIS: stu.nis,
          Nama: stu.name,
          Kelas: stu.className,
          Periode: `${periodType} ${academicYear} ${semester}`,
          Bagian: 'Diniyah',
          Materi: d.subject,
          Pengetahuan: d.score,
          Keterampilan: d.score,
          NilaiAkhir: d.score,
          Predikat: d.score >= 90 ? 'A' : d.score >= 80 ? 'B' : 'C',
          Keterangan: d.competency,
        });
      });
    });
    const safeName =
      mode === 'kelas'
        ? `rapor-kelas-${selectedClass?.name.toLowerCase().replace(/\s+/g, '-') || 'semua'}`
        : `rapor-${selectedStudent?.nis || 'siswa'}-${selectedStudent?.name.toLowerCase().replace(/\s+/g, '-') || ''}`;
    if (format === 'xlsx') exportRowsToExcel(rows, safeName, 'Rapor Terpadu');
    else exportRowsToCSV(rows, safeName);
    onNotify('Data rapor berhasil diekspor.', 'success');
  };

  const renderReportSheet = (student: Student, idx: number) => {
    const report = buildStudentReportData(student);
    const ziyadah = report.stuTahfiz.filter((t) => t.activityType === 'Ziyadah');
    const murajaah = report.stuTahfiz.filter((t) => t.activityType !== 'Ziyadah');
    const latestDaily = report.stuDaily[0];
    const approvalForStu = reportApprovals.find(
      (r) =>
        r.studentId === student.id &&
        r.academicYear === academicYear &&
        r.semester === semester &&
        r.periodType === periodType,
    );

    return (
      <div
        key={student.id}
        className={`print-sheet rounded-xl border border-[#CFD8DC] bg-white p-6 sm:p-8 space-y-5 ${
          idx > 0 ? 'mt-6 print:break-before-page' : ''
        }`}
      >
        {/* Kop Surat sesuai Template */}
        <div className="flex flex-col items-center gap-3 border-b-2 border-[#37474F] pb-4 text-center sm:flex-row sm:text-left">
          <img
            src={effectiveLogo}
            alt={`Logo ${settings.schoolName}`}
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-xl object-cover border border-[#CFD8DC]"
          />
          <div className="flex-1">
            <h3 className="text-lg font-bold tracking-tight text-[#263238]">
              {template.subtitle && template.subtitle !== DEFAULT_REPORT_TEMPLATE.subtitle
                ? template.subtitle
                : settings.schoolName || DEFAULT_REPORT_TEMPLATE.subtitle}
            </h3>
            <p className="text-xs text-[#546E7A]">{settings.schoolAddress}</p>
            <p className="text-xs text-[#78909C] font-mono">
              Telp: {settings.schoolPhone} · {settings.schoolEmail}
            </p>
          </div>
          {approvalForStu && (
            <div className="no-print rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-1.5 text-center">
              <p className="text-[10px] uppercase tracking-wider text-[#78909C]">Status Rapor</p>
              <p className="text-xs font-semibold text-[#263238]">{approvalForStu.status}</p>
            </div>
          )}
        </div>

        <div className="text-center">
          <h4 className="text-base font-semibold uppercase tracking-wide text-[#263238]">
            {template.headerTitle}
          </h4>
          <p className="text-xs text-[#546E7A]">
            Laporan {periodType} · Tahun Ajaran {academicYear}
            {periodType === 'Semester' ? ` · Semester ${semester}` : ''}
          </p>
        </div>

        {/* Identitas */}
        <div className="grid gap-2 rounded-lg bg-[#F5F7FA] p-4 text-xs sm:grid-cols-2">
          <p>
            <span className="text-[#78909C]">Nama Siswa:</span>{' '}
            <strong className="text-[#263238]">{student.name}</strong>
          </p>
          <p>
            <span className="text-[#78909C]">Kelas:</span>{' '}
            <strong className="text-[#263238]">{student.className}</strong>
          </p>
          <p>
            <span className="text-[#78909C]">NIS / NISN:</span>{' '}
            <span className="font-mono text-[#263238]">
              {student.nis} / {student.nisn}
            </span>
          </p>
          <p>
            <span className="text-[#78909C]">Halaqah / Ummi:</span>{' '}
            <span className="text-[#263238]">
              {student.tahfizGroup || '-'} · {student.ummiGroup || '-'}
            </span>
          </p>
        </div>

        {/* A. Akademik Umum */}
        <section>
          <h5 className="text-sm font-semibold text-[#263238] mb-2">A. Akademik Umum</h5>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-[#CFD8DC]">
              <thead className="bg-[#ECEFF1] text-[#37474F]">
                <tr>
                  <th className="p-2 border-b border-[#CFD8DC]">Mata Pelajaran</th>
                  {template.showKnowledgeSkill && (
                    <>
                      <th className="p-2 border-b border-[#CFD8DC] text-right">Pengetahuan</th>
                      <th className="p-2 border-b border-[#CFD8DC] text-right">Keterampilan</th>
                    </>
                  )}
                  <th className="p-2 border-b border-[#CFD8DC] text-right">Nilai Akhir</th>
                  <th className="p-2 border-b border-[#CFD8DC] text-center">Predikat</th>
                  <th className="p-2 border-b border-[#CFD8DC]">Deskripsi Capaian Kompetensi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {report.stuGrades.map((g) => {
                  const knowledge = Math.round((g.taskScore + g.dailyScore + g.examScore) / 3);
                  return (
                    <tr key={g.id}>
                      <td className="p-2 font-medium text-[#263238]">{g.subject}</td>
                      {template.showKnowledgeSkill && (
                        <>
                          <td className="p-2 text-right font-mono tabular-nums">{knowledge}</td>
                          <td className="p-2 text-right font-mono tabular-nums">
                            {g.practiceScore}
                          </td>
                        </>
                      )}
                      <td className="p-2 text-right font-mono font-semibold tabular-nums">
                        {g.finalScore}
                      </td>
                      <td className="p-2 text-center font-semibold">{g.predicate}</td>
                      <td className="p-2 text-[#546E7A]">{g.description}</td>
                    </tr>
                  );
                })}
                {report.stuGrades.length === 0 && (
                  <tr>
                    <td
                      colSpan={template.showKnowledgeSkill ? 6 : 4}
                      className="p-3 text-center text-[#78909C]"
                    >
                      Belum ada nilai akademik umum tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* B. Tahfiz & C. Metode Ummi */}
        {(template.showTahfiz || template.showUmmi) && (
          <div className="grid gap-4 md:grid-cols-2">
            {template.showTahfiz && (
              <section>
                <h5 className="text-sm font-semibold text-[#263238] mb-2">
                  B. Tahfiz Al-Qur’an (Ziyadah &amp; Murajaah)
                </h5>
                {report.stuTahfiz.length === 0 ? (
                  <p className="text-xs text-[#78909C]">Belum ada capaian Tahfiz tercatat.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="rounded-lg bg-[#F5F7FA] p-2 text-[#37474F]">
                      Ziyadah: <strong>{ziyadah.length} setoran</strong> · Murajaah/Lainnya:{' '}
                      <strong>{murajaah.length} setoran</strong> · Rata-rata:{' '}
                      <strong className="font-mono">{report.avgTahfiz}</strong>
                    </div>
                    <div className="divide-y divide-[#ECEFF1] rounded-lg border border-[#CFD8DC]">
                      {report.stuTahfiz.map((t) => (
                        <div key={t.id} className="p-2.5 space-y-0.5">
                          <div className="flex justify-between font-medium text-[#263238]">
                            <span>
                              {t.activityType}: QS {t.surah} ({t.ayatStart}-{t.ayatEnd})
                            </span>
                            <span className="font-mono">{computeTahfizAverage(t)}</span>
                          </div>
                          <p className="text-[#546E7A]">
                            Kelancaran: {t.fluency} · Ketepatan: {t.accuracy} · Status: {t.status}
                          </p>
                          <p className="text-[#78909C]">Catatan Guru: {t.note || '-'}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {template.showUmmi && (
              <section>
                <h5 className="text-sm font-semibold text-[#263238] mb-2">C. Metode Ummi</h5>
                {report.stuUmmi.length === 0 ? (
                  <p className="text-xs text-[#78909C]">Belum ada evaluasi Metode Ummi.</p>
                ) : (
                  <div className="divide-y divide-[#ECEFF1] rounded-lg border border-[#CFD8DC] text-xs">
                    {report.stuUmmi.map((u) => (
                      <div key={u.id} className="p-2.5 space-y-0.5">
                        <div className="flex justify-between font-medium text-[#263238]">
                          <span>
                            {u.volume} — Hal {u.page}
                          </span>
                          <span className="font-mono">{u.score}</span>
                        </div>
                        <p className="text-[#546E7A]">
                          Kelancaran: {u.fluency} · Ketepatan Tajwid: {u.tajwid} · {u.status}
                        </p>
                        <p className="text-[#78909C]">Catatan: {u.note || '-'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* D. Diniyah */}
        {template.showDiniyah && (
          <section>
            <h5 className="text-sm font-semibold text-[#263238] mb-2">D. Pendidikan Diniyah</h5>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#CFD8DC]">
                <thead className="bg-[#ECEFF1] text-[#37474F]">
                  <tr>
                    <th className="p-2 border-b border-[#CFD8DC]">Mata Pelajaran Diniyah</th>
                    <th className="p-2 border-b border-[#CFD8DC] text-right">Nilai</th>
                    <th className="p-2 border-b border-[#CFD8DC]">Perkembangan Kompetensi</th>
                    <th className="p-2 border-b border-[#CFD8DC]">Catatan Guru</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1]">
                  {report.stuDiniyah.map((d) => (
                    <tr key={d.id}>
                      <td className="p-2 font-medium text-[#263238]">{d.subject}</td>
                      <td className="p-2 text-right font-mono tabular-nums">{d.score}</td>
                      <td className="p-2 text-[#546E7A]">{d.competency}</td>
                      <td className="p-2 text-[#78909C]">{d.note || '-'}</td>
                    </tr>
                  ))}
                  {report.stuDiniyah.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-3 text-center text-[#78909C]">
                        Belum ada nilai diniyah tercatat.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* E. Karakter & Perkembangan */}
        {template.showCharacter && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h5 className="text-sm font-semibold text-[#263238]">
                E. Karakter dan Perkembangan Siswa
              </h5>
              {mode === 'individual' && (
                <button
                  type="button"
                  onClick={handleGenerateNarrative}
                  disabled={aiLoading}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#64B5F6]" />
                  {aiLoading ? 'Menyusun...' : 'Susun Narasi Rapor'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
              {(
                [
                  ['Kedisiplinan', latestDaily?.discipline || 'Baik'],
                  ['Tanggung Jawab', latestDaily?.behavior || 'Baik'],
                  ['Kemandirian', latestDaily?.independence || 'Baik'],
                  ['Akhlak', latestDaily?.behavior || 'Sangat Baik'],
                  ['Kerja Sama', latestDaily?.cooperation || 'Baik'],
                ] as const
              ).map(([aspect, val]) => (
                <div key={aspect} className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-2">
                  <p className="text-[11px] text-[#78909C]">{aspect}</p>
                  <p className="font-semibold text-[#263238] mt-0.5">{val}</p>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 text-xs text-[#37474F]">
              <p className="font-semibold text-[#263238] mb-1">Catatan Wali Kelas:</p>
              <p className="leading-relaxed whitespace-pre-wrap">
                {(mode === 'individual' && aiNarrative) ||
                  approvalForStu?.homeroomNote ||
                  latestDaily?.note ||
                  template.footerNote}
              </p>
            </div>
          </section>
        )}

        {/* F. Kehadiran */}
        {template.showAttendance && (
          <section>
            <h5 className="text-sm font-semibold text-[#263238] mb-2">F. Rekapitulasi Kehadiran</h5>
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              {(
                [
                  ['Hadir', report.attCount.Hadir],
                  ['Sakit', report.attCount.Sakit],
                  ['Izin', report.attCount.Izin],
                  ['Tanpa Ket.', report.attCount.Alpa],
                  ['Terlambat', report.attCount.Terlambat],
                ] as const
              ).map(([lbl, val]) => (
                <div key={lbl} className="rounded-lg border border-[#CFD8DC] p-2">
                  <p className="text-[#78909C]">{lbl}</p>
                  <p className="text-lg font-semibold font-mono text-[#263238]">{val}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tanda Tangan */}
        <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs text-[#37474F]">
          <div>
            <p className="invisible">&nbsp;</p>
            <p>Orang Tua / Wali</p>
            <div className="h-14" />
            <p className="border-t border-[#90A4AE] pt-1 font-medium">
              {student.fatherName || student.guardianName || '_________________'}
            </p>
          </div>
          <div>
            <p className="invisible">&nbsp;</p>
            <p>Wali Kelas</p>
            <div className="h-14" />
            <p className="border-t border-[#90A4AE] pt-1 font-medium">
              {resolveHomeroomTeacherForClass(student.className, classes, teacherAssignments)}
            </p>
          </div>
          <div>
            <p>
              {effectiveReportCity}
              {effectiveReportDateFormatted ? `, ${effectiveReportDateFormatted}` : ''}
            </p>
            <p>Mengetahui Kepala Sekolah</p>
            <div className="h-14" />
            <p className="border-t border-[#90A4AE] pt-1 font-medium">
              {effectiveHeadmasterName}
            </p>
            <p className="text-[10px] font-mono text-[#78909C]">NIP: {effectiveHeadmasterNip}</p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between no-print">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Sistem Rapor Terpadu
          </h2>
          <p className="text-sm text-[#546E7A]">
            Menggabungkan Akademik Umum, Tahfiz, Metode Ummi, Diniyah, Karakter, dan Kehadiran
            dengan alur persetujuan dan arsip tahunan.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-[#CFD8DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('rapor')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'rapor' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Rapor Terpadu
          </button>
          <button
            type="button"
            onClick={() => setTab('arsip')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'arsip' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Arsip Rapor ({reportApprovals.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setDraftTemplate(template);
                setTab('template');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === 'template'
                  ? 'bg-[#546E7A] text-white'
                  : 'text-[#546E7A] hover:bg-[#ECEFF1]'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Template Rapor
            </button>
          )}
        </div>
      </div>

      {tab === 'rapor' && (
        <div className="space-y-4">
          {/* Control bar */}
          <div className="no-print rounded-xl border border-[#CFD8DC] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {!isParent && (
                <select
                  aria-label="Mode Rapor"
                  value={effectiveMode}
                  onChange={(e) => setMode(e.target.value as 'individual' | 'kelas')}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
                >
                  <option value="individual">Rapor Individual</option>
                  <option value="kelas">Rapor Satu Kelas</option>
                </select>
              )}

              <select
                aria-label="Jenis Periode"
                value={periodType}
                onChange={(e) => setPeriodType(e.target.value as 'Semester' | 'Tahunan')}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
              >
                <option value="Semester">Per Semester</option>
                <option value="Tahunan">Tahunan</option>
              </select>

              <input
                type="text"
                aria-label="Tahun Ajaran"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-28 rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs font-mono text-[#263238]"
              />

              {periodType === 'Semester' && (
                <select
                  aria-label="Semester"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              )}

              {effectiveMode === 'individual' ? (
                <select
                  aria-label="Pilih Siswa"
                  value={selectedStudent?.id ?? ''}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    setAiNarrative(null);
                  }}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.className}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Pilih Kelas"
                  value={selectedClass?.id ?? ''}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={targetStudents.length === 0}
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </button>
              <button
                type="button"
                disabled={targetStudents.length === 0}
                onClick={() => handleExport('csv')}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                CSV
              </button>
              <button
                type="button"
                disabled={targetStudents.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak PDF ({targetStudents.length})
              </button>
            </div>
          </div>

          {/* Alur Persetujuan Rapor (Mode Individual) */}
          {effectiveMode === 'individual' && selectedStudent && (
            <div className="no-print rounded-xl border border-[#CFD8DC] bg-white p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[#263238]">
                    Pemeriksaan &amp; Persetujuan Rapor ({selectedStudent.name})
                  </h3>
                  <p className="text-[11px] text-[#78909C]">
                    Alur: Draft → Diperiksa Wali Kelas → Diverifikasi Koordinator → Disetujui
                    Kepala Sekolah → Diarsipkan
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#37474F]">
                  Tahap saat ini: {currentApproval?.status || 'Draft'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {APPROVAL_STAGES.map((stage) => {
                  const active = (currentApproval?.status || 'Draft') === stage;
                  const passed =
                    APPROVAL_STAGES.indexOf(currentApproval?.status || 'Draft') >
                    APPROVAL_STAGES.indexOf(stage);
                  return (
                    <span
                      key={stage}
                      className={`px-2.5 py-1 rounded-md border ${
                        active
                          ? 'border-[#546E7A] bg-[#546E7A] text-white font-semibold'
                          : passed
                            ? 'border-[#66BB6A] bg-[#E8F5E9] text-[#2E7D32]'
                            : 'border-[#CFD8DC] bg-[#F5F7FA] text-[#78909C]'
                      }`}
                    >
                      {stage}
                    </span>
                  );
                })}
              </div>

              {!isParent && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Catatan pemeriksa / koordinator / kepala sekolah..."
                    className="flex-1 rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs text-[#263238]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {canHomeroomApprove && (
                      <button
                        type="button"
                        disabled={savingApproval}
                        onClick={() => handleAdvanceApproval('Diperiksa Wali Kelas')}
                        className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                      >
                        Periksa Wali
                      </button>
                    )}
                    {canCoordinatorApprove && (
                      <button
                        type="button"
                        disabled={savingApproval}
                        onClick={() => handleAdvanceApproval('Diverifikasi Koordinator')}
                        className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                      >
                        Verifikasi Koord.
                      </button>
                    )}
                    {canHeadmasterApprove && (
                      <>
                        <button
                          type="button"
                          disabled={savingApproval}
                          onClick={() => handleAdvanceApproval('Disetujui Kepala Sekolah')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#546E7A] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#37474F]"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Setujui Kepsek
                        </button>
                        <button
                          type="button"
                          disabled={savingApproval}
                          onClick={() => handleAdvanceApproval('Diarsipkan')}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#546E7A] bg-[#ECEFF1] px-2.5 py-1.5 text-[11px] font-medium text-[#263238] hover:bg-[#CFD8DC]"
                        >
                          <Archive className="h-3 w-3" />
                          Arsipkan Rapor
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {targetStudents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center text-sm text-[#78909C]">
              Belum ada siswa untuk ditampilkan pada mode ini.
            </div>
          ) : (
            <div>{targetStudents.map((stu, idx) => renderReportSheet(stu, idx))}</div>
          )}
        </div>
      )}

      {tab === 'arsip' && (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#263238]">
              Arsip Rapor Setiap Tahun Ajaran
            </h3>
            <p className="text-xs text-[#546E7A]">
              Daftar seluruh rapor yang sedang diperiksa, disetujui, atau telah diarsipkan lintas
              tahun ajaran.
            </p>
          </div>
          {reportApprovals.length === 0 ? (
            <p className="text-xs text-[#78909C]">Belum ada rapor dalam arsip.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#ECEFF1] text-[#37474F]">
                  <tr>
                    <th className="p-2.5">Periode</th>
                    <th className="p-2.5">NIS</th>
                    <th className="p-2.5">Nama Siswa</th>
                    <th className="p-2.5">Kelas</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Ringkasan Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1]">
                  {reportApprovals.map((rap) => (
                    <tr key={rap.id}>
                      <td className="p-2.5 font-mono whitespace-nowrap">
                        {rap.academicYear} ({rap.periodType} {rap.semester})
                      </td>
                      <td className="p-2.5 font-mono text-[#78909C]">{rap.nis}</td>
                      <td className="p-2.5 font-medium text-[#263238]">{rap.studentName}</td>
                      <td className="p-2.5 text-[#546E7A]">{rap.className}</td>
                      <td className="p-2.5 font-semibold text-[#37474F]">{rap.status}</td>
                      <td className="p-2.5 text-right font-mono text-[#546E7A]">
                        {rap.snapshotSummary
                          ? `Akd ${rap.snapshotSummary.avgGrade} · Thf ${rap.snapshotSummary.avgTahfiz} · Ummi ${rap.snapshotSummary.avgUmmi}`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'template' && isAdmin && (
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[#263238]">
              Pengaturan Template Rapor Terpadu
            </h3>
            <p className="text-xs text-[#546E7A]">
              Atur judul kop rapor, data penanda tangan, dan bagian mana saja yang tampil saat
              dicetak.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Judul Utama Rapor
              </label>
              <input
                type="text"
                value={draftTemplate.headerTitle}
                onChange={(e) =>
                  setDraftTemplate((prev) => ({ ...prev, headerTitle: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Subjudul / Nama Sekolah di Kop
              </label>
              <input
                type="text"
                value={draftTemplate.subtitle}
                onChange={(e) =>
                  setDraftTemplate((prev) => ({ ...prev, subtitle: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Kota Penandatanganan
              </label>
              <input
                type="text"
                value={draftTemplate.city}
                onChange={(e) => setDraftTemplate((prev) => ({ ...prev, city: e.target.value }))}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Tanggal Rapor
              </label>
              <input
                type="date"
                value={draftTemplate.reportDate || settings.reportDate || ''}
                onChange={(e) =>
                  setDraftTemplate((prev) => ({ ...prev, reportDate: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                value={draftTemplate.headmasterName}
                onChange={(e) =>
                  setDraftTemplate((prev) => ({ ...prev, headmasterName: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                value={draftTemplate.headmasterNip}
                onChange={(e) =>
                  setDraftTemplate((prev) => ({ ...prev, headmasterNip: e.target.value }))
                }
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#546E7A] mb-2">
              Bagian yang Ditampilkan pada Rapor:
            </p>
            <div className="grid gap-2 sm:grid-cols-3 text-xs">
              {(
                [
                  ['showKnowledgeSkill', 'Kolom Pengetahuan & Keterampilan'],
                  ['showTahfiz', 'Bagian B: Tahfiz Al-Qur’an'],
                  ['showUmmi', 'Bagian C: Metode Ummi'],
                  ['showDiniyah', 'Bagian D: Pendidikan Diniyah'],
                  ['showCharacter', 'Bagian E: Karakter & Perkembangan'],
                  ['showAttendance', 'Bagian F: Rekap Kehadiran'],
                ] as const
              ).map(([key, lbl]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg border border-[#CFD8DC] p-2.5 cursor-pointer hover:bg-[#F5F7FA]"
                >
                  <input
                    type="checkbox"
                    checked={draftTemplate[key]}
                    onChange={(e) =>
                      setDraftTemplate((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#546E7A]"
                  />
                  <span className="text-[#263238]">{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Catatan Kaki Default Wali Kelas
            </label>
            <textarea
              rows={2}
              value={draftTemplate.footerNote}
              onChange={(e) =>
                setDraftTemplate((prev) => ({ ...prev, footerNote: e.target.value }))
              }
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={async () => {
                await onSaveTemplate(draftTemplate);
                onNotify('Template rapor terpadu berhasil disimpan.', 'success');
              }}
              className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              Simpan Template Rapor
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
