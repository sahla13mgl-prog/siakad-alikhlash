import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  QrCode,
  Pencil,
  Trash2,
  Download,
  Printer,
  X,
  FileSpreadsheet,
  Upload,
  FileDown,
  MessageCircle,
} from 'lucide-react';
import type { ClassRoom, ManagedUser, Student } from '../types';
import { makeId } from '../lib/schoolStore';
import { exportRowsToCSV, exportRowsToExcel, readSpreadsheetRows } from '../utils/export';
import { buildStudentTemplateRows, parseStudentImportRows } from '../utils/studentImport';
import {
  downloadStudentQrCardsPdf,
  renderQrCodeDataUrl,
} from '../utils/studentCardPdf';
import {
  buildWhatsAppCredentialsMessage,
  buildWhatsAppDirectUrl,
  getStudentCredentials,
  loadPreferredWhatsAppMode,
} from '../utils/schoolUtils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { WhatsAppBulkModal, type WhatsAppRecipient } from '../components/WhatsAppBulkModal';
import schoolCrestLogo from '../assets/images/school_crest_logo_1797677320044.jpg';

interface StudentsViewProps {
  students: Student[];
  classes: ClassRoom[];
  managedUsers?: ManagedUser[];
  schoolName: string;
  schoolLogoUrl?: string;
  academicYear?: string;
  onSave: (student: Student) => Promise<void>;
  onImportStudents?: (students: Student[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const emptyStudent = (ownerId = ''): Student => ({
  id: '',
  nis: '',
  nisn: '',
  name: '',
  gender: 'L',
  birthPlaceDate: '',
  address: '',
  classId: '',
  className: '',
  tahfizGroup: '',
  ummiGroup: '',
  entryYear: '2026',
  status: 'Aktif',
  fatherName: '',
  motherName: '',
  parentPhone: '',
  parentEmail: '',
  guardianName: '',
  notes: '',
  ownerId,
});

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  classes,
  managedUsers = [],
  schoolName,
  schoolLogoUrl,
  academicYear,
  onSave,
  onImportStudents,
  onDelete,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [editing, setEditing] = useState<Student | null>(null);
  const [qrStudent, setQrStudent] = useState<Student | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [previewQrDataUrl, setPreviewQrDataUrl] = useState<string>('');
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showWaModal, setShowWaModal] = useState(false);
  const [pdfClassScope, setPdfClassScope] = useState<string>('ALL');
  const [pdfActiveOnly, setPdfActiveOnly] = useState<boolean>(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    importedCount: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const studentWaRecipients: WhatsAppRecipient[] = students.map((s) => {
    const creds = getStudentCredentials(s, managedUsers);
    return {
      id: s.id,
      name: s.name,
      subtitle: `${s.className} · ${s.fatherName || s.motherName || 'Wali Murid'}`,
      group: s.className,
      phone: s.parentPhone || '',
      username: creds.username,
      password: creds.password,
    };
  });

  const effectiveLogo = schoolLogoUrl || schoolCrestLogo;

  useEffect(() => {
    if (!qrStudent) {
      setQrDataUrl('');
      return;
    }
    renderQrCodeDataUrl(qrStudent, 220)
      .then(setQrDataUrl)
      .catch((err) => console.error('QR generation failed:', err));
  }, [qrStudent]);

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    const matchText =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.nis.toLowerCase().includes(q) ||
      s.nisn.toLowerCase().includes(q) ||
      s.parentPhone.toLowerCase().includes(q);
    const matchClass = classFilter === 'Semua' || s.className === classFilter;
    const matchStatus = statusFilter === 'Semua' || s.status === statusFilter;
    return matchText && matchClass && matchStatus;
  });

