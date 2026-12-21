import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ClassRoom,
  DailyReport,
  IncidentCategory,
  IncidentRecord,
  Student,
} from '../types';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface StudentAffairsViewProps {
  students: Student[];
  classes: ClassRoom[];
  dailyReports: DailyReport[];
  incidents: IncidentRecord[];
  actorName: string;
  ownerId: string;
  onSaveIncident: (inc: IncidentRecord) => Promise<void>;
  onDeleteIncident: (id: string) => Promise<void>;
  onSaveDailyReport: (rep: DailyReport) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'Prestasi',
  'Perilaku Positif',
  'Pelanggaran Kedisiplinan',
  'Konflik Antarsiswa',
  'Permasalahan Pembelajaran',
  'Kesehatan / Keselamatan',
  'Lainnya',
];

const STATUS_BADGE: Record<IncidentRecord['status'], string> = {
  Terbuka: 'bg-[#EF5350]/15 text-[#B71C1C] border border-[#EF5350]/30',
  Ditindaklanjuti: 'bg-[#FFB74D]/20 text-[#E65100] border border-[#FFB74D]/40',
  Selesai: 'bg-[#66BB6A]/20 text-[#1B5E20] border border-[#66BB6A]/40',
};

export const StudentAffairsView: React.FC<StudentAffairsViewProps> = ({
  students,
  classes,
  dailyReports,
  incidents,
  actorName,
  ownerId,
  onSaveIncident,
  onDeleteIncident,
  onSaveDailyReport,
  onNotify,
}) => {
  const [tab, setTab] = useState<'cases' | 'development'>('cases');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | IncidentRecord['status']>('ALL');
  const [classFilter, setClassFilter] = useState('ALL');

  // New / Follow-up Incident modal
  const [editingIncident, setEditingIncident] = useState<IncidentRecord | null>(null);
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [incForm, setIncForm] = useState<{
    studentId: string;
    dateTime: string;
    category: IncidentCategory;
    chronology: string;
    actionTaken: string;
    followUp: string;
    status: IncidentRecord['status'];
    isSensitive: boolean;
    sharedWithParent: boolean;
  }>({
    studentId: students[0]?.id ?? '',
    dateTime: new Date().toISOString().slice(0, 16).replace('T', ' '),
    category: 'Pelanggaran Kedisiplinan',
    chronology: '',
    actionTaken: '',
    followUp: '',
    status: 'Terbuka',
    isSensitive: false,
    sharedWithParent: true,
  });
  const [savingInc, setSavingInc] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IncidentRecord | null>(null);

  // Quick Daily Development note modal
  const [showDevModal, setShowDevModal] = useState(false);
  const [devForm, setDevForm] = useState({
    studentId: students[0]?.id ?? '',
    date: new Date().toISOString().slice(0, 10),
    behavior: 'Baik',
    discipline: 'Baik',
    independence: 'Baik',
    cooperation: 'Baik',
    note: '',
  });
  const [savingDev, setSavingDev] = useState(false);

  const openCount = incidents.filter((i) => i.status === 'Terbuka').length;
  const inProgressCount = incidents.filter((i) => i.status === 'Ditindaklanjuti').length;
  const closedCount = incidents.filter((i) => i.status === 'Selesai').length;

  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...incidents]
      .sort((a, b) => (b.dateTime || '').localeCompare(a.dateTime || ''))
      .filter((inc) => {
        if (statusFilter !== 'ALL' && inc.status !== statusFilter) return false;
        if (classFilter !== 'ALL' && inc.className !== classFilter) return false;
        if (!q) return true;
        return (
          inc.studentName.toLowerCase().includes(q) ||
          inc.category.toLowerCase().includes(q) ||
          inc.chronology.toLowerCase().includes(q) ||
          (inc.actionTaken || '').toLowerCase().includes(q)
        );
      });
  }, [incidents, statusFilter, classFilter, search]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...dailyReports]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .filter((rep) => {
        if (classFilter !== 'ALL' && rep.className !== classFilter) return false;
        if (!q) return true;
        return (
          rep.studentName.toLowerCase().includes(q) ||
          rep.className.toLowerCase().includes(q) ||
          (rep.note || '').toLowerCase().includes(q) ||
          (rep.teacherName || '').toLowerCase().includes(q)
        );
      });
  }, [dailyReports, classFilter, search]);

  const openNewIncident = () => {
    setEditingIncident(null);
    setIncForm({
      studentId: students[0]?.id ?? '',
      dateTime: new Date().toISOString().slice(0, 16).replace('T', ' '),
      category: 'Pelanggaran Kedisiplinan',
      chronology: '',
      actionTaken: '',
      followUp: '',
      status: 'Terbuka',
      isSensitive: false,
      sharedWithParent: true,
    });
    setShowIncidentModal(true);
  };

  const openFollowUp = (inc: IncidentRecord) => {
    setEditingIncident(inc);
    setIncForm({
      studentId: inc.studentId,
      dateTime: inc.dateTime,
      category: inc.category,
      chronology: inc.chronology,
      actionTaken: inc.actionTaken || '',
      followUp: inc.followUp || '',
      status: inc.status === 'Terbuka' ? 'Ditindaklanjuti' : inc.status,
      isSensitive: Boolean(inc.isSensitive),
      sharedWithParent: Boolean(inc.sharedWithParent),
    });
    setShowIncidentModal(true);
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === incForm.studentId);
    if (!stu && !editingIncident) {
      onNotify('Pilih siswa terlebih dahulu.', 'error');
      return;
    }
    if (!incForm.chronology.trim()) {
      onNotify('Kronologi kejadian wajib diisi.', 'error');
      return;
    }
    setSavingInc(true);
    try {
      const nowIso = new Date().toISOString();
      const payload: IncidentRecord = editingIncident
        ? {
            ...editingIncident,
            category: incForm.category,
            chronology: incForm.chronology.trim(),
            actionTaken: incForm.actionTaken.trim(),
            followUp: incForm.followUp.trim(),
            status: incForm.status,
            isSensitive: incForm.isSensitive,
            sharedWithParent: incForm.sharedWithParent,
            updatedAt: nowIso,
          }
        : {
            id: makeId('inc'),
            studentId: stu!.id,
            studentName: stu!.name,
            className: stu!.className,
            dateTime: incForm.dateTime,
            category: incForm.category,
            chronology: incForm.chronology.trim(),
            actionTaken: incForm.actionTaken.trim(),
            followUp: incForm.followUp.trim(),
            reporterName: actorName,
            status: incForm.status,
            isSensitive: incForm.isSensitive,
            sharedWithParent: incForm.sharedWithParent,
            ownerId,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
      await onSaveIncident(payload);
      setShowIncidentModal(false);
      onNotify(
        editingIncident
          ? `Tindak lanjut kasus "${payload.studentName}" berhasil disimpan (${payload.status}).`
          : 'Laporan kejadian siswa berhasil ditambahkan.',
        'success',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan laporan kejadian.', 'error');
    } finally {
      setSavingInc(false);
    }
  };

  const handleSubmitDevReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === devForm.studentId);
    if (!stu || !devForm.note.trim()) {
      onNotify('Pilih siswa dan isi catatan perkembangan.', 'error');
      return;
    }
    setSavingDev(true);
    try {
      const nowIso = new Date().toISOString();
      await onSaveDailyReport({
        id: makeId('dlr'),
        studentId: stu.id,
        studentName: stu.name,
        className: stu.className,
        date: devForm.date,
        subject: 'Kesiswaan / Pembinaan',
        behavior: devForm.behavior,
        discipline: devForm.discipline,
        independence: devForm.independence,
        cooperation: devForm.cooperation,
        note: devForm.note.trim(),
        teacherName: actorName,
        ownerId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setShowDevModal(false);
      setDevForm((prev) => ({ ...prev, note: '' }));
      onNotify('Catatan perkembangan kesiswaan berhasil disimpan.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan catatan.', 'error');
    } finally {
      setSavingDev(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#263238] tracking-tight">
            Kesiswaan &amp; Pembinaan Siswa
          </h2>
          <p className="text-sm text-[#546E7A]">
            Pantau laporan perkembangan anak, laporan kejadian sekolah, dan tindak lanjut kasus pembinaan siswa.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'cases' ? (
            <button
              type="button"
              onClick={openNewIncident}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              Catat Kejadian / Kasus
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowDevModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#37474F]"
            >
              <Plus className="h-4 w-4" />
              Tambah Catatan Perkembangan
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <p className="text-xs font-medium text-[#78909C]">Kasus Terbuka</p>
          <p className="mt-1 text-2xl font-bold text-[#B71C1C] tabular-nums">{openCount}</p>
        </div>
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <p className="text-xs font-medium text-[#78909C]">Sedang Ditindaklanjuti</p>
          <p className="mt-1 text-2xl font-bold text-[#E65100] tabular-nums">{inProgressCount}</p>
        </div>
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <p className="text-xs font-medium text-[#78909C]">Kasus Selesai</p>
          <p className="mt-1 text-2xl font-bold text-[#1B5E20] tabular-nums">{closedCount}</p>
        </div>
        <div className="rounded-xl border border-[#CFD8DC] bg-white p-4">
          <p className="text-xs font-medium text-[#78909C]">Laporan Perkembangan</p>
          <p className="mt-1 text-2xl font-bold text-[#263238] tabular-nums">{dailyReports.length}</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFD8DC] bg-white p-3">
        <div className="inline-flex rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-0.5">
          <button
            type="button"
            onClick={() => setTab('cases')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'cases' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Laporan Kejadian &amp; Tindak Lanjut ({incidents.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('development')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'development' ? 'bg-[#546E7A] text-white' : 'text-[#546E7A] hover:bg-[#ECEFF1]'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Laporan Perkembangan Anak ({dailyReports.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#78909C]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa atau isi laporan..."
              className="w-full rounded-lg border border-[#CFD8DC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#263238]"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter kelas"
            className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          {tab === 'cases' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | IncidentRecord['status'])}
              aria-label="Filter status kasus"
              className="rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-xs text-[#263238]"
            >
              <option value="ALL">Semua Status</option>
              <option value="Terbuka">Terbuka</option>
              <option value="Ditindaklanjuti">Ditindaklanjuti</option>
              <option value="Selesai">Selesai</option>
            </select>
          )}
        </div>
      </div>

      {/* Cases List */}
      {tab === 'cases' ? (
        filteredIncidents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#90A4AE]" />
            <p className="mt-2 text-sm font-medium text-[#263238]">Tidak ada laporan kejadian</p>
            <p className="mt-1 text-xs text-[#78909C]">
              Seluruh kejadian dan tindak lanjut kasus siswa akan tampil di sini.
            </p>
          </div>
        ) : (
          <div className="grid gap-3">
            {filteredIncidents.map((inc) => (
              <article
                key={inc.id}
                className="rounded-xl border border-[#CFD8DC] bg-white p-5 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#263238]">{inc.studentName}</h3>
                      <span className="rounded bg-[#ECEFF1] px-2 py-0.5 text-[10px] font-medium text-[#37474F]">
                        {inc.className || '-'}
                      </span>
                      <span className="rounded bg-[#F5F7FA] border border-[#CFD8DC] px-2 py-0.5 text-[10px] font-medium text-[#546E7A]">
                        {inc.category}
                      </span>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[inc.status]}`}>
                        {inc.status}
                      </span>
                      {inc.isSensitive && (
                        <span className="rounded bg-[#263238] px-2 py-0.5 text-[10px] font-medium text-white">
                          Sensitif / Internal
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#78909C]">
                      {inc.dateTime} · Pelapor: {inc.reporterName}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openFollowUp(inc)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#546E7A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#37474F]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Tindak Lanjut
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(inc)}
                      aria-label={`Hapus kasus ${inc.studentName}`}
                      className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#EF5350]/10 hover:text-[#EF5350]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-3 text-xs border-t border-[#ECEFF1] pt-3">
                  <div>
                    <p className="font-semibold text-[#546E7A]">Kronologi</p>
                    <p className="mt-0.5 text-[#263238] leading-relaxed">{inc.chronology}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#546E7A]">Tindakan Awal / Pembinaan</p>
                    <p className="mt-0.5 text-[#263238] leading-relaxed">{inc.actionTaken || '-'}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[#546E7A]">Rencana Tindak Lanjut</p>
                    <p className="mt-0.5 text-[#263238] leading-relaxed">{inc.followUp || '-'}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : filteredReports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CFD8DC] bg-white p-10 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-[#90A4AE]" />
          <p className="mt-2 text-sm font-medium text-[#263238]">Belum ada laporan perkembangan</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#CFD8DC] bg-[#F5F7FA] text-[#546E7A]">
              <tr>
                <th className="px-4 py-3 font-semibold">Tanggal</th>
                <th className="px-4 py-3 font-semibold">Siswa / Kelas</th>
                <th className="px-4 py-3 font-semibold">Aspek Karakter</th>
                <th className="px-4 py-3 font-semibold">Catatan Perkembangan</th>
                <th className="px-4 py-3 font-semibold">Pelapor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF1] text-[#263238]">
              {filteredReports.map((rep) => (
                <tr key={rep.id} className="hover:bg-[#F5F7FA]">
                  <td className="px-4 py-3 font-mono whitespace-nowrap text-[#546E7A]">{rep.date}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold">{rep.studentName}</p>
                    <p className="text-[11px] text-[#78909C]">{rep.className}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <span className="rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px]">
                        Perilaku: {rep.behavior}
                      </span>
                      <span className="rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px]">
                        Disiplin: {rep.discipline}
                      </span>
                      <span className="rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px]">
                        Mandiri: {rep.independence}
                      </span>
                      <span className="rounded bg-[#ECEFF1] px-1.5 py-0.5 text-[10px]">
                        Kerjasama: {rep.cooperation}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 max-w-md leading-relaxed text-[#546E7A]">{rep.note}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-[#546E7A]">{rep.teacherName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Incident / Follow-up Modal */}
      {showIncidentModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingIncident ? 'Tindak Lanjut Kasus Siswa' : 'Catat Kejadian Siswa'}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <h3 className="text-base font-semibold text-[#263238]">
                {editingIncident
                  ? `Tindak Lanjut Kasus — ${editingIncident.studentName}`
                  : 'Catat Kejadian / Kasus Siswa'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIncidentModal(false)}
                className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitIncident} className="mt-4 space-y-3 text-sm">
              {!editingIncident && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#37474F] mb-1">Siswa *</label>
                    <select
                      required
                      value={incForm.studentId}
                      onChange={(e) => setIncForm({ ...incForm, studentId: e.target.value })}
                      className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.className})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#37474F] mb-1">Waktu Kejadian</label>
                    <input
                      type="text"
                      value={incForm.dateTime}
                      onChange={(e) => setIncForm({ ...incForm, dateTime: e.target.value })}
                      className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs font-mono text-[#263238]"
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Kategori</label>
                  <select
                    value={incForm.category}
                    onChange={(e) =>
                      setIncForm({ ...incForm, category: e.target.value as IncidentCategory })
                    }
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs text-[#263238]"
                  >
                    {INCIDENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#37474F] mb-1">Status Kasus</label>
                  <select
                    value={incForm.status}
                    onChange={(e) =>
                      setIncForm({
                        ...incForm,
                        status: e.target.value as IncidentRecord['status'],
                      })
                    }
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-xs font-semibold text-[#263238]"
                  >
                    <option value="Terbuka">Terbuka</option>
                    <option value="Ditindaklanjuti">Ditindaklanjuti</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">Kronologi Kejadian *</label>
                <textarea
                  rows={2}
                  required
                  value={incForm.chronology}
                  onChange={(e) => setIncForm({ ...incForm, chronology: e.target.value })}
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Tindakan Pembinaan / Penanganan
                </label>
                <textarea
                  rows={2}
                  value={incForm.actionTaken}
                  onChange={(e) => setIncForm({ ...incForm, actionTaken: e.target.value })}
                  placeholder="mis. Konseling individu bersama wali kelas & pemanggilan orang tua"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#37474F] mb-1">
                  Rencana Tindak Lanjut &amp; Evaluasi
                </label>
                <textarea
                  rows={2}
                  value={incForm.followUp}
                  onChange={(e) => setIncForm({ ...incForm, followUp: e.target.value })}
                  placeholder="mis. Pemantauan sikap selama 2 pekan ke depan"
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-xs text-[#263238]"
                />
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#37474F]">
                  <input
                    type="checkbox"
                    checked={incForm.sharedWithParent}
                    onChange={(e) => setIncForm({ ...incForm, sharedWithParent: e.target.checked })}
                    className="accent-[#546E7A]"
                  />
                  Tampilkan kepada Orang Tua / Wali
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-[#37474F]">
                  <input
                    type="checkbox"
                    checked={incForm.isSensitive}
                    onChange={(e) => setIncForm({ ...incForm, isSensitive: e.target.checked })}
                    className="accent-[#546E7A]"
                  />
                  Tandai Sensitif / Internal
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#ECEFF1] pt-3">
                <button
                  type="button"
                  onClick={() => setShowIncidentModal(false)}
                  className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-xs text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingInc}
                  className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
                >
                  {savingInc ? 'Menyimpan...' : 'Simpan Tindak Lanjut'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Development Report Modal */}
      {showDevModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Catatan Perkembangan Anak"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <h3 className="text-base font-semibold text-[#263238]">
                Tambah Catatan Perkembangan Siswa
              </h3>
              <button
                type="button"
                onClick={() => setShowDevModal(false)}
                className="rounded-lg p-1.5 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitDevReport} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-[#37474F] mb-1">Siswa *</label>
                  <select
                    required
                    value={devForm.studentId}
                    onChange={(e) => setDevForm({ ...devForm, studentId: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-[#263238]"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.className})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#37474F] mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={devForm.date}
                    onChange={(e) => setDevForm({ ...devForm, date: e.target.value })}
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-[#263238]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['behavior', 'discipline', 'independence', 'cooperation'] as const).map((field) => (
                  <div key={field}>
                    <label className="block font-medium text-[#37474F] mb-1 capitalize">
                      {field === 'behavior'
                        ? 'Perilaku'
                        : field === 'discipline'
                          ? 'Kedisiplinan'
                          : field === 'independence'
                            ? 'Kemandirian'
                            : 'Kerjasama'}
                    </label>
                    <select
                      value={devForm[field]}
                      onChange={(e) => setDevForm({ ...devForm, [field]: e.target.value })}
                      className="w-full rounded-lg border border-[#CFD8DC] bg-white px-2.5 py-1.5 text-[#263238]"
                    >
                      <option value="Sangat Baik">Sangat Baik</option>
                      <option value="Baik">Baik</option>
                      <option value="Cukup">Cukup</option>
                      <option value="Perlu Bimbingan">Perlu Bimbingan</option>
                    </select>
                  </div>
                ))}
              </div>
              <div>
                <label className="block font-medium text-[#37474F] mb-1">Catatan Pembinaan *</label>
                <textarea
                  rows={3}
                  required
                  value={devForm.note}
                  onChange={(e) => setDevForm({ ...devForm, note: e.target.value })}
                  placeholder="Tuliskan perkembangan sikap, karakter, atau rekomendasi pendampingan..."
                  className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-[#263238]"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#ECEFF1] pt-3">
                <button
                  type="button"
                  onClick={() => setShowDevModal(false)}
                  className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-[#37474F] hover:bg-[#ECEFF1]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDev}
                  className="rounded-lg bg-[#546E7A] px-4 py-2 font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
                >
                  {savingDev ? 'Menyimpan...' : 'Simpan Catatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        title="Hapus Laporan Kejadian"
        description={`Hapus laporan kejadian siswa "${deleteTarget?.studentName ?? ''}"?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await onDeleteIncident(deleteTarget.id);
            onNotify('Laporan kejadian berhasil dihapus.', 'success');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus.', 'error');
          } finally {
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};
