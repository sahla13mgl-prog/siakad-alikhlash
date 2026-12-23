import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Contact,
  DatabaseBackup,
  FileBarChart2,
  FileCheck2,
  FolderOpen,
  GraduationCap,
  History,
  Home,
  Info,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  QrCode,
  School,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import schoolCrestLogo from './assets/images/school_crest_logo_1797677320044.jpg';
import {
  ROLE_LABELS,
  type AcademicArchiveRecord,
  type BackupScheduleConfig,
  type ClassRoom,
  type DatabaseBackupRecord,
  type EnrollmentStatus,
  type GradeWeights,
  type ManagedUser,
  type ModuleKey,
  type NotificationItem,
  type ProgramGroup,
  type ProgramSessionAttendance,
  type PromotionBatchRecord,
  type ReportCardApprovalRecord,
  type ReportCardTemplate,
  type SchoolSettings,
  type Student,
  type TeacherAssignment,
  type TeacherEvaluationRecord,
  type UserProfile,
  type UserRole,
} from './types';
import {
  getAllowedModulesForRole,
  getDefaultModuleForRole,
  getHomeroomClassForTeacher,
  getIndonesianDayName,
  getTeacherAssignedClassesAllDays,
  getTeacherDiniyahClasses,
  getTeacherDiniyahSubjects,
  getTeacherDutyDays,
  getTeacherProgramGroups,
  isTeacherOnDutyToday,
  matchesTeacherName,
  resolveEffectiveGradeWeights,
  resolveLiveTeacherSubjects,
} from './utils/academic';
import {
  buildTeacherMessageTargets,
  clearDeletedProgramGroupFromStudents,
  clearReportsOnlyData,
  ensureTeacherRoleForProgramGroup,
  filterMessagesForRole,
  getEffectiveAssignmentRoles,
  getSupervisingTeachersForStudents,
  REPORT_ONLY_COLLECTIONS,
  syncAssignmentFromClassHomeroom,
  syncClassesFromHomeroomAssignment,
  syncPrincipalToManagedUsers,
  syncTeacherAssignmentsToManagedUsers,
} from './utils/schoolUtils';
import {
  applyPromotionBatch,
  buildBackupRecord,
  DEFAULT_REPORT_TEMPLATE,
  revertPromotionBatch,
  validateBackupPayload,
} from './utils/advancedSchool';
import {
  authenticateDemoUser,
  buildAutoStudentAccount,
  buildAutoTeacherAccount,
  buildManagedAuthEmail,
  DEFAULT_STUDENT_PASSWORD,
  DEFAULT_TEACHER_PASSWORD,
} from './utils/demoAuth';
import {
  clearAllSchoolData,
  clearDemoSession,
  loadDemoSession,
  loadDemoSnapshot,
  saveDemoSession,
  saveDemoSnapshot,
} from './lib/demoStorage';
import {
  connectGoogleDriveForBackup,
  getAccessToken,
  initFirebaseAuth,
  mapFirebaseAuthError,
  provisionManagedAuthAccount,
  signInWithGoogleWorkspace,
  signInWithManagedCredentials,
  signOutApp,
  testFirestoreConnection,
  updateCurrentAuthPassword,
} from './lib/firebase';
import {
  appendAuditLog,
  defaultSchoolSettings,
  deleteAllInCollections,
  deleteOwnedDoc,
  loadAllSchoolData,
  loadManagedUserById,
  loadOrCreateUserProfile,
  loadSchoolMember,
  pushFullSnapshotToFirestore,
  pushSnapshotDiffToFirestore,
  saveOwnedDoc,
  saveSchoolMember,
  SYNCED_ARRAY_COLLECTIONS,
  updateOwnedDoc,
  updateUserActiveRole,
  type SchoolSnapshot,
} from './lib/schoolStore';
import { SignedOutScreen } from './components/SignedOutScreen';
import { ForcePasswordChangeModal } from './components/ForcePasswordChangeModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  DesktopSidebarNav,
  findBreadcrumbForModule,
  MobileAccordionNav,
} from './components/DropdownNavbar';
import { DashboardView } from './views/DashboardView';
import { StudentsView } from './views/StudentsView';
import { MasterStaffView } from './views/MasterStaffView';
import { AttendanceView } from './views/AttendanceView';
import { TahfizView } from './views/TahfizView';
import { UmmiView } from './views/UmmiView';
import { DiniyahView } from './views/DiniyahView';
import { AcademicsView } from './views/AcademicsView';
import { ParentPortalView } from './views/ParentPortalView';
import { MonthlyReportsView } from './views/MonthlyReportsView';
import { CommunicationView } from './views/CommunicationView';
import { DocumentsDriveView } from './views/DocumentsDriveView';
import { CalendarView } from './views/CalendarView';
import { ContactsView } from './views/ContactsView';
import { ReportsView } from './views/ReportsView';
import { NotificationsView } from './views/NotificationsView';
import { SettingsView } from './views/SettingsView';
import { BukuIndukView } from './views/BukuIndukView';
import { PromotionView } from './views/PromotionView';
import { TeacherMonitoringView } from './views/TeacherMonitoringView';
import { BackupArchiveView } from './views/BackupArchiveView';
import { StudentAffairsView } from './views/StudentAffairsView';

const NAV_META: Record<
  ModuleKey,
  { label: string; icon: React.FC<{ className?: string }>; group: string }
> = {
  dashboard: { label: 'Beranda', icon: LayoutDashboard, group: 'Utama' },
  parent_portal: { label: 'Portal Anak', icon: Home, group: 'Utama' },
  attendance: { label: 'Absensi QR', icon: QrCode, group: 'Harian' },
  tahfiz: { label: 'Tahfiz Al-Qur\'an', icon: BookOpen, group: 'Program' },
  ummi: { label: 'Metode Ummi', icon: ScrollText, group: 'Program' },
  diniyah: { label: 'Diniyah', icon: Moon, group: 'Program' },
  academics: { label: 'Akademik & Nilai', icon: GraduationCap, group: 'Program' },
  students: { label: 'Data Siswa', icon: Users, group: 'Data Master' },
  buku_induk: { label: 'Buku Induk Digital', icon: BookMarked, group: 'Data Master' },
  promotions: { label: 'Kenaikan Kelas', icon: ArrowUpRight, group: 'Data Master' },
  teachers: { label: 'Guru & Penugasan', icon: UserCircle2, group: 'Data Master' },
  classes: { label: 'Kelas & Mapel', icon: Building2, group: 'Data Master' },
  monthly_reports: { label: 'Laporan Bulanan', icon: FileCheck2, group: 'Koordinasi' },
  teacher_monitoring: { label: 'Monitoring Guru', icon: LineChart, group: 'Koordinasi' },
  documents: { label: 'Dokumen & Drive', icon: FolderOpen, group: 'Koordinasi' },
  communication: { label: 'Komunikasi', icon: MessageSquare, group: 'Koordinasi' },
  calendar: { label: 'Kalender', icon: CalendarDays, group: 'Koordinasi' },
  contacts: { label: 'Kontak', icon: Contact, group: 'Koordinasi' },
  reports: { label: 'Rapor Terpadu', icon: FileBarChart2, group: 'Evaluasi' },
  student_affairs: { label: 'Kesiswaan & Kasus', icon: ShieldAlert, group: 'Evaluasi' },
  notifications: { label: 'Notifikasi', icon: Bell, group: 'Sistem' },
  school_identity: { label: 'Identitas Sekolah', icon: School, group: 'Buku Induk' },
  settings: { label: 'Manajemen Pengguna', icon: Settings, group: 'Pengaturan' },
  backups: { label: 'Backup & Arsip', icon: DatabaseBackup, group: 'Pengaturan' },
  audit_logs: { label: 'Audit Log', icon: History, group: 'Pengaturan' },
};

const emptySnapshot = (ownerId = ''): SchoolSnapshot => ({
  settings: defaultSchoolSettings(ownerId),
  students: [],
  teachers: [],
  classes: [],
  subjects: [],
  academicYears: [],
  teacherAssignments: [],
  attendanceRecords: [],
  tahfizRecords: [],
  ummiRecords: [],
  diniyahRecords: [],
  grades: [],
  journals: [],
  dailyReports: [],
  incidents: [],
  assignments: [],
  monthlyReports: [],
  messages: [],
  notifications: [],
  documents: [],
  calendarEvents: [],
  auditLogs: [],
  managedUsers: [],
  enrollmentHistory: [],
  promotionBatches: [],
  reportApprovals: [],
  teacherEvaluations: [],
  backups: [],
  academicArchives: [],
  lessonSchedules: [],
  lessonAttendance: [],
  programGroups: [],
  dutySchedules: [],
});