  const classOptions = Array.from(
    new Set([...classes.map((c) => c.name), ...students.map((s) => s.className)].filter(Boolean)),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || (!editing.nisn.trim() && !editing.nis.trim()) || !editing.className.trim()) {
      setFormError('Nama Lengkap, minimal NISN atau NIS, dan Kelas wajib diisi.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const matchedClass = classes.find((c) => c.name === editing.className.trim());
      const finalNis = editing.nis.trim() || editing.nisn.trim();
      await onSave({
        ...editing,
        id: editing.id || makeId('stu'),
        nis: finalNis,
        nisn: editing.nisn.trim(),
        name: editing.name.trim(),
        className: editing.className.trim(),
        classId: matchedClass?.id ?? editing.classId ?? '',
      });
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    exportRowsToExcel(
      buildStudentTemplateRows(classes[0]?.name || 'Kelas 1 Abu Bakar'),
      'template-import-siswa-al-ikhlash.xlsx',
      'Template Siswa',
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportFeedback(null);
    try {
      const rawRows = await readSpreadsheetRows(file);
      const parsed = parseStudentImportRows(rawRows, classes, students[0]?.ownerId || '', students);
      if (parsed.students.length > 0) {
        if (onImportStudents) {
          await onImportStudents(parsed.students);
        } else {
          for (const stu of parsed.students) {
            await onSave(stu);
          }
        }
      }
      setImportFeedback({
        importedCount: parsed.students.length,
        skipped: parsed.skipped,
        errors: parsed.errors,
      });
    } catch (err) {
      setImportFeedback({
        importedCount: 0,
        skipped: 0,
        errors: [err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.'],
      });
    } finally {
      setImporting(false);
    }
  };

  const handleExportExcel = () => {
    exportRowsToExcel(
      filtered.map((s) => ({
        NIS: s.nis,
        NISN: s.nisn,
        Nama: s.name,
        JK: s.gender,
        Kelas: s.className,
        'Kelompok Tahfiz': s.tahfizGroup || '-',
        'Kelompok Ummi': s.ummiGroup || '-',
        'Nama Ayah': s.fatherName,
        'Nama Ibu': s.motherName,
        'HP Ortu': s.parentPhone,
        Status: s.status,
      })),
      'data-siswa-al-ikhlash.xlsx',
      'Data Siswa',
    );
  };

  const handleExportCSV = () => {
    exportRowsToCSV(
      filtered.map((s) => ({
        NIS: s.nis,
        NISN: s.nisn,
        Nama: s.name,
        JK: s.gender,
        Kelas: s.className,
        'HP Ortu': s.parentPhone,
        Status: s.status,
      })),
      'data-siswa-al-ikhlash.csv',
    );
  };

  const pdfTargetStudents = students.filter((s) => {
    if (pdfClassScope !== 'ALL' && s.className !== pdfClassScope) return false;
    if (pdfActiveOnly && s.status !== 'Aktif') return false;
    return true;
  });

  const previewStudent = pdfTargetStudents[0];

  useEffect(() => {
    if (!showPdfModal || !previewStudent) {
      setPreviewQrDataUrl('');
      return;
    }
    renderQrCodeDataUrl(previewStudent, 180)
      .then(setPreviewQrDataUrl)
      .catch((err) => console.error('Preview QR failed:', err));
  }, [showPdfModal, previewStudent?.id, previewStudent?.nis, previewStudent?.nisn, previewStudent?.name]);

  const handleDownloadQrPdf = async (list: Student[], scopeLabel: string) => {
    if (list.length === 0) {
      setPdfFeedback('Tidak ada siswa sesuai filter untuk dibuatkan kartu QR Code.');
      return;
    }
    setGeneratingPdf(true);
    setPdfFeedback(null);
    try {
      const slug = scopeLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      await downloadStudentQrCardsPdf({
        students: list,
        schoolName,
        schoolLogoUrl: effectiveLogo,
        academicYear,
        filename: `kartu-qr-code-siswa-${slug || 'semua'}.pdf`,
      });
      setPdfFeedback(`PDF berisi ${list.length} kartu QR Code siswa berhasil diunduh.`);
    } catch (err) {
      setPdfFeedback(err instanceof Error ? err.message : 'Gagal membuat file PDF kartu QR Code.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#263238]">Data Induk Siswa</h1>
          <p className="text-xs text-[#78909C]">
            Kelola data peserta didik, orang tua, serta kartu identitas QR Code untuk absensi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <Download className="h-3.5 w-3.5" />
            Template Excel
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#546E7A] bg-[#ECEFF1]/60 px-3 py-2 text-xs font-medium text-[#263238] hover:bg-[#ECEFF1] disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {importing ? 'Mengimpor...' : 'Import Excel'}
          </button>
          <button
            type="button"
            onClick={() => setShowWaModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E7D32] bg-[#E8F5E9] px-3 py-2 text-xs font-medium text-[#1B5E20] hover:bg-[#C8E6C9]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Kirim WA Akun
          </button>
          <button
            type="button"
            onClick={() => {
              setPdfFeedback(null);
              setPdfClassScope(classFilter === 'Semua' ? 'ALL' : classFilter);
              setShowPdfModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#546E7A] bg-white px-3 py-2 text-xs font-medium text-[#263238] hover:bg-[#ECEFF1]"
          >
            <QrCode className="h-3.5 w-3.5" />
            Kartu QR Code PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setEditing(emptyStudent());
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
          >
            <Plus className="h-4 w-4" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {importFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs space-y-1 ${
            importFeedback.importedCount > 0
              ? 'border-[#66BB6A]/40 bg-[#66BB6A]/10 text-[#1B5E20]'
              : 'border-[#EF5350]/40 bg-[#EF5350]/10 text-[#B71C1C]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">
              Hasil Import: {importFeedback.importedCount} siswa berhasil ditambahkan
              {importFeedback.skipped > 0 ? `, ${importFeedback.skipped} baris dilewati` : ''}.
              {importFeedback.importedCount > 0
                ? ' Akun login dibuat otomatis (NISN/NIS, password awal: sdqu2026).'
                : ''}
            </p>
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              className="text-[11px] font-medium underline shrink-0"
            >
              Tutup
            </button>
          </div>
          {importFeedback.errors.length > 0 && (
            <ul className="list-disc pl-5 text-[11px] text-[#B71C1C] space-y-0.5 max-h-24 overflow-y-auto">
              {importFeedback.errors.slice(0, 8).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 rounded-xl border border-[#CFD8DC] bg-white p-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78909C]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa, NIS, NISN, atau nomor HP..."
            aria-label="Cari siswa"
            className="w-full rounded-lg border border-[#CFD8DC] py-2 pl-9 pr-3 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter kelas"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
        >
          <option value="Semua">Semua Kelas</option>
          {classOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter status siswa"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238] focus:border-[#546E7A] focus:outline-none"
        >
          <option value="Semua">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Nonaktif">Nonaktif</option>
          <option value="Lulus">Lulus</option>
          <option value="Pindah">Pindah</option>
        </select>
      </div>

      {/* Data Table / Responsive Cards */}
      <div className="overflow-hidden rounded-xl border border-[#CFD8DC] bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#263238]">Belum ada data siswa</p>
            <p className="mt-1 text-xs text-[#78909C]">
              Tambahkan siswa baru atau sesuaikan kata kunci pencarian Anda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#CFD8DC] bg-[#ECEFF1]/60 text-xs font-semibold text-[#37474F]">
                <tr>
                  <th className="px-4 py-3">NIS / NISN</th>
                  <th className="px-4 py-3">Nama Lengkap</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3 hidden md:table-cell">Tahfiz / Ummi</th>
                  <th className="px-4 py-3 hidden lg:table-cell">Kontak Ortu</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF1]">
                {filtered.map((student) => (
                  <tr key={student.id} className="hover:bg-[#F5F7FA]">
                    <td className="px-4 py-3 font-mono text-xs text-[#546E7A] tabular-nums whitespace-nowrap">
                      <div>{student.nis}</div>
                      <div className="text-[#90A4AE]">{student.nisn || '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#263238]">{student.name}</p>
                      <p className="text-xs text-[#78909C]">
                        {student.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
                        {student.birthPlaceDate ? ` · ${student.birthPlaceDate}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#37474F] whitespace-nowrap">
                      {student.className}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-xs text-[#546E7A]">
                      <div>{student.tahfizGroup || '-'}</div>
                      <div className="text-[#78909C]">{student.ummiGroup || '-'}</div>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-xs text-[#546E7A]">
                      <div>{student.fatherName || student.motherName || '-'}</div>
                      <div className="font-mono text-[#78909C]">{student.parentPhone || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          student.status === 'Aktif'
                            ? 'text-[#2E7D32]'
                            : student.status === 'Nonaktif'
                              ? 'text-[#C62828]'
                              : 'text-[#546E7A]'
                        }
                      >
                        {student.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {(() => {
                          const creds = getStudentCredentials(student, managedUsers);
                          const waHref = buildWhatsAppDirectUrl(
                            student.parentPhone || '',
                            buildWhatsAppCredentialsMessage({
                              recipientName: student.fatherName || student.motherName || `Wali ${student.name}`,
                              username: creds.username,
                              password: creds.password,
                              schoolName,
                              roleLabel: 'Siswa / Orang Tua',
                            }),
                            loadPreferredWhatsAppMode(),
                          );
                          const isWaApp = waHref.startsWith('whatsapp://');
                          return (
                            <a
                              href={waHref}
                              {...(isWaApp ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                              title={`Kirim username, password & link login via WhatsApp (${creds.username})`}
                              aria-label={`Kirim WA akun ${student.name}`}
                              className="rounded-lg p-1.5 text-[#2E7D32] hover:bg-[#E8F5E9]"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setQrStudent(student)}
                          aria-label={`Kartu QR ${student.name}`}
                          className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError(null);
                            setEditing(student);
                          }}
                          aria-label={`Ubah data ${student.name}`}
                          className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(student)}
                          aria-label={`Hapus data ${student.name}`}
                          className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Add/Edit Student Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <h2 className="text-base font-semibold text-[#263238]">
                {editing.id ? 'Ubah Data Siswa' : 'Tambah Siswa Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Tutup form siswa"
                className="rounded-lg p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {formError && (
              <div className="mt-3 rounded-lg bg-[#EF5350]/10 px-3 py-2 text-xs text-[#C62828]">
                {formError}
              </div>
            )}
            {!editing.id && (
              <div className="mt-3 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-[11px] text-[#546E7A]">
                Akun login siswa / orang tua dibuat otomatis: username dari <strong>NISN</strong>{' '}
                (atau NIS jika kosong) dengan password awal{' '}
                <span className="font-mono font-semibold text-[#263238]">sdqu2026</span>.
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  NISN (Utama untuk Login)
                </label>
                <input
                  value={editing.nisn}
                  onChange={(e) => setEditing({ ...editing, nisn: e.target.value })}
                  placeholder="Kosongkan jika belum ada"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  NIS (Cadangan Login)
                </label>
                <input
                  value={editing.nis}
                  onChange={(e) => setEditing({ ...editing, nis: e.target.value })}
                  placeholder="Wajib jika NISN kosong"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Nama Lengkap *
                </label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Jenis Kelamin
                </label>
                <select
                  value={editing.gender}
                  onChange={(e) => setEditing({ ...editing, gender: e.target.value as 'L' | 'P' })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm bg-white"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Kelas *</label>
                <input
                  required
                  list="class-list-options"
                  value={editing.className}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const matched = classes.find((c) => c.name === nextName);
                    setEditing({ ...editing, className: nextName, classId: matched?.id ?? '' });
                  }}
                  placeholder="cth: Kelas 5 Utsman bin Affan"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
                <datalist id="class-list-options">
                  {classOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-2 rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-[11px] text-[#546E7A]">
                Pembagian <strong>Kelas Tahfiz</strong> dan <strong>Kelas Metode Ummi</strong> diatur melalui menu <strong>Manajemen Akademik</strong>.
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Nama Ayah</label>
                <input
                  value={editing.fatherName}
                  onChange={(e) => setEditing({ ...editing, fatherName: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Nama Ibu</label>
                <input
                  value={editing.motherName}
                  onChange={(e) => setEditing({ ...editing, motherName: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  No. HP Orang Tua
                </label>
                <input
                  value={editing.parentPhone}
                  onChange={(e) => setEditing({ ...editing, parentPhone: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Status Siswa</label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as Student['status'] })
                  }
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm bg-white"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                  <option value="Lulus">Lulus</option>
                  <option value="Pindah">Pindah</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#37474F] mb-1">Alamat</label>
                <input
                  value={editing.address}
                  onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-[#ECEFF1]">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-sm font-medium text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#546E7A] px-5 py-2 text-sm font-medium text-white hover:bg-[#37474F] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Download PDF Kartu QR Code Siswa Modal */}
      {showPdfModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-qr-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <div>
                <h3 id="pdf-qr-modal-title" className="text-base font-semibold text-[#263238]">
                  Download PDF Kartu QR Code Siswa
                </h3>
                <p className="text-xs text-[#78909C]">
                  Format A4 siap cetak &amp; gunting (6 kartu potret per halaman dengan QR Code besar).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                aria-label="Tutup modal kartu QR Code PDF"
                className="rounded-lg p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="pdf-class-scope"
                  className="block text-xs font-medium text-[#37474F] mb-1"
                >
                  Pilih Cakupan Siswa
                </label>
                <select
                  id="pdf-class-scope"
                  value={pdfClassScope}
                  onChange={(e) => setPdfClassScope(e.target.value)}
                  className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238]"
                >
                  <option value="ALL">Seluruh Siswa (Semua Kelas)</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      Per Kelas — {c}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#37474F]">
                <input
                  type="checkbox"
                  checked={pdfActiveOnly}
                  onChange={(e) => setPdfActiveOnly(e.target.checked)}
                />
                Hanya sertakan siswa berstatus Aktif
              </label>

              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3.5 py-2.5 text-xs text-[#37474F] flex items-center justify-between">
                <span>Jumlah kartu potret siap dicetak:</span>
                <span className="font-mono font-semibold text-[#263238]">
                  {pdfTargetStudents.length} siswa (
                  {Math.max(1, Math.ceil(pdfTargetStudents.length / 6))} halaman A4)
                </span>
              </div>

              {/* Single PORTRAIT card live preview */}
              {previewStudent && (
                <div className="rounded-xl border border-dashed border-[#90A4AE] p-3 bg-[#F5F7FA]/50">
                  <p className="text-[10px] font-medium text-[#78909C] mb-2 text-center">
                    Pratinjau Kartu QR Code Potret (contoh siswa pertama):
                  </p>
                  <div className="mx-auto w-[210px] rounded-xl border border-[#CFD8DC] bg-white overflow-hidden shadow-sm">
                    <div className="flex items-center gap-2 bg-[#37474F] px-2.5 py-2 text-white">
                      <img
                        src={effectiveLogo}
                        alt="Logo sekolah"
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 rounded bg-white p-0.5 object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold leading-tight line-clamp-2">{schoolName}</p>
                        <p className="text-[8px] text-[#CFD8DC] truncate">
                          Kartu QR {academicYear ? `· TA ${academicYear}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="px-3 pt-3 pb-2.5 text-center space-y-2">
                      <div className="mx-auto w-fit rounded-lg border border-[#CFD8DC] bg-white p-1.5">
                        {previewQrDataUrl ? (
                          <img
                            src={previewQrDataUrl}
                            alt={`QR Code ${previewStudent.name}`}
                            className="h-36 w-36 object-contain"
                          />
                        ) : (
                          <div className="h-36 w-36 animate-pulse rounded bg-[#ECEFF1]" />
                        )}
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[#263238] leading-snug">
                          {previewStudent.name}
                        </p>
                        <p className="text-[10px] font-medium text-[#546E7A]">
                          {previewStudent.className}
                        </p>
                        <p className="font-mono text-[10px] text-[#78909C]">
                          NIS: {previewStudent.nis}
                        </p>
                        <p className="font-mono text-[10px] text-[#78909C]">
                          NISN: {previewStudent.nisn || '-'}
                        </p>
                      </div>
                    </div>
                    <div className="border-t border-[#ECEFF1] px-2 py-1.5 text-center text-[9px] text-[#90A4AE]">
                      Arahkan QR ke kamera absensi sekolah
                    </div>
                  </div>
                </div>
              )}

              {pdfFeedback && (
                <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs text-[#263238]">
                  {pdfFeedback}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#ECEFF1] pt-3">
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={generatingPdf || pdfTargetStudents.length === 0}
                onClick={() =>
                  void handleDownloadQrPdf(
                    pdfTargetStudents,
                    pdfClassScope === 'ALL' ? 'semua-kelas' : pdfClassScope,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
              >
                <FileDown className="h-4 w-4" />
                {generatingPdf ? 'Membuat PDF...' : 'Download PDF Kartu QR Code'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable QR Code Identity Card Modal */}
      {qrStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl print-card">
            <div className="flex items-center justify-between no-print mb-3">
              <h3 className="text-sm font-semibold text-[#263238]">Kartu QR Code Siswa</h3>
              <button
                type="button"
                onClick={() => setQrStudent(null)}
                aria-label="Tutup kartu siswa"
                className="rounded-lg p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl border border-[#CFD8DC] overflow-hidden text-center">
              <div className="flex items-center gap-2.5 bg-[#37474F] px-4 py-3 text-white text-left">
                <img
                  src={effectiveLogo}
                  alt="Logo sekolah"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg bg-white p-0.5 object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{schoolName}</p>
                  <p className="text-[11px] text-[#CFD8DC]">Kartu Absensi QR Code Siswa</p>
                </div>
              </div>
              <div className="p-5 bg-white">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code ${qrStudent.name}`}
                    className="mx-auto h-44 w-44 rounded-lg border border-[#ECEFF1] p-1"
                  />
                ) : (
                  <div className="mx-auto h-44 w-44 animate-pulse rounded-lg bg-[#ECEFF1]" />
                )}
                <p className="mt-3 text-base font-semibold text-[#263238]">{qrStudent.name}</p>
                <p className="text-xs text-[#546E7A] mt-0.5">{qrStudent.className}</p>
                <p className="font-mono text-xs text-[#78909C] mt-1 tabular-nums">
                  NIS: {qrStudent.nis} {qrStudent.nisn ? `· NISN: ${qrStudent.nisn}` : ''}
                </p>
              </div>
            </div>
            <div className="mt-4 flex gap-2 no-print">
              <button
                type="button"
                onClick={() => void handleDownloadQrPdf([qrStudent], qrStudent.nis || qrStudent.name)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#546E7A] bg-white py-2 text-xs font-semibold text-[#263238] hover:bg-[#ECEFF1]"
              >
                <FileDown className="h-4 w-4" />
                Unduh PDF QR
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] py-2 text-xs font-semibold text-white hover:bg-[#37474F]"
              >
                <Printer className="h-4 w-4" />
                Cetak
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        destructive
        title="Hapus Data Siswa?"
        description={`Data siswa "${deleting?.name}" (NIS ${deleting?.nis}) akan dihapus permanen dari database. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus Siswa"
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            try {
              await onDelete(deleting.id);
            } catch (err) {
              setFormError(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
            } finally {
              setDeleting(null);
            }
          }
        }}
      />
      <WhatsAppBulkModal
        open={showWaModal}
        title="Kirim Akun Siswa via WhatsApp (Satuan / Massal)"
        schoolName={schoolName}
        roleLabel="Siswa / Orang Tua"
        recipients={studentWaRecipients}
        initialSelectedIds={filtered.map((s) => s.id)}
        onClose={() => setShowWaModal(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
