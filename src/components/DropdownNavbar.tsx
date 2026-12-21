import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  Contact,
  DatabaseBackup,
  FileBarChart2,
  FileCheck2,
  FolderOpen,
  GraduationCap,
  History,
  Home,
  LayoutDashboard,
  LineChart,
  MessageSquare,
  Moon,
  QrCode,
  School,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCircle2,
  Users,
} from 'lucide-react';
import type { ModuleKey } from '../types';

export interface NavEntry {
  key: ModuleKey;
  label: string;
  description?: string;
  icon: React.FC<{ className?: string }>;
}

export interface NavSection {
  title?: string;
  entries: NavEntry[];
}

export interface NavGroup {
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  directKey?: ModuleKey;
  sections?: NavSection[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'beranda',
    label: 'Beranda',
    icon: LayoutDashboard,
    directKey: 'dashboard',
  },
  {
    id: 'buku_induk_group',
    label: 'Buku Induk',
    icon: BookMarked,
    sections: [
      {
        title: 'Profil & Kepegawaian',
        entries: [
          {
            key: 'school_identity',
            label: 'Identitas Sekolah',
            description: 'Profil institusi & tahun ajaran aktif',
            icon: School,
          },
          {
            key: 'teachers',
            label: 'Data Guru & Penugasan',
            description: 'Tenaga pendidik & penugasan multi-peran',
            icon: UserCircle2,
          },
        ],
      },
      {
        title: 'Data Siswa',
        entries: [
          {
            key: 'students',
            label: 'Data Master Siswa',
            description: 'Daftar lengkap & biodata peserta didik',
            icon: Users,
          },
          {
            key: 'parent_portal',
            label: 'Portal Siswa',
            description: 'Ringkasan capaian terpadu siswa & wali',
            icon: Home,
          },
          {
            key: 'buku_induk',
            label: 'Buku Induk Siswa Digital',
            description: 'Rekam jejak permanen NIS & cetak PDF',
            icon: BookMarked,
          },
          {
            key: 'promotions',
            label: 'Kenaikan Kelas Otomatis',
            description: 'Naik kelas, mutasi, lulus & pemulihan batch',
            icon: ArrowUpRight,
          },
        ],
      },
      {
        title: 'Akademik',
        entries: [
          {
            key: 'classes',
            label: 'Manajemen Akademik',
            description: 'Rombel, kelas Tahfiz/Ummi, mapel & jadwal',
            icon: Building2,
          },
        ],
      },
    ],
  },
  {
    id: 'laporan_group',
    label: 'Laporan',
    icon: FileBarChart2,
    sections: [
      {
        title: 'Program & Harian',
        entries: [
          {
            key: 'tahfiz',
            label: "Tahfiz Al-Qur'an",
            description: 'Ziyadah, murajaah, tasmi’ & evaluasi',
            icon: BookOpen,
          },
          {
            key: 'ummi',
            label: 'Metode Ummi',
            description: 'Progres jilid, tajwid & kenaikan jilid',
            icon: ScrollText,
          },
          {
            key: 'diniyah',
            label: 'Diniyah',
            description: 'Nilai fikih, akidah akhlak & bahasa Arab',
            icon: Moon,
          },
          {
            key: 'attendance',
            label: 'Absensi QR Harian',
            description: 'Rekap kehadiran masuk & pulang siswa',
            icon: QrCode,
          },
        ],
      },
      {
        title: 'Akademik & Evaluasi',
        entries: [
          {
            key: 'academics',
            label: 'Umum, Mapel & Akademik',
            description: 'Nilai, jurnal mengajar, harian & tugas',
            icon: GraduationCap,
          },
          {
            key: 'monthly_reports',
            label: 'Laporan Bulanan Guru',
            description: 'Pengiriman, telaah & persetujuan laporan',
            icon: FileCheck2,
          },
          {
            key: 'teacher_monitoring',
            label: 'Monitoring Kinerja Guru',
            description: '8 indikator administrasi & pengingat otomatis',
            icon: LineChart,
          },
          {
            key: 'student_affairs',
            label: 'Kesiswaan & Kasus',
            description: 'Perkembangan, kejadian & tindak lanjut siswa',
            icon: ShieldAlert,
          },
          {
            key: 'reports',
            label: 'Rapor Terpadu & Ekspor',
            description: 'Cetak rapor semester/tahunan & arsip rapor',
            icon: FileBarChart2,
          },
        ],
      },
    ],
  },
  {
    id: 'lainnya_group',
    label: 'Lainnya',
    icon: FolderOpen,
    sections: [
      {
        title: 'Operasional & Dukungan',
        entries: [
          {
            key: 'communication',
            label: 'Komunikasi & Pesan',
            description: 'Koordinasi guru, wali murid & Google Chat',
            icon: MessageSquare,
          },
          {
            key: 'documents',
            label: 'Dokumen & Google Drive',
            description: 'Modul ajar, RPP & arsip berkas sekolah',
            icon: FolderOpen,
          },
          {
            key: 'calendar',
            label: 'Kalender Akademik',
            description: 'Agenda ujian, tasmi’ akbar & rapat guru',
            icon: CalendarDays,
          },
          {
            key: 'contacts',
            label: 'Buku Kontak',
            description: 'Direktori guru & orang tua/wali murid',
            icon: Contact,
          },
          {
            key: 'notifications',
            label: 'Notifikasi Sistem',
            description: 'Pengingat tugas, laporan & status backup',
            icon: Bell,
          },
        ],
      },
    ],
  },
  {
    id: 'pengaturan_group',
    label: 'Pengaturan',
    icon: Settings,
    sections: [
      {
        title: 'Sistem & Keamanan',
        entries: [
          {
            key: 'settings',
            label: 'Manajemen Pengguna',
            description: 'Akun siswa, guru (multi-akses), koordinator & admin',
            icon: Users,
          },
          {
            key: 'audit_logs',
            label: 'Audit Log Aktivitas',
            description: 'Jejak riwayat perubahan data sistem',
            icon: History,
          },
          {
            key: 'backups',
            label: 'Backup & Arsip Tahunan',
            description: 'Cadangan database, uji restore & arsip tahun',
            icon: DatabaseBackup,
          },
        ],
      },
    ],
  },
];

