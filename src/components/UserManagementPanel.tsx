import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ROLE_LABELS,
  TEACHER_ACCESS_LABELS,
  USER_CATEGORY_LABELS,
  type CoordinatorRole,
  type ManagedUser,
  type ModuleKey,
  type Student,
  type Subject,
  type TeacherAccessType,
  type UserCategory,
} from '../types';
import { getAllowedModulesForRoles } from '../utils/academic';
import {
  getEffectiveCoordinatorRoles,
  getEffectiveTeacherAccesses,
  getManagedUserSummary,
  resolveManagedUserRoles,
} from '../utils/demoAuth';
import { makeId } from '../lib/schoolStore';
import { ConfirmDialog } from './ConfirmDialog';

const MODULE_SHORT_LABELS: Record<ModuleKey, string> = {
  dashboard: 'Beranda',
  parent_portal: 'Portal Siswa',
  attendance: 'Absensi QR',
  tahfiz: "Tahfiz Al-Qur'an",
  ummi: 'Metode Ummi',
  diniyah: 'Diniyah',
  academics: 'Akademik & Nilai',
  students: 'Data Siswa',
  buku_induk: 'Buku Induk Digital',
  promotions: 'Kenaikan Kelas',
  teachers: 'Guru & Penugasan',
  classes: 'Kelas & Mapel',
  monthly_reports: 'Laporan Bulanan',
  teacher_monitoring: 'Monitoring Guru',
  student_affairs: 'Kesiswaan & Kasus',
  documents: 'Dokumen & Drive',
  communication: 'Komunikasi',
  calendar: 'Kalender',
  contacts: 'Kontak',
  reports: 'Rapor Terpadu',
  notifications: 'Notifikasi',
  school_identity: 'Identitas Sekolah',
  settings: 'Manajemen Pengguna',
  backups: 'Backup & Arsip',
  audit_logs: 'Audit Log',
};

const COORDINATOR_ROLES: CoordinatorRole[] = [
  'koordinator_akademik',
  'koordinator_kesiswaan',
  'koordinator_tahfiz',
  'koordinator_ummi',
  'koordinator_diniyah',
];

const CATEGORY_ORDER: UserCategory[] = ['siswa', 'guru', 'koordinator', 'admin'];

const TEACHER_ACCESS_OPTIONS: Array<{ key: TeacherAccessType; hint: string }> = [
  { key: 'guru_piket', hint: 'Scan QR absensi kedatangan & pulang' },
  { key: 'guru_umum', hint: 'Wali kelas, nilai umum, laporan harian & insiden' },
  { key: 'guru_mapel', hint: 'Nilai, jurnal & tugas sesuai mapel diampu' },
  { key: 'guru_tahfiz', hint: "Setoran ziyadah, murajaah & tasmi' Al-Qur'an" },
  { key: 'guru_ummi', hint: 'Evaluasi jilid & kenaikan Metode Ummi' },
  { key: 'guru_diniyah', hint: 'Fikih, Akidah Akhlak & Bahasa Arab' },
  { key: 'koordinator', hint: 'Supervisi bidang & tinjau laporan bulanan' },
];

