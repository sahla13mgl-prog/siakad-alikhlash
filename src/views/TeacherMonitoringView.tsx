import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  MessageSquarePlus,
} from 'lucide-react';
import type {
  AssignmentRecord,
  DailyReport,
  DiniyahRecord,
  GradeRecord,
  LearningDocument,
  LearningJournal,
  MonthlyReport,
  TahfizRecord,
  Teacher,
  TeacherEvaluationRecord,
  UmmiRecord,
} from '../types';
import { computeTeacherMetrics } from '../utils/advancedSchool';

interface TeacherMonitoringViewProps {
  teachers: Teacher[];
  journals: LearningJournal[];
  grades: GradeRecord[];
  dailyReports: DailyReport[];
  tahfizRecords: TahfizRecord[];
  ummiRecords: UmmiRecord[];
  diniyahRecords: DiniyahRecord[];
  monthlyReports: MonthlyReport[];
  documents: LearningDocument[];
  assignments: AssignmentRecord[];
  evaluations: TeacherEvaluationRecord[];
  evaluatorName: string;
  ownerId: string;
  onSendReminder: (teacherName: string, pendingItems: string[]) => Promise<void>;
  onSaveEvaluation: (record: TeacherEvaluationRecord) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const MONTHS = ['ALL', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export const TeacherMonitoringView: React.FC<TeacherMonitoringViewProps> = ({
  teachers,
  journals,
  grades,
  dailyReports,
  tahfizRecords,
  ummiRecords,
  diniyahRecords,
  monthlyReports,
  documents,
  assignments,
  evaluations,
  evaluatorName,
  ownerId,
  onSendReminder,
  onSaveEvaluation,
  onNotify,
}) => {
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [fieldFilter, setFieldFilter] = useState('ALL');
  const [evalTeacherId, setEvalTeacherId] = useState(teachers[0]?.id ?? '');
  const [evalNote, setEvalNote] = useState('');
  const [evalFollowUp, setEvalFollowUp] = useState('');
  const [evalStatus, setEvalStatus] = useState<TeacherEvaluationRecord['status']>('Baik');
  const [savingEval, setSavingEval] = useState(false);

  const allMetrics = useMemo(
    () =>
      computeTeacherMetrics({
        teachers,
        journals,
        grades,
        dailyReports,
        tahfizRecords,
        ummiRecords,
        diniyahRecords,
        monthlyReports,
        documents,
        assignments,
        monthFilter,
      }),
    [
      teachers,
      journals,
      grades,
      dailyReports,
      tahfizRecords,
      ummiRecords,
      diniyahRecords,
      monthlyReports,
      documents,
      assignments,
      monthFilter,
    ],
  );

  const metrics = useMemo(() => {
    if (fieldFilter === 'ALL') return allMetrics;
    return allMetrics.filter((m) =>
      m.field.toLowerCase().includes(fieldFilter.toLowerCase()),
    );
  }, [allMetrics, fieldFilter]);

  const indicatorTotals = useMemo(() => {
    const count = metrics.length || 1;
    return {
      jurnal: metrics.reduce((s, m) => s + m.journalCount, 0),
      nilai: metrics.reduce((s, m) => s + m.gradeCount, 0),
      perkembangan: metrics.reduce((s, m) => s + m.studentProgressCount, 0),
      laporan: metrics.reduce((s, m) => s + m.monthlyReportCount, 0),
      modul: metrics.reduce((s, m) => s + m.documentCount, 0),
      penugasan: metrics.reduce((s, m) => s + m.assignmentCount, 0),
      evaluasi: metrics.reduce((s, m) => s + m.evalCount, 0),
      ketepatan: Math.round(metrics.reduce((s, m) => s + m.onTimeReportScore, 0) / count),
    };
  }, [metrics]);

  const chartData = metrics.map((m) => ({
    name: m.teacherName.replace(/Ustadzah|Ustadz/gi, '').split(',')[0].trim(),
    Progres: m.completionScore,
    Ketepatan: m.onTimeReportScore,
  }));

  const pendingTeachers = metrics.filter((m) => m.pendingItems.length > 0);

  const fieldSummary = useMemo(() => {
    const groups = new Map<string, { label: string; count: number; totalCompletion: number }>();
    allMetrics.forEach((m) => {
      const fLower = m.field.toLowerCase();
      const key = fLower.includes('tahfiz')
        ? 'Tahfiz Al-Qur’an'
        : fLower.includes('ummi')
          ? 'Metode Ummi'
          : fLower.includes('diniyah')
            ? 'Pendidikan Diniyah'
            : 'Akademik Umum';
      const cur = groups.get(key) || { label: key, count: 0, totalCompletion: 0 };
      cur.count += 1;
      cur.totalCompletion += m.completionScore;
      groups.set(key, cur);
    });
    return Array.from(groups.values()).map((g) => ({
      ...g,
      avg: Math.round(g.totalCompletion / (g.count || 1)),
    }));
  }, [allMetrics]);

  const handleBulkReminders = async () => {
    if (pendingTeachers.length === 0) {
      onNotify('Seluruh administrasi guru sudah lengkap.', 'info');
      return;
    }
    for (const m of pendingTeachers) {
      await onSendReminder(m.teacherName, m.pendingItems);
    }
    onNotify(
      `Pengingat otomatis terkirim ke ${pendingTeachers.length} guru yang memiliki administrasi tertunda.`,
      'success',
    );
  };

  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTeacher = teachers.find((t) => t.id === evalTeacherId);
    const targetMetric = allMetrics.find((m) => m.teacherId === evalTeacherId);
    if (!targetTeacher || !evalNote.trim()) {
      onNotify('Pilih guru dan isi catatan pembinaan kepala sekolah.', 'error');
      return;
    }
    setSavingEval(true);
    try {
      const record: TeacherEvaluationRecord = {
        id: `evl_${Date.now().toString(36)}`,
        teacherId: targetTeacher.id,
        teacherName: targetTeacher.name,
        field: targetTeacher.teachingFields || targetTeacher.position,
        month: monthFilter === 'ALL' ? 'Desember' : monthFilter,
        year: '2026',
        scoreCompletion: targetMetric?.completionScore ?? 0,
        headmasterNote: evalNote.trim(),
        followUp: evalFollowUp.trim() || 'Diskusi pendampingan berkala pada rapat guru.',
        status: evalStatus,
        evaluatorName,
        createdAt: new Date().toISOString(),
        ownerId,
      };
      await onSaveEvaluation(record);
      setEvalNote('');
      setEvalFollowUp('');
      onNotify(`Catatan evaluasi untuk ${targetTeacher.name} berhasil disimpan.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan evaluasi.', 'error');
    } finally {
      setSavingEval(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Monitoring Kinerja &amp; Administrasi Guru
          </h2>
          <p className="text-sm text-[#546E7A]">
            Sarana evaluasi dan pendampingan mutu pembelajaran — bukan sekadar pemeringkatan guru.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Bulan"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
          >
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m === 'ALL' ? 'Semua Bulan' : `Bulan ${m}`}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter Bidang"
            value={fieldFilter}
            onChange={(e) => setFieldFilter(e.target.value)}
            className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
          >
            <option value="ALL">Semua Bidang</option>
            <option value="Tahfiz">Tahfiz</option>
            <option value="Ummi">Metode Ummi</option>
            <option value="Diniyah">Diniyah</option>
            <option value="Matematika">Akademik Umum</option>
          </select>
          <button
            type="button"
            onClick={handleBulkReminders}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
          >
            <BellRing className="h-3.5 w-3.5" />
            Kirim Pengingat Otomatis
          </button>
        </div>
      </div>

      {/* 8 Indikator Monitoring */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {[
          ['Jurnal Belajar', indicatorTotals.jurnal],
          ['Pengisian Nilai', indicatorTotals.nilai],
          ['Perkembangan Siswa', indicatorTotals.perkembangan],
          ['Laporan Bulanan', indicatorTotals.laporan],
          ['Modul Ajar', indicatorTotals.modul],
          ['Penugasan', indicatorTotals.penugasan],
          ['Evaluasi Siswa', indicatorTotals.evaluasi],
          ['Ketepatan Waktu', `${indicatorTotals.ketepatan}%`],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl border border-[#CFD8DC] bg-white p-3">
            <p className="text-[10px] font-medium text-[#78909C] leading-tight">{label}</p>
            <p className="mt-1 text-xl font-semibold font-mono text-[#263238]">{val}</p>
          </div>
        ))}
      </div>

      {/* Grafik Progres & Ringkasan per Bidang */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#263238]">
              Grafik Progres Kelengkapan Administrasi per Guru
            </h3>
            <span className="text-[11px] text-[#78909C]">Skala 0–100%</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEFF1" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#546E7A' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#546E7A' }} />
                <Tooltip />
                <Bar dataKey="Progres" name="Kelengkapan (%)" fill="#546E7A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Ketepatan" name="Ketepatan Laporan (%)" fill="#90A4AE" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#263238]">Statistik per Bidang</h3>
          <div className="space-y-3">
            {fieldSummary.map((fs) => (
              <div key={fs.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#263238]">{fs.label}</span>
                  <span className="font-mono text-[#546E7A]">
                    {fs.avg}% ({fs.count} guru)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#ECEFF1] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#546E7A]"
                    style={{ width: `${fs.avg}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-[#F5F7FA] p-3 text-[11px] leading-relaxed text-[#546E7A]">
            Data ini digunakan kepala sekolah dan koordinator untuk mendukung kebutuhan supervisi,
            pelatihan, dan kelancaran administrasi kelas.
          </div>
        </div>
      </div>

      {/* Daftar Administrasi Belum Selesai */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-[#546E7A]" />
          <h3 className="text-sm font-semibold text-[#263238]">
            Statistik Guru &amp; Administrasi yang Belum Diselesaikan
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#ECEFF1] text-[#37474F]">
              <tr>
                <th className="p-2.5">Guru &amp; Bidang</th>
                <th className="p-2.5 text-center">Jurnal</th>
                <th className="p-2.5 text-center">Nilai/Eval</th>
                <th className="p-2.5 text-center">Lap. Bln</th>
                <th className="p-2.5 text-center">Modul</th>
                <th className="p-2.5">Belum Diselesaikan</th>
                <th className="p-2.5 text-right">Pengingat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF1]">
              {metrics.map((m) => (
                <tr key={m.teacherId}>
                  <td className="p-2.5">
                    <p className="font-medium text-[#263238]">{m.teacherName}</p>
                    <p className="text-[11px] text-[#78909C]">{m.field}</p>
                  </td>
                  <td className="p-2.5 text-center font-mono">{m.journalCount}</td>
                  <td className="p-2.5 text-center font-mono">{m.evalCount}</td>
                  <td className="p-2.5 text-center font-mono">{m.monthlyReportCount}</td>
                  <td className="p-2.5 text-center font-mono">{m.documentCount}</td>
                  <td className="p-2.5">
                    {m.pendingItems.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#2E7D32] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Lengkap
                      </span>
                    ) : (
                      <ul className="space-y-0.5 text-[#795548]">
                        {m.pendingItems.map((item) => (
                          <li key={item} className="flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 text-[#FFA726] shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className="p-2.5 text-right">
                    {m.pendingItems.length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onSendReminder(m.teacherName, m.pendingItems);
                          onNotify(`Pengingat dikirim kepada ${m.teacherName}.`, 'success');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                      >
                        <BellRing className="h-3 w-3" />
                        Ingatkan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Catatan Kepala Sekolah, Tindak Lanjut & Riwayat Evaluasi */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleSaveEvaluation}
          className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3"
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
            <MessageSquarePlus className="h-4 w-4 text-[#546E7A]" />
            Tambah Catatan Evaluasi &amp; Tindak Lanjut
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">Pilih Guru</label>
              <select
                value={evalTeacherId}
                onChange={(e) => setEvalTeacherId(e.target.value)}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs"
              >
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Status Pembinaan
              </label>
              <select
                value={evalStatus}
                onChange={(e) => setEvalStatus(e.target.value as TeacherEvaluationRecord['status'])}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs"
              >
                <option value="Baik">Baik</option>
                <option value="Dalam Pemantauan">Dalam Pemantauan</option>
                <option value="Perlu Tindak Lanjut">Perlu Tindak Lanjut</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Catatan Kepala Sekolah / Koordinator
            </label>
            <textarea
              rows={2}
              value={evalNote}
              onChange={(e) => setEvalNote(e.target.value)}
              placeholder="Tuliskan apresiasi dan poin pendampingan pembelajaran secara konstruktif..."
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Rencana Tindak Lanjut
            </label>
            <input
              type="text"
              value={evalFollowUp}
              onChange={(e) => setEvalFollowUp(e.target.value)}
              placeholder="Contoh: Pendampingan penyusunan modul ajar pekan depan"
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingEval}
              className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              {savingEval ? 'Menyimpan...' : 'Simpan Evaluasi'}
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#263238]">Riwayat Evaluasi &amp; Pembinaan</h3>
          {evaluations.length === 0 ? (
            <p className="text-xs text-[#78909C]">Belum ada riwayat evaluasi tersimpan.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
              {evaluations.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#263238]">{ev.teacherName}</span>
                    <span className="text-[11px] font-medium text-[#546E7A]">
                      {ev.month} {ev.year} · {ev.status}
                    </span>
                  </div>
                  <p className="text-[#37474F]">{ev.headmasterNote}</p>
                  <p className="text-[#78909C]">Tindak lanjut: {ev.followUp}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
