import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  ExternalLink,
  History,
  ImagePlus,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { AuditLogItem, ManagedUser, SchoolSettings, Student, Subject, Teacher } from '../types';
import { UserManagementPanel } from '../components/UserManagementPanel';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

interface SettingsViewProps {
  mode?: 'school_identity' | 'settings' | 'audit_logs';
  settings: SchoolSettings;
  auditLogs: AuditLogItem[];
  managedUsers: ManagedUser[];
  students: Student[];
  subjects: Subject[];
  teachers?: Teacher[];
  currentUserId: string;
  ownerId: string;
  accessToken: string | null;
  cloudConnected?: boolean;
  cloudEmail?: string | null;
  cloudSyncing?: boolean;
  lastCloudSyncAt?: string | null;
  onConnectCloud?: () => Promise<void>;
  onPullFromCloud?: () => Promise<void>;
  onPushLocalToCloud?: () => Promise<void>;
  onSyncAuthAccounts?: () => Promise<void>;
  onSaveSettings: (next: SchoolSettings) => Promise<void>;
  onSaveManagedUser: (user: ManagedUser) => Promise<void>;
  onDeleteManagedUser: (id: string) => Promise<void>;
  onReconnectGoogle: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onClearReportsOnly?: () => Promise<void> | void;
  onClearAllData?: () => Promise<void> | void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  mode = 'settings',
  settings,
  auditLogs,
  managedUsers,
  students,
  subjects,
  teachers = [],
  currentUserId,
  ownerId,
  accessToken,
  cloudConnected = false,
  cloudEmail = null,
  cloudSyncing = false,
  lastCloudSyncAt = null,
  onConnectCloud,
  onPullFromCloud,
  onPushLocalToCloud,
  onSyncAuthAccounts,
  onSaveSettings,
  onSaveManagedUser,
  onDeleteManagedUser,
  onReconnectGoogle,
  onNotify,
  onClearReportsOnly,
  onClearAllData,
}) => {
  const [form, setForm] = useState<SchoolSettings>({ ...settings });
  const [saving, setSaving] = useState(false);
  const [showClearReportsModal, setShowClearReportsModal] = useState(false);
  const [clearReportsConfirmText, setClearReportsConfirmText] = useState('');
  const [showCleanModal, setShowCleanModal] = useState(false);
  const [cleanConfirmText, setCleanConfirmText] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  const sortedLogs = [...auditLogs].sort((a, b) =>
    (b.timestamp || '').localeCompare(a.timestamp || ''),
  );

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('File logo harus berupa gambar (PNG, JPG, WEBP, atau SVG).', 'error');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onNotify('Ukuran logo maksimal 4 MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      onNotify('Gagal membaca file logo. Silakan coba gambar lain.', 'error');
    };
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;

      // Keep clean small SVG vectors directly (stays well under Firestore 1MB limit)
      if (file.type === 'image/svg+xml' && rawDataUrl.length < 300_000) {
        setForm((prev) => ({ ...prev, schoolLogoUrl: rawDataUrl }));
        onNotify('Logo berhasil dimuat. Klik "Simpan Identitas Sekolah" untuk menerapkan ke seluruh akun.', 'info');
        return;
      }

      // Downscale raster logos to max 512px so Firestore 1MB & localStorage never fail silently
      const img = new Image();
      img.onerror = () => {
        if (rawDataUrl.length < 500_000) {
          setForm((prev) => ({ ...prev, schoolLogoUrl: rawDataUrl }));
          onNotify('Logo berhasil dimuat. Klik "Simpan Identitas Sekolah" untuk menerapkan.', 'info');
        } else {
          onNotify('File logo gagal diproses. Gunakan PNG, JPG, atau WEBP yang lebih kecil.', 'error');
        }
      };
      img.onload = () => {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
        const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setForm((prev) => ({ ...prev, schoolLogoUrl: rawDataUrl }));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        let compressed = canvas.toDataURL('image/png');
        if (compressed.length > 350_000) {
          compressed = canvas.toDataURL('image/webp', 0.85);
        }
        if (compressed.length > 450_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.82);
        }
        setForm((prev) => ({ ...prev, schoolLogoUrl: compressed }));
        onNotify('Logo berhasil dioptimalkan. Klik "Simpan Identitas Sekolah" untuk menerapkan ke seluruh akun.', 'info');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Preserve existing gradeWeights and classGradeWeights; demo mode is permanently disabled
      await onSaveSettings({
        ...form,
        gradeWeights: settings.gradeWeights,
        classGradeWeights: settings.classGradeWeights,
        demoModeEnabled: false,
      });
      onNotify('Identitas sekolah, logo, lokasi, dan tahun ajaran berhasil disimpan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan identitas sekolah.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'audit_logs') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">Audit Log Aktivitas</h2>
          <p className="text-sm text-[#546E7A]">
            Riwayat perubahan penting pada sistem akademik untuk akuntabilitas dan keamanan data.
          </p>
        </div>
        <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
          {sortedLogs.length === 0 ? (
            <div className="p-10 text-center">
              <History className="mx-auto h-8 w-8 text-[#90A4AE]" />
              <p className="mt-2 text-sm text-[#546E7A]">Belum ada aktivitas tercatat.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#CFD8DC] bg-[#F5F7FA] text-[#546E7A]">
                  <tr>
                    <th className="p-3 font-semibold">Waktu</th>
                    <th className="p-3 font-semibold">Modul</th>
                    <th className="p-3 font-semibold">Aksi</th>
                    <th className="p-3 font-semibold">Pengguna</th>
                    <th className="p-3 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF1] text-[#263238]">
                  {sortedLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 font-mono whitespace-nowrap text-[#546E7A]">
                        {log.timestamp ? new Date(log.timestamp).toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="p-3 font-medium">{log.module}</td>
                      <td className="p-3 font-mono text-[11px]">{log.action}</td>
                      <td className="p-3">
                        <p className="font-medium">{log.actorName}</p>
                        <p className="text-[11px] text-[#78909C]">{log.actorEmail}</p>
                      </td>
                      <td className="p-3 text-[#546E7A]">{log.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Strictly Pengaturan -> Sinkronisasi Cloud, Manajemen Pengguna, & Pembersihan Data
  if (mode === 'settings') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Pengaturan Sistem &amp; Manajemen Pengguna
          </h2>
          <p className="text-sm text-[#546E7A]">
            Sinkronkan data lintas browser dengan Firebase Firestore, kelola akun pengguna, atau bersihkan data laporan tanpa menghapus Buku Induk.
          </p>
        </div>

        {/* Sinkronisasi Cloud Firebase Lintas Browser */}
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-0.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-[#263238]">
                {cloudConnected ? (
                  <Cloud className="h-4 w-4 text-[#2E7D32]" />
                ) : (
                  <CloudOff className="h-4 w-4 text-[#78909C]" />
                )}
                Sinkronisasi Cloud Firebase:{' '}
                <span className={cloudConnected ? 'text-[#2E7D32]' : 'text-[#E65100]'}>
                  {cloudConnected ? 'Terhubung' : 'Lokal (Belum Terhubung Cloud)'}
                </span>
              </p>
              <p className="text-xs text-[#546E7A] max-w-2xl">
                {cloudConnected
                  ? `Seluruh perubahan data (termasuk akun pengguna, buku induk, nilai, & laporan) disinkronkan ke Firebase Firestore${cloudEmail ? ` (${cloudEmail})` : ''}${lastCloudSyncAt ? ` · Sinkron terakhir: ${new Date(lastCloudSyncAt).toLocaleString('id-ID')}` : ''}.`
                  : 'Hubungkan akun Google Firebase sekolah agar perubahan data dan akun baru langsung tersinkronisasi di seluruh browser dan perangkat.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!cloudConnected ? (
                onConnectCloud && (
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => void onConnectCloud()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#37474F] whitespace-nowrap disabled:opacity-60"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    {cloudSyncing ? 'Menghubungkan...' : 'Hubungkan Cloud Firebase'}
                  </button>
                )
              ) : (
                <>
                  {onPullFromCloud && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onPullFromCloud()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#F5F7FA] whitespace-nowrap disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                      Tarik dari Cloud
                    </button>
                  )}
                  {onPushLocalToCloud && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onPushLocalToCloud()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#37474F] whitespace-nowrap disabled:opacity-60"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      Kirim Data Lokal ke Cloud
                    </button>
                  )}
                  {onSyncAuthAccounts && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onSyncAuthAccounts()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E7D32]/40 bg-[#E8F5E9] px-3 py-2 text-xs font-semibold text-[#1B5E20] hover:bg-[#C8E6C9] whitespace-nowrap disabled:opacity-60"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Aktifkan Login Lintas Browser
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          {cloudConnected && (
            <p className="text-[11px] text-[#546E7A] border-t border-[#ECEFF1] pt-2.5">
              Login Guru/Koordinator/Siswa tanpa Google:{' '}
              <strong className="text-[#263238]">
                {managedUsers.filter((u) => Boolean(u.firebaseAuthUid)).length} /{' '}
                {managedUsers.filter((u) => u.category !== 'admin').length}
              </strong>{' '}
              akun sudah aktif di Firebase Auth. Klik <strong>Aktifkan Login Lintas Browser</strong>{' '}
              setelah menambah/mengimpor akun lama (pastikan <em>Email/Password</em> sudah aktif di Firebase Console).
            </p>
          )}
        </div>

        <UserManagementPanel
          users={managedUsers}
          students={students}
          subjects={subjects}
          currentUserId={currentUserId}
          ownerId={ownerId}
          onSaveUser={onSaveManagedUser}
          onDeleteUser={onDeleteManagedUser}
          onNotify={onNotify}
        />

        {/* Hapus Data Khusus Laporan (Manajemen Pengguna & Buku Induk Tetap Aman) */}
        {onClearReportsOnly && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#FFB74D]/60 bg-[#FFF8E1]/60 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-[#E65100]">
                <Trash2 className="h-4 w-4 shrink-0" />
                Hapus Data Laporan Saja
              </p>
              <p className="text-xs text-[#546E7A] max-w-2xl">
                Menghapus <strong>data laporan &amp; transaksi saja</strong> (absensi QR/mapel, setoran tahfiz, Ummi, diniyah, nilai akademik, jurnal, laporan harian, kejadian/kesiswaan, tugas, laporan bulanan, evaluasi guru, pesan &amp; notifikasi).{' '}
                <strong>Manajemen Pengguna dan seluruh Buku Induk tetap aman dan tidak dihapus.</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setClearReportsConfirmText('');
                setShowClearReportsModal(true);
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#E65100] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BF360C] whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Data Laporan
            </button>
          </div>
        )}

        {/* Zona Bersih / Reset Data Keseluruhan (Admin) */}
        {onClearAllData && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#EF5350]/40 bg-[#FFEBEE]/30 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-[#B71C1C]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Hapus Seluruh Data (Reset Bersih)
              </p>
              <p className="text-xs text-[#546E7A] max-w-2xl">
                Menghapus seluruh data siswa, guru, kelas, nilai, absensi, tahfiz, Ummi, diniyah, jadwal, laporan, dan komunikasi agar aplikasi bersih sepenuhnya. Akun Administrator tetap dipertahankan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCleanConfirmText('');
                setShowCleanModal(true);
              }}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#C62828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B71C1C] whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus Seluruh Data
            </button>
          </div>
        )}

        {/* Modal Konfirmasi Hapus Data Laporan Saja */}
        {showClearReportsModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Data Laporan Saja"
          >
            <div className="w-full max-w-lg rounded-xl border border-[#FFB74D] bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-[#FFF3E0] p-2 text-[#E65100] shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-[#E65100]">
                    Hapus Data Khusus Laporan?
                  </h3>
                  <p className="text-xs text-[#546E7A] leading-relaxed">
                    <strong>Yang akan dihapus:</strong> Absensi QR &amp; Mapel, Setoran Tahfiz, Metode Ummi, Diniyah, Nilai Akademik, Jurnal Pelajaran, Laporan Harian, Laporan Kejadian/Kesiswaan, Tugas Siswa, Laporan Bulanan Guru, Persetujuan Rapor, Evaluasi Guru, Pesan, dan Notifikasi.
                  </p>
                  <p className="text-xs text-[#1B5E20] leading-relaxed bg-[#E8F5E9] border border-[#A5D6A7] rounded-lg px-2.5 py-2">
                    <strong>Tetap aman (tidak dihapus):</strong> Seluruh akun di{' '}
                    <strong>Manajemen Pengguna</strong> serta seluruh data{' '}
                    <strong>Buku Induk</strong> (Identitas Sekolah, Guru &amp; Penugasan, Jadwal Piket, Siswa, Kelas/Rombel, Halaqah Tahfiz &amp; Ummi, Mata Pelajaran, Jadwal Pelajaran, Tahun Ajaran, Riwayat Kenaikan Kelas, Dokumen, Kalender, dan Arsip/Backup).
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="clear-reports-confirm-input"
                  className="block text-xs font-medium text-[#37474F]"
                >
                  Ketik <strong className="font-mono text-[#E65100]">HAPUS LAPORAN</strong> untuk mengonfirmasi:
                </label>
                <input
                  id="clear-reports-confirm-input"
                  type="text"
                  value={clearReportsConfirmText}
                  onChange={(e) => setClearReportsConfirmText(e.target.value)}
                  placeholder="Ketik HAPUS LAPORAN"
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono uppercase text-[#263238] focus:border-[#E65100] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowClearReportsModal(false);
                    setClearReportsConfirmText('');
                  }}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={clearReportsConfirmText.trim().toUpperCase() !== 'HAPUS LAPORAN'}
                  onClick={() => {
                    setShowClearReportsModal(false);
                    setClearReportsConfirmText('');
                    void onClearReportsOnly?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E65100] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BF360C] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Ya, Hapus Data Laporan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Konfirmasi Ketik HAPUS untuk Reset Bersih */}
        {showCleanModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Seluruh Data"
          >
            <div className="w-full max-w-md rounded-xl border border-[#EF5350]/50 bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-[#FFEBEE] p-2 text-[#C62828] shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-[#B71C1C]">
                    Hapus Seluruh Data (Reset Bersih)?
                  </h3>
                  <p className="text-xs text-[#546E7A] leading-relaxed">
                    Tindakan ini akan menghapus semua data siswa, guru, rombel, jadwal, nilai, absensi, tahfiz, Ummi, diniyah, laporan, dan komunikasi secara permanen. <strong>Akun Admin tetap aman.</strong>
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="clean-reset-confirm-input"
                  className="block text-xs font-medium text-[#37474F]"
                >
                  Ketik <strong className="font-mono text-[#C62828]">HAPUS</strong> untuk mengonfirmasi:
                </label>
                <input
                  id="clean-reset-confirm-input"
                  type="text"
                  value={cleanConfirmText}
                  onChange={(e) => setCleanConfirmText(e.target.value)}
                  placeholder="Ketik HAPUS"
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono uppercase text-[#263238] focus:border-[#C62828] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCleanModal(false);
                    setCleanConfirmText('');
                  }}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-4 py-2 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={cleanConfirmText.trim().toUpperCase() !== 'HAPUS'}
                  onClick={() => {
                    setShowCleanModal(false);
                    setCleanConfirmText('');
                    onClearAllData?.();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C62828] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B71C1C] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Ya, Hapus Semua Data
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Strictly Buku Induk -> Identitas Sekolah ONLY (no Manajemen Pengguna & no Bobot Penilaian)
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
          Identitas Sekolah
        </h2>
        <p className="text-sm text-[#546E7A]">
          Identitas institusi, alamat resmi, tahun ajaran & semester aktif, jam kedatangan, jam komunikasi, dan integrasi Google Workspace.
        </p>
      </div>

      {/* Workspace connection card */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#CFD8DC] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className={`mt-0.5 h-5 w-5 shrink-0 ${accessToken ? 'text-[#66BB6A]' : 'text-[#FFB74D]'}`}
          />
          <div>
            <p className="text-sm font-semibold text-[#263238]">
              Integrasi Google Workspace:{' '}
              {accessToken ? 'Token Sesi Aktif' : 'Perlu Autentikasi Ulang'}
            </p>
            <p className="text-xs text-[#546E7A]">
              Menghubungkan Google Drive, Google Calendar, Google Chat, dan Google Contacts. Token
              disimpan sementara di memori tab demi keamanan akun.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReconnectGoogle}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1] whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Hubungkan Google Workspace
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#CFD8DC] bg-white p-6 space-y-5"
      >
        {/* Logo Sekolah Section */}
        <div className="flex flex-col gap-4 border-b border-[#ECEFF1] pb-5 sm:flex-row sm:items-center">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#CFD8DC] bg-[#F5F7FA] p-1">
            <img
              src={form.schoolLogoUrl || schoolCrestLogo}
              alt="Pratinjau Logo Sekolah"
              referrerPolicy="no-referrer"
              className="h-full w-full rounded-lg object-cover"
            />
          </div>
          <div className="flex-1 space-y-2">
            <div>
              <p className="text-sm font-semibold text-[#263238]">Logo Sekolah</p>
              <p className="text-xs text-[#78909C]">
                Digunakan pada sidebar, halaman login, kop rapor, dan kartu barcode siswa (maks. 1,5 MB).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#546E7A] bg-[#ECEFF1]/60 px-3 py-1.5 text-xs font-medium text-[#263238] hover:bg-[#ECEFF1]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Unggah Logo Baru
              </button>
              {form.schoolLogoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, schoolLogoUrl: '' }))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Gunakan Logo Default
                </button>
              )}
              <input
                type="url"
                value={form.schoolLogoUrl?.startsWith('data:') ? '' : (form.schoolLogoUrl || '')}
                onChange={(e) => setForm({ ...form, schoolLogoUrl: e.target.value })}
                placeholder="Atau tempel URL logo (https://...)"
                aria-label="URL Logo Sekolah"
                className="flex-1 min-w-[200px] rounded-lg border border-[#CFD8DC] px-3 py-1.5 text-xs text-[#263238]"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Nama Sekolah</label>
            <input
              type="text"
              required
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Subjudul Sistem</label>
            <input
              type="text"
              value={form.schoolSubtitle}
              onChange={(e) => setForm({ ...form, schoolSubtitle: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#37474F] mb-1">Alamat Sekolah</label>
            <input
              type="text"
              value={form.schoolAddress}
              onChange={(e) => setForm({ ...form, schoolAddress: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="school-geospatial-link"
              className="block text-xs font-medium text-[#37474F] mb-1"
            >
              Link Geospasial / Lokasi Peta Sekolah
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#78909C]" />
                <input
                  id="school-geospatial-link"
                  type="url"
                  value={form.geospatialLink || ''}
                  onChange={(e) => setForm({ ...form, geospatialLink: e.target.value })}
                  placeholder="https://maps.google.com/?q=-6.2838,106.8451"
                  className="w-full rounded-lg border border-[#CFD8DC] py-2 pl-9 pr-3 text-sm text-[#263238]"
                />
              </div>
              {form.geospatialLink && (
                <a
                  href={form.geospatialLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1] whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka Peta
                </a>
              )}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Telepon</label>
            <input
              type="text"
              value={form.schoolPhone}
              onChange={(e) => setForm({ ...form, schoolPhone: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Email Resmi</label>
            <input
              type="email"
              value={form.schoolEmail}
              onChange={(e) => setForm({ ...form, schoolEmail: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-[#ECEFF1] pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Tahun Ajaran Aktif</label>
            <input
              type="text"
              required
              placeholder="2026/2027"
              value={form.activeAcademicYear}
              onChange={(e) => setForm({ ...form, activeAcademicYear: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Semester Aktif</label>
            <select
              value={form.activeSemester}
              onChange={(e) =>
                setForm({ ...form, activeSemester: e.target.value as 'Ganjil' | 'Genap' })
              }
              className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238]"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Batas Jam Masuk</label>
            <input
              type="time"
              value={form.arrivalCutoff}
              onChange={(e) => setForm({ ...form, arrivalCutoff: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Jam Pulang</label>
            <input
              type="time"
              value={form.dismissalTime}
              onChange={(e) => setForm({ ...form, dismissalTime: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-[#ECEFF1] pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Komunikasi Mulai</label>
            <input
              type="time"
              value={form.commHoursStart}
              onChange={(e) => setForm({ ...form, commHoursStart: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1">Komunikasi Tutup</label>
            <input
              type="time"
              value={form.commHoursEnd}
              onChange={(e) => setForm({ ...form, commHoursEnd: e.target.value })}
              className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <p className="w-full rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#546E7A]">
              Catatan: Bobot penilaian (Tugas, Harian, Praktik, Ujian) diatur oleh masing-masing Guru Kelas melalui menu <strong>Akademik → Bobot Penilaian</strong>.
            </p>
          </div>
        </div>

        {/* Data Rapor & Penugasan Kepala Sekolah */}
        <div className="space-y-4 border-t border-[#ECEFF1] pt-5">
          <div>
            <h3 className="text-sm font-semibold text-[#263238]">
              Data Rapor &amp; Penugasan Kepala Sekolah
            </h3>
            <p className="text-xs text-[#546E7A]">
              Terintegrasi langsung dengan Rapor Terpadu, Data Guru, dan hak akses Kepala Sekolah pada Manajemen Pengguna.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label
                htmlFor="principal-teacher-select"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Penugasan Kepala Sekolah (dari Data Guru)
              </label>
              <select
                id="principal-teacher-select"
                value={form.principalTeacherId || ''}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  const teacher = teachers.find((t) => t.id === selectedId);
                  if (teacher) {
                    setForm((prev) => ({
                      ...prev,
                      principalTeacherId: teacher.id,
                      principalName: teacher.name,
                      principalNip: teacher.nip || prev.principalNip || '',
                    }));
                  } else {
                    setForm((prev) => ({
                      ...prev,
                      principalTeacherId: '',
                    }));
                  }
                }}
                className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238]"
              >
                <option value="">-- Pilih guru atau isi manual di bawah --</option>
                {teachers
                  .filter((t) => t.active !== false)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.nip ? ` (NIP: ${t.nip})` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="principal-name-input"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Nama Kepala Sekolah
              </label>
              <input
                id="principal-name-input"
                type="text"
                value={form.principalName ?? form.reportTemplate?.headmasterName ?? ''}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                placeholder="Ustadz H. Abdullah, M.Pd."
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <div>
              <label
                htmlFor="principal-nip-input"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                NIP Kepala Sekolah
              </label>
              <input
                id="principal-nip-input"
                type="text"
                value={form.principalNip ?? form.reportTemplate?.headmasterNip ?? ''}
                onChange={(e) => setForm({ ...form, principalNip: e.target.value })}
                placeholder="19790101 200501 1 001"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
              />
            </div>
            <div>
              <label
                htmlFor="report-city-input"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Tempat / Kota Tanda Tangan Rapor
              </label>
              <input
                id="report-city-input"
                type="text"
                value={form.reportCity ?? form.reportTemplate?.city ?? ''}
                onChange={(e) => setForm({ ...form, reportCity: e.target.value })}
                placeholder="Jakarta"
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <div>
              <label
                htmlFor="report-date-input"
                className="block text-xs font-medium text-[#37474F] mb-1"
              >
                Tanggal Rapor
              </label>
              <input
                id="report-date-input"
                type="date"
                value={form.reportDate ?? form.reportTemplate?.reportDate ?? ''}
                onChange={(e) => setForm({ ...form, reportDate: e.target.value })}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
              />
            </div>
          </div>
          <p className="rounded-lg border border-[#1565C0]/20 bg-[#E3F2FD]/60 px-3 py-2 text-[11px] text-[#0D47A1]">
            Saat Anda menyimpan Identitas Sekolah, guru yang dipilih otomatis mendapatkan akses{' '}
            <strong>Kepala Sekolah</strong> di Manajemen Pengguna dan seluruh rapor langsung
            memakai nama, NIP, tempat, dan tanggal ini.
          </p>
        </div>

        <div className="flex justify-end border-t border-[#ECEFF1] pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#546E7A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Identitas Sekolah'}
          </button>
        </div>
      </form>
    </div>
  );
};