interface UserManagementPanelProps {
  users: ManagedUser[];
  students: Student[];
  subjects: Subject[];
  currentUserId: string;
  ownerId: string;
  onSaveUser: (user: ManagedUser) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const emptyDraft = (ownerId: string): ManagedUser => ({
  id: '',
  username: '',
  password: '123',
  displayName: '',
  email: '',
  category: 'guru',
  teacherAccesses: ['guru_umum'],
  coordinatorRoles: ['koordinator_akademik'],
  assignedSubjects: [],
  linkedStudentIds: [],
  scheduleNote: '',
  active: true,
  ownerId,
});

export const UserManagementPanel: React.FC<UserManagementPanelProps> = ({
  users,
  students,
  subjects,
  currentUserId,
  ownerId,
  onSaveUser,
  onDeleteUser,
  onNotify,
}) => {
  const [filterCategory, setFilterCategory] = useState<'all' | UserCategory>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [visibleRowPasswords, setVisibleRowPasswords] = useState<Record<string, boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ManagedUser | null>(null);

  const subjectChoices = useMemo(
    () =>
      Array.from(
        new Set([
          ...subjects.filter((s) => s.category !== 'Diniyah').map((s) => s.name),
          'Matematika',
          'Bahasa Indonesia',
          'IPAS',
          'Bahasa Inggris',
        ]),
      ),
    [subjects],
  );

  const isCoordinatorAccount = (u: ManagedUser) =>
    u.category === 'koordinator' ||
    (u.category === 'guru' && getEffectiveTeacherAccesses(u).includes('koordinator'));

  const counts = useMemo(() => {
    const base: Record<UserCategory, number> = {
      siswa: 0,
      guru: 0,
      koordinator: 0,
      admin: 0,
    };
    users.forEach((u) => {
      if (u.category in base) base[u.category] += 1;
      if (u.category === 'guru' && getEffectiveTeacherAccesses(u).includes('koordinator')) {
        base.koordinator += 1;
      }
    });
    return base;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterCategory === 'koordinator') {
        if (!isCoordinatorAccount(u)) return false;
      } else if (filterCategory !== 'all' && u.category !== filterCategory) {
        return false;
      }
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.scheduleNote || '').toLowerCase().includes(q) ||
        getManagedUserSummary(u).toLowerCase().includes(q)
      );
    });
  }, [users, filterCategory, search]);

  const previewRoles = useMemo(() => {
    if (!editing) return [];
    return resolveManagedUserRoles(editing);
  }, [editing]);

  const previewModules = useMemo(() => {
    if (!editing) return [];
    return getAllowedModulesForRoles(previewRoles);
  }, [editing, previewRoles]);

  const openCreate = () => {
    setFormError(null);
    setShowPassword(false);
    setEditing({
      ...emptyDraft(ownerId),
      category: filterCategory === 'all' ? 'guru' : filterCategory,
    });
  };

  const openEdit = (user: ManagedUser) => {
    setFormError(null);
    setShowPassword(false);
    setEditing({
      ...user,
      teacherAccesses:
        user.category === 'guru' ? getEffectiveTeacherAccesses(user) : [],
      coordinatorRoles: getEffectiveCoordinatorRoles(user),
      assignedSubjects: user.assignedSubjects ? [...user.assignedSubjects] : [],
      linkedStudentIds: user.linkedStudentIds ? [...user.linkedStudentIds] : [],
      scheduleNote: user.scheduleNote ?? '',
    });
  };

  const handleToggleTeacherAccess = (access: TeacherAccessType) => {
    if (!editing) return;
    const prev = editing.teacherAccesses ?? [];
    const next = prev.includes(access) ? prev.filter((a) => a !== access) : [...prev, access];
    setEditing({ ...editing, teacherAccesses: next });
    if (next.length > 0 && formError?.includes('minimal satu akses')) {
      setFormError(null);
    }
  };

  const handleToggleCoordinatorRole = (role: CoordinatorRole) => {
    if (!editing) return;
    const prev = editing.coordinatorRoles ?? [];
    const next = prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role];
    setEditing({ ...editing, coordinatorRoles: next });
  };

  const handleToggleSubject = (subj: string) => {
    if (!editing) return;
    const prev = editing.assignedSubjects ?? [];
    const next = prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj];
    setEditing({ ...editing, assignedSubjects: next });
  };

  const handleToggleStudent = (stuId: string) => {
    if (!editing) return;
    const prev = editing.linkedStudentIds ?? [];
    const next = prev.includes(stuId) ? prev.filter((id) => id !== stuId) : [...prev, stuId];
    setEditing({ ...editing, linkedStudentIds: next });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanUsername = editing.username.trim().toLowerCase().replace(/\s+/g, '');
    if (!cleanUsername) {
      setFormError('Username wajib diisi.');
      return;
    }
    if (!editing.displayName.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (!editing.password.trim()) {
      setFormError('Password wajib diisi.');
      return;
    }
    if (editing.category === 'guru' && (!editing.teacherAccesses || editing.teacherAccesses.length === 0)) {
      setFormError('Pilih minimal satu akses penugasan untuk akun Guru.');
      return;
    }
    const needsCoordFields =
      editing.category === 'koordinator' ||
      (editing.category === 'guru' && (editing.teacherAccesses ?? []).includes('koordinator'));
    if (needsCoordFields && (!editing.coordinatorRoles || editing.coordinatorRoles.length === 0)) {
      setFormError('Pilih minimal satu bidang Koordinator.');
      return;
    }

    const duplicate = users.find(
      (u) => u.id !== editing.id && u.username.trim().toLowerCase() === cleanUsername,
    );
    if (duplicate) {
      setFormError(`Username "${cleanUsername}" sudah digunakan oleh ${duplicate.displayName}.`);
      return;
    }
    if (editing.id === currentUserId && !editing.active) {
      setFormError('Anda tidak dapat menonaktifkan akun yang sedang digunakan.');
      return;
    }
    if (editing.id === currentUserId && editing.category !== 'admin') {
      setFormError('Anda tidak dapat menurunkan peran akun admin yang sedang aktif.');
      return;
    }

    const selectedAccesses = editing.category === 'guru' ? (editing.teacherAccesses ?? []) : undefined;
    const payload: ManagedUser = {
      id: editing.id || makeId('usr'),
      username: cleanUsername,
      password: editing.password.trim(),
      displayName: editing.displayName.trim(),
      email: editing.email.trim() || `${cleanUsername}@sditalikhlash.sch.id`,
      category: editing.category,
      ...(selectedAccesses && selectedAccesses.length > 0
        ? { teacherAccesses: selectedAccesses, teacherAccess: selectedAccesses[0] }
        : {}),
      ...(needsCoordFields
        ? {
            coordinatorRoles: editing.coordinatorRoles ?? ['koordinator_akademik'],
            coordinatorRole: editing.coordinatorRoles?.[0] ?? 'koordinator_akademik',
          }
        : {}),
      ...(selectedAccesses?.includes('guru_mapel')
        ? { assignedSubjects: editing.assignedSubjects ?? [] }
        : {}),
      ...(editing.category === 'siswa'
        ? { linkedStudentIds: editing.linkedStudentIds ?? [] }
        : {}),
      scheduleNote: editing.scheduleNote?.trim() || '',
      active: editing.active,
      ...(editing.category !== 'admin' && editing.category !== 'siswa' && editing.isPrincipal
        ? { isPrincipal: true }
        : {}),
      mustChangePassword: Boolean(editing.mustChangePassword),
      ownerId: editing.ownerId || ownerId,
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    setFormError(null);
    try {
      await onSaveUser(payload);
      onNotify(
        editing.id
          ? `Akun "${payload.username}" (${getManagedUserSummary(payload)}) diperbarui.`
          : `Akun baru "${payload.username}" berhasil ditambahkan.`,
        'success',
      );
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: ManagedUser) => {
    if (user.id === currentUserId && user.active) {
      onNotify('Tidak dapat menonaktifkan akun admin yang sedang aktif.', 'error');
      return;
    }
    try {
      await onSaveUser({ ...user, active: !user.active, updatedAt: new Date().toISOString() });
      onNotify(
        `Akun "${user.username}" ${!user.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
        'info',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengubah status akun.', 'error');
    }
  };

  const categoryBadgeClass = (category: UserCategory) => {
    switch (category) {
      case 'admin':
        return 'bg-[#37474F] text-white';
      case 'koordinator':
        return 'bg-[#64B5F6]/20 text-[#1565C0]';
      case 'guru':
        return 'bg-[#546E7A]/15 text-[#263238]';
      case 'siswa':
        return 'bg-[#66BB6A]/20 text-[#1B5E20]';
    }
  };

  const editingNeedsCoordFields =
    editing &&
    (editing.category === 'koordinator' ||
      (editing.category === 'guru' && (editing.teacherAccesses ?? []).includes('koordinator')));

  return (
    <div className="space-y-5">
      {/* Compact category summary row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CATEGORY_ORDER.map((cat) => (
          <div
            key={cat}
            className="rounded-xl border border-[#CFD8DC] bg-white px-4 py-3 flex items-center justify-between"
          >
            <div>
              <p className="text-[11px] font-medium text-[#78909C]">{USER_CATEGORY_LABELS[cat]}</p>
              <p className="mt-0.5 text-xl font-semibold font-mono text-[#263238]">
                {counts[cat]}
              </p>
            </div>
            <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${categoryBadgeClass(cat)}`}>
              {USER_CATEGORY_LABELS[cat]}
            </span>
          </div>
        ))}
      </div>

      {/* Auto-account guidance */}
      <div className="rounded-xl border border-[#CFD8DC] bg-[#F5F7FA] px-4 py-3 text-xs text-[#37474F]">
        <span className="font-semibold text-[#263238]">Integrasi Penugasan &amp; Akun:</span>{' '}
        Akun <strong>Guru</strong> dibuat otomatis saat menambah data guru (password awal <span className="font-mono font-semibold">alikhlash1</span>) dan akun <strong>Siswa</strong> dari NISN/NIS (password awal <span className="font-mono font-semibold">sdqu2026</span>); keduanya wajib ganti password saat login pertama. Seluruh akses guru (<strong>Umum, Mapel, Diniyah, Tahfiz, Ummi, Koordinator, &amp; Piket</strong>) otomatis mengikuti <strong>Penugasan Guru</strong> &amp; <strong>Jadwal Piket</strong>. Jika belum ada penugasan, akun guru otomatis menjadi <strong>Guru Umum</strong>.
      </div>

      {/* Unified toolbar: Dropdown Jenis User + Search + Add */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#CFD8DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center flex-1">
          <div className="sm:w-52">
            <label htmlFor="filter-user-category" className="sr-only">
              Filter jenis pengguna
            </label>
            <select
              id="filter-user-category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as 'all' | UserCategory)}
              className="w-full rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-3 py-2 text-xs font-medium text-[#263238]"
            >
              <option value="all">Semua Pengguna ({users.length})</option>
              {CATEGORY_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {USER_CATEGORY_LABELS[cat]} ({counts[cat]})
                </option>
              ))}
            </select>
          </div>
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#78909C]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari username, nama, akses, atau jadwal..."
              className="w-full rounded-lg border border-[#CFD8DC] bg-white py-2 pl-8 pr-3 text-xs text-[#263238]"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Pengguna
        </button>
      </div>

      {/* Unified Users Table */}
      <div className="rounded-xl border border-[#CFD8DC] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#CFD8DC] bg-[#F5F7FA] text-[#546E7A]">
              <tr>
                <th className="p-3 font-semibold">Akun</th>
                <th className="p-3 font-semibold">Password</th>
                <th className="p-3 font-semibold">Jenis User</th>
                <th className="p-3 font-semibold">Akses &amp; Penugasan</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF1] text-[#263238]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#78909C]">
                    Belum ada pengguna sesuai filter ini.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const roles = resolveManagedUserRoles(u);
                  const modCount = getAllowedModulesForRoles(roles).length;
                  const teacherAccesses =
                    u.category === 'guru' ? getEffectiveTeacherAccesses(u) : [];
                  return (
                    <tr key={u.id} className="hover:bg-[#F5F7FA]/60">
                      <td className="p-3 align-top">
                        <p className="font-semibold text-[#263238]">
                          {u.displayName}
                          {isSelf && (
                            <span className="ml-2 text-[10px] font-medium text-[#546E7A]">
                              (Sedang aktif)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#78909C] font-mono">
                          @{u.username} · {u.email}
                        </p>
                      </td>
                      <td className="p-3 align-top">
                        <div className="inline-flex items-center gap-1.5 rounded-md border border-[#CFD8DC] bg-[#F5F7FA] px-2 py-1">
                          <span className="font-mono text-[11px] text-[#263238]">
                            {visibleRowPasswords[u.id] ? u.password : '••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleRowPasswords((prev) => ({
                                ...prev,
                                [u.id]: !prev[u.id],
                              }))
                            }
                            aria-label={
                              visibleRowPasswords[u.id]
                                ? `Sembunyikan password ${u.username}`
                                : `Lihat password ${u.username}`
                            }
                            className="text-[#78909C] hover:text-[#263238]"
                          >
                            {visibleRowPasswords[u.id] ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        {u.mustChangePassword && (
                          <p className="mt-1 text-[10px] font-medium text-[#E65100]">
                            Wajib ganti saat login
                          </p>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${categoryBadgeClass(u.category)}`}
                        >
                          {USER_CATEGORY_LABELS[u.category]}
                        </span>
                      </td>
                      <td className="p-3 align-top">
                        {u.category === 'guru' ? (
                          <div className="flex flex-wrap gap-1 mb-1">
                            {u.isPrincipal && (
                              <span className="rounded border border-[#1565C0]/30 bg-[#E3F2FD] px-1.5 py-0.5 text-[10px] font-semibold text-[#0D47A1]">
                                Kepala Sekolah
                              </span>
                            )}
                            {teacherAccesses.map((acc) => (
                              <span
                                key={acc}
                                className="rounded border border-[#CFD8DC] bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] font-medium text-[#263238]"
                              >
                                {TEACHER_ACCESS_LABELS[acc]}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1">
                            {u.isPrincipal && u.category !== 'admin' && (
                              <span className="rounded border border-[#1565C0]/30 bg-[#E3F2FD] px-1.5 py-0.5 text-[10px] font-semibold text-[#0D47A1]">
                                Kepala Sekolah
                              </span>
                            )}
                            <p className="font-medium text-[#37474F]">{getManagedUserSummary(u)}</p>
                          </div>
                        )}
                        <p className="text-[11px] text-[#78909C]">
                          {modCount} modul diizinkan
                          {u.category === 'guru' &&
                          teacherAccesses.includes('guru_mapel') &&
                          u.assignedSubjects &&
                          u.assignedSubjects.length > 0
                            ? ` · Mapel: ${u.assignedSubjects.join(', ')}`
                            : ''}
                          {u.category === 'guru' && teacherAccesses.includes('koordinator')
                            ? ` · ${getEffectiveCoordinatorRoles(u)
                                .map((r) => ROLE_LABELS[r])
                                .join(', ')}`
                            : ''}
                        </p>
                        {u.scheduleNote && (
                          <p className="mt-0.5 text-[11px] text-[#546E7A]">{u.scheduleNote}</p>
                        )}
                      </td>
                      <td className="p-3 align-top">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(u)}
                          disabled={isSelf && u.active}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                            u.active
                              ? 'bg-[#66BB6A]/15 text-[#1B5E20] hover:bg-[#66BB6A]/25'
                              : 'bg-[#EF5350]/15 text-[#B71C1C] hover:bg-[#EF5350]/25'
                          } disabled:opacity-60`}
                        >
                          {u.active ? (
                            <>
                              <UserCheck className="h-3 w-3" /> Aktif
                            </>
                          ) : (
                            <>
                              <UserX className="h-3 w-3" /> Nonaktif
                            </>
                          )}
                        </button>
                      </td>
                      <td className="p-3 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          aria-label={`Ubah akun ${u.username}`}
                          className="mr-1 rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setConfirmDelete(u)}
                          aria-label={`Hapus akun ${u.username}`}
                          className="rounded-lg p-1.5 text-[#EF5350] hover:bg-[#EF5350]/10 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Managed User Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#263238]/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="managed-user-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#CFD8DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECEFF1] pb-3">
              <h3 id="managed-user-modal-title" className="text-base font-semibold text-[#263238]">
                {editing.id ? 'Ubah Akun Pengguna' : 'Tambah Pengguna Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Tutup form pengguna"
                className="rounded-lg p-1 text-[#78909C] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-[#EF5350]/40 bg-[#EF5350]/10 px-3 py-2 text-xs text-[#B71C1C]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Unified User Category Dropdown */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mu-category"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Jenis Pengguna *
                  </label>
                  <select
                    id="mu-category"
                    value={editing.category}
                    onChange={(e) => {
                      const cat = e.target.value as UserCategory;
                      setEditing({
                        ...editing,
                        category: cat,
                        teacherAccesses:
                          cat === 'guru'
                            ? editing.teacherAccesses && editing.teacherAccesses.length > 0
                              ? editing.teacherAccesses
                              : ['guru_umum']
                            : [],
                        coordinatorRoles:
                          editing.coordinatorRoles && editing.coordinatorRoles.length > 0
                            ? editing.coordinatorRoles
                            : ['koordinator_akademik'],
                      });
                    }}
                    className="w-full rounded-lg border border-[#CFD8DC] bg-white px-3 py-2 text-sm text-[#263238]"
                  >
                    {CATEGORY_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {USER_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="mu-schedule-note"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Jadwal / Catatan Penugasan
                  </label>
                  <input
                    id="mu-schedule-note"
                    type="text"
                    value={editing.scheduleNote ?? ''}
                    onChange={(e) => setEditing({ ...editing, scheduleNote: e.target.value })}
                    placeholder="cth: Piket Senin–Selasa · Wali Kelas 5"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
              </div>

              {/* Multi-access checklist for Guru */}
              {editing.category === 'guru' && (
                <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3.5">
                  <div className="flex items-center justify-between mb-2.5">
                    <p className="text-xs font-semibold text-[#263238]">
                      Checklist Akses Pengguna Guru *{' '}
                      <span className="font-normal text-[#546E7A]">
                        (boleh pilih lebih dari satu sesuai jadwal &amp; penugasan)
                      </span>
                    </p>
                    <span className="text-[11px] font-mono text-[#546E7A]">
                      {(editing.teacherAccesses ?? []).length} dipilih
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {TEACHER_ACCESS_OPTIONS.map((opt) => {
                      const checked = (editing.teacherAccesses ?? []).includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => handleToggleTeacherAccess(opt.key)}
                          className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                            checked
                              ? 'border-[#546E7A] bg-white text-[#263238] shadow-sm'
                              : 'border-[#CFD8DC] bg-white/60 text-[#546E7A] hover:bg-white'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#546E7A]" />
                          ) : (
                            <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#90A4AE]" />
                          )}
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-[#263238]">
                              {TEACHER_ACCESS_LABELS[opt.key]}
                            </span>
                            <span className="block text-[11px] text-[#78909C] leading-snug">
                              {opt.hint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Conditional subject scoping when Guru Mapel is checked */}
              {editing.category === 'guru' &&
                (editing.teacherAccesses ?? []).includes('guru_mapel') && (
                  <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3">
                    <p className="text-xs font-medium text-[#37474F] mb-2">
                      Mata Pelajaran yang Diampu untuk Guru Mapel{' '}
                      <span className="text-[#78909C]">(kosongkan jika semua mapel umum)</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {subjectChoices.map((subj) => {
                        const checked = (editing.assignedSubjects ?? []).includes(subj);
                        return (
                          <label
                            key={subj}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                              checked
                                ? 'border-[#546E7A] bg-[#546E7A] text-white'
                                : 'border-[#CFD8DC] bg-white text-[#37474F]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={checked}
                              onChange={() => handleToggleSubject(subj)}
                            />
                            {subj}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Conditional coordinator fields checklist */}
              {editingNeedsCoordFields && (
                <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3">
                  <p className="text-xs font-medium text-[#37474F] mb-2">
                    Bidang Koordinator yang Ditugaskan *
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {COORDINATOR_ROLES.map((role) => {
                      const checked = (editing.coordinatorRoles ?? []).includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => handleToggleCoordinatorRole(role)}
                          className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium text-left transition-colors ${
                            checked
                              ? 'border-[#546E7A] bg-white text-[#263238]'
                              : 'border-[#CFD8DC] bg-white/60 text-[#546E7A] hover:bg-white'
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#546E7A]" />
                          ) : (
                            <Square className="h-3.5 w-3.5 shrink-0 text-[#90A4AE]" />
                          )}
                          <span>{ROLE_LABELS[role]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional linked student scoping for Siswa */}
              {editing.category === 'siswa' && (
                <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3">
                  <p className="text-xs font-medium text-[#37474F] mb-2">
                    Tautkan Data Siswa (hanya dapat melihat data siswa terpilih)
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {students.map((stu) => {
                      const checked = (editing.linkedStudentIds ?? []).includes(stu.id);
                      return (
                        <label
                          key={stu.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-white"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleStudent(stu.id)}
                          />
                          <span className="font-medium text-[#263238]">{stu.name}</span>
                          <span className="text-[#78909C] font-mono text-[11px]">
                            {stu.nis} · {stu.className}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Credentials & Identity */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="mu-username"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Username Login *
                  </label>
                  <input
                    id="mu-username"
                    type="text"
                    required
                    value={editing.username}
                    onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                    placeholder="cth: ust_fauzi"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm font-mono text-[#263238]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mu-password"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      id="mu-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={editing.password}
                      onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                      className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 pr-9 text-sm text-[#263238]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2 top-2 rounded p-1 text-[#78909C] hover:bg-[#ECEFF1]"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="mu-display-name"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Nama Lengkap *
                  </label>
                  <input
                    id="mu-display-name"
                    type="text"
                    required
                    value={editing.displayName}
                    onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                    placeholder="cth: Ustadz Ahmad Fauzi"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mu-email"
                    className="block text-xs font-medium text-[#37474F] mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="mu-email"
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    placeholder="nama@sditalikhlash.sch.id"
                    className="w-full rounded-lg border border-[#CFD8DC] px-3 py-2 text-sm text-[#263238]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#37474F]">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  />
                  Akun aktif dan diizinkan masuk ke aplikasi
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#37474F]">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.mustChangePassword)}
                    onChange={(e) =>
                      setEditing({ ...editing, mustChangePassword: e.target.checked })
                    }
                  />
                  Wajib ganti password saat login berikutnya
                </label>
                {editing.category !== 'admin' && editing.category !== 'siswa' && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0D47A1]">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.isPrincipal)}
                      onChange={(e) =>
                        setEditing({ ...editing, isPrincipal: e.target.checked })
                      }
                    />
                    Penugasan Kepala Sekolah
                  </label>
                )}
              </div>

              {/* Live Combined Module Access Preview */}
              <div className="rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#263238] mb-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#546E7A]" />
                  <span>
                    Pratinjau Gabungan Hak Akses ({previewModules.length} modul dari{' '}
                    {editing.category === 'guru'
                      ? `${(editing.teacherAccesses ?? []).length} tugas guru`
                      : USER_CATEGORY_LABELS[editing.category]}
                    )
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {previewModules.map((mod) => (
                    <span
                      key={mod}
                      className="rounded border border-[#CFD8DC] bg-white px-2 py-0.5 text-[10px] font-medium text-[#37474F]"
                    >
                      {MODULE_SHORT_LABELS[mod]}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#ECEFF1] pt-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-[#CFD8DC] px-4 py-2 text-xs font-medium text-[#546E7A] hover:bg-[#F5F7FA]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#546E7A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#37474F] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengguna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        destructive
        title="Hapus Akun Pengguna?"
        description={
          confirmDelete
            ? `Akun "${confirmDelete.displayName}" (@${confirmDelete.username}) akan dihapus dari daftar pengguna aplikasi.`
            : ''
        }
        confirmLabel="Ya, Hapus Akun"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          const target = confirmDelete;
          setConfirmDelete(null);
          if (!target) return;
          try {
            await onDeleteUser(target.id);
            onNotify(`Akun "${target.username}" berhasil dihapus.`, 'info');
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Gagal menghapus akun.', 'error');
          }
        }}
      />
    </div>
  );
};