export function filterNavGroups(allowedModules: ModuleKey[]): NavGroup[] {
  const allowed = new Set(allowedModules);
  const result: NavGroup[] = [];
  for (const group of NAV_GROUPS) {
    if (group.directKey) {
      if (allowed.has(group.directKey)) result.push(group);
      continue;
    }
    const filteredSections = (group.sections ?? [])
      .map((sec) => ({
        ...sec,
        entries: sec.entries.filter((e) => allowed.has(e.key)),
      }))
      .filter((sec) => sec.entries.length > 0);
    if (filteredSections.length > 0) {
      result.push({ ...group, sections: filteredSections });
    }
  }
  return result;
}

export function findBreadcrumbForModule(moduleKey: ModuleKey): string[] {
  for (const group of NAV_GROUPS) {
    if (group.directKey === moduleKey) return [group.label];
    for (const sec of group.sections ?? []) {
      const found = sec.entries.find((e) => e.key === moduleKey);
      if (found) {
        return sec.title ? [group.label, sec.title, found.label] : [group.label, found.label];
      }
    }
  }
  return [];
}

interface DropdownNavbarProps {
  allowedModules: ModuleKey[];
  activeModule: ModuleKey;
  unreadNotifications: number;
  onSelect: (key: ModuleKey) => void;
}

