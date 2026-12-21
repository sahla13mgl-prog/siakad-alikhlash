import React, { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Plus,
  Printer,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ModuleKey, MonthlyReport, MonthlyReportStatus, UserRole } from '../types';
import {
  canReviewMonthlyReports,
  canTransitionReportStatus,
  getAllowedReportFieldsForRoles,
  matchesTeacherName,
} from '../utils/academic';
import { exportRowsToCSV, exportRowsToExcel } from '../utils/export';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface MonthlyReportsViewProps {
  reports: MonthlyReport[];
  activeRole: UserRole;
  assignedRoles?: UserRole[];
  actorName: string;
  onSave: (report: MonthlyReport) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigate?: (module: ModuleKey) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const FIELD_TO_MODULE: Record<string, ModuleKey> = {
  Tahfiz: 'tahfiz',
  'Metode Ummi': 'ummi',
  Diniyah: 'diniyah',
  'Wali Kelas': 'academics',
  'Umum / Wali Kelas': 'academics',
  'Mata Pelajaran': 'academics',
  Kesiswaan: 'student_affairs',
};

const STATUS_STYLE: Record<MonthlyReportStatus, string> = {
  Draft: 'bg-[#ECEFF1] text-[#37474F]',
  Dikirim: 'bg-[#64B5F6]/15 text-[#1565C0]',
  'Dalam Pemeriksaan': 'bg-[#FFB74D]/20 text-[#E65100]',
  'Perlu Revisi': 'bg-[#EF5350]/15 text-[#B71C1C]',
  Disetujui: 'bg-[#66BB6A]/20 text-[#1B5E20]',
  Diarsipkan: 'bg-[#CFD8DC]/60 text-[#455A64]',
};

const emptyReport = (teacherName: string, defaultField: string): MonthlyReport => ({
  id: '',
  teacherName,
  field: defaultField,
  targetGroup: '',
  month: MONTHS[new Date().getMonth()],
  year: String(new Date().getFullYear()),
  activities: '',
  achievements: '',
  studentProgress: '',
  needsAttention: '',
  obstacles: '',
  solutions: '',
  followUp: '',
  status: 'Draft',
  reviewerNote: '',
  ownerId: '',
});

export const MonthlyReportsView: React.FC<MonthlyReportsViewProps> = ({
  reports,
  activeRole,
  assignedRoles,
  actorName,
  onSave,
  onDelete,
  onNavigate,
  onNotify,
}) => {
  const canReview = canReviewMonthlyReports(activeRole, assignedRoles);
  const allowedFields = getAllowedReportFieldsForRoles(activeRole, assignedRoles);

  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<MonthlyReport>(emptyReport(actorName, allowedFields[0] || 'Wali Kelas'));
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MonthlyReport | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    report: MonthlyReport;
    nextStatus: MonthlyReportStatus;
  } | null>(null);
  const [reviewerNote, setReviewerNote] = useState('');

  // Teachers ONLY see their own monthly reports; Koordinator, Admin, and Kepala Sekolah see all
  const visibleReports = canReview
    ? reports
    : reports.filter((r) => matchesTeacherName(r.teacherName, actorName));
  const filtered = visibleReports.filter((r) =>
    filterStatus === 'ALL' ? true : r.status === filterStatus,
  );

  const openNew = () => {
    setForm(emptyReport(actorName, allowedFields[0] || 'Wali Kelas'));
    setShowForm(true);
  };

  const openEdit = (rep: MonthlyReport) => {
    setForm({ ...rep });
    setShowForm(true);
  };

  const handleGenerateAISummary = async () => {
    setAiLoading(true);
    try {
      const dataSummary = [
        `Bidang: ${form.field}`,
        `Kelompok / Kelas: ${form.targetGroup || '-'}`,
        `Periode: ${form.month} ${form.year}`,
        `Kegiatan: ${form.activities || '-'}`,
        `Capaian: ${form.achievements || '-'}`,
        `Perkembangan siswa: ${form.studentProgress || '-'}`,
        `Siswa perlu perhatian: ${form.needsAttention || '-'}`,
        `Kendala: ${form.obstacles || '-'}`,
      ].join('\n');

      const res = await fetch('/api/ai/summarize-academic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextTitle: `Draf Laporan Bulanan ${form.field} (${form.month} ${form.year})`,
          dataSummary,
          instruction:
            'Susun rekomendasi singkat untuk kolom Solusi dan Tindak Lanjut bulan berikutnya dalam 2-3 kalimat padat bahasa Indonesia.',
        }),
      });
      const json = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menghubungi layanan ringkasan.');
      setForm((prev) => ({
        ...prev,
        followUp: prev.followUp
          ? `${prev.followUp}\n\n${json.summary ?? ''}`
          : json.summary ?? '',
      }));
      onNotify('Draf tindak lanjut berhasil disusun dari data laporan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyusun draf.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.targetGroup.trim() || !form.activities.trim()) {
      onNotify('Kelompok/kelas dan ringkasan kegiatan wajib diisi.', 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...form,
        id: form.id || `rep_${Date.now().toString(36)}`,
      });
      setShowForm(false);
      onNotify('Laporan bulanan berhasil disimpan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan laporan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async () => {
    if (!reviewTarget) return;
    const { report, nextStatus } = reviewTarget;
    if (!canTransitionReportStatus(report.status, nextStatus)) {
      onNotify(`Perubahan status dari ${report.status} ke ${nextStatus} tidak valid.`, 'error');
      setReviewTarget(null);
      return;
    }
    try {
      await onSave({
        ...report,
        status: nextStatus,
        reviewerNote: reviewerNote.trim() || report.reviewerNote || '',
      });
      onNotify(`Status laporan diperbarui menjadi "${nextStatus}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
    } finally {
      setReviewTarget(null);
      setReviewerNote('');
    }
  };

  const handleExport = (mode: 'xlsx' | 'csv') => {
    const rows = filtered.map((r) => ({
      Guru: r.teacherName,
      Bidang: r.field,
      Kelompok: r.targetGroup,
      Periode: `${r.month} ${r.year}`,
      Status: r.status,
      Kegiatan: r.activities,
      Capaian: r.achievements,
      Kendala: r.obstacles,
      TindakLanjut: r.followUp,
      CatatanPemeriksa: r.reviewerNote ?? '',
    }));
    if (mode === 'xlsx') exportRowsToExcel(rows, 'laporan-bulanan-guru', 'Laporan Bulanan');
    else exportRowsToCSV(rows, 'laporan-bulanan-guru');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Laporan Bulanan Guru
          </h2>
          <p className="text-sm text-[#546E7A]">
            {canReview
              ? 'Peninjauan seluruh laporan bulanan guru, verifikasi koordinator, dan persetujuan kepala sekolah.'
              : `Halaman ini hanya menampilkan laporan bulanan milik Anda (${actorName}). Laporan dapat ditinjau oleh Koordinator, Admin, dan Kepala Sekolah.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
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
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
          >
            <Plus className="h-4 w-4" />
            Buat Laporan
          </button>
        </div>
      </div>

      {/* Role-scoped Academic Input Quick Bar */}
      {onNavigate && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CFD8DC] bg-[#F5F7FA] px-4 py-2.5 text-xs no-print">
          <span className="font-semibold text-[#37474F]">Input Akademik Sesuai Akses:</span>
          {allowedFields.map((field) => {
            const targetModule = FIELD_TO_MODULE[field];
            if (!targetModule) return null;
            return (
              <button
                key={field}
                type="button"
                onClick={() => onNavigate(targetModule)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1 font-medium text-[#37474F] hover:border-[#546E7A] hover:bg-[#ECEFF1]"
              >
                Input {field}
              </button>
            );
          })}
          {!canReview && (
            <span className="ml-auto text-[11px] text-[#78909C]">
              Menampilkan hanya laporan pribadi
            </span>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#CFD8DC] bg-white p-3 no-print">
        {(['ALL', 'Draft', 'Dikirim', 'Dalam Pemeriksaan', 'Perlu Revisi', 'Disetujui', 'Diarsipkan'] as const).map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                filterStatus === st
                  ? 'bg-[#546E7A] text-white'
                  : 'bg-[#F5F7FA] text-[#546E7A] hover:bg-[#ECEFF1]'
              }`}
            >
              {st === 'ALL' ? `Semua (${visibleReports.length})` : st}
            </button>
          ),
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center">
          <FileText className="mx-auto h-9 w-9 text-[#90A4AE]" />
          <p className="mt-3 text-sm font-medium text-[#263238]">Belum ada laporan bulanan</p>
          <p className="mt-1 text-xs text-[#78909C]">
            Klik &quot;Buat Laporan&quot; untuk mulai menyusun laporan kegiatan dan evaluasi bulan ini.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((rep) => {
            const possibleActions: Array<{ to: MonthlyReportStatus; label: string }> = [];
            if (canTransitionReportStatus(rep.status, 'Dikirim') && !canReview) {
              possibleActions.push({ to: 'Dikirim', label: 'Kirim Laporan' });
            }
            if (canTransitionReportStatus(rep.status, 'Dikirim') && canReview && rep.status === 'Draft') {
              possibleActions.push({ to: 'Dikirim', label: 'Kirim' });
            }
            if (canReview) {
              if (canTransitionReportStatus(rep.status, 'Dalam Pemeriksaan')) {
                possibleActions.push({ to: 'Dalam Pemeriksaan', label: 'Periksa' });
              }
              if (canTransitionReportStatus(rep.status, 'Perlu Revisi')) {
                possibleActions.push({ to: 'Perlu Revisi', label: 'Minta Revisi' });
              }
              if (canTransitionReportStatus(rep.status, 'Disetujui')) {
                possibleActions.push({ to: 'Disetujui', label: 'Setujui' });
              }
              if (canTransitionReportStatus(rep.status, 'Diarsipkan')) {
                possibleActions.push({ to: 'Diarsipkan', label: 'Arsipkan' });
              }
            }

            return (
              <article
                key={rep.id}
                className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#263238]">
                        {rep.field} — {rep.targetGroup}
                      </h3>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[rep.status]}`}
                      >
                        {rep.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#78909C]">
                      {rep.teacherName} · Periode {rep.month} {rep.year}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 no-print">
                    {possibleActions.map((act) => (
                      <button
                        key={act.to}
                        type="button"
                        onClick={() => {
                          setReviewerNote(rep.reviewerNote || '');
                          setReviewTarget({ report: rep, nextStatus: act.to });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                      >
                        {act.to === 'Disetujui' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#66BB6A]" />
                        ) : (
                          <Send className="h-3 w-3 text-[#546E7A]" />
                        )}
                        {act.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => openEdit(rep)}
                      className="rounded-lg border border-[#CFD8DC] px-2.5 py-1.5 text-xs font-medium text-[#546E7A] hover:bg-[#ECEFF1]"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rep)}
                      aria-label={`Hapus laporan ${rep.field}`}
                      className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2 text-xs text-[#37474F] border-t border-[#ECEFF1] pt-3">
                  <div>
                    <p className="font-semibold text-[#546E7A]">Kegiatan Utama</p>
                    <p className="mt-0.5 leading-relaxed">{rep.activities}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#546E7A]">Capaian &amp; Prestasi</p>
                    <p className="mt-0.5 leading-relaxed">{rep.achievements || '-'}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#546E7A]">Siswa Perlu Perhatian</p>
                    <p className="mt-0.5 leading-relaxed">{rep.needsAttention || '-'}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#546E7A]">Tindak Lanjut</p>
                    <p className="mt-0.5 leading-relaxed">{rep.followUp || '-'}</p>
                  </div>
                </div>

                {rep.reviewerNote && (
                  <div className="rounded-lg bg-[#ECEFF1]/60 p-3 text-xs text-[#37474F]">
                    <span className="font-semibold">Catatan Evaluasi Pemeriksa:</span>{' '}
                    {rep.reviewerNote}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Form */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <h3 className="text-base font-semibold text-[#263238]">
                {form.id ? 'Ubah Laporan Bulanan' : 'Buat Laporan Bulanan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Bidang</label>
                  <select
                    value={allowedFields.includes(form.field) ? form.field : allowedFields[0]}
                    onChange={(e) => setForm({ ...form, field: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  >
                    {allowedFields.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Bulan</label>
                  <select
                    value={form.month}
                    onChange={(e) => setForm({ ...form, month: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Tahun</label>
                  <input
                    type="text"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Nama Guru
                  </label>
                  <input
                    type="text"
                    readOnly={!canReview}
                    value={form.teacherName}
                    onChange={(e) => setForm({ ...form, teacherName: e.target.value })}
                    className={`w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238] ${
                      !canReview ? 'bg-[#F5F7FA] text-[#546E7A]' : ''
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Kelompok / Kelas
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="misal: Halaqah Juz 30 & 29"
                    value={form.targetGroup}
                    onChange={(e) => setForm({ ...form, targetGroup: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Ringkasan Kegiatan
                </label>
                <textarea
                  rows={2}
                  required
                  value={form.activities}
                  onChange={(e) => setForm({ ...form, activities: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Capaian / Prestasi
                  </label>
                  <textarea
                    rows={2}
                    value={form.achievements}
                    onChange={(e) => setForm({ ...form, achievements: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Perkembangan Siswa
                  </label>
                  <textarea
                    rows={2}
                    value={form.studentProgress}
                    onChange={(e) => setForm({ ...form, studentProgress: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Siswa Perlu Perhatian
                  </label>
                  <textarea
                    rows={2}
                    value={form.needsAttention}
                    onChange={(e) => setForm({ ...form, needsAttention: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">
                    Kendala / Tantangan
                  </label>
                  <textarea
                    rows={2}
                    value={form.obstacles}
                    onChange={(e) => setForm({ ...form, obstacles: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#37474F]">
                    Solusi &amp; Rencana Tindak Lanjut
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateAISummary}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1] disabled:opacity-60"
                  >
                    <Sparkles className="h-3 w-3 text-[#64B5F6]" />
                    {aiLoading ? 'Menyusun...' : 'Bantu Susun Draf'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={form.followUp}
                  onChange={(e) => setForm({ ...form, followUp: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#ECEFF1] pt-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-sm text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#546E7A] px-4 py-2 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Laporan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status transition modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#263238]">
              Ubah Status ke &quot;{reviewTarget.nextStatus}&quot;
            </h3>
            <p className="mt-1 text-xs text-[#546E7A]">
              Laporan {reviewTarget.report.field} — {reviewTarget.report.targetGroup} (
              {reviewTarget.report.month} {reviewTarget.report.year})
            </p>
            <label className="mt-4 block text-xs font-medium text-[#37474F] mb-1">
              Catatan Pemeriksa (Opsional)
            </label>
            <textarea
              rows={3}
              value={reviewerNote}
              onChange={(e) => setReviewerNote(e.target.value)}
              placeholder="Tuliskan apresiasi atau bagian yang perlu diperbaiki..."
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-sm text-[#37474F] hover:bg-[#ECEFF1]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleTransition}
                className="rounded-lg bg-[#546E7A] px-4 py-2 text-sm font-medium text-white hover:bg-[#37474F]"
              >
                Konfirmasi Status
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Laporan Bulanan"
        description={`Yakin ingin menghapus laporan "${deleteTarget?.field ?? ''} — ${deleteTarget?.targetGroup ?? ''}" secara permanen?`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await onDelete(deleteTarget.id);
            onNotify('Laporan berhasil dihapus.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus laporan.', 'error');
          } finally {
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
