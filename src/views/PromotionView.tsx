import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  History,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type {
  ClassRoom,
  EnrollmentHistoryRecord,
  EnrollmentStatus,
  PromotionBatchRecord,
  SchoolSettings,
  Student,
} from '../types';
import { buildPromotionConflicts } from '../utils/advancedSchool';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface PromotionViewProps {
  students: Student[];
  classes: ClassRoom[];
  settings: SchoolSettings;
  enrollmentHistory: EnrollmentHistoryRecord[];
  promotionBatches: PromotionBatchRecord[];
  onApplyPromotion: (params: {
    selectedStudentIds: string[];
    sourceYear: string;
    targetYear: string;
    targetSemester: 'Ganjil' | 'Genap';
    sourceClass: ClassRoom | null;
    targetClass: ClassRoom | null;
    actionType: Exclude<EnrollmentStatus, 'Aktif'>;
    notes: string;
  }) => Promise<void>;
  onRevertBatch: (batch: PromotionBatchRecord) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ACTION_TYPES: Exclude<EnrollmentStatus, 'Aktif'>[] = [
  'Naik Kelas',
  'Tinggal Kelas',
  'Pindah',
  'Lulus',
];

export const PromotionView: React.FC<PromotionViewProps> = ({
  students,
  classes,
  settings,
  enrollmentHistory,
  promotionBatches,
  onApplyPromotion,
  onRevertBatch,
  onNotify,
}) => {
  const [sourceYear, setSourceYear] = useState(settings.activeAcademicYear);
  const [targetYear, setTargetYear] = useState('2027/2028');
  const [targetSemester, setTargetSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [sourceClassId, setSourceClassId] = useState(classes[0]?.id ?? '');
  const [targetClassId, setTargetClassId] = useState(classes[1]?.id ?? classes[0]?.id ?? '');
  const [actionType, setActionType] = useState<Exclude<EnrollmentStatus, 'Aktif'>>('Naik Kelas');
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revertTarget, setRevertTarget] = useState<PromotionBatchRecord | null>(null);

  const sourceClass = classes.find((c) => c.id === sourceClassId) ?? null;
  const targetClass = classes.find((c) => c.id === targetClassId) ?? null;

  const eligibleStudents = useMemo(() => {
    return students.filter((s) => {
      if (sourceClassId && s.classId !== sourceClassId) return false;
      return s.status === 'Aktif';
    });
  }, [students, sourceClassId]);

  const conflicts = useMemo(() => {
    return buildPromotionConflicts(
      enrollmentHistory,
      selectedIds,
      targetYear,
      targetSemester,
      actionType,
    );
  }, [enrollmentHistory, selectedIds, targetYear, targetSemester, actionType]);

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAllEligible = () => {
    if (selectedIds.length === eligibleStudents.length && eligibleStudents.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(eligibleStudents.map((s) => s.id));
    }
  };

  const handleOpenPreview = () => {
    if (selectedIds.length === 0) {
      onNotify('Pilih minimal satu siswa terlebih dahulu.', 'error');
      return;
    }
    if (!targetYear.trim()) {
      onNotify('Tahun ajaran tujuan wajib diisi.', 'error');
      return;
    }
    if ((actionType === 'Naik Kelas' || actionType === 'Tinggal Kelas') && !targetClass) {
      onNotify('Pilih kelas tujuan terlebih dahulu.', 'error');
      return;
    }
    setPreviewMode(true);
  };

  const handleConfirmCommit = async () => {
    setSubmitting(true);
    try {
      await onApplyPromotion({
        selectedStudentIds: selectedIds,
        sourceYear,
        targetYear: targetYear.trim(),
        targetSemester,
        sourceClass,
        targetClass,
        actionType,
        notes,
      });
      setSelectedIds([]);
      setNotes('');
      setPreviewMode(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses kenaikan kelas.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedStudents = students.filter((s) => selectedIds.includes(s.id));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
          Sistem Kenaikan Kelas &amp; Perpindahan Otomatis
        </h2>
        <p className="text-sm text-[#546E7A]">
          Proses kenaikan kelas massal, tinggal kelas, pindah sekolah, atau kelulusan dengan menjaga
          seluruh riwayat akademik tahun sebelumnya tetap utuh.
        </p>
      </div>

      {/* Form Konfigurasi */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-5">
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Tahun Ajaran Asal
            </label>
            <input
              type="text"
              value={sourceYear}
              onChange={(e) => setSourceYear(e.target.value)}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Tahun Ajaran Tujuan
            </label>
            <input
              type="text"
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              placeholder="2027/2028"
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">Semester Tujuan</label>
            <select
              value={targetSemester}
              onChange={(e) => setTargetSemester(e.target.value as 'Ganjil' | 'Genap')}
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">Kelas Asal</label>
            <select
              value={sourceClassId}
              onChange={(e) => {
                setSourceClassId(e.target.value);
                setSelectedIds([]);
                setPreviewMode(false);
              }}
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
            >
              <option value="">Semua Kelas Aktif</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">Jenis Proses</label>
            <select
              value={actionType}
              onChange={(e) => {
                setActionType(e.target.value as Exclude<EnrollmentStatus, 'Aktif'>);
                setPreviewMode(false);
              }}
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#263238]"
            >
              {ACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(actionType === 'Naik Kelas' || actionType === 'Tinggal Kelas') && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">Kelas Tujuan</label>
              <select
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Wali: {c.homeroomTeacher})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#546E7A] mb-1">
                Catatan Keputusan (Opsional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Hasil rapat pleno kenaikan kelas semester genap"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
              />
            </div>
          </div>
        )}

        {(actionType === 'Pindah' || actionType === 'Lulus') && (
          <div>
            <label className="block text-xs font-medium text-[#546E7A] mb-1">
              Keterangan {actionType}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                actionType === 'Lulus'
                  ? 'Nomor SK Kelulusan / Tahun Lulus'
                  : 'Sekolah tujuan dan nomor surat mutasi'
              }
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
            />
          </div>
        )}

        {/* Daftar Siswa */}
        {!previewMode ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#263238]">
                Pilih Siswa ({selectedIds.length} dari {eligibleStudents.length} dipilih)
              </p>
              <button
                type="button"
                onClick={toggleAllEligible}
                className="text-xs font-medium text-[#546E7A] hover:text-[#263238] underline"
              >
                {selectedIds.length === eligibleStudents.length && eligibleStudents.length > 0
                  ? 'Batalkan Semua'
                  : 'Pilih Semua Siswa Aktif'}
              </button>
            </div>

            {eligibleStudents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CFD8DC] p-6 text-center text-xs text-[#78909C]">
                Tidak ada siswa aktif di kelas asal yang dipilih.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#CFD8DC]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#ECEFF1] text-[#37474F]">
                    <tr>
                      <th className="p-2.5 w-10">Pilih</th>
                      <th className="p-2.5">NIS Permanen</th>
                      <th className="p-2.5">Nama Siswa</th>
                      <th className="p-2.5">Kelas Saat Ini</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF1]">
                    {eligibleStudents.map((stu) => {
                      const checked = selectedIds.includes(stu.id);
                      return (
                        <tr
                          key={stu.id}
                          onClick={() => toggleStudent(stu.id)}
                          className={`cursor-pointer hover:bg-[#F5F7FA] ${
                            checked ? 'bg-[#E3F2FD]/40' : ''
                          }`}
                        >
                          <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudent(stu.id)}
                              className="h-4 w-4 accent-[#546E7A]"
                            />
                          </td>
                          <td className="p-2.5 font-mono text-[#546E7A]">{stu.nis}</td>
                          <td className="p-2.5 font-medium text-[#263238]">{stu.name}</td>
                          <td className="p-2.5 text-[#546E7A]">{stu.className}</td>
                          <td className="p-2.5 font-medium text-[#37474F]">{stu.status}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleOpenPreview}
                disabled={selectedIds.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-50"
              >
                Pratinjau &amp; Konfirmasi
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* Halaman Konfirmasi & Ringkasan Perubahan */
          <div className="rounded-xl border border-[#546E7A]/40 bg-[#F5F7FA] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-[#546E7A] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#263238]">
                  Ringkasan Konfirmasi Perubahan ({actionType})
                </h3>
                <p className="text-xs text-[#546E7A] mt-0.5">
                  Seluruh riwayat nilai, tahfiz, Ummi, diniyah, dan kehadiran tahun{' '}
                  <strong>{sourceYear}</strong> tetap tersimpan permanen. Nomor Induk (NIS) siswa
                  tidak berubah.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-white border border-[#CFD8DC] p-3">
                <p className="text-[#78909C]">Asal</p>
                <p className="font-semibold text-[#263238]">
                  {sourceClass?.name || 'Semua Kelas'} ({sourceYear})
                </p>
              </div>
              <div className="rounded-lg bg-white border border-[#CFD8DC] p-3">
                <p className="text-[#78909C]">Tujuan</p>
                <p className="font-semibold text-[#263238]">
                  {actionType === 'Naik Kelas' || actionType === 'Tinggal Kelas'
                    ? `${targetClass?.name || '-'} (${targetYear} ${targetSemester})`
                    : `${actionType} (${targetYear} ${targetSemester})`}
                </p>
              </div>
              <div className="rounded-lg bg-white border border-[#CFD8DC] p-3">
                <p className="text-[#78909C]">Jumlah Siswa</p>
                <p className="font-semibold font-mono text-[#263238]">
                  {selectedStudents.length} Siswa
                </p>
              </div>
            </div>

            {conflicts.length > 0 && (
              <div className="rounded-lg border border-[#FFA726] bg-[#FFF8E1] p-3 text-xs text-[#795548] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Deteksi Penempatan Aktif Ganda
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {conflicts.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                <p className="text-[11px]">
                  Jika dilanjutkan, penempatan aktif lama akan ditutup agar setiap siswa tetap hanya
                  memiliki <strong>1 penempatan kelas aktif</strong>.
                </p>
              </div>
            )}

            <div className="max-h-48 overflow-y-auto rounded-lg bg-white border border-[#CFD8DC] divide-y divide-[#ECEFF1] text-xs">
              {selectedStudents.map((s) => (
                <div key={s.id} className="flex items-center justify-between p-2.5">
                  <span className="font-medium text-[#263238]">
                    {s.name} <span className="font-mono text-[#78909C]">({s.nis})</span>
                  </span>
                  <span className="text-[#546E7A]">
                    {s.className} →{' '}
                    <strong>
                      {actionType === 'Naik Kelas' || actionType === 'Tinggal Kelas'
                        ? targetClass?.name
                        : actionType}
                    </strong>
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewMode(false)}
                className="rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                Kembali Ubah
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmCommit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Memproses...' : 'Proses Final & Simpan Riwayat'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Riwayat Batch Kenaikan & Pemulihan */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#546E7A]" />
          <h3 className="text-sm font-semibold text-[#263238]">
            Riwayat Batch Perpindahan &amp; Pemulihan Aman
          </h3>
        </div>
        {promotionBatches.length === 0 ? (
          <p className="text-xs text-[#78909C]">
            Belum ada batch kenaikan kelas atau perpindahan yang diproses.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#ECEFF1] text-[#37474F]">
                <tr>
                  <th className="p-2.5">Waktu Proses</th>
                  <th className="p-2.5">Tindakan</th>
                  <th className="p-2.5">Perpindahan</th>
                  <th className="p-2.5">Jumlah</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {promotionBatches.map((batch) => (
                  <tr key={batch.id}>
                    <td className="p-2.5 font-mono text-[#546E7A] whitespace-nowrap">
                      {batch.createdAt.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="p-2.5 font-medium text-[#263238]">{batch.actionType}</td>
                    <td className="p-2.5 text-[#546E7A]">
                      {batch.sourceClassName} ({batch.sourceYear}) → {batch.targetClassName} (
                      {batch.targetYear} {batch.targetSemester})
                    </td>
                    <td className="p-2.5 font-mono">{batch.studentSnapshots.length} siswa</td>
                    <td className="p-2.5">
                      <span
                        className={`text-xs font-medium ${
                          batch.reverted ? 'text-[#EF5350]' : 'text-[#2E7D32]'
                        }`}
                      >
                        {batch.reverted ? 'Dibatalkan / Dipulihkan' : 'Aktif'}
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      {!batch.reverted && (
                        <button
                          type="button"
                          onClick={() => setRevertTarget(batch)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Batalkan / Pulihkan
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(revertTarget)}
        title="Batalkan & Pulihkan Batch Kenaikan Kelas?"
        description={
          revertTarget
            ? `Seluruh ${revertTarget.studentSnapshots.length} siswa dalam batch "${revertTarget.actionType}" (${revertTarget.sourceYear} → ${revertTarget.targetYear}) akan dikembalikan ke kelas dan status sebelumnya. Tindakan ini dicatat di Audit Log.`
            : ''
        }
        confirmLabel="Ya, Pulihkan Batch"
        destructive
        onCancel={() => setRevertTarget(null)}
        onConfirm={async () => {
          if (!revertTarget) return;
          await onRevertBatch(revertTarget);
          setRevertTarget(null);
        }}
      />
    </div>
  );
};
