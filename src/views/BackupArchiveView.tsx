import React, { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  CloudUpload,
  DatabaseBackup,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  FolderSync,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  AcademicArchiveRecord,
  BackupScheduleConfig,
  DatabaseBackupRecord,
  SchoolSettings,
} from '../types';
import { validateBackupPayload } from '../utils/advancedSchool';
import { exportRowsToExcel } from '../utils/export';
import {
  downloadDriveFileText,
  listDatabaseBackupsFromDrive,
  uploadDatabaseBackupToDrive,
  type DriveFileItem,
} from '../lib/googleWorkspace';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface BackupArchiveViewProps {
  settings: SchoolSettings;
  backups: DatabaseBackupRecord[];
  academicArchives: AcademicArchiveRecord[];
  accessToken: string | null;
  onConnectDrive: () => Promise<string | null>;
  onAttachDriveBackup: (backupId: string, driveFileId: string, driveLink: string) => Promise<void>;
  onCreateBackup: (type: DatabaseBackupRecord['type'], label?: string) => Promise<void>;
  onTestBackup: (backupId: string, ok: boolean) => Promise<void>;
  onRestoreBackup: (payloadJson: string, label: string) => Promise<void>;
  onSaveBackupSchedule: (schedule: BackupScheduleConfig) => Promise<void>;
  onCreateAcademicArchive: (academicYear: string, semester: 'Ganjil' | 'Genap', label: string) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function downloadJsonFile(content: string, fileName: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export const BackupArchiveView: React.FC<BackupArchiveViewProps> = ({
  settings,
  backups,
  academicArchives,
  accessToken,
  onConnectDrive,
  onAttachDriveBackup,
  onCreateBackup,
  onTestBackup,
  onRestoreBackup,
  onSaveBackupSchedule,
  onCreateAcademicArchive,
  onNotify,
}) => {
  const [tab, setTab] = useState<'backup' | 'arsip'>('backup');
  const [manualLabel, setManualLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [uploadingDriveId, setUploadingDriveId] = useState<string | null>(null);
  const [loadingDriveList, setLoadingDriveList] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [restoreTarget, setRestoreTarget] = useState<{ label: string; payloadJson: string } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const schedule: BackupScheduleConfig = settings.backupSchedule || {
    enabled: true,
    intervalHours: 24,
    retentionCount: 10,
  };
  const [draftSchedule, setDraftSchedule] = useState<BackupScheduleConfig>(schedule);

  const [archiveYear, setArchiveYear] = useState(settings.activeAcademicYear);
  const [archiveSemester, setArchiveSemester] = useState<'Ganjil' | 'Genap'>(
    settings.activeSemester,
  );
  const [archiveLabel, setArchiveLabel] = useState('');
  const [creatingArchive, setCreatingArchive] = useState(false);

  const handleManualBackup = async () => {
    setCreating(true);
    try {
      await onCreateBackup(
        'Manual',
        manualLabel.trim() || `Backup Manual (${new Date().toISOString().slice(0, 10)})`,
      );
      setManualLabel('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membuat backup.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const ensureDriveToken = async (): Promise<string | null> => {
    if (accessToken) return accessToken;
    setConnectingDrive(true);
    try {
      return await onConnectDrive();
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleLoadDriveBackups = async (overrideToken?: string) => {
    const token = overrideToken || (await ensureDriveToken());
    if (!token) return;
    setLoadingDriveList(true);
    try {
      const files = await listDatabaseBackupsFromDrive(token);
      setDriveFiles(files);
      onNotify(
        files.length > 0
          ? `${files.length} file backup ditemukan di Google Drive.`
          : 'Folder Backups Database siap di Google Drive (belum ada file backup).',
        'info',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat daftar backup Drive.', 'error');
    } finally {
      setLoadingDriveList(false);
    }
  };

  const handleUploadRecordToDrive = async (bkp: DatabaseBackupRecord) => {
    const token = await ensureDriveToken();
    if (!token) return;
    setUploadingDriveId(bkp.id);
    try {
      const content = JSON.stringify(
        {
          id: bkp.id,
          label: bkp.label,
          checksum: bkp.checksum,
          createdAt: bkp.createdAt,
          payloadJson: bkp.payloadJson,
        },
        null,
        2,
      );
      const fileName = `backup-al-ikhlash-${bkp.createdAt.slice(0, 10)}-${bkp.checksum}.json`;
      const uploaded = await uploadDatabaseBackupToDrive(token, fileName, content);
      await onAttachDriveBackup(bkp.id, uploaded.id, uploaded.webViewLink || '');
      onNotify(`Backup "${bkp.label}" berhasil diunggah ke Google Drive.`, 'success');
      await handleLoadDriveBackups(token);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah backup ke Google Drive.', 'error');
    } finally {
      setUploadingDriveId(null);
    }
  };

  const handleRestoreFromDrive = async (file: DriveFileItem) => {
    const token = await ensureDriveToken();
    if (!token) return;
    setLoadingDriveList(true);
    try {
      const text = await downloadDriveFileText(token, file.id);
      const parsedWrapper = JSON.parse(text) as { payloadJson?: string; checksum?: string };
      const rawPayload = parsedWrapper.payloadJson ?? text;
      const check = validateBackupPayload(rawPayload, parsedWrapper.checksum);
      if (!check.ok) {
        onNotify(`Backup Drive tidak valid: ${check.error}`, 'error');
        return;
      }
      setRestoreTarget({
        label: `Google Drive: ${file.name} (${check.totalRecords} data)`,
        payloadJson: rawPayload,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunduh file backup dari Drive.', 'error');
    } finally {
      setLoadingDriveList(false);
    }
  };

  const handleDryRunTest = async (bkp: DatabaseBackupRecord) => {
    const check = validateBackupPayload(bkp.payloadJson, bkp.checksum);
    await onTestBackup(bkp.id, check.ok);
    if (check.ok) {
      onNotify(
        `Uji restore berhasil: ${check.totalRecords} data terverifikasi (checksum ${check.checksum}).`,
        'success',
      );
    } else {
      onNotify(`Uji restore gagal: ${check.error}`, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsedWrapper = JSON.parse(text) as { payloadJson?: string; checksum?: string };
      const rawPayload = parsedWrapper.payloadJson ?? text;
      const check = validateBackupPayload(rawPayload, parsedWrapper.checksum);
      if (!check.ok) {
        onNotify(`File backup tidak valid: ${check.error}`, 'error');
        return;
      }
      setRestoreTarget({
        label: `Impor File Offline: ${file.name} (${check.totalRecords} data)`,
        payloadJson: rawPayload,
      });
    } catch {
      onNotify('Gagal membaca file JSON backup. Pastikan format file benar.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingArchive(true);
    try {
      await onCreateAcademicArchive(
        archiveYear.trim() || settings.activeAcademicYear,
        archiveSemester,
        archiveLabel.trim() || `Arsip Akademik ${archiveYear} (${archiveSemester})`,
      );
      setArchiveLabel('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membuat arsip tahunan.', 'error');
    } finally {
      setCreatingArchive(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Backup Database &amp; Arsip Akademik Tahunan
          </h2>
          <p className="text-sm text-[#546E7A]">
            Pencadangan konsisten dengan verifikasi checksum, uji pemulihan aman, dan arsip tahunan
            yang tidak menghapus data lama.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[#CFD8DC] bg-white p-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('backup')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'backup' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <DatabaseBackup className="h-3.5 w-3.5 shrink-0" />
            Backup Database ({backups.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('arsip')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'arsip' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <Archive className="h-3.5 w-3.5 shrink-0" />
            Arsip Tahunan ({academicArchives.length})
          </button>
        </div>
      </div>

      {tab === 'backup' && (
        <div className="space-y-5">
          {/* Backup Manual & Jadwal Otomatis */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[#546E7A]" />
                <h3 className="text-sm font-semibold text-[#263238]">
                  Backup Manual &amp; Impor Offline
                </h3>
              </div>
              <p className="text-xs text-[#546E7A]">
                Menyimpan snapshot seluruh database (siswa, nilai, tahfiz, Ummi, diniyah, buku
                induk, rapor, laporan guru, dan metadata dokumen Google Drive).
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={manualLabel}
                  onChange={(e) => setManualLabel(e.target.value)}
                  placeholder="Label backup (misal: Sebelum Ujian Akhir)"
                  className="flex-1 rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={creating}
                  onClick={handleManualBackup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F] whitespace-nowrap"
                >
                  <DatabaseBackup className="h-3.5 w-3.5" />
                  {creating ? 'Memproses...' : 'Buat Backup Sekarang'}
                </button>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#ECEFF1] text-xs">
                <span className="text-[#78909C]">Punya file backup JSON lokal?</span>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Impor &amp; Pulihkan JSON
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#546E7A]" />
                <h3 className="text-sm font-semibold text-[#263238]">
                  Jadwal Backup Otomatis
                </h3>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#263238] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSchedule.enabled}
                  onChange={(e) =>
                    setDraftSchedule((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#546E7A]"
                />
                Aktifkan backup otomatis terjadwal dengan notifikasi kegagalan
              </label>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#546E7A] mb-1">Interval (Jam)</label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={draftSchedule.intervalHours}
                    onChange={(e) =>
                      setDraftSchedule((prev) => ({
                        ...prev,
                        intervalHours: Math.max(1, Number(e.target.value) || 24),
                      }))
                    }
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] mb-1">Batas Simpan (Riwayat)</label>
                  <input
                    type="number"
                    min={3}
                    max={50}
                    value={draftSchedule.retentionCount}
                    onChange={(e) =>
                      setDraftSchedule((prev) => ({
                        ...prev,
                        retentionCount: Math.max(3, Number(e.target.value) || 10),
                      }))
                    }
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#78909C]">
                  Terakhir berjalan:{' '}
                  {schedule.lastRunAt ? schedule.lastRunAt.slice(0, 16).replace('T', ' ') : 'Belum ada'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveBackupSchedule(draftSchedule);
                    onNotify('Pengaturan jadwal backup otomatis diperbarui.', 'success');
                  }}
                  className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  Simpan Jadwal
                </button>
              </div>
            </div>
          </div>

          {/* Backup & Restore Google Drive */}
          <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <FolderSync className="h-4 w-4 text-[#546E7A]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#263238]">
                    Backup Database ke Google Drive
                  </h3>
                  <p className="text-xs text-[#546E7A]">
                    Simpan &amp; pulihkan salinan JSON terverifikasi langsung di folder{' '}
                    <span className="font-mono text-[#37474F]">
                      AL IKHLASH ACADEMIC SYSTEM / Backups Database
                    </span>
                    .
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    accessToken
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {accessToken ? 'Google Drive Terhubung' : 'Belum Terhubung'}
                </span>
                {!accessToken ? (
                  <button
                    type="button"
                    disabled={connectingDrive}
                    onClick={() => void ensureDriveToken()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    {connectingDrive ? 'Menghubungkan...' : 'Hubungkan Google Drive'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={loadingDriveList}
                      onClick={() => void handleLoadDriveBackups()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-1.5 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingDriveList ? 'animate-spin' : ''}`} />
                      Muat Daftar Drive
                    </button>
                    {backups[0] && backups[0].status === 'Berhasil' && (
                      <button
                        type="button"
                        disabled={Boolean(uploadingDriveId)}
                        onClick={() => void handleUploadRecordToDrive(backups[0])}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        {uploadingDriveId === backups[0].id
                          ? 'Mengunggah...'
                          : 'Unggah Backup Terbaru'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {driveFiles.length > 0 && (
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3 space-y-2">
                <p className="text-[11px] font-medium text-[#37474F]">
                  File Backup di Google Drive ({driveFiles.length})
                </p>
                <div className="divide-y divide-[#CFD8DC]">
                  {driveFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[#263238]">{f.name}</p>
                        <p className="text-[11px] text-[#78909C]">
                          {f.modifiedTime ? f.modifiedTime.slice(0, 16).replace('T', ' ') : '-'}
                          {f.size ? ` · ${(Number(f.size) / 1024).toFixed(1)} KB` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {f.webViewLink && (
                          <a
                            href={f.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Buka
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRestoreFromDrive(f)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#546E7A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#37474F]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Pulihkan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Riwayat Backup */}
          <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#263238]">Riwayat Backup &amp; Pemulihan</h3>
            {backups.length === 0 ? (
              <p className="text-xs text-[#78909C]">Belum ada riwayat backup database.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#ECEFF1] text-[#37474F]">
                    <tr>
                      <th className="p-2.5">Waktu &amp; Label</th>
                      <th className="p-2.5">Tipe</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Data / Ukuran</th>
                      <th className="p-2.5">Checksum / Uji</th>
                      <th className="p-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF1]">
                    {backups.map((b) => (
                      <tr key={b.id}>
                        <td className="p-2.5">
                          <p className="font-medium text-[#263238]">{b.label}</p>
                          <p className="text-[11px] font-mono text-[#78909C]">
                            {b.createdAt.slice(0, 16).replace('T', ' ')} · {b.createdBy}
                          </p>
                        </td>
                        <td className="p-2.5 text-[#546E7A]">{b.type}</td>
                        <td className="p-2.5">
                          {b.status === 'Berhasil' ? (
                            <span className="inline-flex items-center gap-1 text-[#2E7D32] font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Berhasil
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#EF5350] font-medium">
                              <XCircle className="h-3.5 w-3.5" />
                              Gagal
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-mono text-[#546E7A]">
                          {b.totalRecords} rec · {(b.sizeBytes / 1024).toFixed(1)} KB
                        </td>
                        <td className="p-2.5">
                          <p className="font-mono text-[11px] text-[#37474F]">{b.checksum}</p>
                          {b.lastRestoreTestAt && (
                            <p
                              className={`text-[10px] ${
                                b.lastRestoreTestOk ? 'text-[#2E7D32]' : 'text-[#EF5350]'
                              }`}
                            >
                              Uji: {b.lastRestoreTestOk ? 'Lulus' : 'Gagal'} (
                              {b.lastRestoreTestAt.slice(0, 10)})
                            </p>
                          )}
                        </td>
                        <td className="p-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDryRunTest(b)}
                              className="rounded-lg border border-[#CFD8DC] bg-white px-2 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                            >
                              Uji Restore
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadJsonFile(
                                  JSON.stringify(
                                    {
                                      id: b.id,
                                      label: b.label,
                                      checksum: b.checksum,
                                      createdAt: b.createdAt,
                                      payloadJson: b.payloadJson,
                                    },
                                    null,
                                    2,
                                  ),
                                  `backup-al-ikhlash-${b.createdAt.slice(0, 10)}-${b.checksum}`,
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                            >
                              <Download className="h-3 w-3" />
                              JSON
                            </button>
                            {b.status === 'Berhasil' && (
                              b.driveLink ? (
                                <a
                                  href={b.driveLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Drive
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  disabled={uploadingDriveId === b.id}
                                  onClick={() => void handleUploadRecordToDrive(b)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#CFD8DC] bg-white px-2 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1] disabled:opacity-60"
                                >
                                  <CloudUpload className="h-3 w-3" />
                                  {uploadingDriveId === b.id ? '...' : 'Drive'}
                                </button>
                              )
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setRestoreTarget({ label: b.label, payloadJson: b.payloadJson })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#546E7A] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#37474F]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Pulihkan
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'arsip' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateArchive}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-[#263238]">
              Buat Arsip Akademik Tahunan Baru
            </h3>
            <p className="text-xs text-[#546E7A]">
              Mengarsipkan ringkasan data siswa, nilai, tahfiz, metode Ummi, diniyah, dokumen,
              rapor, dan laporan bulanan guru untuk periode terpilih tanpa menghapus data lama.
            </p>
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                value={archiveYear}
                onChange={(e) => setArchiveYear(e.target.value)}
                placeholder="2026/2027"
                className="rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs font-mono"
              />
              <select
                value={archiveSemester}
                onChange={(e) => setArchiveSemester(e.target.value as 'Ganjil' | 'Genap')}
                className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
              <input
                type="text"
                value={archiveLabel}
                onChange={(e) => setArchiveLabel(e.target.value)}
                placeholder="Label arsip (opsional)"
                className="rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={creatingArchive}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
              >
                <Archive className="h-3.5 w-3.5" />
                {creatingArchive ? 'Mengarsipkan...' : 'Simpan Arsip'}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#263238]">Daftar Arsip Akademik Tahunan</h3>
            {academicArchives.length === 0 ? (
              <p className="text-xs text-[#78909C]">Belum ada arsip akademik tahunan.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {academicArchives.map((arc) => (
                  <div
                    key={arc.id}
                    className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#263238]">{arc.label}</p>
                        <p className="text-[11px] font-mono text-[#78909C]">
                          {arc.academicYear} · {arc.semester} · Diarsipkan{' '}
                          {arc.archivedAt.slice(0, 10)}
                        </p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            downloadJsonFile(
                              arc.summaryJson,
                              `arsip-${arc.academicYear.replace('/', '-')}-${arc.semester}`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] bg-white px-2 py-1 text-[11px] text-[#37474F] hover:bg-[#ECEFF1]"
                        >
                          <FileJson className="h-3 w-3" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportRowsToExcel(
                              [
                                {
                                  Periode: `${arc.academicYear} ${arc.semester}`,
                                  Label: arc.label,
                                  Siswa: arc.studentCount,
                                  NilaiAkademik: arc.gradeCount,
                                  Tahfiz: arc.tahfizCount,
                                  Ummi: arc.ummiCount,
                                  Diniyah: arc.diniyahCount,
                                  Dokumen: arc.documentCount,
                                  Rapor: arc.reportCount,
                                  LaporanGuru: arc.monthlyReportCount,
                                  DiarsipkanOleh: arc.archivedBy,
                                },
                              ],
                              `arsip-${arc.academicYear.replace('/', '-')}-${arc.semester}`,
                              'Arsip Akademik',
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] bg-white px-2 py-1 text-[11px] text-[#37474F] hover:bg-[#ECEFF1]"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          Excel
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 pt-1 text-center">
                      {[
                        ['Siswa', arc.studentCount],
                        ['Nilai', arc.gradeCount],
                        ['Tahfiz', arc.tahfizCount],
                        ['Ummi', arc.ummiCount],
                        ['Diniyah', arc.diniyahCount],
                        ['Dokumen', arc.documentCount],
                        ['Rapor', arc.reportCount],
                        ['Lap. Guru', arc.monthlyReportCount],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded bg-white border border-[#CFD8DC] p-1.5">
                          <p className="text-[10px] text-[#78909C]">{k}</p>
                          <p className="font-mono font-semibold text-[#263238]">{v}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Pulihkan Database dari Backup?"
        description={
          restoreTarget
            ? `Sistem akan otomatis membuat backup keselamatan "Pra-Pemulihan" terlebih dahulu, lalu memulihkan seluruh data dari "${restoreTarget.label}". Lanjutkan?`
            : ''
        }
        confirmLabel="Ya, Pulihkan Database"
        destructive
        onCancel={() => setRestoreTarget(null)}
        onConfirm={async () => {
          if (!restoreTarget) return;
          await onRestoreBackup(restoreTarget.payloadJson, restoreTarget.label);
          setRestoreTarget(null);
        }}
      />
    </div>
  );
};