export const DesktopDropdownNavbar: React.FC<DropdownNavbarProps> = ({
  allowedModules,
  activeModule,
  unreadNotifications,
  onSelect,
}) => {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);

  const visibleGroups = filterNavGroups(allowedModules);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroupId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const isGroupActive = (group: NavGroup) => {
    if (group.directKey) return activeModule === group.directKey;
    return (group.sections ?? []).some((s) => s.entries.some((e) => e.key === activeModule));
  };

  return (
    <div ref={navRef} className="hidden lg:flex items-center gap-1" role="menubar" aria-label="Navigasi utama">
      {visibleGroups.map((group) => {
        const GroupIcon = group.icon;
        const active = isGroupActive(group);
        const isOpen = openGroupId === group.id;

        if (group.directKey) {
          return (
            <button
              key={group.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenGroupId(null);
                onSelect(group.directKey!);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#546E7A] text-white shadow-xs'
                  : 'text-[#37474F] hover:bg-[#ECEFF1]'
              }`}
            >
              <GroupIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{group.label}</span>
            </button>
          );
        }

        const flatEntries = (group.sections ?? []).flatMap((s) => s.entries);
        if (flatEntries.length === 1 && visibleGroups.length === 1) {
          const single = flatEntries[0];
          const SingleIcon = single.icon;
          const singleActive = activeModule === single.key;
          return (
            <button
              key={single.key}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenGroupId(null);
                onSelect(single.key);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                singleActive
                  ? 'bg-[#546E7A] text-white shadow-xs'
                  : 'text-[#37474F] hover:bg-[#ECEFF1]'
              }`}
            >
              <SingleIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{single.label}</span>
            </button>
          );
        }

        const totalCols = (group.sections?.length ?? 1) >= 2 ? 2 : 1;
        const alignRight = group.id === 'pengaturan_group' || group.id === 'lainnya_group';

        return (
          <div key={group.id} className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              onClick={() => setOpenGroupId((prev) => (prev === group.id ? null : group.id))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                active || isOpen
                  ? active
                    ? 'bg-[#546E7A] text-white shadow-xs'
                    : 'bg-[#ECEFF1] text-[#263238]'
                  : 'text-[#37474F] hover:bg-[#ECEFF1]'
              }`}
            >
              <GroupIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{group.label}</span>
              {group.id === 'lainnya_group' && unreadNotifications > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                    active ? 'bg-white/25 text-white' : 'bg-[#EF5350] text-white'
                  }`}
                >
                  {unreadNotifications}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isOpen && (
              <div
                role="menu"
                className={`absolute top-full mt-2 z-50 rounded-xl border border-[#CFD8DC] bg-white p-3.5 shadow-xl ${
                  alignRight ? 'right-0' : 'left-0'
                } ${totalCols === 2 ? 'w-[620px] max-w-[calc(100vw-2rem)]' : 'w-[330px] max-w-[calc(100vw-2rem)]'}`}
              >
                <div className={totalCols === 2 ? 'grid grid-cols-2 gap-4' : 'space-y-2'}>
                  {group.sections?.map((sec, sIdx) => (
                    <div
                      key={sec.title || sIdx}
                      className={`space-y-1 ${
                        group.sections!.length === 3 && sIdx === 1 ? 'row-span-2' : ''
                      }`}
                    >
                      {sec.title && (
                        <p className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#78909C]">
                          {sec.title}
                        </p>
                      )}
                      {sec.entries.map((entry) => {
                        const EntryIcon = entry.icon;
                        const entryActive = activeModule === entry.key;
                        return (
                          <button
                            key={entry.key}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenGroupId(null);
                              onSelect(entry.key);
                            }}
                            className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                              entryActive
                                ? 'bg-[#546E7A] text-white'
                                : 'text-[#263238] hover:bg-[#F5F7FA]'
                            }`}
                          >
                            <EntryIcon
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                entryActive ? 'text-white' : 'text-[#546E7A]'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium">{entry.label}</span>
                                {entry.key === 'notifications' && unreadNotifications > 0 && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                                      entryActive
                                        ? 'bg-white/25 text-white'
                                        : 'bg-[#EF5350]/15 text-[#C62828]'
                                    }`}
                                  >
                                    {unreadNotifications}
                                  </span>
                                )}
                              </div>
                              {entry.description && (
                                <p
                                  className={`mt-0.5 text-[11px] leading-snug ${
                                    entryActive ? 'text-white/80' : 'text-[#78909C]'
                                  }`}
                                >
                                  {entry.description}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

interface MobileAccordionNavProps {
  allowedModules: ModuleKey[];
  activeModule: ModuleKey;
  unreadNotifications: number;
  onSelect: (key: ModuleKey) => void;
}

export const MobileAccordionNav: React.FC<MobileAccordionNavProps> = ({
  allowedModules,
  activeModule,
  unreadNotifications,
  onSelect,
}) => {
  const visibleGroups = filterNavGroups(allowedModules);
  const activeGroupId =
    visibleGroups.find((g) =>
      g.directKey === activeModule ||
      (g.sections ?? []).some((s) => s.entries.some((e) => e.key === activeModule)),
    )?.id ?? visibleGroups[0]?.id;

  const [expandedId, setExpandedId] = useState<string | null>(activeGroupId ?? null);

  return (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1.5" aria-label="Menu navigasi mobile">
      {visibleGroups.map((group) => {
        const GroupIcon = group.icon;
        if (group.directKey) {
          const active = activeModule === group.directKey;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => onSelect(group.directKey!)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold ${
                active ? 'bg-[#546E7A] text-white' : 'text-[#263238] hover:bg-[#ECEFF1]'
              }`}
            >
              <GroupIcon className="h-4 w-4 shrink-0" />
              <span>{group.label}</span>
            </button>
          );
        }

        const isExpanded = expandedId === group.id;
        return (
          <div key={group.id} className="rounded-lg border border-[#ECEFF1] bg-[#FAFAFA]/60">
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setExpandedId((prev) => (prev === group.id ? null : group.id))}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-[#263238]"
            >
              <span className="inline-flex items-center gap-2.5">
                <GroupIcon className="h-4 w-4 text-[#546E7A]" />
                <span>{group.label}</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#78909C] transition-transform ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isExpanded && (
              <div className="space-y-2 border-t border-[#ECEFF1] bg-white px-2 py-2 rounded-b-lg">
                {group.sections?.map((sec, idx) => (
                  <div key={sec.title || idx} className="space-y-0.5">
                    {sec.title && (
                      <p className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[#90A4AE]">
                        {sec.title}
                      </p>
                    )}
                    {sec.entries.map((entry) => {
                      const EntryIcon = entry.icon;
                      const active = activeModule === entry.key;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => onSelect(entry.key)}
                          className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium ${
                            active
                              ? 'bg-[#546E7A] text-white'
                              : 'text-[#37474F] hover:bg-[#ECEFF1]'
                          }`}
                        >
                          <EntryIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{entry.label}</span>
                          {entry.key === 'notifications' && unreadNotifications > 0 && (
                            <span
                              className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-mono ${
                                active ? 'bg-white/25 text-white' : 'bg-[#EF5350]/15 text-[#C62828]'
                              }`}
                            >
                              {unreadNotifications}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
};

export const DesktopSidebarNav: React.FC<DropdownNavbarProps> = ({
  allowedModules,
  activeModule,
  unreadNotifications,
  onSelect,
}) => {
  const visibleGroups = filterNavGroups(allowedModules);

  // Track explicitly collapsed groups so every group is open by default like a classic sidebar
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});

  const toggleGroup = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3" aria-label="Navigasi sidebar">
      {visibleGroups.map((group) => {
        const GroupIcon = group.icon;

        // Direct single-link group (e.g., Beranda)
        if (group.directKey) {
          const active = activeModule === group.directKey;
          return (
            <button
              key={group.id}
              type="button"
              onClick={() => onSelect(group.directKey!)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#546E7A] text-white shadow-xs'
                  : 'text-[#37474F] hover:bg-[#ECEFF1]'
              }`}
            >
              <GroupIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{group.label}</span>
            </button>
          );
        }

        // Role with a single accessible module (e.g., Guru Piket -> Absensi QR Harian)
        const flatEntries = (group.sections ?? []).flatMap((s) => s.entries);
        if (visibleGroups.length === 1 && flatEntries.length === 1) {
          const single = flatEntries[0];
          const SingleIcon = single.icon;
          const active = activeModule === single.key;
          return (
            <button
              key={single.key}
              type="button"
              onClick={() => onSelect(single.key)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#546E7A] text-white shadow-xs'
                  : 'text-[#37474F] hover:bg-[#ECEFF1]'
              }`}
            >
              <SingleIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{single.label}</span>
            </button>
          );
        }

        const isCollapsed = Boolean(collapsedIds[group.id]);
        const hasActiveChild = flatEntries.some((e) => e.key === activeModule);

        return (
          <div key={group.id} className="space-y-1">
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => toggleGroup(group.id)}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                hasActiveChild ? 'text-[#263238]' : 'text-[#78909C] hover:text-[#37474F]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <GroupIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{group.label}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
                {group.id === 'lainnya_group' && unreadNotifications > 0 && (
                  <span className="rounded bg-[#EF5350] px-1.5 py-0.5 text-[9px] font-mono leading-none text-white">
                    {unreadNotifications}
                  </span>
                )}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    isCollapsed ? '-rotate-90' : ''
                  }`}
                />
              </span>
            </button>

            {!isCollapsed && (
              <div className="space-y-0.5 pl-1">
                {flatEntries.map((entry) => {
                  const EntryIcon = entry.icon;
                  const active = activeModule === entry.key;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => onSelect(entry.key)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#546E7A] text-white shadow-xs'
                          : 'text-[#37474F] hover:bg-[#ECEFF1]'
                      }`}
                    >
                      <EntryIcon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-[#546E7A]'}`}
                      />
                      <span className="truncate flex-1">{entry.label}</span>
                      {entry.key === 'notifications' && unreadNotifications > 0 && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                            active
                              ? 'bg-white/25 text-white'
                              : 'bg-[#EF5350]/15 text-[#C62828]'
                          }`}
                        >
                          {unreadNotifications}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
};
