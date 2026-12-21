import React, { useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderPlus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LearningDocument, SchoolSettings } from '../types';
import {
  deleteDriveFile,
  ensureSchoolDriveStructure,
  listDriveFiles,
  uploadFileToDrive,
  type DriveFileItem,
} from '../lib/googleWorkspace';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface DocumentsDriveViewProps {
  documents: LearningDocument[];
  settings: SchoolSettings;
  actorName: string;
  accessToken: string | null;
  onSaveDoc: (doc: LearningDocument) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
  onReconnectGoogle: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const DOC_FIELDS = ['Akademik', 'Tahfiz', 'Metode Ummi', 'Diniyah', 'Laporan Guru'];
const DOC_TYPES = ['RPP / Modul Ajar', 'Silabus', 'LKPD', 'Soal Ujian', 'Materi PDF', 'Rekap Nilai'];

export const DocumentsDriveView: React.FC<DocumentsDriveViewProps> = ({
  documents,
  settings,
  actorName,
  accessToken,
  onSaveDoc,
  onDeleteDoc,
  onReconnectGoogle,
  onNotify,
}) => {
  const [tab, setTab] = useState<'drive' | 'ai_analyze'>('drive');
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docField, setDocField] = useState('Akademik');
  const [docType, setDocType] = useState(DOC_TYPES[0]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [deleteLocalTarget, setDeleteLocalTarget] = useState<LearningDocument | null>(null);
  const [deleteDriveTarget, setDeleteDriveTarget] = useState<DriveFileItem | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // AI document analysis state (server-side gemini-helium)
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [aiQuestion, setAiQuestion] = useState(
    'Ringkas poin utama, kompetensi pembelajaran, dan rekomendasi tindak lanjut untuk guru.',
  );
  const [highThinking, setHighThinking] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleLoadDrive = async () => {
    if (!accessToken) {
      onNotify('Silakan hubungkan ulang akun Google untuk mengakses Drive.', 'error');
      return;
    }
    setLoadingDrive(true);
    try {
      const files = await listDriveFiles(accessToken, activeFolderId ?? undefined);
      setDriveFiles(files);
      onNotify(`Berhasil memuat ${files.length} berkas dari Google Drive.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat berkas Drive.', 'error');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleSetupFolders = async () => {
    if (!accessToken) {
      onNotify('Hubungkan akun Google terlebih dahulu.', 'error');
      return;
    }
    setLoadingDrive(true);
    try {
      const res = await ensureSchoolDriveStructure(
        accessToken,
        settings.activeAcademicYear,
        settings.activeSemester,
      );
      setActiveFolderId(res.semesterFolderId);
      const files = await listDriveFiles(accessToken, res.semesterFolderId);
      setDriveFiles(files);
      onNotify(
        `Struktur folder "${settings.activeAcademicYear} / Semester ${settings.activeSemester}" siap digunakan di Google Drive.`,
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyiapkan folder Drive.', 'error');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      onNotify('Pilih berkas terlebih dahulu.', 'error');
      return;
    }
    setLoadingDrive(true);
    try {
      let driveFileId: string | undefined;
      let driveLink: string | undefined;

      if (accessToken) {
        const uploaded = await uploadFileToDrive(
          accessToken,
          selectedFile,
          activeFolderId ?? undefined,
        );
        driveFileId = uploaded.id;
        driveLink = uploaded.webViewLink;
        setDriveFiles((prev) => [uploaded, ...prev]);
      }

      await onSaveDoc({
        id: `doc_${Date.now().toString(36)}`,
        title: docTitle.trim() || selectedFile.name,
        docType,
        field: docField,
        academicYear: settings.activeAcademicYear,
        semester: settings.activeSemester,
        teacherName: actorName,
        driveFileId,
        driveLink,
        mimeType: selectedFile.type || 'application/octet-stream',
        createdAt: new Date().toISOString(),
        ownerId: '',
      });
      setDocTitle('');
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = '';
      onNotify(
        accessToken
          ? 'Berkas berhasil diunggah ke Google Drive dan dicatat di sistem.'
          : 'Metadata dokumen dicatat lokal (login Google ulang untuk mengunggah fisik ke Drive).',
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.', 'error');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleAnalyzeWithAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiFile) {
      setAiError('Pilih berkas dokumen atau gambar terlebih dahulu.');
      return;
    }
    if (aiFile.size > 12 * 1024 * 1024) {
      setAiError('Ukuran berkas maksimal 12 MB.');
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setAiResult(null);

    try {
      const isTextLike =
        aiFile.type.startsWith('text/') ||
        aiFile.name.endsWith('.csv') ||
        aiFile.name.endsWith('.txt') ||
        aiFile.name.endsWith('.md');

      let payload: Record<string, unknown>;
      if (isTextLike) {
        const textContent = await aiFile.text();
        payload = {
          fileName: aiFile.name,
          mimeType: aiFile.type || 'text/plain',
          textContent,
          question: aiQuestion,
          highThinking,
        };
      } else {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            resolve(raw.includes(',') ? raw.split(',')[1] : raw);
          };
          reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
          reader.readAsDataURL(aiFile);
        });
        payload = {
          fileName: aiFile.name,
          mimeType: aiFile.type || 'application/pdf',
          base64Data,
          question: aiQuestion,
          highThinking,
        };
      }

      const res = await fetch('/api/ai/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal menganalisis dokumen.');
      setAiResult(json.analysis ?? 'Tidak ada hasil analisis.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menganalisis berkas.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Dokumen Pembelajaran &amp; Google Drive
          </h2>
          <p className="text-sm text-[#546E7A]">
            Arsip terstruktur per tahun ajaran, unggah berkas ke Google Drive, dan analisis isi dokumen.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('drive')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'drive' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            Arsip &amp; Google Drive
          </button>
          <button
            type="button"
            onClick={() => setTab('ai_analyze')}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'ai_analyze'
                ? 'bg-[#546E7A] text-white'
                : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Analisis Dokumen
          </button>
        </div>
      </div>

      {tab === 'drive' ? (
        <div className="space-y-5">
          {/* Drive toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFD8DC] bg-white p-4">
            <div className="text-xs text-[#546E7A]">
              <p className="font-semibold text-[#263238]">
                Status Google Drive:{' '}
                <span className={accessToken ? 'text-[#2E7D32]' : 'text-[#E65100]'}>
                  {accessToken ? 'Terhubung' : 'Perlu Autentikasi Ulang'}
                </span>
              </p>
              <p className="mt-0.5">
                Struktur otomatis: AL IKHLASH ACADEMIC SYSTEM / {settings.activeAcademicYear} /
                Semester {settings.activeSemester}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!accessToken ? (
                <button
                  type="button"
                  onClick={onReconnectGoogle}
                  className="rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
                >
                  Hubungkan Google Drive
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleSetupFolders}
                    disabled={loadingDrive}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Siapkan Folder Sekolah
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDrive}
                    disabled={loadingDrive}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
                    Muat Berkas Drive
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {/* Upload form */}
            <form
              onSubmit={handleUploadDoc}
              className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3 h-fit"
            >
              <h3 className="text-sm font-semibold text-[#263238]">Unggah Dokumen Baru</h3>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Judul Dokumen
                </label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="misal: Modul Ajar Fikih Kelas 5"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Bidang</label>
                  <select
                    value={docField}
                    onChange={(e) => setDocField(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs text-[#263238]"
                  >
                    {DOC_FIELDS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Jenis</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs text-[#263238]"
                  >
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Pilih Berkas
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-[#546E7A] file:mr-2 file:rounded-md file:border-0 file:bg-[#ECEFF1] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#37474F]"
                />
              </div>
              <button
                type="submit"
                disabled={loadingDrive || !selectedFile}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {loadingDrive ? 'Mengunggah...' : 'Simpan & Unggah'}
              </button>
            </form>

            {/* Lists */}
            <div className="lg:col-span-2 space-y-4">
              <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#263238] mb-3">
                  Indeks Dokumen Sekolah ({documents.length})
                </h3>
                {documents.length === 0 ? (
                  <p className="text-xs text-[#78909C]">
                    Belum ada dokumen yang dicatat pada semester ini.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECEFF1]">
                    {documents.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#263238]">{d.title}</p>
                          <p className="text-xs text-[#78909C]">
                            {d.field} · {d.docType} · {d.teacherName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {d.driveLink && (
                            <a
                              href={d.driveLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-[#CFD8DC] px-2 py-1 text-[11px] font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                            >
                              Buka
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteLocalTarget(d)}
                            aria-label={`Hapus catatan ${d.title}`}
                            className="rounded-md p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {driveFiles.length > 0 && (
                <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#263238] mb-3">
                    Berkas Langsung di Google Drive ({driveFiles.length})
                  </h3>
                  <div className="divide-y divide-[#ECEFF1]">
                    {driveFiles.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 text-[#546E7A] shrink-0" />
                          <span className="truncate text-xs font-medium text-[#263238]">
                            {f.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {f.webViewLink && (
                            <a
                              href={f.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-medium text-[#1565C0] hover:underline"
                            >
                              Lihat
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteDriveTarget(f)}
                            className="rounded p-1 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                            aria-label={`Hapus file Drive ${f.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleAnalyzeWithAI}
            className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#263238]">
                Asisten Analisis Dokumen Pembelajaran
              </h3>
              <p className="mt-0.5 text-xs text-[#78909C]">
                Mendukung PDF, DOCX, XLSX, PPTX, TXT, CSV, serta gambar PNG/JPEG/WEBP (maks 12 MB).
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">
                Unggah Dokumen / Foto Soal
              </label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,image/png,image/jpeg,image/webp"
                onChange={(e) => setAiFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-[#546E7A] file:mr-2 file:rounded-md file:border-0 file:bg-[#ECEFF1] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#37474F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#37474F] mb-1">
                Instruksi / Pertanyaan Analisis
              </label>
              <textarea
                rows={4}
                required
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#546E7A]">
              <input
                type="checkbox"
                checked={highThinking}
                onChange={(e) => setHighThinking(e.target.checked)}
                className="rounded border-[#CFD8DC]"
              />
              Aktifkan analisis mendalam untuk dokumen kompleks
            </label>
            <button
              type="submit"
              disabled={aiLoading || !aiFile}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#546E7A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {aiLoading ? 'Menganalisis dokumen...' : 'Analisis Dokumen'}
            </button>
            <p className="text-[11px] text-[#78909C] leading-relaxed">
              Catatan: fitur pembuatan gambar resolusi tinggi memerlukan konfigurasi kunci API
              berbayar pada Settings &gt; Secrets sehingga dinonaktifkan pada mode standar ini.
            </p>
          </form>

          <div className="rounded-xl border border-[#CFD8DC] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#263238] mb-3">Hasil Analisis</h3>
            {aiError && (
              <div className="rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 p-3 text-xs text-[#B71C1C]">
                {aiError}
              </div>
            )}
            {aiResult ? (
              <div className="prose-sm whitespace-pre-wrap text-sm leading-relaxed text-[#263238]">
                {aiResult}
              </div>
            ) : (
              !aiError && (
                <p className="text-xs text-[#78909C]">
                  Hasil ringkasan dan rekomendasi dari dokumen yang diunggah akan tampil di sini.
                </p>
              )
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteLocalTarget)}
        title="Hapus Catatan Dokumen"
        description={`Hapus indeks "${deleteLocalTarget?.title ?? ''}" dari basis data sekolah?`}
        confirmLabel="Hapus"
        destructive
        onCancel={() => setDeleteLocalTarget(null)}
        onConfirm={async () => {
          if (!deleteLocalTarget) return;
          try {
            await onDeleteDoc(deleteLocalTarget.id);
            onNotify('Catatan dokumen dihapus.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus dokumen.', 'error');
          } finally {
            setDeleteLocalTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteDriveTarget)}
        title="Hapus File di Google Drive"
        description={`File "${deleteDriveTarget?.name ?? ''}" akan dihapus permanen dari Google Drive Anda. Lanjutkan?`}
        confirmLabel="Hapus dari Drive"
        destructive
        onCancel={() => setDeleteDriveTarget(null)}
        onConfirm={async () => {
          if (!deleteDriveTarget || !accessToken) return;
          try {
            await deleteDriveFile(accessToken, deleteDriveTarget.id);
            setDriveFiles((prev) => prev.filter((x) => x.id !== deleteDriveTarget.id));
            onNotify('Berkas dihapus dari Google Drive.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus dari Drive.', 'error');
          } finally {
            setDeleteDriveTarget(null);
          }
        }}
      />
    </div>
  );
};