export function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [data, setData] = useState<SchoolSnapshot>(emptySnapshot());
  const dataRef = useRef<SchoolSnapshot>(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep browser tab icon synced with the uploaded logo in Identitas Sekolah
  useEffect(() => {
    const customLogo = data.settings.schoolLogoUrl?.trim();
    if (!customLogo) return;
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = customLogo;
  }, [data.settings.schoolLogoUrl]);

  const syncFromCloud = useCallback(
    async (
      user: User,
      options?: {
        quiet?: boolean;
        force?: boolean;
        schoolOwnerId?: string;
        isAdminOrOwner?: boolean;
        selfManagedUserId?: string;
      },
    ) => {
      setCloudSyncing(true);
      try {
        const isGoogleProvider = Boolean(
          user.providerData?.some((p) => p.providerId === 'google.com'),
        );
        const targetOwnerId = options?.schoolOwnerId || user.uid;
        const isAdminOrOwner = options?.isAdminOrOwner ?? isGoogleProvider;
        const cloudSnap = await loadAllSchoolData(targetOwnerId, {
          isAdminOrOwner,
          selfManagedUserId: options?.selfManagedUserId,
        });
        const localSnap = loadDemoSnapshot(targetOwnerId);
        const cloudHasRecords =
          cloudSnap.managedUsers.length > 0 ||
          cloudSnap.students.length > 0 ||
          cloudSnap.teachers.length > 0 ||
          cloudSnap.classes.length > 0;
        const localHasRecords =
          localSnap.students.length > 0 ||
          localSnap.teachers.length > 0 ||
          localSnap.classes.length > 0;

        if (isAdminOrOwner && !cloudHasRecords && localHasRecords && !options?.force) {
          if (!options?.quiet) {
            notify(
              'Cloud Firebase masih kosong. Gunakan "Kirim Data Lokal ke Cloud" di Pengaturan agar perangkat lain dapat mengakses data Anda.',
              'info',
            );
          }
          setLastCloudSyncAt(new Date().toISOString());
          return localSnap;
        }

        const hasCloudAdmin = cloudSnap.managedUsers.some(
          (u) => u.username?.toLowerCase() === 'admin',
        );
        const localAdmin = isAdminOrOwner
          ? localSnap.managedUsers.find((u) => u.username?.toLowerCase() === 'admin')
          : undefined;
        const mergedUsers =
          hasCloudAdmin || !localAdmin
            ? cloudSnap.managedUsers
            : [{ ...localAdmin, ownerId: targetOwnerId }, ...cloudSnap.managedUsers];

        const baseHydrated: SchoolSnapshot = {
          ...cloudSnap,
          settings: {
            ...cloudSnap.settings,
            demoModeEnabled: false,
            ownerId: targetOwnerId,
          },
          managedUsers: mergedUsers,
        };
        const userSync = isAdminOrOwner
          ? syncTeacherAssignmentsToManagedUsers(
              baseHydrated.teacherAssignments,
              baseHydrated.teachers,
              baseHydrated.managedUsers,
              baseHydrated.dutySchedules,
            )
          : { users: baseHydrated.managedUsers, changedCount: 0, changedUsers: [] };
        const hydrated: SchoolSnapshot = {
          ...baseHydrated,
          managedUsers: userSync.users,
        };
        dataRef.current = hydrated;
        saveDemoSnapshot(hydrated);
        setData(hydrated);
        setLastCloudSyncAt(new Date().toISOString());
        if (isAdminOrOwner && userSync.changedUsers.length > 0) {
          for (const u of userSync.changedUsers) {
            void saveOwnedDoc(
              'managedUsers',
              u.id,
              u as unknown as Record<string, unknown>,
              targetOwnerId,
            ).catch(() => {});
          }
        }
        return hydrated;
      } catch (err) {
        console.error('Gagal sinkronisasi dari Cloud Firebase:', err);
        if (!options?.quiet) {
          notify('Gagal memuat data dari Cloud Firebase. Periksa koneksi & izin akun.', 'error');
        }
        return null;
      } finally {
        setCloudSyncing(false);
      }
    },
    [notify],
  );

  const hydrateUser = useCallback(async (user: User, token: string | null) => {
    setIsLoadingData(true);
    setAccessToken(token ?? getAccessToken());
    try {
      const userProfile = await loadOrCreateUserProfile(
        user.uid,
        user.email || '',
        user.displayName || '',
        user.photoURL || '',
      );
      const enriched: UserProfile = {
        ...userProfile,
        schoolOwnerId: user.uid,
        authProvider: 'google',
      };
      setProfile(enriched);
      setActiveModule(getDefaultModuleForRole(enriched.activeRole));
      await syncFromCloud(user, { quiet: true, schoolOwnerId: user.uid, isAdminOrOwner: true });
    } catch (err) {
      console.error('Gagal memuat data sekolah:', err);
      notify('Sebagian data belum dapat dimuat. Periksa koneksi internet Anda.', 'error');
    } finally {
      setIsLoadingData(false);
    }
  }, [notify, syncFromCloud]);

  useEffect(() => {
    void testFirestoreConnection();
    const savedSession = loadDemoSession();
    if (savedSession) {
      setDemoMode(savedSession.authProvider !== 'google' && savedSession.authProvider !== 'password');
      setProfile(savedSession);
      setActiveModule(getDefaultModuleForRole(savedSession.activeRole));
      setData(loadDemoSnapshot(savedSession.schoolOwnerId || savedSession.uid));
      setAuthReady(true);
    }

    const unsub = initFirebaseAuth((user, token) => {
      setFirebaseUser(user);
      setAuthReady(true);
      const currentSession = loadDemoSession();
      const isGoogleProvider = Boolean(
        user?.providerData?.some((p) => p.providerId === 'google.com'),
      );
      if (user && currentSession) {
        setDemoMode(false);
        setAccessToken(token ?? getAccessToken());
        if (isGoogleProvider) {
          void syncFromCloud(user, { quiet: true, schoolOwnerId: user.uid, isAdminOrOwner: true });
        } else if (currentSession.schoolOwnerId) {
          if (currentSession.authProvider !== 'password') {
            const upgraded: UserProfile = { ...currentSession, authProvider: 'password' };
            saveDemoSession(upgraded);
            setProfile(upgraded);
          }
          void syncFromCloud(user, {
            quiet: true,
            schoolOwnerId: currentSession.schoolOwnerId,
            isAdminOrOwner: false,
            selfManagedUserId: currentSession.managedUserId,
          });
        }
      } else if (user && !currentSession) {
        if (isGoogleProvider) {
          setDemoMode(false);
          void hydrateUser(user, token);
        } else {
          // Password-auth user without stored session: sign out cleanly back to login form
          void signOutApp();
        }
      } else if (!currentSession) {
        setDemoMode(false);
        setProfile(null);
        setAccessToken(null);
        setData(loadDemoSnapshot('school_admin'));
      }
    });
    return () => unsub();
  }, [hydrateUser, syncFromCloud]);

  const handleConnectCloud = useCallback(async () => {
    setAuthError(null);
    setCloudSyncing(true);
    try {
      const { user, accessToken: token } = await signInWithGoogleWorkspace();
      setFirebaseUser(user);
      setAccessToken(token);
      const synced = await syncFromCloud(user, { schoolOwnerId: user.uid, isAdminOrOwner: true });
      if (profile) {
        setDemoMode(false);
        const updatedProfile: UserProfile = {
          ...profile,
          schoolOwnerId: user.uid,
          authProvider: 'google',
        };
        setProfile(updatedProfile);
        saveDemoSession(updatedProfile);
      }
      if (synced) {
        notify(
          `Cloud Firebase terhubung (${user.email || 'Google'}). Data akun & sekolah telah disinkronkan.`,
          'success',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan Cloud Firebase.';
      if (!msg.includes('popup-closed-by-user')) {
        notify('Gagal menghubungkan Cloud Firebase. Pastikan pop-up browser diizinkan.', 'error');
      }
    } finally {
      setCloudSyncing(false);
    }
  }, [notify, profile, syncFromCloud]);

  const handlePullFromCloud = useCallback(async () => {
    if (!firebaseUser) {
      notify('Hubungkan akun Google Cloud Firebase terlebih dahulu.', 'info');
      return;
    }
    const isGoogleProvider = Boolean(
      firebaseUser.providerData?.some((p) => p.providerId === 'google.com'),
    );
    const targetOwner = profile?.schoolOwnerId || firebaseUser.uid;
    const synced = await syncFromCloud(firebaseUser, {
      force: true,
      schoolOwnerId: targetOwner,
      isAdminOrOwner: isGoogleProvider,
      selfManagedUserId: profile?.managedUserId,
    });
    if (synced) {
      notify(
        `Berhasil menarik data terbaru dari Cloud (${synced.students.length} siswa, ${synced.teachers.length} guru).`,
        'success',
      );
    }
  }, [firebaseUser, notify, profile, syncFromCloud]);

  const handlePushLocalToCloud = useCallback(async () => {
    if (!firebaseUser) {
      notify('Hubungkan akun Google Cloud Firebase terlebih dahulu.', 'info');
      return;
    }
    setCloudSyncing(true);
    try {
      const targetOwner = profile?.schoolOwnerId || firebaseUser.uid;
      const count = await pushFullSnapshotToFirestore(dataRef.current, targetOwner);
      setLastCloudSyncAt(new Date().toISOString());
      notify(`Berhasil mengunggah ${count} data ke Cloud Firebase.`, 'success');
    } catch (err) {
      console.error('Gagal mengunggah data lokal ke Cloud Firebase:', err);
      notify('Gagal mengunggah data ke Cloud Firebase. Periksa koneksi & izin akun.', 'error');
    } finally {
      setCloudSyncing(false);
    }
  }, [firebaseUser, notify, profile]);

  const provisionManagedUserForCloudLogin = useCallback(
    async (user: ManagedUser, quiet = false): Promise<ManagedUser | null> => {
      const isGoogleAdmin = Boolean(
        firebaseUser && firebaseUser.providerData?.some((p) => p.providerId === 'google.com'),
      );
      if (!isGoogleAdmin || !firebaseUser) return null;
      if (!user.password || user.password.length < 6) {
        if (!quiet) {
          notify(
            `Akun "${user.username}" belum diaktifkan lintas browser karena password minimal 6 karakter.`,
            'info',
          );
        }
        return null;
      }
      const authEmail = user.authEmail || buildManagedAuthEmail(user.username);
      const { uid } = await provisionManagedAuthAccount(authEmail, user.password);
      await saveSchoolMember({
        uid,
        managedUserId: user.id,
        schoolOwnerId: firebaseUser.uid,
        username: user.username.trim().toLowerCase(),
        category: user.category,
        active: user.active !== false,
        updatedAt: new Date().toISOString(),
      });
      const updatedUser: ManagedUser = {
        ...user,
        firebaseAuthUid: uid,
        authEmail,
        ownerId: firebaseUser.uid,
        updatedAt: new Date().toISOString(),
      };
      await saveOwnedDoc(
        'managedUsers',
        updatedUser.id,
        updatedUser as unknown as Record<string, unknown>,
        firebaseUser.uid,
      );
      return updatedUser;
    },
    [firebaseUser, notify],
  );

  const handleSyncAuthAccounts = useCallback(async () => {
    const isGoogleAdmin = Boolean(
      firebaseUser && firebaseUser.providerData?.some((p) => p.providerId === 'google.com'),
    );
    if (!isGoogleAdmin || !firebaseUser) {
      notify('Hubungkan akun Google Administrator terlebih dahulu.', 'info');
      return;
    }
    const candidates = dataRef.current.managedUsers.filter(
      (u) => u.active !== false && u.password && u.password.length >= 6 && u.category !== 'admin',
    );
    if (candidates.length === 0) {
      notify(
        'Tidak ada akun guru/siswa dengan password ≥ 6 karakter yang perlu diaktifkan.',
        'info',
      );
      return;
    }
    setCloudSyncing(true);
    let syncedCount = 0;
    let failedCount = 0;
    let firstErrorMessage = '';
    const updatedMap = new Map<string, ManagedUser>();
    try {
      for (const acc of candidates) {
        try {
          const updated = await provisionManagedUserForCloudLogin(acc, true);
          if (updated) {
            updatedMap.set(updated.id, updated);
            syncedCount += 1;
          }
        } catch (err) {
          failedCount += 1;
          const mapped = mapFirebaseAuthError(err);
          if (!firstErrorMessage) firstErrorMessage = mapped.message;
          if (mapped.code === 'operation-not-allowed') {
            break;
          }
        }
      }
      if (updatedMap.size > 0) {
        const nextSnap: SchoolSnapshot = {
          ...dataRef.current,
          managedUsers: dataRef.current.managedUsers.map((u) => updatedMap.get(u.id) ?? u),
        };
        dataRef.current = nextSnap;
        saveDemoSnapshot(nextSnap);
        setData(nextSnap);
        setLastCloudSyncAt(new Date().toISOString());
      }
      if (syncedCount > 0 && failedCount === 0) {
        notify(
          `Berhasil mengaktifkan ${syncedCount} akun guru/siswa untuk login langsung dari browser lain tanpa Google.`,
          'success',
        );
      } else if (syncedCount > 0 && failedCount > 0) {
        notify(
          `${syncedCount} akun aktif, ${failedCount} gagal: ${firstErrorMessage}`,
          'info',
        );
      } else {
        notify(firstErrorMessage || 'Gagal mengaktifkan akun lintas browser.', 'error');
      }
    } finally {
      setCloudSyncing(false);
    }
  }, [firebaseUser, notify, provisionManagedUserForCloudLogin]);

  const handleDemoLogin = async (username: string, password: string, selectedRole: UserRole) => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const cleanUser = username.trim().toLowerCase();
      const hasGoogleSession = Boolean(
        firebaseUser && firebaseUser.providerData?.some((p) => p.providerId === 'google.com'),
      );

      // Path 1: Direct Teacher/Coordinator/Student login via Firebase Email/Password (NO Google popup!)
      if (!hasGoogleSession && cleanUser && cleanUser !== 'admin' && password.length >= 6) {
        try {
          const authEmail = buildManagedAuthEmail(cleanUser);
          const authedUser = await signInWithManagedCredentials(authEmail, password);
          const member = await loadSchoolMember(authedUser.uid);
          if (!member || !member.active) {
            await signOutApp();
            setAuthError(
              'Akun Anda belum terhubung ke data sekolah atau sedang dinonaktifkan Administrator.',
            );
            return;
          }
          const [managedUser, schoolSnap] = await Promise.all([
            loadManagedUserById(member.managedUserId),
            loadAllSchoolData(member.schoolOwnerId, {
              isAdminOrOwner: false,
              selfManagedUserId: member.managedUserId,
            }),
          ]);
          if (!managedUser) {
            await signOutApp();
            setAuthError('Data akun tidak ditemukan di sekolah. Hubungi Administrator.');
            return;
          }
          const roleRes = authenticateDemoUser(
            managedUser.username,
            password,
            selectedRole,
            [managedUser],
            {
              demoEnabled: false,
              skipPasswordCheck: true,
              dutySchedules: schoolSnap.dutySchedules,
              teacherAssignments: schoolSnap.teacherAssignments,
            },
          );
          if (!roleRes.ok || !roleRes.profile) {
            await signOutApp();
            setAuthError(roleRes.error || 'Akses portal tidak sesuai untuk akun ini.');
            return;
          }
          const cloudProfile: UserProfile = {
            ...roleRes.profile,
            schoolOwnerId: member.schoolOwnerId,
            managedUserId: managedUser.id,
            authProvider: 'password',
          };
          const hydrated: SchoolSnapshot = {
            ...schoolSnap,
            settings: {
              ...schoolSnap.settings,
              demoModeEnabled: false,
              ownerId: member.schoolOwnerId,
            },
            managedUsers: [managedUser],
          };
          setFirebaseUser(authedUser);
          setDemoMode(false);
          saveDemoSession(cloudProfile);
          setProfile(cloudProfile);
          setActiveModule(getDefaultModuleForRole(cloudProfile.activeRole));
          dataRef.current = hydrated;
          saveDemoSnapshot(hydrated);
          setData(hydrated);
          setLastCloudSyncAt(new Date().toISOString());
          if (cloudProfile.mustChangePassword) {
            notify('Silakan ubah password awal Anda untuk melanjutkan.', 'info');
          } else {
            notify(`Selamat datang, ${cloudProfile.displayName}.`, 'success');
          }
          return;
        } catch (cloudErr) {
          const mapped = mapFirebaseAuthError(cloudErr);
          // Fallback to local cache only if the username exists locally on this device
          const localSnap = loadDemoSnapshot('school_admin');
          const localCheck = authenticateDemoUser(
            username,
            password,
            selectedRole,
            localSnap.managedUsers,
            {
              demoEnabled: false,
              dutySchedules: localSnap.dutySchedules,
              teacherAssignments: localSnap.teacherAssignments,
            },
          );
          if (!localCheck.ok || !localCheck.profile) {
            setAuthError(mapped.message);
            return;
          }
          saveDemoSession({ ...localCheck.profile, authProvider: 'local' });
          setDemoMode(true);
          setProfile({ ...localCheck.profile, authProvider: 'local' });
          setActiveModule(getDefaultModuleForRole(localCheck.profile.activeRole));
          setData(localSnap);
          notify(`Selamat datang, ${localCheck.profile.displayName}.`, 'success');
          return;
        }
      }

      // Path 2: Google-connected Admin session OR local Admin fallback
      let activeSnap = hasGoogleSession ? dataRef.current : loadDemoSnapshot('school_admin');
      if (hasGoogleSession && firebaseUser && activeSnap.managedUsers.length === 0) {
        const fetched = await syncFromCloud(firebaseUser, {
          quiet: true,
          schoolOwnerId: firebaseUser.uid,
          isAdminOrOwner: true,
        });
        if (fetched) activeSnap = fetched;
      }

      let res = authenticateDemoUser(username, password, selectedRole, activeSnap.managedUsers, {
        demoEnabled: false,
        dutySchedules: activeSnap.dutySchedules,
        teacherAssignments: activeSnap.teacherAssignments,
      });

      if ((!res.ok || !res.profile) && hasGoogleSession && firebaseUser) {
        const refreshed = await syncFromCloud(firebaseUser, {
          quiet: true,
          schoolOwnerId: firebaseUser.uid,
          isAdminOrOwner: true,
        });
        if (refreshed) {
          activeSnap = refreshed;
          res = authenticateDemoUser(username, password, selectedRole, activeSnap.managedUsers, {
            demoEnabled: false,
            dutySchedules: activeSnap.dutySchedules,
            teacherAssignments: activeSnap.teacherAssignments,
          });
        }
      }

      if (!res.ok || !res.profile) {
        setAuthError(res.error || 'Username atau password tidak valid.');
        return;
      }

      const finalProfile: UserProfile = hasGoogleSession && firebaseUser
        ? { ...res.profile, schoolOwnerId: firebaseUser.uid, authProvider: 'google' }
        : { ...res.profile, authProvider: 'local' };
      saveDemoSession(finalProfile);
      setDemoMode(!hasGoogleSession);
      setProfile(finalProfile);
      setActiveModule(getDefaultModuleForRole(finalProfile.activeRole));
      if (hasGoogleSession) {
        dataRef.current = activeSnap;
        saveDemoSnapshot(activeSnap);
        setData(activeSnap);
      } else {
        setData(loadDemoSnapshot(finalProfile.uid));
      }
      if (finalProfile.mustChangePassword) {
        notify('Silakan ubah password awal Anda untuk melanjutkan.', 'info');
      } else {
        notify(`Selamat datang, ${finalProfile.displayName}.`, 'success');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const { user, accessToken: token } = await signInWithGoogleWorkspace();
      setAccessToken(token);
      setFirebaseUser(user);
      if (!profile) {
        clearDemoSession();
        await hydrateUser(user, token);
      } else {
        setDemoMode(false);
        await syncFromCloud(user, { quiet: true });
      }
      notify('Akun Google Workspace berhasil dihubungkan.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (!msg.includes('popup-closed-by-user')) {
        notify('Autentikasi Google belum berhasil diselesaikan. Pastikan popup diizinkan.', 'error');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOutApp();
    }
    clearDemoSession();
    setDemoMode(false);
    setFirebaseUser(null);
    setProfile(null);
    setAccessToken(null);
    setData(emptySnapshot());
    setAuthError(null);
    notify('Anda telah keluar dengan aman.', 'info');
  };

  const activeRole: UserRole = profile?.activeRole ?? 'administrator';
  const isGoogleCloudAdmin = Boolean(
    firebaseUser && firebaseUser.providerData?.some((p) => p.providerId === 'google.com'),
  );
  const ownerId = profile?.schoolOwnerId || firebaseUser?.uid || profile?.uid || 'school_admin';
  const actorName = profile?.displayName || firebaseUser?.displayName || 'Pengguna';
  const actorEmail = profile?.email || firebaseUser?.email || '';

  const allowedModules = useMemo(
    () => getAllowedModulesForRole(activeRole),
    [activeRole],
  );

  useEffect(() => {
    if (!allowedModules.includes(activeModule)) {
      setActiveModule(getDefaultModuleForRole(activeRole));
    }
  }, [activeModule, activeRole, allowedModules]);

  const refreshData = useCallback(async () => {
    if (!ownerId) return;
    const snap = await loadAllSchoolData(ownerId, {
      isAdminOrOwner: isGoogleCloudAdmin || activeRole === 'administrator',
      selfManagedUserId: profile?.managedUserId,
    });
    dataRef.current = snap;
    saveDemoSnapshot(snap);
    setData(snap);
    setLastCloudSyncAt(new Date().toISOString());
  }, [ownerId, isGoogleCloudAdmin, activeRole, profile?.managedUserId]);

  const saveGeneric = useCallback(
    async (col: string, id: string, payload: Record<string, unknown>, auditAction?: string) => {
      if (!ownerId) return;
      if (demoMode) {
        const prev = dataRef.current;
        const nowIso = new Date().toISOString();
        let next: SchoolSnapshot;
        if (col === 'settings') {
          next = {
            ...prev,
            settings: { ...(payload as unknown as SchoolSettings), id, ownerId, updatedAt: nowIso },
          };
        } else {
          const key = col as keyof SchoolSnapshot;
          const list = Array.isArray(prev[key]) ? (prev[key] as Array<{ id: string; createdAt?: string }>) : [];
          const existing = list.find((x) => x.id === id);
          const item = {
            ...payload,
            id,
            ownerId,
            createdAt:
              (typeof payload.createdAt === 'string' && payload.createdAt) ||
              existing?.createdAt ||
              nowIso,
            updatedAt: nowIso,
          } as { id: string; createdAt?: string };
          const updatedList = existing ? list.map((x) => (x.id === id ? item : x)) : [item, ...list];
          next = { ...prev, [key]: updatedList } as SchoolSnapshot;
        }
        if (auditAction) {
          next = {
            ...next,
            auditLogs: [
              {
                id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                action: auditAction,
                module: col,
                detail: `ID: ${id}`,
                actorName,
                actorEmail,
                timestamp: nowIso,
                ownerId,
              },
              ...next.auditLogs,
            ],
          };
        }
        dataRef.current = next;
        saveDemoSnapshot(next);
        setData(next);
        return;
      }

      await saveOwnedDoc(col, id, payload, ownerId);
      if (auditAction) {
        await appendAuditLog(ownerId, actorName, actorEmail, auditAction, col, `ID: ${id}`);
      }
      await refreshData();
    },
    [ownerId, demoMode, actorName, actorEmail, refreshData],
  );

  const deleteGeneric = useCallback(
    async (col: string, id: string) => {
      if (!ownerId) return;
      if (demoMode) {
        const prev = dataRef.current;
        const nowIso = new Date().toISOString();
        const key = col as keyof SchoolSnapshot;
        const list = Array.isArray(prev[key]) ? (prev[key] as Array<{ id: string }>) : [];
        const next: SchoolSnapshot = {
          ...prev,
          [key]: list.filter((x) => x.id !== id),
          auditLogs: [
            {
              id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              action: 'DELETE',
              module: col,
              detail: `Hapus ID: ${id}`,
              actorName,
              actorEmail,
              timestamp: nowIso,
              ownerId,
            },
            ...prev.auditLogs,
          ],
        } as SchoolSnapshot;
        dataRef.current = next;
        saveDemoSnapshot(next);
        setData(next);
        return;
      }

      await deleteOwnedDoc(col, id);
      await appendAuditLog(ownerId, actorName, actorEmail, 'DELETE', col, `Hapus ID: ${id}`);
      await refreshData();
    },
    [ownerId, demoMode, actorName, actorEmail, refreshData],
  );

  const saveLessonAttendanceBatch = useCallback(
    async (entries: ProgramSessionAttendance[]) => {
      if (!ownerId || entries.length === 0) return;
      if (demoMode) {
        const prev = dataRef.current;
        const nowIso = new Date().toISOString();
        const incomingMap = new Map(entries.map((e) => [e.id, { ...e, ownerId, updatedAt: nowIso }]));
        const remaining = prev.lessonAttendance.filter((item) => !incomingMap.has(item.id));
        const next: SchoolSnapshot = {
          ...prev,
          lessonAttendance: [...Array.from(incomingMap.values()), ...remaining],
          auditLogs: [
            {
              id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              action: 'SAVE_SESSION_ATTENDANCE',
              module: 'lessonAttendance',
              detail: `${entries[0].program} · ${entries[0].subjectOrGroup} (${entries[0].date}, ${entries.length} siswa)`,
              actorName,
              actorEmail,
              timestamp: nowIso,
              ownerId,
            },
            ...prev.auditLogs,
          ],
        };
        dataRef.current = next;
        saveDemoSnapshot(next);
        setData(next);
        notify(`Checklist kehadiran ${entries[0].program} (${entries.length} siswa) tersimpan.`, 'success');
        return;
      }

      for (const entry of entries) {
        await saveOwnedDoc('lessonAttendance', entry.id, entry as unknown as Record<string, unknown>, ownerId);
      }
      await appendAuditLog(
        ownerId,
        actorName,
        actorEmail,
        'SAVE_SESSION_ATTENDANCE',
        'lessonAttendance',
        `${entries[0].program} · ${entries[0].subjectOrGroup} (${entries.length} siswa)`,
      );
      await refreshData();
      notify(`Checklist kehadiran ${entries[0].program} (${entries.length} siswa) tersimpan.`, 'success');
    },
    [ownerId, demoMode, actorName, actorEmail, refreshData, notify],
  );

  const handleRoleSwitch = async (nextRole: UserRole) => {
    if (!profile) return;
    const updatedProfile = { ...profile, activeRole: nextRole };
    setProfile(updatedProfile);
    setActiveModule(getDefaultModuleForRole(nextRole));
    saveDemoSession(updatedProfile);
    if (isGoogleCloudAdmin && firebaseUser && profile.uid === firebaseUser.uid) {
      try {
        await updateUserActiveRole(profile.uid, nextRole);
      } catch {
        // Non-fatal: role switch remains active in session
      }
    }
    notify(`Beralih ke tampilan ${ROLE_LABELS[nextRole]}.`, 'info');
  };

  const commitSnapshot = useCallback(
    (next: SchoolSnapshot) => {
      const prev = dataRef.current;
      dataRef.current = next;
      saveDemoSnapshot(next);
      setData(next);
      if (firebaseUser && ownerId && (isGoogleCloudAdmin || activeRole === 'administrator')) {
        void pushSnapshotDiffToFirestore(prev, next, ownerId)
          .then((changed) => {
            if (changed > 0) {
              setLastCloudSyncAt(new Date().toISOString());
            }
          })
          .catch((err) => {
            console.error('Gagal sinkronisasi perubahan ke Cloud Firebase:', err);
            notify(
              'Perubahan tersimpan lokal, namun sinkronisasi ke Cloud Firebase gagal.',
              'error',
            );
          });
      }
    },
    [firebaseUser, ownerId, isGoogleCloudAdmin, activeRole, notify],
  );

  const handleClearReportsOnly = useCallback(async () => {
    const prev = dataRef.current;
    const { snapshot: next, removedCount } = clearReportsOnlyData(
      prev,
      actorName,
      actorEmail,
      ownerId,
    );
    dataRef.current = next;
    saveDemoSnapshot(next);
    setData(next);
    if (firebaseUser && ownerId) {
      setCloudSyncing(true);
      try {
        await deleteAllInCollections(REPORT_ONLY_COLLECTIONS, ownerId);
        await appendAuditLog(
          ownerId,
          actorName,
          actorEmail,
          'CLEAR_REPORTS_ONLY',
          'Sistem',
          `Menghapus ${removedCount} data laporan/transaksi. Manajemen Pengguna & Buku Induk tetap aman.`,
        );
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        console.error('Gagal menghapus data laporan di Cloud Firebase:', err);
        notify('Data laporan lokal dibersihkan, namun penghapusan Cloud Firebase gagal.', 'error');
        setCloudSyncing(false);
        return;
      } finally {
        setCloudSyncing(false);
      }
    }
    notify(
      `Berhasil menghapus ${removedCount} data laporan. Manajemen Pengguna & Buku Induk tetap aman.`,
      'success',
    );
  }, [actorName, actorEmail, ownerId, firebaseUser, notify]);

  const handleClearAllData = useCallback(async () => {
    const prev = dataRef.current;
    const clean = clearAllSchoolData(ownerId || 'school_admin', prev.settings, prev.managedUsers);
    dataRef.current = clean;
    setData(clean);
    setActiveModule('dashboard');
    if (firebaseUser && ownerId) {
      setCloudSyncing(true);
      try {
        const colsToClear = SYNCED_ARRAY_COLLECTIONS.filter(
          (c) => c !== 'managedUsers' && c !== 'auditLogs',
        );
        await deleteAllInCollections(colsToClear, ownerId);
        await pushFullSnapshotToFirestore(clean, ownerId);
        setLastCloudSyncAt(new Date().toISOString());
      } catch (err) {
        console.error('Gagal membersihkan data di Cloud Firebase:', err);
        notify('Data lokal dibersihkan, namun reset Cloud Firebase gagal.', 'error');
        setCloudSyncing(false);
        return;
      } finally {
        setCloudSyncing(false);
      }
    }
    notify('Seluruh data berhasil dibersihkan dan aplikasi siap digunakan.', 'success');
  }, [ownerId, firebaseUser, notify]);

  const appendLocalAudit = useCallback(
    (prev: SchoolSnapshot, action: string, moduleName: string, detail: string): SchoolSnapshot['auditLogs'] => [
      {
        id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        action,
        module: moduleName,
        detail,
        actorName,
        actorEmail,
        timestamp: new Date().toISOString(),
        ownerId,
      },
      ...prev.auditLogs,
    ],
    [actorName, actorEmail, ownerId],
  );

  const handleApplyPromotion = useCallback(
    async (params: {
      selectedStudentIds: string[];
      sourceYear: string;
      targetYear: string;
      targetSemester: 'Ganjil' | 'Genap';
      sourceClass: ClassRoom | null;
      targetClass: ClassRoom | null;
      actionType: Exclude<EnrollmentStatus, 'Aktif'>;
      notes: string;
    }) => {
      const prev = dataRef.current;
      const result = applyPromotionBatch({
        students: prev.students,
        enrollments: prev.enrollmentHistory,
        selectedStudentIds: params.selectedStudentIds,
        sourceYear: params.sourceYear,
        targetYear: params.targetYear,
        targetSemester: params.targetSemester,
        sourceClass: params.sourceClass,
        targetClass: params.targetClass,
        actionType: params.actionType,
        actorName,
        notes: params.notes,
        ownerId,
      });

      const detail = `${params.actionType} untuk ${result.batch.studentSnapshots.length} siswa (${params.sourceYear} → ${params.targetYear} ${params.targetSemester})`;
      const next: SchoolSnapshot = {
        ...prev,
        students: result.students,
        enrollmentHistory: result.enrollments,
        promotionBatches: [result.batch, ...prev.promotionBatches],
        auditLogs: appendLocalAudit(prev, 'PROMOTE_STUDENTS', 'promotions', detail),
      };
      commitSnapshot(next);

      if (!demoMode) {
        await saveOwnedDoc('promotionBatches', result.batch.id, result.batch as unknown as Record<string, unknown>, ownerId);
        await appendAuditLog(ownerId, actorName, actorEmail, 'PROMOTE_STUDENTS', 'promotions', detail);
      }
      notify(`Berhasil memproses ${params.actionType} untuk ${result.batch.studentSnapshots.length} siswa.`, 'success');
    },
    [actorName, actorEmail, ownerId, demoMode, appendLocalAudit, commitSnapshot, notify],
  );

  const handleRevertPromotion = useCallback(
    async (batch: PromotionBatchRecord) => {
      const prev = dataRef.current;
      const reverted = revertPromotionBatch(prev.students, prev.enrollmentHistory, batch, actorName);
      const detail = `Pembatalan batch ${batch.actionType} (${batch.studentSnapshots.length} siswa)`;
      const next: SchoolSnapshot = {
        ...prev,
        students: reverted.students,
        enrollmentHistory: reverted.enrollments,
        promotionBatches: prev.promotionBatches.map((b) => (b.id === batch.id ? reverted.batch : b)),
        auditLogs: appendLocalAudit(prev, 'REVERT_PROMOTION', 'promotions', detail),
      };
      commitSnapshot(next);
      if (!demoMode) {
        await appendAuditLog(ownerId, actorName, actorEmail, 'REVERT_PROMOTION', 'promotions', detail);
      }
      notify('Batch perpindahan kelas berhasil dibatalkan dan dipulihkan.', 'success');
    },
    [actorName, actorEmail, ownerId, demoMode, appendLocalAudit, commitSnapshot, notify],
  );

  const handleCreateBackup = useCallback(
    async (type: DatabaseBackupRecord['type'], customLabel?: string) => {
      const prev = dataRef.current;
      const nowIso = new Date().toISOString();
      try {
        const record = buildBackupRecord({
          snapshot: prev as unknown as Record<string, unknown>,
          label: customLabel || `Backup ${type} (${nowIso.slice(0, 16).replace('T', ' ')})`,
          type,
          createdBy: actorName,
          ownerId,
          nowIso,
        });
        const retention = Math.max(3, prev.settings.backupSchedule?.retentionCount || 10);
        const nextBackups = [record, ...prev.backups].slice(0, retention);
        const nextSettings: SchoolSettings = {
          ...prev.settings,
          backupSchedule: {
            enabled: prev.settings.backupSchedule?.enabled ?? true,
            intervalHours: prev.settings.backupSchedule?.intervalHours ?? 24,
            retentionCount: retention,
            lastRunAt: nowIso,
          },
          updatedAt: nowIso,
        };
        const next: SchoolSnapshot = {
          ...prev,
          backups: nextBackups,
          settings: nextSettings,
          auditLogs: appendLocalAudit(
            prev,
            'CREATE_BACKUP',
            'backups',
            `${record.type}: ${record.label} (${record.totalRecords} data, checksum ${record.checksum})`,
          ),
        };
        commitSnapshot(next);
        if (type !== 'Terjadwal') {
          notify(`Backup berhasil dibuat (${record.totalRecords} data, checksum ${record.checksum}).`, 'success');
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Gagal membuat backup database.';
        const failRecord: DatabaseBackupRecord = {
          id: `bkp_fail_${Date.now().toString(36)}`,
          label: customLabel || `Backup ${type} Gagal`,
          type,
          status: 'Gagal',
          createdAt: nowIso,
          createdBy: actorName,
          totalRecords: 0,
          sizeBytes: 0,
          checksum: '-',
          includesDocumentsMeta: false,
          payloadJson: '',
          errorMessage: errMsg,
          ownerId,
        };
        const failNotif: NotificationItem = {
          id: `ntf_bkp_fail_${Date.now().toString(36)}`,
          title: 'Backup Database Gagal',
          body: errMsg,
          category: 'Sistem',
          targetRole: 'administrator',
          read: false,
          createdAt: nowIso,
          ownerId,
        };
        commitSnapshot({
          ...prev,
          backups: [failRecord, ...prev.backups],
          notifications: [failNotif, ...prev.notifications],
          auditLogs: appendLocalAudit(prev, 'BACKUP_FAILED', 'backups', errMsg),
        });
        notify(`Backup gagal: ${errMsg}`, 'error');
      }
    },
    [actorName, ownerId, appendLocalAudit, commitSnapshot, notify],
  );

  const handleTestBackup = useCallback(
    async (backupId: string, ok: boolean) => {
      const prev = dataRef.current;
      const nowIso = new Date().toISOString();
      const next: SchoolSnapshot = {
        ...prev,
        backups: prev.backups.map((b) =>
          b.id === backupId ? { ...b, lastRestoreTestAt: nowIso, lastRestoreTestOk: ok } : b,
        ),
        auditLogs: appendLocalAudit(
          prev,
          'TEST_RESTORE',
          'backups',
          `Uji restore ${backupId}: ${ok ? 'LULUS' : 'GAGAL'}`,
        ),
      };
      commitSnapshot(next);
    },
    [appendLocalAudit, commitSnapshot],
  );

  const handleConnectDrive = useCallback(async (): Promise<string | null> => {
    try {
      const { accessToken: token, email } = await connectGoogleDriveForBackup();
      setAccessToken(token);
      notify(`Google Drive terhubung (${email}).`, 'success');
      return token;
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan Google Drive. Pastikan pop-up browser diizinkan.',
        'error',
      );
      return null;
    }
  }, [notify]);

  const handleAttachDriveBackup = useCallback(
    async (backupId: string, driveFileId: string, driveLink: string) => {
      const prev = dataRef.current;
      const next: SchoolSnapshot = {
        ...prev,
        backups: prev.backups.map((b) =>
          b.id === backupId
            ? {
                ...b,
                driveFileId,
                driveLink,
                driveBackupSummary: `Tersimpan di Google Drive (${driveFileId})`,
              }
            : b,
        ),
        auditLogs: appendLocalAudit(
          prev,
          'UPLOAD_BACKUP_DRIVE',
          'backups',
          `Backup ${backupId} diunggah ke Google Drive (${driveFileId}).`,
        ),
      };
      commitSnapshot(next);
    },
    [appendLocalAudit, commitSnapshot],
  );

  const handleRestoreBackup = useCallback(
    async (payloadJson: string, label: string) => {
      const check = validateBackupPayload(payloadJson);
      if (!check.ok || !check.parsed) {
        notify(`Pemulihan dibatalkan: ${check.error || 'Data tidak valid.'}`, 'error');
        return;
      }
      const prev = dataRef.current;
      const safetyBackup = buildBackupRecord({
        snapshot: prev as unknown as Record<string, unknown>,
        label: `Backup Keselamatan Pra-Pemulihan (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
        type: 'Pra-Pemulihan',
        createdBy: actorName,
        ownerId,
      });
      const restored = check.parsed as unknown as Partial<SchoolSnapshot>;
      const next: SchoolSnapshot = {
        ...prev,
        ...restored,
        backups: [safetyBackup, ...prev.backups].slice(0, 20),
        academicArchives: Array.isArray(restored.academicArchives)
          ? restored.academicArchives
          : prev.academicArchives,
        auditLogs: appendLocalAudit(
          prev,
          'RESTORE_BACKUP',
          'backups',
          `Pemulihan dari "${label}" (${check.totalRecords} data). Backup keselamatan: ${safetyBackup.id}`,
        ),
      };
      commitSnapshot(next);
      notify('Database berhasil dipulihkan dengan backup keselamatan pra-pemulihan.', 'success');
    },
    [actorName, ownerId, appendLocalAudit, commitSnapshot, notify],
  );

  const handleSaveBackupSchedule = useCallback(
    async (schedule: BackupScheduleConfig) => {
      const prev = dataRef.current;
      const nextSettings: SchoolSettings = {
        ...prev.settings,
        backupSchedule: schedule,
        updatedAt: new Date().toISOString(),
      };
      commitSnapshot({
        ...prev,
        settings: nextSettings,
        auditLogs: appendLocalAudit(
          prev,
          'UPDATE_BACKUP_SCHEDULE',
          'backups',
          `Auto-backup ${schedule.enabled ? 'aktif' : 'nonaktif'}, interval ${schedule.intervalHours} jam`,
        ),
      });
    },
    [appendLocalAudit, commitSnapshot],
  );

  const handleCreateAcademicArchive = useCallback(
    async (academicYear: string, semester: 'Ganjil' | 'Genap', label: string) => {
      const prev = dataRef.current;
      const nowIso = new Date().toISOString();
      const summaryObj = {
        academicYear,
        semester,
        archivedAt: nowIso,
        archivedBy: actorName,
        students: prev.students.map((s) => `${s.name} (${s.nis}) - ${s.className}`),
        gradesCount: prev.grades.length,
        tahfizCount: prev.tahfizRecords.length,
        ummiCount: prev.ummiRecords.length,
        diniyahCount: prev.diniyahRecords.length,
        documentsCount: prev.documents.length,
        reportsCount: prev.reportApprovals.length,
        monthlyReportsCount: prev.monthlyReports.length,
      };
      const archive: AcademicArchiveRecord = {
        id: `arc_${academicYear.replace('/', '')}_${semester}_${Date.now().toString(36)}`,
        academicYear,
        semester,
        label,
        archivedAt: nowIso,
        archivedBy: actorName,
        studentCount: prev.students.length,
        gradeCount: prev.grades.length,
        tahfizCount: prev.tahfizRecords.length,
        ummiCount: prev.ummiRecords.length,
        diniyahCount: prev.diniyahRecords.length,
        documentCount: prev.documents.length,
        reportCount: prev.reportApprovals.length,
        monthlyReportCount: prev.monthlyReports.length,
        summaryJson: JSON.stringify(summaryObj, null, 2),
        ownerId,
      };
      commitSnapshot({
        ...prev,
        academicArchives: [archive, ...prev.academicArchives],
        auditLogs: appendLocalAudit(prev, 'CREATE_ARCHIVE', 'backups', `Arsip tahunan: ${label}`),
      });
      notify(`Arsip akademik "${label}" berhasil disimpan.`, 'success');
    },
    [actorName, ownerId, appendLocalAudit, commitSnapshot, notify],
  );

  // Automatic scheduled backup check (only when authenticated as admin)
  useEffect(() => {
    if (!profile || !profile.roles?.includes('administrator')) return;
    const runCheck = () => {
      const sched = dataRef.current.settings.backupSchedule;
      if (!sched?.enabled) return;
      const intervalMs = Math.max(1, sched.intervalHours || 24) * 3600 * 1000;
      const lastMs = sched.lastRunAt ? Date.parse(sched.lastRunAt) : 0;
      if (!lastMs || Date.now() - lastMs >= intervalMs) {
        void handleCreateBackup('Terjadwal', 'Backup Otomatis Terjadwal');
      }
    };
    const timer = window.setInterval(runCheck, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [profile, handleCreateBackup]);

  const unreadNotifications = data.notifications.filter((n) => !n.read).length;

  // Loading gate before Firebase auth resolves
  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA]">
        <div className="text-center space-y-3">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#CFD8DC] border-t-[#546E7A]" />
          <p className="text-sm font-medium text-[#546E7A]">Menyiapkan ruang kerja Al Ikhlash...</p>
        </div>
      </div>
    );
  }

  // Signed-out login screen (username/password + role selector + Cloud Firebase sync)
  if (!profile) {
    const loginSettings = loadDemoSnapshot('school_admin').settings;
    return (
      <>
        <SignedOutScreen
          onLogin={(u, p, r) => void handleDemoLogin(u, p, r)}
          onConnectCloud={handleConnectCloud}
          cloudConnected={Boolean(firebaseUser)}
          cloudEmail={firebaseUser?.email ?? null}
          cloudSyncing={cloudSyncing}
          isSigningIn={isSigningIn}
          errorNotice={authError}
          schoolName={loginSettings.schoolName}
          schoolLogoUrl={loginSettings.schoolLogoUrl || undefined}
          academicYearLabel={`Tahun Ajaran ${loginSettings.activeAcademicYear} · Semester ${loginSettings.activeSemester}`}
        />
        <OfflineIndicator />
      </>
    );
  }

  const effectiveSchoolLogo = data.settings.schoolLogoUrl || schoolCrestLogo;
  const activeManagedUser = profile
    ? data.managedUsers.find(
        (u) =>
          (profile.managedUserId && u.id === profile.managedUserId) ||
          u.id === profile.uid ||
          (firebaseUser?.uid && u.firebaseAuthUid === firebaseUser.uid) ||
          (profile.email && u.email.trim().toLowerCase() === profile.email.trim().toLowerCase()),
      )
    : undefined;
  const activeTeacher = data.teachers.find((t) => {
    if (profile?.email && t.email && t.email.trim().toLowerCase() === profile.email.trim().toLowerCase()) {
      return true;
    }
    return matchesTeacherName(t.name, actorName);
  });
  const activeTeacherId = activeTeacher?.id;
  const effectiveAssignedSubjects = resolveLiveTeacherSubjects({
    teacherId: activeTeacherId,
    teacherName: actorName,
    assignments: data.teacherAssignments,
    fallbackSubjects: activeManagedUser?.assignedSubjects ?? profile?.assignedSubjects ?? [],
  });

  const isAdmin = activeRole === 'administrator';
  const readOnlyForParent = activeRole === 'orang_tua';
  const linkedStudentIds = profile?.linkedStudentIds ?? [];
  const hasStudentScope = readOnlyForParent && linkedStudentIds.length > 0;
  const assignedHomeroom =
    activeRole === 'guru_kelas'
      ? getHomeroomClassForTeacher(actorName, data.classes, data.teacherAssignments)
      : null;

  const isStrictTahfizRole = activeRole === 'guru_tahfiz';
  const isStrictUmmiRole = activeRole === 'guru_ummi';
  const isStrictDiniyahRole = activeRole === 'guru_diniyah';
  const isStrictMapelRole = activeRole === 'guru_mapel';
  const isStrictKelasRole = activeRole === 'guru_kelas';

  const assignedTahfizGroups = isStrictTahfizRole
    ? getTeacherProgramGroups(actorName, data.programGroups, 'Tahfiz', {
        strict: true,
        teacherId: activeTeacherId,
      })
    : [];
  const assignedUmmiGroups = isStrictUmmiRole
    ? getTeacherProgramGroups(actorName, data.programGroups, 'Ummi', {
        strict: true,
        teacherId: activeTeacherId,
      })
    : [];
  const activeProgramGroups = isStrictTahfizRole
    ? assignedTahfizGroups
    : isStrictUmmiRole
      ? assignedUmmiGroups
      : [];
  const activeProgramGroupStudentIds = new Set(
    activeProgramGroups.flatMap((g) => g.studentIds),
  );
  const activeProgramGroupNames = new Set(
    activeProgramGroups.map((g) => g.name.trim().toLowerCase()).filter(Boolean),
  );

  const roleDiniyahClasses = isStrictDiniyahRole
    ? getTeacherDiniyahClasses(
        actorName,
        data.classes,
        data.teacherAssignments,
        data.lessonSchedules,
        undefined,
        { teacherId: activeTeacherId, strict: true },
      )
    : [];
  const roleDiniyahClassSet = new Set(roleDiniyahClasses.map((c) => c.trim().toLowerCase()));
  const roleDiniyahAssignedSubjects = isStrictDiniyahRole
    ? getTeacherDiniyahSubjects(actorName, data.teacherAssignments, data.lessonSchedules, {
        teacherId: activeTeacherId,
        strict: true,
      })
    : [];

  const roleMapelClasses = isStrictMapelRole
    ? getTeacherAssignedClassesAllDays({
        role: 'guru_mapel',
        teacherName: actorName,
        teacherId: activeTeacherId,
        classes: data.classes,
        assignments: data.teacherAssignments,
        schedules: data.lessonSchedules,
      })
    : [];
  const roleMapelClassSet = new Set(roleMapelClasses.map((c) => c.trim().toLowerCase()));

  const isProgramStudent = (s: Student) => {
    if (activeProgramGroupStudentIds.has(s.id)) return true;
    if (isStrictTahfizRole && s.tahfizGroup) {
      return activeProgramGroupNames.has(s.tahfizGroup.trim().toLowerCase());
    }
    if (isStrictUmmiRole && s.ummiGroup) {
      return activeProgramGroupNames.has(s.ummiGroup.trim().toLowerCase());
    }
    return false;
  };

  const scopedStudents = hasStudentScope
    ? data.students.filter((s) => linkedStudentIds.includes(s.id))
    : isStrictTahfizRole || isStrictUmmiRole
      ? data.students.filter(isProgramStudent)
      : isStrictDiniyahRole
        ? data.students.filter((s) => roleDiniyahClassSet.has(s.className.trim().toLowerCase()))
        : isStrictMapelRole
          ? data.students.filter((s) => roleMapelClassSet.has(s.className.trim().toLowerCase()))
          : isStrictKelasRole
            ? assignedHomeroom
              ? data.students.filter(
                  (s) => s.className.toLowerCase() === assignedHomeroom.name.toLowerCase(),
                )
              : []
            : data.students;
  const scopedStudentIdSet = new Set(scopedStudents.map((s) => s.id));
  const scopedStudentNameSet = new Set(scopedStudents.map((s) => s.name.trim().toLowerCase()));

  const parentSupervisingTeachers = hasStudentScope
    ? getSupervisingTeachersForStudents({
        students: scopedStudents,
        classes: data.classes,
        programGroups: data.programGroups,
        teacherAssignments: data.teacherAssignments,
        lessonSchedules: data.lessonSchedules,
      })
    : undefined;
  const parentStudentClassNames = hasStudentScope
    ? Array.from(new Set(scopedStudents.map((s) => s.className).filter(Boolean)))
    : [];
  const parentStudentGroupNames = hasStudentScope
    ? Array.from(
        new Set([
          ...scopedStudents.flatMap((s) => [s.tahfizGroup, s.ummiGroup].filter(Boolean) as string[]),
          ...data.programGroups
            .filter((g) => g.studentIds.some((sid) => linkedStudentIds.includes(sid)))
            .map((g) => g.name),
        ]),
      )
    : [];

  const teacherMessageTargets = buildTeacherMessageTargets({
    activeRole,
    students: scopedStudents,
    programGroups: activeProgramGroups,
    homeroomClassName: assignedHomeroom?.name,
    diniyahClasses: roleDiniyahClasses,
    mapelClasses: roleMapelClasses,
  });

  const scopedMessages = filterMessagesForRole({
    messages: data.messages,
    activeRole,
    actorName,
    scopedStudentNames: scopedStudentNameSet,
    diniyahClasses: roleDiniyahClasses,
    mapelClasses: roleMapelClasses,
    allowedTeacherNames: parentSupervisingTeachers,
    studentClassNames: parentStudentClassNames,
    studentGroupNames: parentStudentGroupNames,
    programGroupNames: activeProgramGroups.map((g) => g.name),
  });

  const scopedData: SchoolSnapshot = hasStudentScope
    ? {
        ...data,
        students: scopedStudents,
        attendanceRecords: data.attendanceRecords.filter((r) => linkedStudentIds.includes(r.studentId)),
        tahfizRecords: data.tahfizRecords.filter((r) => linkedStudentIds.includes(r.studentId)),
        ummiRecords: data.ummiRecords.filter((r) => linkedStudentIds.includes(r.studentId)),
        diniyahRecords: data.diniyahRecords.filter((r) => linkedStudentIds.includes(r.studentId)),
        grades: data.grades.filter((r) => linkedStudentIds.includes(r.studentId)),
        dailyReports: data.dailyReports.filter((r) => linkedStudentIds.includes(r.studentId)),
        incidents: data.incidents.filter((r) => linkedStudentIds.includes(r.studentId) && r.sharedWithParent),
        lessonAttendance: data.lessonAttendance.filter((r) => linkedStudentIds.includes(r.studentId)),
        messages: scopedMessages,
      }
    : isStrictTahfizRole || isStrictUmmiRole
      ? {
          ...data,
          students: scopedStudents,
          programGroups: activeProgramGroups,
          tahfizRecords: isStrictTahfizRole
            ? data.tahfizRecords.filter(
                (r) =>
                  scopedStudentIdSet.has(r.studentId) ||
                  activeProgramGroupNames.has((r.groupName || '').trim().toLowerCase()),
              )
            : data.tahfizRecords,
          ummiRecords: isStrictUmmiRole
            ? data.ummiRecords.filter(
                (r) =>
                  scopedStudentIdSet.has(r.studentId) ||
                  activeProgramGroupNames.has((r.groupName || '').trim().toLowerCase()),
              )
            : data.ummiRecords,
          lessonAttendance: data.lessonAttendance.filter(
            (r) =>
              scopedStudentIdSet.has(r.studentId) ||
              activeProgramGroupNames.has((r.subjectOrGroup || '').trim().toLowerCase()),
          ),
          messages: scopedMessages,
        }
      : isStrictDiniyahRole
        ? {
            ...data,
            students: scopedStudents,
            diniyahRecords: data.diniyahRecords.filter((r) => scopedStudentIdSet.has(r.studentId)),
            journals: data.journals.filter(
              (j) => !j.className || roleDiniyahClassSet.has(j.className.trim().toLowerCase()),
            ),
            dailyReports: data.dailyReports.filter((r) => scopedStudentIdSet.has(r.studentId)),
            incidents: data.incidents.filter((r) => scopedStudentIdSet.has(r.studentId)),
            lessonAttendance: data.lessonAttendance.filter((r) => scopedStudentIdSet.has(r.studentId)),
            messages: scopedMessages,
          }
        : isStrictMapelRole
          ? {
              ...data,
              students: scopedStudents,
              grades: data.grades.filter((r) => scopedStudentIdSet.has(r.studentId)),
              journals: data.journals.filter(
                (j) => !j.className || roleMapelClassSet.has(j.className.trim().toLowerCase()),
              ),
              dailyReports: data.dailyReports.filter((r) => scopedStudentIdSet.has(r.studentId)),
              incidents: data.incidents.filter((r) => scopedStudentIdSet.has(r.studentId)),
              lessonAttendance: data.lessonAttendance.filter((r) => scopedStudentIdSet.has(r.studentId)),
              messages: scopedMessages,
            }
          : isStrictKelasRole
            ? {
                ...data,
                students: scopedStudents,
                attendanceRecords: data.attendanceRecords.filter((r) => scopedStudentIdSet.has(r.studentId)),
                tahfizRecords: data.tahfizRecords.filter((r) => scopedStudentIdSet.has(r.studentId)),
                ummiRecords: data.ummiRecords.filter((r) => scopedStudentIdSet.has(r.studentId)),
                diniyahRecords: data.diniyahRecords.filter((r) => scopedStudentIdSet.has(r.studentId)),
                grades: data.grades.filter((r) => scopedStudentIdSet.has(r.studentId)),
                dailyReports: data.dailyReports.filter((r) => scopedStudentIdSet.has(r.studentId)),
                incidents: data.incidents.filter((r) => scopedStudentIdSet.has(r.studentId)),
                journals: assignedHomeroom
                  ? data.journals.filter(
                      (j) =>
                        !j.className ||
                        j.className.toLowerCase() === assignedHomeroom.name.toLowerCase(),
                    )
                  : [],
                lessonSchedules: assignedHomeroom
                  ? data.lessonSchedules.filter(
                      (ls) => ls.className.toLowerCase() === assignedHomeroom.name.toLowerCase(),
                    )
                  : [],
                lessonAttendance: data.lessonAttendance.filter((r) => scopedStudentIdSet.has(r.studentId)),
                messages: scopedMessages,
              }
            : {
                ...data,
                messages: scopedMessages,
              };

  const renderView = () => {
    if (isLoadingData && data.students.length === 0 && !data.settings.id) {
      return (
        <div className="flex h-64 items-center justify-center">
          <div className="text-center space-y-2">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#CFD8DC] border-t-[#546E7A]" />
            <p className="text-xs text-[#78909C]">Memuat data akademik...</p>
          </div>
        </div>
      );
    }

    switch (activeModule) {
      case 'dashboard':
        return (
          <DashboardView
            role={activeRole}
            userName={actorName}
            teacherId={activeTeacherId}
            teacherClassName={assignedHomeroom?.name}
            assignedSubjects={effectiveAssignedSubjects}
            isAdmin={isAdmin}
            data={scopedData}
            lessonSchedules={scopedData.lessonSchedules}
            sessionAttendance={scopedData.lessonAttendance}
            programGroups={
              isStrictTahfizRole || isStrictUmmiRole
                ? activeProgramGroups
                : data.programGroups
            }
            teacherAssignments={data.teacherAssignments}
            classes={data.classes}
            onNavigate={setActiveModule}
            onSaveAttendanceBatch={saveLessonAttendanceBatch}
            onSaveJournal={(journal) =>
              saveGeneric('journals', journal.id, journal as unknown as Record<string, unknown>, 'SAVE_JOURNAL')
            }
            onSaveDailyReport={(report) =>
              saveGeneric('dailyReports', report.id, report as unknown as Record<string, unknown>, 'SAVE_DAILY_REPORT')
            }
            onSaveIncident={(incident) =>
              saveGeneric('incidents', incident.id, incident as unknown as Record<string, unknown>, 'SAVE_INCIDENT')
            }
            onSaveTahfiz={(record) =>
              saveGeneric('tahfizRecords', record.id, record as unknown as Record<string, unknown>, 'SAVE_TAHFIZ')
            }
            onSaveUmmi={(record) =>
              saveGeneric('ummiRecords', record.id, record as unknown as Record<string, unknown>, 'SAVE_UMMI')
            }
            onDeleteDoc={(col, id) => deleteGeneric(col, id)}
          />
        );
      case 'parent_portal':
        return (
          <ParentPortalView
            data={scopedData}
            schoolLogoUrl={effectiveSchoolLogo}
            onNavigate={setActiveModule}
          />
        );
      case 'students':
        return (
          <StudentsView
            students={scopedData.students}
            classes={data.classes}
            managedUsers={data.managedUsers}
            schoolName={data.settings.schoolName}
            schoolLogoUrl={effectiveSchoolLogo}
            academicYear={data.settings.activeAcademicYear}
            onNotify={notify}
            onSave={async (stu) => {
              const isNew = !stu.id;
              const id = stu.id || `stu_${Date.now().toString(36)}`;
              await saveGeneric(
                'students',
                id,
                { ...stu, id } as unknown as Record<string, unknown>,
                isNew ? 'CREATE_STUDENT' : 'UPDATE_STUDENT',
              );
              if (isNew) {
                const autoAcc = buildAutoStudentAccount({
                  studentId: id,
                  name: stu.name,
                  nisn: stu.nisn,
                  nis: stu.nis,
                  parentEmail: stu.parentEmail,
                  existingUsernames: dataRef.current.managedUsers.map((u) => u.username),
                  ownerId,
                });
                await saveGeneric(
                  'managedUsers',
                  autoAcc.id,
                  autoAcc as unknown as Record<string, unknown>,
                  'AUTO_CREATE_STUDENT_USER',
                );
                if (isGoogleCloudAdmin) {
                  void provisionManagedUserForCloudLogin(autoAcc, true).catch(() => {});
                }
                notify(
                  `Siswa & akun otomatis dibuat — Username: ${autoAcc.username} · Password: ${DEFAULT_STUDENT_PASSWORD}`,
                  'success',
                );
              } else {
                notify('Data siswa berhasil diperbarui.', 'success');
              }
            }}
            onImportStudents={async (imported: Student[]) => {
              const prev = dataRef.current;
              const nowIso = new Date().toISOString();
              const existingUsernames = prev.managedUsers.map((u) => u.username);
              const newStudents: Student[] = [];
              const newUsers: ManagedUser[] = [];

              for (const stu of imported) {
                const sid = stu.id || `stu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
                const normalizedStu: Student = { ...stu, id: sid, ownerId, updatedAt: nowIso };
                newStudents.push(normalizedStu);
                const autoAcc = buildAutoStudentAccount({
                  studentId: sid,
                  name: normalizedStu.name,
                  nisn: normalizedStu.nisn,
                  nis: normalizedStu.nis,
                  parentEmail: normalizedStu.parentEmail,
                  existingUsernames: [...existingUsernames, ...newUsers.map((u) => u.username)],
                  ownerId,
                });
                newUsers.push(autoAcc);
              }

              const next: SchoolSnapshot = {
                ...prev,
                students: [...newStudents, ...prev.students],
                managedUsers: [...newUsers, ...prev.managedUsers],
                auditLogs: appendLocalAudit(
                  prev,
                  'IMPORT_STUDENTS',
                  'students',
                  `Import Excel ${newStudents.length} siswa + akun otomatis (${DEFAULT_STUDENT_PASSWORD})`,
                ),
              };
              commitSnapshot(next);
              if (!demoMode) {
                for (const s of newStudents) {
                  await saveOwnedDoc('students', s.id, s as unknown as Record<string, unknown>, ownerId);
                }
                await appendAuditLog(
                  ownerId,
                  actorName,
                  actorEmail,
                  'IMPORT_STUDENTS',
                  'students',
                  `Import Excel ${newStudents.length} siswa`,
                );
              }
              notify(`${newStudents.length} siswa berhasil diimpor beserta akun otomatis.`, 'success');
            }}
            onDelete={async (id) => {
              await deleteGeneric('students', id);
              notify('Data siswa dihapus.', 'success');
            }}
          />
        );
      case 'buku_induk':
        return (
          <BukuIndukView
            students={scopedData.students}
            classes={data.classes}
            programGroups={data.programGroups}
            lessonSchedules={data.lessonSchedules}
            settings={data.settings}
            enrollmentHistory={data.enrollmentHistory}
            teacherAssignments={data.teacherAssignments}
            grades={scopedData.grades}
            tahfizRecords={scopedData.tahfizRecords}
            ummiRecords={scopedData.ummiRecords}
            diniyahRecords={scopedData.diniyahRecords}
            attendanceRecords={scopedData.attendanceRecords}
            incidents={scopedData.incidents}
            dailyReports={scopedData.dailyReports}
            documents={data.documents}
            schoolLogoUrl={effectiveSchoolLogo}
            scopedClassName={assignedHomeroom?.name}
            onNotify={notify}
          />
        );
      case 'promotions':
        return (
          <PromotionView
            students={data.students}
            classes={data.classes}
            settings={data.settings}
            enrollmentHistory={data.enrollmentHistory}
            promotionBatches={data.promotionBatches}
            onApplyPromotion={handleApplyPromotion}
            onRevertBatch={handleRevertPromotion}
            onNotify={notify}
          />
        );
      case 'teachers':
      case 'classes':
        return (
          <MasterStaffView
            key={activeModule}
            mode={activeModule}
            teachers={data.teachers}
            students={data.students}
            classes={data.classes}
            subjects={data.subjects}
            academicYears={data.academicYears}
            assignments={data.teacherAssignments}
            lessonSchedules={data.lessonSchedules}
            programGroups={data.programGroups}
            dutySchedules={data.dutySchedules}
            managedUsers={data.managedUsers}
            schoolName={data.settings.schoolName}
            activeAcademicYear={data.settings.activeAcademicYear}
            activeSemester={data.settings.activeSemester}
            readOnly={activeRole === 'kepala_sekolah'}
            onNotify={notify}
            onAssignStudentsToClass={async (classId, className, studentIds) => {
              const prev = dataRef.current;
              const idSet = new Set(studentIds);
              const nowIso = new Date().toISOString();
              const updatedStudents = prev.students.map((s) => {
                if (idSet.has(s.id)) {
                  return { ...s, classId, className, updatedAt: nowIso };
                }
                return s;
              });
              commitSnapshot({
                ...prev,
                students: updatedStudents,
                auditLogs: appendLocalAudit(
                  prev,
                  'ASSIGN_ROMBEL_STUDENTS',
                  'classes',
                  `Menempatkan ${studentIds.length} siswa ke ${className}`,
                ),
              });
              if (!demoMode) {
                for (const s of updatedStudents.filter((st) => idSet.has(st.id))) {
                  await saveOwnedDoc('students', s.id, s as unknown as Record<string, unknown>, ownerId);
                }
              }
            }}
            onSaveProgramGroup={async (group: ProgramGroup) => {
              const prev = dataRef.current;
              const nowIso = new Date().toISOString();
              const cleanGroup: ProgramGroup = { ...group, ownerId, updatedAt: nowIso };
              const previousGroup = prev.programGroups.find((g) => g.id === group.id) ?? null;
              const exists = Boolean(previousGroup);
              const nextGroups = exists
                ? prev.programGroups.map((g) => (g.id === group.id ? cleanGroup : g))
                : [cleanGroup, ...prev.programGroups];
              const idSet = new Set(group.studentIds);
              // Keep Student.tahfizGroup / ummiGroup synced with Manajemen Akademik group membership
              // (also clear old group name if the group was renamed)
              const oldName = previousGroup?.name?.trim();
              const updatedStudents = prev.students.map((s) => {
                if (group.program === 'Tahfiz') {
                  if (idSet.has(s.id)) return { ...s, tahfizGroup: group.name, updatedAt: nowIso };
                  if (s.tahfizGroup === group.name || (oldName && oldName !== group.name && s.tahfizGroup === oldName)) {
                    return { ...s, tahfizGroup: '', updatedAt: nowIso };
                  }
                } else {
                  if (idSet.has(s.id)) return { ...s, ummiGroup: group.name, updatedAt: nowIso };
                  if (s.ummiGroup === group.name || (oldName && oldName !== group.name && s.ummiGroup === oldName)) {
                    return { ...s, ummiGroup: '', updatedAt: nowIso };
                  }
                }
                return s;
              });

              // Auto-sync teacher role in Penugasan Guru & Manajemen Akun Guru
              const asgSync = ensureTeacherRoleForProgramGroup({
                group: cleanGroup,
                assignments: prev.teacherAssignments,
                academicYear: prev.settings.activeAcademicYear,
                semester: prev.settings.activeSemester,
                ownerId,
                nowIso,
              });
              const userSync = asgSync.changed
                ? syncTeacherAssignmentsToManagedUsers(
                    asgSync.assignments,
                    prev.teachers,
                    prev.managedUsers,
                    prev.dutySchedules,
                  )
                : { users: prev.managedUsers, changedCount: 0, changedUsers: [] as ManagedUser[] };

              commitSnapshot({
                ...prev,
                programGroups: nextGroups,
                students: updatedStudents,
                teacherAssignments: asgSync.assignments,
                managedUsers: userSync.users,
                auditLogs: appendLocalAudit(
                  prev,
                  'UPSERT_PROGRAM_GROUP',
                  'programGroups',
                  `${group.program} "${group.name}" — ${group.teacherName} (${group.studentIds.length} siswa)${
                    asgSync.changed ? ' · sinkron penugasan guru' : ''
                  }`,
                ),
              });
            }}
            onSaveTeacherAssignment={async (assignment: TeacherAssignment) => {
              const prev = dataRef.current;
              const nowIso = new Date().toISOString();
              const previousAssignment =
                prev.teacherAssignments.find((a) => a.id === assignment.id) ?? null;
              const cleanAsg: TeacherAssignment = { ...assignment, ownerId, updatedAt: nowIso };
              const exists = Boolean(previousAssignment);
              let nextAssignments = exists
                ? prev.teacherAssignments.map((a) => (a.id === assignment.id ? cleanAsg : a))
                : [cleanAsg, ...prev.teacherAssignments];

              // Sync ClassRoom.homeroomTeacher bidirectionally (and clear previous class if moved/unchecked)
              const classSync = syncClassesFromHomeroomAssignment({
                classes: prev.classes,
                assignment: cleanAsg,
                previousAssignment,
              });
              const nextClasses = classSync.classes;

              // Ensure 1-to-1 homeroom ownership: strip this class from any OTHER teacher
              const effectiveRoles = getEffectiveAssignmentRoles(cleanAsg);
              let strippedOtherIds: string[] = [];
              let updatedOtherAssignments: TeacherAssignment[] = [];
              if (
                cleanAsg.active !== false &&
                effectiveRoles.includes('guru_umum') &&
                (cleanAsg.homeroomClassId || cleanAsg.homeroomClassName)
              ) {
                const targetClass = nextClasses.find(
                  (c) =>
                    (cleanAsg.homeroomClassId && c.id === cleanAsg.homeroomClassId) ||
                    (cleanAsg.homeroomClassName &&
                      c.name.trim().toLowerCase() === cleanAsg.homeroomClassName.trim().toLowerCase()),
                );
                if (targetClass) {
                  const dedupe = syncAssignmentFromClassHomeroom({
                    classRoom: targetClass,
                    teachers: prev.teachers,
                    assignments: nextAssignments,
                    academicYear: prev.settings.activeAcademicYear,
                    semester: prev.settings.activeSemester,
                    ownerId,
                  });
                  if (dedupe.changed) {
                    nextAssignments = dedupe.assignments;
                    strippedOtherIds = dedupe.deletedIds;
                    updatedOtherAssignments = dedupe.upserted;
                  }
                }
              }

              // Synchronize ALL teacher roles, mapel subjects, coordinator roles, and piket status
              // directly from teacherAssignments + dutySchedules (unassigned teachers default to guru_umum).
              const userSync = syncTeacherAssignmentsToManagedUsers(
                nextAssignments,
                prev.teachers,
                prev.managedUsers,
                prev.dutySchedules,
              );
              const nextUsers = userSync.users;

              commitSnapshot({
                ...prev,
                teacherAssignments: nextAssignments,
                managedUsers: nextUsers,
                classes: nextClasses,
                auditLogs: appendLocalAudit(
                  prev,
                  'UPSERT_TEACHER_ASSIGNMENT',
                  'teacherAssignments',
                  `${assignment.teacherName}: ${assignment.targetName}${
                    userSync.changedCount > 0
                      ? ` (sinkron ${userSync.changedCount} akun guru)`
                      : ''
                  }`,
                ),
              });
              if (!demoMode) {
                await saveOwnedDoc(
                  'teacherAssignments',
                  cleanAsg.id,
                  cleanAsg as unknown as Record<string, unknown>,
                  ownerId,
                );
                for (const other of updatedOtherAssignments) {
                  if (other.id !== cleanAsg.id) {
                    await saveOwnedDoc(
                      'teacherAssignments',
                      other.id,
                      other as unknown as Record<string, unknown>,
                      ownerId,
                    );
                  }
                }
                for (const delId of strippedOtherIds) {
                  await deleteOwnedDoc('teacherAssignments', delId);
                }
                if (classSync.changedCount > 0) {
                  for (const cls of nextClasses) {
                    const prevCls = prev.classes.find((c) => c.id === cls.id);
                    if (prevCls && prevCls.homeroomTeacher !== cls.homeroomTeacher) {
                      await saveOwnedDoc(
                        'classes',
                        cls.id,
                        cls as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
                for (const u of userSync.changedUsers) {
                  await saveOwnedDoc(
                    'managedUsers',
                    u.id,
                    u as unknown as Record<string, unknown>,
                    ownerId,
                  );
                }
              }
            }}
            onSaveDoc={async (col, id, payload) => {
              const isNewTeacher =
                col === 'teachers' && !dataRef.current.teachers.some((t) => t.id === id);
              await saveGeneric(col, id, payload, `UPSERT_${col.toUpperCase()}`);
              if (col === 'classes') {
                const cur = dataRef.current;
                const savedClass =
                  cur.classes.find((c) => c.id === id) ??
                  ({
                    ...(payload as unknown as ClassRoom),
                    id,
                  } as ClassRoom);
                const asgSync = syncAssignmentFromClassHomeroom({
                  classRoom: savedClass,
                  teachers: cur.teachers,
                  assignments: cur.teacherAssignments,
                  academicYear: cur.settings.activeAcademicYear,
                  semester: cur.settings.activeSemester,
                  ownerId,
                });
                if (asgSync.changed) {
                  const userSync = syncTeacherAssignmentsToManagedUsers(
                    asgSync.assignments,
                    cur.teachers,
                    cur.managedUsers,
                    cur.dutySchedules,
                  );
                  commitSnapshot({
                    ...cur,
                    teacherAssignments: asgSync.assignments,
                    managedUsers: userSync.users,
                    auditLogs: appendLocalAudit(
                      cur,
                      'SYNC_CLASS_HOMEROOM',
                      'classes',
                      `Sinkronisasi wali kelas ${savedClass.name}${
                        savedClass.homeroomTeacher ? ` → ${savedClass.homeroomTeacher}` : ' (kosong)'
                      } ke Penugasan Guru.`,
                    ),
                  });
                  if (!demoMode) {
                    for (const up of asgSync.upserted) {
                      await saveOwnedDoc(
                        'teacherAssignments',
                        up.id,
                        up as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                    for (const delId of asgSync.deletedIds) {
                      await deleteOwnedDoc('teacherAssignments', delId);
                    }
                    for (const u of userSync.changedUsers) {
                      await saveOwnedDoc(
                        'managedUsers',
                        u.id,
                        u as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
              }
              if (col === 'dutySchedules') {
                const cur = dataRef.current;
                const synced = syncTeacherAssignmentsToManagedUsers(
                  cur.teacherAssignments,
                  cur.teachers,
                  cur.managedUsers,
                  cur.dutySchedules,
                );
                if (synced.changedCount > 0) {
                  commitSnapshot({
                    ...cur,
                    managedUsers: synced.users,
                    auditLogs: appendLocalAudit(
                      cur,
                      'SYNC_DUTY_TO_USERS',
                      'dutySchedules',
                      `Sinkronisasi jadwal piket ke ${synced.changedCount} akun guru.`,
                    ),
                  });
                  if (!demoMode) {
                    for (const u of synced.changedUsers) {
                      await saveOwnedDoc(
                        'managedUsers',
                        u.id,
                        u as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
              }
              if (isNewTeacher) {
                // Newly added teachers have no assignment yet -> always start as guru_umum
                const autoAcc = buildAutoTeacherAccount({
                  teacherId: id,
                  name: String(payload.name || 'Guru'),
                  email: String(payload.email || ''),
                  position: '',
                  teachingFields: '',
                  existingUsernames: dataRef.current.managedUsers.map((u) => u.username),
                  ownerId,
                });
                await saveGeneric(
                  'managedUsers',
                  autoAcc.id,
                  autoAcc as unknown as Record<string, unknown>,
                  'AUTO_CREATE_TEACHER_USER',
                );
                if (isGoogleCloudAdmin) {
                  void provisionManagedUserForCloudLogin(autoAcc, true).catch(() => {});
                }
                notify(
                  `Guru & akun otomatis dibuat (Guru Umum) — Username: ${autoAcc.username} · Password: ${DEFAULT_TEACHER_PASSWORD}`,
                  'success',
                );
              }
            }}
            onDeleteDoc={async (col, id) => {
              const deletedClass =
                col === 'classes' ? dataRef.current.classes.find((c) => c.id === id) ?? null : null;
              const deletedAsg =
                col === 'teacherAssignments'
                  ? dataRef.current.teacherAssignments.find((a) => a.id === id) ?? null
                  : null;
              const deletedGroup =
                col === 'programGroups'
                  ? dataRef.current.programGroups.find((g) => g.id === id) ?? null
                  : null;
              await deleteGeneric(col, id);
              if (col === 'programGroups' && deletedGroup) {
                const cur = dataRef.current;
                const cleaned = clearDeletedProgramGroupFromStudents(cur.students, deletedGroup);
                if (cleaned.changedStudents.length > 0) {
                  commitSnapshot({
                    ...cur,
                    students: cleaned.students,
                    auditLogs: appendLocalAudit(
                      cur,
                      'CLEAR_DELETED_GROUP_STUDENTS',
                      'programGroups',
                      `Membersihkan referensi ${deletedGroup.program} "${deletedGroup.name}" pada ${cleaned.changedStudents.length} siswa.`,
                    ),
                  });
                }
              }
              if (col === 'classes') {
                const cur = dataRef.current;
                const asgSync = syncAssignmentFromClassHomeroom({
                  classRoom: null,
                  deletedClassId: id,
                  deletedClassName: deletedClass?.name,
                  teachers: cur.teachers,
                  assignments: cur.teacherAssignments,
                  academicYear: cur.settings.activeAcademicYear,
                  semester: cur.settings.activeSemester,
                  ownerId,
                });
                if (asgSync.changed) {
                  const userSync = syncTeacherAssignmentsToManagedUsers(
                    asgSync.assignments,
                    cur.teachers,
                    cur.managedUsers,
                    cur.dutySchedules,
                  );
                  commitSnapshot({
                    ...cur,
                    teacherAssignments: asgSync.assignments,
                    managedUsers: userSync.users,
                    auditLogs: appendLocalAudit(
                      cur,
                      'SYNC_CLASS_HOMEROOM',
                      'classes',
                      `Sinkronisasi hapus kelas ${deletedClass?.name || id} dari Penugasan Guru.`,
                    ),
                  });
                  if (!demoMode) {
                    for (const up of asgSync.upserted) {
                      await saveOwnedDoc(
                        'teacherAssignments',
                        up.id,
                        up as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                    for (const delId of asgSync.deletedIds) {
                      await deleteOwnedDoc('teacherAssignments', delId);
                    }
                    for (const u of userSync.changedUsers) {
                      await saveOwnedDoc(
                        'managedUsers',
                        u.id,
                        u as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
              }
              if (col === 'teacherAssignments') {
                const cur = dataRef.current;
                const classSync = syncClassesFromHomeroomAssignment({
                  classes: cur.classes,
                  assignment: null,
                  previousAssignment: deletedAsg,
                });
                const userSync = syncTeacherAssignmentsToManagedUsers(
                  cur.teacherAssignments,
                  cur.teachers,
                  cur.managedUsers,
                  cur.dutySchedules,
                );
                if (classSync.changedCount > 0 || userSync.changedCount > 0) {
                  commitSnapshot({
                    ...cur,
                    classes: classSync.classes,
                    managedUsers: userSync.users,
                    auditLogs: appendLocalAudit(
                      cur,
                      'SYNC_ASSIGNMENT_DELETE',
                      'teacherAssignments',
                      `Sinkronisasi hapus penugasan ${deletedAsg?.teacherName || id} ke Kelas & Manajemen Akun Guru.`,
                    ),
                  });
                  if (!demoMode) {
                    if (classSync.changedCount > 0) {
                      for (const cls of classSync.classes) {
                        const prevCls = cur.classes.find((c) => c.id === cls.id);
                        if (prevCls && prevCls.homeroomTeacher !== cls.homeroomTeacher) {
                          await saveOwnedDoc(
                            'classes',
                            cls.id,
                            cls as unknown as Record<string, unknown>,
                            ownerId,
                          );
                        }
                      }
                    }
                    for (const u of userSync.changedUsers) {
                      await saveOwnedDoc(
                        'managedUsers',
                        u.id,
                        u as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
              }
              if (col === 'dutySchedules') {
                const cur = dataRef.current;
                const synced = syncTeacherAssignmentsToManagedUsers(
                  cur.teacherAssignments,
                  cur.teachers,
                  cur.managedUsers,
                  cur.dutySchedules,
                );
                if (synced.changedCount > 0) {
                  commitSnapshot({
                    ...cur,
                    managedUsers: synced.users,
                    auditLogs: appendLocalAudit(
                      cur,
                      'SYNC_DUTY_TO_USERS',
                      'dutySchedules',
                      `Sinkronisasi hapus jadwal piket ke ${synced.changedCount} akun guru.`,
                    ),
                  });
                  if (!demoMode) {
                    for (const u of synced.changedUsers) {
                      await saveOwnedDoc(
                        'managedUsers',
                        u.id,
                        u as unknown as Record<string, unknown>,
                        ownerId,
                      );
                    }
                  }
                }
              }
            }}
          />
        );
      case 'attendance': {
        const isDutyTeacher = activeRole === 'guru_piket';
        const todayDay = getIndonesianDayName();
        const myDutyDays = getTeacherDutyDays(actorName, data.dutySchedules);
        const isScheduledToday =
          myDutyDays.length === 0
            ? true
            : isTeacherOnDutyToday(actorName, data.dutySchedules, todayDay);
        return (
          <AttendanceView
            students={isDutyTeacher ? data.students : scopedData.students}
            records={isDutyTeacher ? data.attendanceRecords : scopedData.attendanceRecords}
            settings={data.settings}
            officerName={actorName}
            readOnly={readOnlyForParent}
            isDutyTeacher={isDutyTeacher}
            isScheduledToday={isScheduledToday}
            scheduledDaysLabel={myDutyDays.length > 0 ? myDutyDays.join(', ') : undefined}
            dutyScheduleNote={profile?.scheduleNote}
            onSaveRecord={async (rec) => {
              await saveGeneric(
                'attendanceRecords',
                rec.id,
                rec as unknown as Record<string, unknown>,
                'RECORD_ATTENDANCE',
              );
            }}
          />
        );
      }
      case 'tahfiz':
        return (
          <TahfizView
            students={scopedData.students}
            records={scopedData.tahfizRecords}
            sessionAttendance={scopedData.lessonAttendance}
            assignedGroups={isStrictTahfizRole ? assignedTahfizGroups : undefined}
            strictEmptyMessage={
              isStrictTahfizRole
                ? 'Belum ada halaqah Tahfiz yang ditugaskan kepada Anda. Hubungi Administrator untuk mengatur Kelompok Halaqah.'
                : undefined
            }
            teacherName={actorName}
            readOnly={readOnlyForParent}
            isAdmin={isAdmin}
            onSave={(rec) =>
              saveGeneric('tahfizRecords', rec.id, rec as unknown as Record<string, unknown>, 'SAVE_TAHFIZ')
            }
            onDelete={(id) => deleteGeneric('tahfizRecords', id)}
            onSaveAttendanceBatch={saveLessonAttendanceBatch}
          />
        );
      case 'ummi':
        return (
          <UmmiView
            students={scopedData.students}
            records={scopedData.ummiRecords}
            sessionAttendance={scopedData.lessonAttendance}
            assignedGroups={isStrictUmmiRole ? assignedUmmiGroups : undefined}
            strictEmptyMessage={
              isStrictUmmiRole
                ? 'Belum ada kelompok Metode Ummi yang ditugaskan kepada Anda. Hubungi Administrator untuk mengatur Kelompok Ummi.'
                : undefined
            }
            teacherName={actorName}
            readOnly={readOnlyForParent}
            isAdmin={isAdmin}
            onSave={(rec) =>
              saveGeneric('ummiRecords', rec.id, rec as unknown as Record<string, unknown>, 'SAVE_UMMI')
            }
            onDelete={(id) => deleteGeneric('ummiRecords', id)}
            onSaveAttendanceBatch={saveLessonAttendanceBatch}
          />
        );
      case 'diniyah':
        return (
          <DiniyahView
            students={scopedData.students}
            records={scopedData.diniyahRecords}
            journals={scopedData.journals}
            assignments={data.assignments}
            dailyReports={scopedData.dailyReports}
            incidents={scopedData.incidents}
            sessionAttendance={scopedData.lessonAttendance}
            classes={data.classes.map((c) => c.name)}
            assignedSubjects={isStrictDiniyahRole ? roleDiniyahAssignedSubjects : undefined}
            assignedClasses={isStrictDiniyahRole ? roleDiniyahClasses : undefined}
            teacherName={actorName}
            readOnly={readOnlyForParent}
            isAdmin={isAdmin}
            onSave={(rec) =>
              saveGeneric('diniyahRecords', rec.id, rec as unknown as Record<string, unknown>, 'SAVE_DINIYAH')
            }
            onDelete={(id) => deleteGeneric('diniyahRecords', id)}
            onSaveJournal={(journal) =>
              saveGeneric('journals', journal.id, journal as unknown as Record<string, unknown>, 'SAVE_DINIYAH_JOURNAL')
            }
            onDeleteJournal={(id) => deleteGeneric('journals', id)}
            onSaveAttendanceBatch={saveLessonAttendanceBatch}
            onSaveDoc={(col, id, payload) => saveGeneric(col, id, payload, `UPSERT_${col.toUpperCase()}`)}
            onDeleteDoc={(col, id) => deleteGeneric(col, id)}
          />
        );
      case 'academics': {
        const isStrictMapelOnly = activeRole === 'guru_mapel';
        const effectiveClassKey = assignedHomeroom?.name;
        const effectiveWeights = resolveEffectiveGradeWeights(data.settings, effectiveClassKey);
        return (
          <AcademicsView
            students={scopedData.students}
            subjects={data.subjects}
            grades={scopedData.grades}
            journals={scopedData.journals}
            dailyReports={scopedData.dailyReports}
            incidents={scopedData.incidents}
            assignments={data.assignments}
            weights={effectiveWeights}
            classKey={effectiveClassKey}
            homeroomClassName={assignedHomeroom?.name}
            availableClasses={
              isStrictMapelOnly
                ? roleMapelClasses
                : assignedHomeroom
                  ? [assignedHomeroom.name]
                  : data.classes.map((c) => c.name)
            }
            teacherName={actorName}
            readOnly={readOnlyForParent}
            isAdmin={isAdmin}
            assignedSubjects={isStrictMapelOnly ? effectiveAssignedSubjects : undefined}
            hideHomeroomTabs={isStrictMapelOnly}
            onSaveGradeWeights={async (nextWeights: GradeWeights, clsKey?: string) => {
              const prev = dataRef.current;
              const nextSettings: SchoolSettings = clsKey
                ? {
                    ...prev.settings,
                    classGradeWeights: {
                      ...(prev.settings.classGradeWeights ?? {}),
                      [clsKey]: nextWeights,
                    },
                  }
                : { ...prev.settings, gradeWeights: nextWeights };
              await saveGeneric(
                'settings',
                nextSettings.id || `settings_${ownerId.slice(0, 12)}`,
                nextSettings as unknown as Record<string, unknown>,
                'UPDATE_GRADE_WEIGHTS',
              );
              notify(
                `Bobot penilaian ${clsKey ? `untuk ${clsKey}` : 'standar'} berhasil disimpan.`,
                'success',
              );
            }}
            onSaveDoc={(col, id, payload) => saveGeneric(col, id, payload, `UPSERT_${col.toUpperCase()}`)}
            onDeleteDoc={(col, id) => deleteGeneric(col, id)}
          />
        );
      }
      case 'monthly_reports':
        return (
          <MonthlyReportsView
            reports={data.monthlyReports}
            activeRole={activeRole}
            assignedRoles={profile?.roles}
            actorName={actorName}
            onSave={(rep) =>
              saveGeneric('monthlyReports', rep.id, rep as unknown as Record<string, unknown>, 'SAVE_MONTHLY_REPORT')
            }
            onDelete={(id) => deleteGeneric('monthlyReports', id)}
            onNavigate={setActiveModule}
            onNotify={notify}
          />
        );
      case 'communication':
        return (
          <CommunicationView
            messages={scopedData.messages}
            students={scopedData.students}
            groupTargets={teacherMessageTargets}
            settings={data.settings}
            actorName={actorName}
            activeRole={activeRole}
            accessToken={accessToken}
            onSaveMessage={(msg) =>
              saveGeneric('messages', msg.id, msg as unknown as Record<string, unknown>)
            }
            onDeleteMessage={(id) => deleteGeneric('messages', id)}
            onReconnectGoogle={() => void handleSignIn()}
            onNotify={notify}
          />
        );
      case 'documents':
        return (
          <DocumentsDriveView
            documents={data.documents}
            settings={data.settings}
            actorName={actorName}
            accessToken={accessToken}
            onSaveDoc={(docItem) =>
              saveGeneric('documents', docItem.id, docItem as unknown as Record<string, unknown>, 'SAVE_DOCUMENT')
            }
            onDeleteDoc={(id) => deleteGeneric('documents', id)}
            onReconnectGoogle={() => void handleSignIn()}
            onNotify={notify}
          />
        );
      case 'calendar':
        return (
          <CalendarView
            events={data.calendarEvents}
            academicYear={data.settings.activeAcademicYear}
            accessToken={accessToken}
            onSaveEvent={(ev) =>
              saveGeneric('calendarEvents', ev.id, ev as unknown as Record<string, unknown>, 'SAVE_EVENT')
            }
            onDeleteEvent={(id) => deleteGeneric('calendarEvents', id)}
            onReconnectGoogle={() => void handleSignIn()}
            onNotify={notify}
          />
        );
      case 'contacts':
        return (
          <ContactsView
            teachers={data.teachers}
            students={data.students}
            accessToken={accessToken}
            onReconnectGoogle={() => void handleSignIn()}
            onNotify={notify}
          />
        );
      case 'teacher_monitoring':
        return (
          <TeacherMonitoringView
            teachers={data.teachers}
            journals={data.journals}
            grades={data.grades}
            dailyReports={data.dailyReports}
            tahfizRecords={data.tahfizRecords}
            ummiRecords={data.ummiRecords}
            diniyahRecords={data.diniyahRecords}
            monthlyReports={data.monthlyReports}
            documents={data.documents}
            assignments={data.assignments}
            evaluations={data.teacherEvaluations}
            evaluatorName={actorName}
            ownerId={ownerId}
            onSendReminder={async (teacherName, pendingItems) => {
              const id = `ntf_rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
              await saveGeneric(
                'notifications',
                id,
                {
                  id,
                  title: `Pengingat Administrasi: ${teacherName}`,
                  body: `Belum diselesaikan: ${pendingItems.join('; ')}.`,
                  category: 'Pengingat Guru',
                  targetRole: 'guru_kelas',
                  read: false,
                  createdAt: new Date().toISOString(),
                  ownerId,
                },
                'SEND_TEACHER_REMINDER',
              );
            }}
            onSaveEvaluation={(ev: TeacherEvaluationRecord) =>
              saveGeneric('teacherEvaluations', ev.id, ev as unknown as Record<string, unknown>, 'SAVE_TEACHER_EVAL')
            }
            onNotify={notify}
          />
        );
      case 'reports':
        return (
          <ReportsView
            students={scopedData.students}
            classes={data.classes}
            teacherAssignments={data.teacherAssignments}
            settings={data.settings}
            grades={scopedData.grades}
            diniyahRecords={scopedData.diniyahRecords}
            tahfizRecords={scopedData.tahfizRecords}
            ummiRecords={scopedData.ummiRecords}
            attendanceRecords={scopedData.attendanceRecords}
            dailyReports={scopedData.dailyReports}
            reportApprovals={data.reportApprovals}
            activeRole={activeRole}
            assignedRoles={profile?.roles ?? [activeRole]}
            schoolLogoUrl={effectiveSchoolLogo}
            onSaveApproval={(rec: ReportCardApprovalRecord) =>
              saveGeneric('reportApprovals', rec.id, rec as unknown as Record<string, unknown>, 'UPDATE_REPORT_APPROVAL')
            }
            onSaveTemplate={(tpl: ReportCardTemplate) =>
              saveGeneric(
                'settings',
                data.settings.id || `settings_${ownerId.slice(0, 12)}`,
                {
                  ...data.settings,
                  reportCity: tpl.city || data.settings.reportCity || '',
                  reportDate: tpl.reportDate ?? data.settings.reportDate ?? '',
                  principalName: tpl.headmasterName || data.settings.principalName || '',
                  principalNip: tpl.headmasterNip || data.settings.principalNip || '',
                  reportTemplate: tpl,
                } as unknown as Record<string, unknown>,
                'UPDATE_REPORT_TEMPLATE',
              )
            }
            onNotify={notify}
          />
        );
      case 'student_affairs':
        return (
          <StudentAffairsView
            students={data.students}
            classes={data.classes}
            dailyReports={data.dailyReports}
            incidents={data.incidents}
            actorName={actorName}
            ownerId={ownerId}
            onSaveIncident={(inc) =>
              saveGeneric('incidents', inc.id, inc as unknown as Record<string, unknown>, 'SAVE_INCIDENT')
            }
            onDeleteIncident={(id) => deleteGeneric('incidents', id)}
            onSaveDailyReport={(rep) =>
              saveGeneric('dailyReports', rep.id, rep as unknown as Record<string, unknown>, 'SAVE_DAILY_REPORT')
            }
            onNotify={notify}
          />
        );
      case 'backups':
        return (
          <BackupArchiveView
            settings={data.settings}
            backups={data.backups}
            academicArchives={data.academicArchives}
            accessToken={accessToken}
            onConnectDrive={handleConnectDrive}
            onAttachDriveBackup={handleAttachDriveBackup}
            onCreateBackup={handleCreateBackup}
            onTestBackup={handleTestBackup}
            onRestoreBackup={handleRestoreBackup}
            onSaveBackupSchedule={handleSaveBackupSchedule}
            onCreateAcademicArchive={handleCreateAcademicArchive}
            onNotify={notify}
          />
        );
      case 'notifications':
        return (
          <NotificationsView
            notifications={data.notifications}
            onMarkRead={async (item: NotificationItem) => {
              if (!demoMode) {
                await updateOwnedDoc('notifications', item.id, { read: true });
                const nextSnap: SchoolSnapshot = {
                  ...dataRef.current,
                  notifications: dataRef.current.notifications.map((n) =>
                    n.id === item.id ? { ...n, read: true } : n,
                  ),
                };
                dataRef.current = nextSnap;
                saveDemoSnapshot(nextSnap);
                setData(nextSnap);
                return;
              }
              await saveGeneric('notifications', item.id, { ...item, read: true } as unknown as Record<string, unknown>);
            }}
            onDelete={(id) => deleteGeneric('notifications', id)}
            onNotify={notify}
          />
        );
      case 'school_identity':
      case 'settings':
      case 'audit_logs':
        return (
          <SettingsView
            key={activeModule}
            mode={activeModule}
            settings={data.settings}
            auditLogs={data.auditLogs}
            managedUsers={data.managedUsers}
            students={data.students}
            subjects={data.subjects}
            teachers={data.teachers}
            currentUserId={profile?.uid ?? ''}
            ownerId={ownerId}
            accessToken={accessToken}
            cloudConnected={Boolean(firebaseUser)}
            cloudEmail={firebaseUser?.email ?? null}
            cloudSyncing={cloudSyncing}
            lastCloudSyncAt={lastCloudSyncAt}
            onConnectCloud={handleConnectCloud}
            onPullFromCloud={handlePullFromCloud}
            onPushLocalToCloud={handlePushLocalToCloud}
            onSyncAuthAccounts={isGoogleCloudAdmin ? handleSyncAuthAccounts : undefined}
            onSaveSettings={async (next: SchoolSettings) => {
              const mergedTemplate: ReportCardTemplate = {
                ...DEFAULT_REPORT_TEMPLATE,
                ...(next.reportTemplate || dataRef.current.settings.reportTemplate || {}),
                city: next.reportCity?.trim() || next.reportTemplate?.city || DEFAULT_REPORT_TEMPLATE.city,
                reportDate: next.reportDate ?? next.reportTemplate?.reportDate ?? '',
                headmasterName:
                  next.principalName?.trim() ||
                  next.reportTemplate?.headmasterName ||
                  DEFAULT_REPORT_TEMPLATE.headmasterName,
                headmasterNip:
                  next.principalNip?.trim() ||
                  next.reportTemplate?.headmasterNip ||
                  DEFAULT_REPORT_TEMPLATE.headmasterNip,
              };
              const enrichedSettings: SchoolSettings = {
                ...next,
                reportCity: mergedTemplate.city,
                reportDate: mergedTemplate.reportDate,
                principalName: mergedTemplate.headmasterName,
                principalNip: mergedTemplate.headmasterNip,
                reportTemplate: mergedTemplate,
              };
              const settingsId = enrichedSettings.id || `settings_${ownerId.slice(0, 12)}`;

              // Sync Principal ("Kepala Sekolah") assignment into Manajemen Pengguna
              const principalSync = syncPrincipalToManagedUsers({
                principalTeacherId: enrichedSettings.principalTeacherId,
                principalName: enrichedSettings.principalName,
                teachers: dataRef.current.teachers,
                users: dataRef.current.managedUsers,
              });

              if (demoMode) {
                const nowIso = new Date().toISOString();
                const updatedSnap: SchoolSnapshot = {
                  ...dataRef.current,
                  settings: { ...enrichedSettings, id: settingsId, ownerId, updatedAt: nowIso },
                  managedUsers: principalSync.users,
                  auditLogs: [
                    {
                      id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                      action: 'UPDATE_SETTINGS',
                      module: 'settings',
                      detail: `ID: ${settingsId}${principalSync.matchedUser ? ` · Kepsek: ${principalSync.matchedUser.displayName}` : ''}`,
                      actorName,
                      actorEmail,
                      timestamp: nowIso,
                      ownerId,
                    },
                    ...dataRef.current.auditLogs,
                  ],
                };
                dataRef.current = updatedSnap;
                saveDemoSnapshot(updatedSnap);
                setData(updatedSnap);
                if (principalSync.changedCount > 0 && principalSync.matchedUser) {
                  notify(
                    `Hak akses Kepala Sekolah otomatis disinkronkan ke akun "${principalSync.matchedUser.username}".`,
                    'info',
                  );
                }
                return;
              }

              await saveOwnedDoc(
                'settings',
                settingsId,
                enrichedSettings as unknown as Record<string, unknown>,
                ownerId,
              );
              for (const u of principalSync.changedUsers) {
                await saveOwnedDoc(
                  'managedUsers',
                  u.id,
                  u as unknown as Record<string, unknown>,
                  ownerId,
                );
              }
              await appendAuditLog(
                ownerId,
                actorName,
                actorEmail,
                'UPDATE_SETTINGS',
                'settings',
                `ID: ${settingsId}${principalSync.matchedUser ? ` · Kepsek: ${principalSync.matchedUser.displayName}` : ''}`,
              );
              await refreshData();
              if (principalSync.changedCount > 0 && principalSync.matchedUser) {
                notify(
                  `Hak akses Kepala Sekolah otomatis disinkronkan ke akun "${principalSync.matchedUser.username}".`,
                  'info',
                );
              }
            }}
            onSaveManagedUser={async (user: ManagedUser) => {
              await saveGeneric(
                'managedUsers',
                user.id,
                user as unknown as Record<string, unknown>,
                'UPSERT_USER',
              );
              if (isGoogleCloudAdmin && user.category !== 'admin' && user.password.length >= 6) {
                try {
                  await provisionManagedUserForCloudLogin(user, true);
                } catch {
                  // Non-fatal: Admin can retry via "Aktifkan Login Lintas Browser"
                }
              }
            }}
            onDeleteManagedUser={(id: string) => deleteGeneric('managedUsers', id)}
            onReconnectGoogle={() => void handleSignIn()}
            onNotify={notify}
            onClearReportsOnly={handleClearReportsOnly}
            onClearAllData={handleClearAllData}
          />
        );
    }
  };

  // Bottom nav shortcut items for mobile (strictly scoped to activeRole)
  const mobileBottomItems: ModuleKey[] = (
    activeRole === 'guru_piket'
      ? ['attendance']
      : activeRole === 'orang_tua'
        ? ['parent_portal', 'tahfiz', 'reports', 'communication']
        : activeRole === 'guru_diniyah'
          ? ['dashboard', 'diniyah', 'monthly_reports', 'communication']
          : activeRole === 'guru_tahfiz'
            ? ['dashboard', 'tahfiz', 'monthly_reports', 'communication']
            : activeRole === 'guru_ummi'
              ? ['dashboard', 'ummi', 'monthly_reports', 'communication']
              : activeRole === 'koordinator_kesiswaan'
                ? ['dashboard', 'student_affairs', 'monthly_reports', 'communication']
                : ['dashboard', 'attendance', 'tahfiz', 'reports']
  ).filter((m) => allowedModules.includes(m as ModuleKey)) as ModuleKey[];

  const breadcrumbs = findBreadcrumbForModule(activeModule);

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#263238]">
      {/* Desktop Sticky Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-[#CFD8DC] bg-white sticky top-0 h-screen">
        {/* Sidebar Brand Header */}
        <div className="flex h-16 items-center gap-2.5 border-b border-[#ECEFF1] px-4 shrink-0">
          <button
            type="button"
            onClick={() => setActiveModule(getDefaultModuleForRole(activeRole))}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <img
              src={effectiveSchoolLogo}
              alt={`Logo ${data.settings.schoolName}`}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover border border-[#CFD8DC] shrink-0"
            />
            <div className="leading-tight min-w-0">
              <p className="text-xs font-bold tracking-tight text-[#263238] truncate">AL IKHLASH</p>
              <p className="text-[10px] text-[#78909C] truncate">Academic System</p>
            </div>
          </button>
        </div>

        {/* Scrollable Sidebar Links */}
        <DesktopSidebarNav
          allowedModules={allowedModules}
          activeModule={activeModule}
          unreadNotifications={unreadNotifications}
          onSelect={setActiveModule}
        />

        {/* Sidebar Footer: Active Account Info */}
        <div className="border-t border-[#ECEFF1] bg-[#F5F7FA]/70 px-4 py-3 shrink-0">
          <p className="text-xs font-semibold text-[#263238] truncate">{actorName}</p>
          <p className="text-[11px] text-[#546E7A] truncate">{ROLE_LABELS[activeRole]}</p>
          {profile?.scheduleNote && (
            <p className="mt-0.5 text-[10px] text-[#78909C] truncate">{profile.scheduleNote}</p>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Accordion Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#263238]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[#ECEFF1] px-4">
              <div className="flex items-center gap-2.5">
                <img
                  src={effectiveSchoolLogo}
                  alt={`Logo ${data.settings.schoolName}`}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-lg object-cover border border-[#CFD8DC]"
                />
                <span className="text-xs font-bold text-[#263238]">AL IKHLASH</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="rounded-lg p-1.5 text-[#546E7A] hover:bg-[#ECEFF1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <MobileAccordionNav
              allowedModules={allowedModules}
              activeModule={activeModule}
              unreadNotifications={unreadNotifications}
              onSelect={(key) => {
                setActiveModule(key);
                setMobileMenuOpen(false);
              }}
            />
          </aside>
        </div>
      )}

      {/* Right Workspace Column: Compact Top Bar + Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-[#CFD8DC] bg-white">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            {/* Left: Mobile Trigger / Brand OR Desktop Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="rounded-lg p-2 text-[#37474F] hover:bg-[#ECEFF1] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveModule(getDefaultModuleForRole(activeRole))}
                className="flex items-center gap-2 text-left lg:hidden"
              >
                <img
                  src={effectiveSchoolLogo}
                  alt={`Logo ${data.settings.schoolName}`}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-lg object-cover border border-[#CFD8DC] shrink-0"
                />
                <span className="hidden sm:inline text-xs font-bold tracking-tight text-[#263238]">
                  AL IKHLASH
                </span>
              </button>

              <div className="hidden lg:flex flex-col min-w-0">
                <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs min-w-0 truncate">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={`${crumb}-${idx}`}>
                      {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#90A4AE]" />}
                      <span
                        className={
                          idx === breadcrumbs.length - 1
                            ? 'font-semibold text-[#263238] truncate'
                            : 'text-[#78909C] whitespace-nowrap'
                        }
                      >
                        {crumb}
                      </span>
                    </React.Fragment>
                  ))}
                </nav>
                <p className="text-[11px] text-[#78909C] truncate">
                  {data.settings.schoolName} · TA {data.settings.activeAcademicYear}{' '}
                  {data.settings.activeSemester}
                  {firebaseUser ? ' · Cloud Tersinkron' : ''}
                </p>
              </div>
            </div>

            {/* Right: Role Switcher, Install, Notifications, Logout */}
            <div className="flex items-center gap-2 shrink-0">
              {profile && Array.isArray(profile.roles) && profile.roles.length > 1 && (
                <select
                  aria-label="Ganti peran aktif"
                  value={activeRole}
                  onChange={(e) => void handleRoleSwitch(e.target.value as UserRole)}
                  className="max-w-[140px] sm:max-w-[180px] rounded-lg border border-[#CFD8DC] bg-[#F5F7FA] px-2.5 py-1.5 text-xs font-medium text-[#37474F]"
                >
                  {profile.roles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              )}

              <div className="hidden xl:block">
                <PWAInstallButton />
              </div>

              <button
                type="button"
                onClick={() => setActiveModule('notifications')}
                aria-label="Lihat notifikasi"
                className="relative rounded-lg border border-[#CFD8DC] p-2 text-[#37474F] hover:bg-[#ECEFF1]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF5350] px-1 text-[9px] font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                title="Keluar dari aplikasi"
                aria-label="Keluar dari aplikasi"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFD8DC] px-2.5 py-2 text-xs font-medium text-[#37474F] hover:bg-[#ECEFF1]"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {renderView()}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="no-print fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[#CFD8DC] bg-white py-1.5 lg:hidden">
          {mobileBottomItems.map((key) => {
            const meta = NAV_META[key];
            const Icon = meta.icon;
            const active = activeModule === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveModule(key)}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                  active ? 'text-[#546E7A]' : 'text-[#78909C]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="max-w-[68px] truncate">{meta.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium text-[#78909C]"
          >
            <Menu className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </nav>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-16 right-4 z-50 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg lg:bottom-5 ${
            toast.type === 'success'
              ? 'border-[#66BB6A] bg-white text-[#1B5E20]'
              : toast.type === 'error'
                ? 'border-[#EF5350] bg-white text-[#B71C1C]'
                : 'border-[#CFD8DC] bg-white text-[#263238]'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#EF5350]" />
          ) : toast.type === 'info' ? (
            <Info className="h-4 w-4 shrink-0 text-[#546E7A]" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#66BB6A]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Mandatory First-Login Password Change Modal (Guru & Siswa) */}
      {profile?.mustChangePassword && (
        <ForcePasswordChangeModal
          displayName={profile.displayName}
          username={activeManagedUser?.username || profile.email.split('@')[0] || 'pengguna'}
          currentPassword={activeManagedUser?.password}
          onLogout={() => void handleSignOut()}
          onSubmitNewPassword={async (newPassword) => {
            const nowIso = new Date().toISOString();
            const targetUserId = activeManagedUser?.id || profile.managedUserId || profile.uid;
            const isPasswordAuthUser = Boolean(
              firebaseUser &&
                (profile.authProvider === 'password' ||
                  !firebaseUser.providerData?.some((p) => p.providerId === 'google.com')),
            );
            if (isPasswordAuthUser) {
              try {
                await updateCurrentAuthPassword(newPassword);
              } catch (err) {
                const mapped = mapFirebaseAuthError(err);
                notify(mapped.message, 'error');
                throw new Error(mapped.message);
              }
            }
            if (!demoMode && isPasswordAuthUser && targetUserId) {
              // Strictly update only password, mustChangePassword & updatedAt to satisfy Firestore rules
              await updateOwnedDoc('managedUsers', targetUserId, {
                password: newPassword,
                mustChangePassword: false,
              });
              const updatedUsers = dataRef.current.managedUsers.map((u) =>
                u.id === targetUserId
                  ? { ...u, password: newPassword, mustChangePassword: false, updatedAt: nowIso }
                  : u,
              );
              const nextSnap: SchoolSnapshot = {
                ...dataRef.current,
                managedUsers: updatedUsers,
              };
              dataRef.current = nextSnap;
              saveDemoSnapshot(nextSnap);
              setData(nextSnap);
            } else if (activeManagedUser) {
              const updatedUser: ManagedUser = {
                ...activeManagedUser,
                password: newPassword,
                mustChangePassword: false,
                updatedAt: nowIso,
              };
              await saveGeneric(
                'managedUsers',
                updatedUser.id,
                updatedUser as unknown as Record<string, unknown>,
                'CHANGE_PASSWORD_FIRST_LOGIN',
              );
            }
            const nextProfile: UserProfile = {
              ...profile,
              mustChangePassword: false,
              updatedAt: nowIso,
            };
            setProfile(nextProfile);
            saveDemoSession(nextProfile);
            notify('Password baru berhasil disimpan. Selamat menggunakan aplikasi!', 'success');
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default App;
