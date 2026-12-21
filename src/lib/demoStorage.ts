import type { SchoolSnapshot } from './schoolStore';
import type { ManagedUser, UserProfile } from '../types';
import { DEFAULT_GRADE_WEIGHTS } from '../utils/academic';
import { buildBackupRecord, DEFAULT_REPORT_TEMPLATE } from '../utils/advancedSchool';
import {
  reconcileClassesAndAssignments,
  syncCoordinatorAssignmentsToManagedUsers,
  syncDutySchedulesToManagedUsers,
  syncMissingManagedAccounts,
} from '../utils/schoolUtils';

const DEMO_SESSION_KEY = 'al_ikhlash_demo_session_v1';
const DEMO_DATA_KEY = 'al_ikhlash_demo_data_v1';
const DEMO_CLEAN_MODE_KEY = 'al_ikhlash_clean_mode_v1';

export function loadDemoSession(): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (!parsed?.uid || !parsed?.activeRole) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDemoSession(profile: UserProfile): void {
  try {
    window.localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function clearDemoSession(): void {
  try {
    window.localStorage.removeItem(DEMO_SESSION_KEY);
  } catch {
    // Ignore
  }
}

export function createInitialDemoSnapshot(ownerId = 'demo_admin'): SchoolSnapshot {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  return {
    settings: {
      id: 'settings_demo',
      schoolName: "SD Islam Tahfizhul Qur'an Al Ikhlash",
      schoolSubtitle: 'Integrated Academic & School Management System',
      schoolAddress: 'Jl. Pendidikan Islam No. 12, Jakarta',
      schoolPhone: '(021) 555-0192',
      schoolEmail: 'admin@sditalikhlash.sch.id',
      schoolLogoUrl: '',
      geospatialLink: 'https://maps.google.com/?q=-6.2838,106.8451',
      demoModeEnabled: true,
      activeAcademicYear: '2026/2027',
      activeSemester: 'Ganjil',
      arrivalCutoff: '07:00',
      dismissalTime: '14:30',
      commHoursStart: '07:00',
      commHoursEnd: '16:00',
      gradeWeights: { ...DEFAULT_GRADE_WEIGHTS },
      reportTemplate: { ...DEFAULT_REPORT_TEMPLATE },
      backupSchedule: {
        enabled: true,
        intervalHours: 24,
        retentionCount: 10,
        lastRunAt: nowIso,
      },
      settingScope: 'school',
      ownerId,
      updatedAt: nowIso,
    },
    classes: [
      { id: 'cls_1a', name: 'Kelas 1 Abu Bakar', level: '1', homeroomTeacher: 'Ustadzah Nurhayati, S.Pd.', academicYear: '2026/2027', capacity: 28, room: 'R-101', ownerId },
      { id: 'cls_3a', name: 'Kelas 3 Umar bin Khattab', level: '3', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', academicYear: '2026/2027', capacity: 28, room: 'R-201', ownerId },
      { id: 'cls_5a', name: 'Kelas 5 Utsman bin Affan', level: '5', homeroomTeacher: 'Ustadzah Siti Rahmah, S.Pd.', academicYear: '2026/2027', capacity: 26, room: 'R-301', ownerId },
    ],
    students: [
      {
        id: 'stu_001',
        nis: '20261001',
        nisn: '0154829101',
        name: 'Muhammad Fatih Al-Ayyubi',
        gender: 'L',
        birthPlaceDate: 'Jakarta, 14 Mei 2016',
        address: 'Jl. Melati No. 8, Pasar Minggu',
        classId: 'cls_5a',
        className: 'Kelas 5 Utsman bin Affan',
        tahfizGroup: 'Halaqah Juz 30 & 29 (Ust. Salman)',
        ummiGroup: "Ummi Al-Qur'an A",
        entryYear: '2022',
        entryDate: '2022-07-18',
        previousSchool: 'TK Islam Al-Falah Jakarta',
        status: 'Aktif',
        fatherName: 'Bpk. Ridwan Hakim',
        motherName: 'Ibu Aisyah Putri',
        parentPhone: '0812-3456-7801',
        parentEmail: 'ridwan.hakim@contoh.id',
        ownerId,
      },
      {
        id: 'stu_002',
        nis: '20261002',
        nisn: '0154829102',
        name: 'Aisyah Humaira Zahra',
        gender: 'P',
        birthPlaceDate: 'Depok, 22 Agustus 2016',
        address: 'Jl. Kenanga No. 15, Jagakarsa',
        classId: 'cls_5a',
        className: 'Kelas 5 Utsman bin Affan',
        tahfizGroup: 'Halaqah Juz 30 & 29 (Ust. Salman)',
        ummiGroup: 'Ummi Tajwid B',
        entryYear: '2022',
        entryDate: '2022-07-18',
        previousSchool: 'RA Baitul Hikmah Depok',
        status: 'Aktif',
        fatherName: 'Bpk. Hendra Wijaya',
        motherName: 'Ibu Khadijah Sari',
        parentPhone: '0812-3456-7802',
        parentEmail: 'hendra.w@contoh.id',
        ownerId,
      },
      {
        id: 'stu_003',
        nis: '20261003',
        nisn: '0174829103',
        name: 'Zayd Abdurrahman',
        gender: 'L',
        birthPlaceDate: 'Bekasi, 03 Februari 2018',
        address: 'Jl. Cempaka No. 4, Pancoran',
        classId: 'cls_3a',
        className: 'Kelas 3 Umar bin Khattab',
        tahfizGroup: 'Halaqah Pemula A (Ustzh. Maryam)',
        ummiGroup: 'Ummi Jilid 4',
        entryYear: '2024',
        entryDate: '2024-07-15',
        previousSchool: 'TKIT Nurul Iman Bekasi',
        status: 'Aktif',
        fatherName: 'Bpk. Arif Santoso',
        motherName: 'Ibu Dewi Lestari',
        parentPhone: '0812-3456-7803',
        parentEmail: 'arif.santoso@contoh.id',
        ownerId,
      },
      {
        id: 'stu_004',
        nis: '20261004',
        nisn: '0194829104',
        name: 'Naila Safira Azzahra',
        gender: 'P',
        birthPlaceDate: 'Jakarta, 19 November 2019',
        address: 'Jl. Dahlia No. 21, Kebagusan',
        classId: 'cls_1a',
        className: 'Kelas 1 Abu Bakar',
        tahfizGroup: 'Halaqah Pemula B (Ustzh. Maryam)',
        ummiGroup: 'Ummi Jilid 2',
        entryYear: '2026',
        entryDate: '2026-07-13',
        previousSchool: 'PAUD Al-Madinah Kebagusan',
        status: 'Aktif',
        fatherName: 'Bpk. Fajar Nugroho',
        motherName: 'Ibu Ratna Dewi',
        parentPhone: '0812-3456-7804',
        parentEmail: 'fajar.n@contoh.id',
        ownerId,
      },
      {
        id: 'stu_005',
        nis: '20261005',
        nisn: '0174829105',
        name: 'Umar Khalid Al-Farisi',
        gender: 'L',
        birthPlaceDate: 'Bogor, 10 Juli 2018',
        address: 'Jl. Anggrek No. 11, Pasar Rebo',
        classId: 'cls_3a',
        className: 'Kelas 3 Umar bin Khattab',
        tahfizGroup: 'Halaqah Pemula A (Ustzh. Maryam)',
        ummiGroup: 'Ummi Jilid 5',
        entryYear: '2024',
        entryDate: '2024-07-15',
        previousSchool: 'TK Islam Ar-Rahman Bogor',
        status: 'Aktif',
        fatherName: 'Bpk. Surya Pratama',
        motherName: 'Ibu Nisa Rahmawati',
        parentPhone: '0812-3456-7805',
        parentEmail: 'surya.p@contoh.id',
        ownerId,
      },
      {
        id: 'stu_006',
        nis: '20261006',
        nisn: '0194829106',
        name: 'Maryam Qanita Salma',
        gender: 'P',
        birthPlaceDate: 'Jakarta, 02 Maret 2020',
        address: 'Jl. Flamboyan No. 9, Lenteng Agung',
        classId: 'cls_1a',
        className: 'Kelas 1 Abu Bakar',
        tahfizGroup: 'Halaqah Pemula B (Ustzh. Maryam)',
        ummiGroup: 'Ummi Jilid 1',
        entryYear: '2026',
        entryDate: '2026-07-13',
        previousSchool: 'TK Islam Permata Hati',
        status: 'Aktif',
        fatherName: 'Bpk. Bagus Mahendra',
        motherName: 'Ibu Hana Maulida',
        parentPhone: '0812-3456-7806',
        parentEmail: 'bagus.m@contoh.id',
        ownerId,
      },
    ],
    teachers: [
      { id: 'tch_01', nip: '19870412-001', name: 'Ustadz Ahmad Fauzi, S.Pd.I.', email: 'fauzi@sditalikhlash.sch.id', phone: '0811-2233-4401', address: 'Jakarta Selatan', position: 'Wali Kelas 3 & Guru Piket', teachingFields: 'Diniyah, Kelas 3', active: true, ownerId },
      { id: 'tch_02', nip: '19900815-002', name: 'Ustadz Salman Al-Farisi, Al-Hafiz', email: 'salman@sditalikhlash.sch.id', phone: '0811-2233-4402', address: 'Depok', position: 'Koordinator Tahfiz', teachingFields: "Tahfiz Al-Qur'an", active: true, ownerId },
      { id: 'tch_03', nip: '19920219-003', name: 'Ustadzah Siti Rahmah, S.Pd.', email: 'rahmah@sditalikhlash.sch.id', phone: '0811-2233-4403', address: 'Jakarta Selatan', position: 'Wali Kelas 5', teachingFields: 'Matematika, Bahasa Indonesia, IPAS', active: true, ownerId },
      { id: 'tch_04', nip: '19940610-004', name: 'Ustadzah Maryam Hasanah, S.Pd.', email: 'maryam@sditalikhlash.sch.id', phone: '0811-2233-4404', address: 'Bekasi', position: 'Guru Metode Ummi', teachingFields: 'Metode Ummi & Tahfiz Pemula', active: true, ownerId },
      { id: 'tch_05', nip: '19890122-005', name: 'Ustadzah Nurhayati, S.Pd.', email: 'nurhayati@sditalikhlash.sch.id', phone: '0811-2233-4405', address: 'Jakarta Timur', position: 'Wali Kelas 1', teachingFields: 'Tematik Kelas 1, Karakter', active: true, ownerId },
    ],
    subjects: [
      { id: 'sub_mtk', code: 'MTK', name: 'Matematika', category: 'Umum', kkm: 75, ownerId },
      { id: 'sub_bind', code: 'BIN', name: 'Bahasa Indonesia', category: 'Umum', kkm: 75, ownerId },
      { id: 'sub_ipas', code: 'IPAS', name: 'IPAS', category: 'Umum', kkm: 75, ownerId },
      { id: 'sub_fikih', code: 'FKH', name: 'Fikih', category: 'Diniyah', kkm: 78, ownerId },
      { id: 'sub_akidah', code: 'AKD', name: 'Akidah Akhlak', category: 'Diniyah', kkm: 78, ownerId },
      { id: 'sub_arab', code: 'BAR', name: 'Bahasa Arab', category: 'Diniyah', kkm: 75, ownerId },
    ],
    academicYears: [
      { id: 'ay_2627_g1', name: '2026/2027', semester: 'Ganjil', startDate: '2026-07-13', endDate: '2026-12-19', isActive: true, ownerId },
    ],
    teacherAssignments: [
      {
        id: 'asg_t1',
        teacherId: 'tch_03',
        teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum'],
        homeroomClassId: 'cls_5a',
        homeroomClassName: 'Kelas 5 Utsman bin Affan',
        targetName: 'Wali Kelas 5 Utsman bin Affan',
        academicYear: '2026/2027',
        period: 'Semester Ganjil 2026/2027',
        active: true,
        ownerId,
      },
      {
        id: 'asg_t2',
        teacherId: 'tch_02',
        teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
        roleType: 'guru_tahfiz',
        selectedRoles: ['guru_tahfiz', 'koordinator'],
        coordinatorRoles: ['koordinator_tahfiz'],
        targetName: 'Tahfiz · Koordinator Tahfiz',
        academicYear: '2026/2027',
        period: 'Semester Ganjil 2026/2027',
        active: true,
        ownerId,
      },
      {
        id: 'asg_t3',
        teacherId: 'tch_01',
        teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum', 'guru_diniyah'],
        homeroomClassId: 'cls_3a',
        homeroomClassName: 'Kelas 3 Umar bin Khattab',
        diniyahSubjects: ['Fikih', 'Akidah Akhlak', 'Bahasa Arab'],
        assignedClasses: ['Kelas 3 Umar bin Khattab', 'Kelas 5 Utsman bin Affan'],
        targetName:
          'Wali Kelas 3 Umar bin Khattab · Diniyah: Fikih, Akidah Akhlak, Bahasa Arab (Kelas 3 Umar bin Khattab, Kelas 5 Utsman bin Affan)',
        academicYear: '2026/2027',
        period: 'Semester Ganjil 2026/2027',
        active: true,
        ownerId,
      },
      {
        id: 'asg_t4',
        teacherId: 'tch_05',
        teacherName: 'Ustadzah Nurhayati, S.Pd.',
        roleType: 'guru_kelas',
        selectedRoles: ['guru_umum', 'guru_mapel'],
        homeroomClassId: 'cls_1a',
        homeroomClassName: 'Kelas 1 Abu Bakar',
        assignedSubjects: ['Matematika', 'IPAS'],
        targetName: 'Wali Kelas 1 Abu Bakar · Mapel: Matematika, IPAS',
        academicYear: '2026/2027',
        period: 'Semester Ganjil 2026/2027',
        active: true,
        ownerId,
      },
    ],
    attendanceRecords: [
      { id: 'att_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', nis: '20261001', className: 'Kelas 5 Utsman bin Affan', date: today, checkInTime: '06:48', checkOutTime: '', status: 'Hadir', recordedBy: 'Ustadz Ahmad Fauzi', note: '', ownerId },
      { id: 'att_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', nis: '20261002', className: 'Kelas 5 Utsman bin Affan', date: today, checkInTime: '07:08', checkOutTime: '', status: 'Terlambat', recordedBy: 'Ustadz Ahmad Fauzi', note: 'Hujan ringan di perjalanan', ownerId },
      { id: 'att_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', nis: '20261003', className: 'Kelas 3 Umar bin Khattab', date: today, checkInTime: '06:55', checkOutTime: '', status: 'Hadir', recordedBy: 'Ustadz Ahmad Fauzi', note: '', ownerId },
      { id: 'att_004', studentId: 'stu_004', studentName: 'Naila Safira Azzahra', nis: '20261004', className: 'Kelas 1 Abu Bakar', date: today, checkInTime: '06:51', checkOutTime: '', status: 'Hadir', recordedBy: 'Ustadz Ahmad Fauzi', note: '', ownerId },
      { id: 'att_005', studentId: 'stu_005', studentName: 'Umar Khalid Al-Farisi', nis: '20261005', className: 'Kelas 3 Umar bin Khattab', date: today, checkInTime: '', checkOutTime: '', status: 'Izin', recordedBy: 'Ustadz Ahmad Fauzi', note: 'Keperluan keluarga (surat wali)', ownerId },
    ],
    tahfizRecords: [
      { id: 'thf_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', groupName: 'Halaqah Juz 30 & 29', date: today, surah: 'Al-Mulk', ayatStart: 1, ayatEnd: 12, activityType: 'Ziyadah', fluency: 92, accuracy: 90, tajwid: 89, makhraj: 91, independence: 90, status: 'Sangat Baik', note: 'Lancar dan memperhatikan ghunnah dengan sangat baik.', teacherName: 'Ustadz Salman Al-Farisi', ownerId },
      { id: 'thf_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', groupName: 'Halaqah Juz 30 & 29', date: today, surah: 'An-Naba', ayatStart: 1, ayatEnd: 20, activityType: 'Murajaah', fluency: 88, accuracy: 86, tajwid: 85, makhraj: 87, independence: 86, status: 'Baik', note: 'Pertahankan murajaah rutin bersama orang tua.', teacherName: 'Ustadz Salman Al-Farisi', ownerId },
      { id: 'thf_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', groupName: 'Halaqah Pemula A', date: today, surah: 'Al-Insyiqaq', ayatStart: 1, ayatEnd: 10, activityType: 'Pengulangan', fluency: 74, accuracy: 72, tajwid: 75, makhraj: 76, independence: 70, status: 'Harus Diulang', note: 'Perlu pengulangan pada panjang pendek ayat 5 sampai 8.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
      { id: 'thf_004', studentId: 'stu_004', studentName: 'Naila Safira Azzahra', groupName: 'Halaqah Pemula B', date: today, surah: 'An-Nas', ayatStart: 1, ayatEnd: 6, activityType: "Tasmi'", fluency: 94, accuracy: 93, tajwid: 90, makhraj: 92, independence: 95, status: 'Sangat Baik', note: 'Percaya diri dan makhraj sudah jelas.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
    ],
    ummiRecords: [
      { id: 'umm_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', groupName: "Ummi Al-Qur'an A", date: today, volume: "Al-Qur'an", page: 42, material: 'Juz 3 - Waqaf & Ibtida', fluency: 91, makhraj: 90, tajwid: 92, score: 91, status: 'Lancar', note: 'Siap masuk evaluasi munaqasyah internal.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
      { id: 'umm_002', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', groupName: 'Ummi Jilid 4', date: today, volume: 'Jilid 4', page: 28, material: 'Huruf Tasydid & Ghunnah', fluency: 84, makhraj: 82, tajwid: 80, score: 82, status: 'Cukup Lancar', note: 'Latihan konsistensi dengung 2 harakat.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
      { id: 'umm_003', studentId: 'stu_004', studentName: 'Naila Safira Azzahra', groupName: 'Ummi Jilid 2', date: today, volume: 'Jilid 2', page: 38, material: 'Bacaan Panjang (Mad Asli)', fluency: 90, makhraj: 88, tajwid: 89, score: 89, status: 'Siap Naik Jilid', note: 'Sangat baik, siap naik ke Jilid 3 pekan depan.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
      { id: 'umm_004', studentId: 'stu_006', studentName: 'Maryam Qanita Salma', groupName: 'Ummi Jilid 1', date: today, volume: 'Jilid 1', page: 16, material: 'Pengenalan Huruf Hijaiyah Berharakat', fluency: 86, makhraj: 85, tajwid: 84, score: 85, status: 'Lancar', note: 'Aktif dan ceria saat talaqqi.', teacherName: 'Ustadzah Maryam Hasanah', ownerId },
    ],
    diniyahRecords: [
      { id: 'din_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', subject: 'Fikih', date: today, material: 'Tata Cara Shalat Berjamaah & Masbuq', competency: 'Mempraktikkan adab makmum masbuq', score: 90, attendance: 'Hadir', note: 'Aktif bertanya saat praktik di mushalla.', teacherName: 'Ustadz Ahmad Fauzi', ownerId },
      { id: 'din_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', className: 'Kelas 5 Utsman bin Affan', subject: 'Akidah Akhlak', date: today, material: 'Adab Terhadap Guru & Orang Tua', competency: 'Menunjukkan sikap hormat dan santun', score: 92, attendance: 'Hadir', note: 'Menjadi teladan bagi teman sekelas.', teacherName: 'Ustadz Ahmad Fauzi', ownerId },
      { id: 'din_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', className: 'Kelas 3 Umar bin Khattab', subject: 'Bahasa Arab', date: today, material: 'Kosakata Peralatan Sekolah', competency: 'Melafalkan dan menulis 15 mufradat', score: 84, attendance: 'Hadir', note: 'Hafalan kosakata cukup baik.', teacherName: 'Ustadz Ahmad Fauzi', ownerId },
    ],
    grades: [
      { id: 'grd_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', subject: 'Matematika', taskScore: 92, dailyScore: 88, practiceScore: 90, examScore: 91, finalScore: 90.3, predicate: 'A', description: 'Sangat baik dalam menguasai pecahan desimal dan soal cerita.', teacherName: 'Ustadzah Siti Rahmah', ownerId },
      { id: 'grd_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', className: 'Kelas 5 Utsman bin Affan', subject: 'Bahasa Indonesia', taskScore: 86, dailyScore: 84, practiceScore: 88, examScore: 85, finalScore: 85.6, predicate: 'B', description: 'Baik dalam menyusun paragraf eksposisi dan presentasi.', teacherName: 'Ustadzah Siti Rahmah', ownerId },
      { id: 'grd_003', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', subject: 'IPAS', taskScore: 88, dailyScore: 90, practiceScore: 92, examScore: 86, finalScore: 88.6, predicate: 'B', description: 'Baik dalam memahami ekosistem dan siklus air.', teacherName: 'Ustadzah Siti Rahmah', ownerId },
      { id: 'grd_004', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', className: 'Kelas 3 Umar bin Khattab', subject: 'Matematika', taskScore: 80, dailyScore: 82, practiceScore: 84, examScore: 79, finalScore: 81.0, predicate: 'B', description: 'Baik pada operasi hitung perkalian dan pembagian dasar.', teacherName: 'Ustadzah Siti Rahmah', ownerId },
    ],
    journals: [
      { id: 'jrn_001', date: today, className: 'Kelas 5 Utsman bin Affan', subject: 'Matematika', material: 'Operasi Pecahan Campuran', objective: 'Siswa mampu menjumlahkan pecahan berbeda penyebut', activity: 'Diskusi kelompok & latihan kartu soal', method: 'Kooperatif & Latihan Terbimbing', result: '85% siswa menyelesaikan target tepat waktu', obstacle: '3 siswa masih keliru menentukan KPK', followUp: 'Pendampingan 15 menit saat jam istirahat kedua', teacherName: 'Ustadzah Siti Rahmah', ownerId },
    ],
    dailyReports: [
      { id: 'dlr_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', className: 'Kelas 5 Utsman bin Affan', date: today, behavior: 'Sangat Baik', discipline: 'Baik', independence: 'Sangat Baik', cooperation: 'Baik', note: 'Membantu teman merapikan mushaf seusai halaqah pagi.', teacherName: 'Ustadzah Siti Rahmah', ownerId },
    ],
    incidents: [
      { id: 'inc_001', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', className: 'Kelas 5 Utsman bin Affan', dateTime: `${today} 09:40`, category: 'Prestasi', chronology: 'Menjuarai lomba cerita Islami tingkat gugus sekolah.', actionTaken: 'Pemberian apresiasi saat apel pagi.', followUp: 'Sertifikat disimpan pada portofolio siswa.', reporterName: 'Ustadzah Siti Rahmah', status: 'Selesai', isSensitive: false, sharedWithParent: true, ownerId },
    ],
    assignments: [
      { id: 'tsk_001', title: 'Latihan Soal Pecahan Bab 4', subject: 'Matematika', className: 'Kelas 5 Utsman bin Affan', description: 'Kerjakan soal nomor 1 sampai 10 pada buku latihan.', dueDate: '2026-12-23', status: 'Aktif', teacherName: 'Ustadzah Siti Rahmah', ownerId },
    ],
    monthlyReports: [
      { id: 'rep_001', teacherName: 'Ustadz Salman Al-Farisi', field: 'Tahfiz', targetGroup: 'Halaqah Juz 30 & 29', month: 'Desember', year: '2026', activities: "Setoran harian ziyadah, murajaah pagi, dan tasmi' setengah juz.", achievements: '82% siswa mencapai target hafalan semester ganjil.', studentProgress: 'Mayoritas siswa meningkat kelancaran makhraj dan tajwid.', needsAttention: 'Zayd Abdurrahman memerlukan pengulangan mad pada Al-Insyiqaq.', obstacles: 'Beberapa siswa hadir mendekati jam masuk sehingga waktu murajaah berkurang.', solutions: 'Penjadwalan murajaah rumah bersama wali murid.', followUp: 'Evaluasi ulang pada pekan pertama semester genap.', status: 'Dikirim', reviewerNote: '', ownerId },
      { id: 'rep_002', teacherName: 'Ustadzah Maryam Hasanah', field: 'Metode Ummi', targetGroup: 'Ummi Jilid 1–4', month: 'November', year: '2026', activities: 'Pembelajaran klasikal dan baca simak individual.', achievements: '6 siswa dinyatakan siap naik jilid.', studentProgress: 'Ketepatan panjang-pendek bacaan meningkat stabil.', needsAttention: 'Pendampingan tambahan bagi siswa baru Jilid 1.', obstacles: '-', solutions: 'Kartu latihan bacaan di rumah.', followUp: 'Koordinasi dengan orang tua saat pengambilan rapor.', status: 'Disetujui', reviewerNote: 'Laporan sangat rapi dan data lengkap. Pertahankan.', ownerId },
    ],
    messages: [
      { id: 'msg_001', threadId: 'thr_01', studentName: 'Muhammad Fatih Al-Ayyubi', category: 'Tahfiz', senderName: 'Ustadz Salman Al-Farisi', senderRole: 'Koordinator Tahfiz', body: "Assalamu'alaikum Bapak/Ibu, Alhamdulillah hari ini Fatih lancar menyetorkan QS Al-Mulk ayat 1-12.", read: false, createdAt: nowIso, ownerId },
      { id: 'msg_002', threadId: 'thr_02', studentName: 'Zayd Abdurrahman', category: 'Metode Ummi', senderName: 'Ustadzah Maryam Hasanah', senderRole: 'Guru Metode Ummi', body: "Assalamu'alaikum, mohon bantuan murajaah Ummi Jilid 4 halaman 28 di rumah malam ini.", read: true, createdAt: nowIso, ownerId },
    ],
    notifications: [
      { id: 'ntf_001', title: 'Laporan Bulanan Tahfiz Dikirim', body: 'Ustadz Salman Al-Farisi mengirimkan laporan bulan Desember 2026 untuk ditinjau koordinator.', category: 'Laporan', targetRole: 'kepala_sekolah', read: false, createdAt: nowIso, ownerId },
      { id: 'ntf_002', title: "Pengingat Tasmi' Akbar Juz 30", body: 'Pelaksanaan uji publik hafalan dijadwalkan pada 22 Desember 2026 di Mushalla Utama.', category: 'Agenda', targetRole: 'all', read: false, createdAt: nowIso, ownerId },
    ],
    documents: [
      { id: 'doc_001', title: 'Modul Ajar Fikih Kelas 5 — Shalat Berjamaah', docType: 'RPP / Modul Ajar', field: 'Diniyah', academicYear: '2026/2027', semester: 'Ganjil', teacherName: 'Ustadz Ahmad Fauzi', mimeType: 'application/pdf', createdAt: nowIso, ownerId },
    ],
    calendarEvents: [
      { id: 'cal_001', title: "Tasmi' Akbar Juz 30 Semester Ganjil", category: 'Tahfiz', date: '2026-12-22', time: '08:00', location: 'Mushalla Utama Al Ikhlash', description: 'Uji publik hafalan Juz 30 bagi siswa kelas 3–6 bersama wali murid.', ownerId },
      { id: 'cal_002', title: 'Rapat Evaluasi & Pembagian Rapor', category: 'Akademik', date: '2026-12-26', time: '08:30', location: 'Aula SDIT Al Ikhlash', description: 'Pertemuan wali murid dan penyerahan rapor terpadu semester ganjil.', ownerId },
    ],
    auditLogs: [
      { id: 'log_seed', action: 'DEMO_READY', module: 'Sistem', detail: 'Mode demo lokal diaktifkan dengan data contoh lengkap.', actorName: 'Sistem Demo', actorEmail: 'demo@sditalikhlash.sch.id', timestamp: nowIso, ownerId },
    ],
    managedUsers: [
      {
        id: 'usr_admin',
        username: 'admin',
        password: '123',
        displayName: 'M. Taqiyyuddin (Admin)',
        email: 'admin@sditalikhlash.sch.id',
        category: 'admin',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'usr_guru_umum',
        username: 'guru',
        password: '123',
        displayName: 'Ustadzah Siti Rahmah, S.Pd.',
        email: 'rahmah@sditalikhlash.sch.id',
        category: 'guru',
        teacherAccesses: ['guru_umum', 'guru_piket'],
        scheduleNote: 'Wali Kelas 5 · Piket Kamis–Jumat',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'usr_guru_diniyah',
        username: 'diniyah',
        password: '123',
        displayName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
        email: 'fauzi@sditalikhlash.sch.id',
        category: 'guru',
        teacherAccesses: ['guru_diniyah', 'guru_tahfiz'],
        scheduleNote: 'Diniyah Kelas 3–5 · Halaqah Juz 30',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'usr_guru_mapel',
        username: 'mapel',
        password: '123',
        displayName: 'Ustadzah Nurhayati, S.Pd.',
        email: 'nurhayati@sditalikhlash.sch.id',
        category: 'guru',
        teacherAccesses: ['guru_mapel'],
        assignedSubjects: ['Matematika', 'IPAS'],
        scheduleNote: 'Pengampu Matematika & IPAS Kelas 3–5',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'usr_koordinator',
        username: 'koordinator',
        password: '123',
        displayName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
        email: 'salman@sditalikhlash.sch.id',
        category: 'guru',
        teacherAccesses: ['guru_tahfiz', 'koordinator'],
        teacherAccess: 'guru_tahfiz',
        coordinatorRoles: ['koordinator_tahfiz'],
        coordinatorRole: 'koordinator_tahfiz',
        scheduleNote: 'Guru Tahfiz · Koordinator Tahfiz',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'usr_siswa',
        username: 'siswa',
        password: '123',
        displayName: 'Muhammad Fatih Al-Ayyubi',
        email: 'fatih.siswa@sditalikhlash.sch.id',
        category: 'siswa',
        linkedStudentIds: ['stu_001'],
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
    ],
    enrollmentHistory: [
      { id: 'enr_2526_stu_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', nis: '20261001', academicYear: '2025/2026', semester: 'Genap', classId: 'cls_4a_hist', className: 'Kelas 4 Ali bin Abi Thalib', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', status: 'Naik Kelas', entryDate: '2025-07-14', notes: 'Lulus naik ke Kelas 5 dengan predikat sangat baik.', ownerId, updatedAt: nowIso },
      { id: 'enr_2526_stu_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', nis: '20261002', academicYear: '2025/2026', semester: 'Genap', classId: 'cls_4a_hist', className: 'Kelas 4 Ali bin Abi Thalib', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', status: 'Naik Kelas', entryDate: '2025-07-14', notes: 'Lulus naik ke Kelas 5 dengan prestasi akhlak dan literasi.', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_001', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', nis: '20261001', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', homeroomTeacher: 'Ustadzah Siti Rahmah, S.Pd.', status: 'Aktif', entryDate: '2026-07-13', previousAcademicYear: '2025/2026', previousClassName: 'Kelas 4 Ali bin Abi Thalib', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_002', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', nis: '20261002', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', homeroomTeacher: 'Ustadzah Siti Rahmah, S.Pd.', status: 'Aktif', entryDate: '2026-07-13', previousAcademicYear: '2025/2026', previousClassName: 'Kelas 4 Ali bin Abi Thalib', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_003', studentId: 'stu_003', studentName: 'Zayd Abdurrahman', nis: '20261003', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_3a', className: 'Kelas 3 Umar bin Khattab', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', status: 'Aktif', entryDate: '2026-07-13', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_004', studentId: 'stu_004', studentName: 'Naila Safira Azzahra', nis: '20261004', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_1a', className: 'Kelas 1 Abu Bakar', homeroomTeacher: 'Ustadzah Nurhayati, S.Pd.', status: 'Aktif', entryDate: '2026-07-13', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_005', studentId: 'stu_005', studentName: 'Umar Khalid Al-Farisi', nis: '20261005', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_3a', className: 'Kelas 3 Umar bin Khattab', homeroomTeacher: 'Ustadz Ahmad Fauzi, S.Pd.I.', status: 'Aktif', entryDate: '2026-07-13', ownerId, updatedAt: nowIso },
      { id: 'enr_2627_stu_006', studentId: 'stu_006', studentName: 'Maryam Qanita Salma', nis: '20261006', academicYear: '2026/2027', semester: 'Ganjil', classId: 'cls_1a', className: 'Kelas 1 Abu Bakar', homeroomTeacher: 'Ustadzah Nurhayati, S.Pd.', status: 'Aktif', entryDate: '2026-07-13', ownerId, updatedAt: nowIso },
    ],
    promotionBatches: [],
    reportApprovals: [
      {
        id: 'rap_2526_stu_001',
        studentId: 'stu_001',
        studentName: 'Muhammad Fatih Al-Ayyubi',
        nis: '20261001',
        className: 'Kelas 4 Ali bin Abi Thalib',
        academicYear: '2025/2026',
        semester: 'Genap',
        periodType: 'Tahunan',
        status: 'Diarsipkan',
        homeroomNote: 'Ananda tekun, sopan, dan konsisten mengikuti pembiasaan ibadah.',
        coordinatorNote: 'Capaian tahfiz dan metode Ummi melampaui target semester.',
        headmasterNote: 'Diarsipkan sebagai dokumentasi resmi akhir tahun ajaran 2025/2026.',
        approvedByHomeroomAt: '2026-06-18T09:00:00.000Z',
        approvedByCoordinatorAt: '2026-06-19T10:30:00.000Z',
        approvedByHeadmasterAt: '2026-06-20T08:15:00.000Z',
        archivedAt: '2026-06-20T14:00:00.000Z',
        snapshotSummary: {
          avgGrade: 88.5,
          avgTahfiz: 90.2,
          avgUmmi: 89.0,
          avgDiniyah: 89.5,
          attHadir: 92,
          attLate: 2,
          attIzin: 1,
          attSakit: 1,
          attAlpa: 0,
        },
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'rap_2627_stu_002',
        studentId: 'stu_002',
        studentName: 'Aisyah Humaira Zahra',
        nis: '20261002',
        className: 'Kelas 5 Utsman bin Affan',
        academicYear: '2026/2027',
        semester: 'Ganjil',
        periodType: 'Semester',
        status: 'Draft',
        homeroomNote: 'Menunjukkan kemajuan literasi yang baik.',
        coordinatorNote: '',
        headmasterNote: '',
        ownerId,
        updatedAt: nowIso,
      },
    ],
    teacherEvaluations: [
      {
        id: 'evl_001',
        teacherId: 'tch_03',
        teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
        field: 'Matematika, Bahasa Indonesia, IPAS',
        month: 'Desember',
        year: '2026',
        scoreCompletion: 88,
        headmasterNote: 'Jurnal pembelajaran dan penugasan sudah tertib. Mohon lengkapi laporan bulanan sebelum batas waktu rapat evaluasi.',
        followUp: 'Unggah laporan bulanan Desember paling lambat tanggal 20.',
        status: 'Baik',
        evaluatorName: 'Ustadz H. Abdullah, M.Pd.',
        createdAt: nowIso,
        ownerId,
      },
    ],
    backups: [],
    academicArchives: [
      {
        id: 'arc_2025_2026_genap',
        academicYear: '2025/2026',
        semester: 'Genap',
        label: 'Arsip Akademik Akhir Tahun 2025/2026 (Genap)',
        archivedAt: '2026-06-25T15:00:00.000Z',
        archivedBy: 'M. Taqiyyuddin (Admin)',
        studentCount: 2,
        gradeCount: 4,
        tahfizCount: 2,
        ummiCount: 2,
        diniyahCount: 2,
        documentCount: 1,
        reportCount: 1,
        monthlyReportCount: 2,
        summaryJson: JSON.stringify({
          academicYear: '2025/2026',
          semester: 'Genap',
          note: 'Snapshot arsip tahun ajaran sebelumnya disimpan utuh dan tidak ditimpa.',
          students: ['Muhammad Fatih Al-Ayyubi (20261001)', 'Aisyah Humaira Zahra (20261002)'],
        }),
        ownerId,
      },
    ],
    lessonSchedules: [
      { id: 'sch_01', day: 'Senin', startTime: '07:15', endTime: '08:30', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', subjectName: 'Tahfiz Al-Qur\'an', teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz', room: 'Mushalla', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_02', day: 'Senin', startTime: '08:45', endTime: '10:00', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', subjectName: 'Matematika', teacherName: 'Ustadzah Siti Rahmah, S.Pd.', room: 'R-301', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_03', day: 'Selasa', startTime: '07:15', endTime: '08:30', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', subjectName: 'Metode Ummi', teacherName: 'Ustadzah Maryam Hasanah, S.Pd.', room: 'R-301', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_04', day: 'Selasa', startTime: '09:00', endTime: '10:15', classId: 'cls_3a', className: 'Kelas 3 Umar bin Khattab', subjectName: 'Fikih', teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.', room: 'R-201', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_05', day: 'Rabu', startTime: '07:15', endTime: '08:30', classId: 'cls_1a', className: 'Kelas 1 Abu Bakar', subjectName: 'Metode Ummi', teacherName: 'Ustadzah Nurhayati, S.Pd.', room: 'R-101', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_06', day: 'Kamis', startTime: '08:45', endTime: '10:00', classId: 'cls_5a', className: 'Kelas 5 Utsman bin Affan', subjectName: 'IPAS', teacherName: 'Ustadzah Siti Rahmah, S.Pd.', room: 'R-301', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
      { id: 'sch_07', day: 'Jumat', startTime: '07:30', endTime: '08:45', classId: 'cls_3a', className: 'Kelas 3 Umar bin Khattab', subjectName: 'Akidah Akhlak', teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.', room: 'R-201', academicYear: '2026/2027', ownerId, updatedAt: nowIso },
    ],
    lessonAttendance: [
      { id: 'la_01', program: 'Mapel', date: today, subjectOrGroup: 'Matematika', className: 'Kelas 5 Utsman bin Affan', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', status: 'Hadir', note: '', teacherName: 'Ustadzah Siti Rahmah, S.Pd.', ownerId, updatedAt: nowIso },
      { id: 'la_02', program: 'Mapel', date: today, subjectOrGroup: 'Matematika', className: 'Kelas 5 Utsman bin Affan', studentId: 'stu_002', studentName: 'Aisyah Humaira Zahra', status: 'Terlambat', note: 'Datang 5 menit setelah bel', teacherName: 'Ustadzah Siti Rahmah, S.Pd.', ownerId, updatedAt: nowIso },
      { id: 'la_03', program: 'Tahfiz', date: today, subjectOrGroup: 'Halaqah Juz 30 & 29', className: 'Kelas 5 Utsman bin Affan', studentId: 'stu_001', studentName: 'Muhammad Fatih Al-Ayyubi', status: 'Hadir', note: '', teacherName: 'Ustadz Salman Al-Farisi', ownerId, updatedAt: nowIso },
    ],
    programGroups: [
      {
        id: 'pg_tahfiz_1',
        program: 'Tahfiz',
        name: 'Halaqah Juz 30 & 29',
        teacherId: 'tch_02',
        teacherName: 'Ustadz Salman Al-Farisi, Al-Hafiz',
        studentIds: ['stu_001', 'stu_002'],
        academicYear: '2026/2027',
        note: 'Mushalla Utama - Pagi',
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'pg_tahfiz_2',
        program: 'Tahfiz',
        name: 'Halaqah Pemula A',
        teacherId: 'tch_04',
        teacherName: 'Ustadzah Maryam Hasanah, S.Pd.',
        studentIds: ['stu_003', 'stu_004', 'stu_005', 'stu_006'],
        academicYear: '2026/2027',
        note: 'Ruang Tahfiz B',
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'pg_ummi_1',
        program: 'Ummi',
        name: "Ummi Al-Qur'an A",
        session: 'Sesi 1',
        teacherId: 'tch_04',
        teacherName: 'Ustadzah Maryam Hasanah, S.Pd.',
        studentIds: ['stu_001', 'stu_002'],
        academicYear: '2026/2027',
        note: 'Target Munaqasyah Semester Ganjil',
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'pg_ummi_2',
        program: 'Ummi',
        name: 'Ummi Jilid Dasar',
        session: 'Sesi 2',
        teacherId: 'tch_05',
        teacherName: 'Ustadzah Nurhayati, S.Pd.',
        studentIds: ['stu_003', 'stu_004', 'stu_005', 'stu_006'],
        academicYear: '2026/2027',
        note: 'Penguatan Makhraj & Mad Asli',
        ownerId,
        updatedAt: nowIso,
      },
    ],
    dutySchedules: [
      {
        id: 'duty_01',
        teacherId: 'tch_01',
        teacherName: 'Ustadz Ahmad Fauzi, S.Pd.I.',
        days: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
        note: 'Gerbang Utama - Pagi & Siang',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
      {
        id: 'duty_02',
        teacherId: 'tch_03',
        teacherName: 'Ustadzah Siti Rahmah, S.Pd.',
        days: ['Selasa', 'Kamis'],
        note: 'Lobby & Koridor Lantai 2',
        active: true,
        ownerId,
        updatedAt: nowIso,
      },
    ],
  };
}

export function isCleanProductionMode(): boolean {
  try {
    return window.localStorage.getItem(DEMO_CLEAN_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function createCleanSchoolSnapshot(
  ownerId = 'demo_admin',
  preserveSettings?: Partial<SchoolSnapshot['settings']>,
  preserveAdminUsers?: ManagedUser[],
): SchoolSnapshot {
  const nowIso = new Date().toISOString();
  const base = createInitialDemoSnapshot(ownerId);
  const adminUsers =
    preserveAdminUsers && preserveAdminUsers.length > 0
      ? preserveAdminUsers.filter((u) => u.category === 'admin')
      : base.managedUsers.filter((u) => u.category === 'admin');

  const safeAdmins: ManagedUser[] =
    adminUsers.length > 0
      ? adminUsers
      : [
          {
            id: 'usr_admin',
            username: 'admin',
            password: '123',
            displayName: 'Administrator Sekolah',
            email: 'admin@sditalikhlash.sch.id',
            category: 'admin',
            active: true,
            ownerId,
            updatedAt: nowIso,
          },
        ];

  return {
    settings: {
      ...base.settings,
      ...(preserveSettings || {}),
      demoModeEnabled: false,
      ownerId,
      updatedAt: nowIso,
    },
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
    auditLogs: [
      {
        id: `log_clean_${Date.now().toString(36)}`,
        action: 'RESET_CLEAN_SYSTEM',
        module: 'Sistem',
        detail: 'Seluruh data contoh/operasional dibersihkan. Sistem siap digunakan.',
        actorName: safeAdmins[0].displayName,
        actorEmail: safeAdmins[0].email,
        timestamp: nowIso,
        ownerId,
      },
    ],
    managedUsers: safeAdmins,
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
  };
}

export function loadDemoSnapshot(ownerId = 'demo_admin'): SchoolSnapshot {
  try {
    const cleanMode = isCleanProductionMode();
    const raw = window.localStorage.getItem(DEMO_DATA_KEY);
    if (!raw) {
      if (cleanMode) {
        const clean = createCleanSchoolSnapshot(ownerId);
        window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(clean));
        return clean;
      }
      const fresh = createInitialDemoSnapshot(ownerId);
      fresh.managedUsers = syncMissingManagedAccounts(
        fresh.students,
        fresh.teachers,
        fresh.managedUsers,
        ownerId,
      ).users;
      fresh.managedUsers = syncDutySchedulesToManagedUsers(
        fresh.dutySchedules,
        fresh.teachers,
        fresh.managedUsers,
      ).users;
      fresh.managedUsers = syncCoordinatorAssignmentsToManagedUsers(
        fresh.teacherAssignments,
        fresh.teachers,
        fresh.managedUsers,
      ).users;
      const initialBackup = buildBackupRecord({
        snapshot: fresh as unknown as Record<string, unknown>,
        label: 'Backup Awal Sistem (Seed)',
        type: 'Manual',
        createdBy: 'Sistem Demo',
        ownerId,
      });
      fresh.backups = [initialBackup];
      window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<SchoolSnapshot>;
    const defaults = createInitialDemoSnapshot(ownerId);

    const managedUsersSource =
      Array.isArray(parsed.managedUsers) && parsed.managedUsers.length > 0
        ? parsed.managedUsers
        : defaults.managedUsers;

    const normalizedUsers: ManagedUser[] = managedUsersSource.map((u): ManagedUser => {
      if (u.category === 'guru' && (!Array.isArray(u.teacherAccesses) || u.teacherAccesses.length === 0)) {
        return {
          ...u,
          teacherAccesses: u.teacherAccess ? [u.teacherAccess] : ['guru_umum'],
        };
      }
      if (u.category === 'koordinator' && (!Array.isArray(u.coordinatorRoles) || u.coordinatorRoles.length === 0)) {
        return {
          ...u,
          coordinatorRoles: u.coordinatorRole ? [u.coordinatorRole] : ['koordinator_akademik'],
        };
      }
      return u;
    });

    const hydrated: SchoolSnapshot = {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
        demoModeEnabled:
          typeof parsed.settings?.demoModeEnabled === 'boolean'
            ? parsed.settings.demoModeEnabled
            : !cleanMode,
        reportTemplate: {
          ...DEFAULT_REPORT_TEMPLATE,
          ...(parsed.settings?.reportTemplate || {}),
        },
        backupSchedule: {
          enabled: true,
          intervalHours: 24,
          retentionCount: 10,
          ...(parsed.settings?.backupSchedule || {}),
        },
      },
      managedUsers: normalizedUsers,
      enrollmentHistory: Array.isArray(parsed.enrollmentHistory)
        ? parsed.enrollmentHistory
        : cleanMode
          ? []
          : defaults.enrollmentHistory,
      promotionBatches: Array.isArray(parsed.promotionBatches)
        ? parsed.promotionBatches
        : cleanMode
          ? []
          : defaults.promotionBatches,
      reportApprovals: Array.isArray(parsed.reportApprovals)
        ? parsed.reportApprovals
        : cleanMode
          ? []
          : defaults.reportApprovals,
      teacherEvaluations: Array.isArray(parsed.teacherEvaluations)
        ? parsed.teacherEvaluations
        : cleanMode
          ? []
          : defaults.teacherEvaluations,
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
      academicArchives: Array.isArray(parsed.academicArchives)
        ? parsed.academicArchives
        : cleanMode
          ? []
          : defaults.academicArchives,
      lessonSchedules: Array.isArray(parsed.lessonSchedules)
        ? parsed.lessonSchedules
        : cleanMode
          ? []
          : defaults.lessonSchedules,
      lessonAttendance: Array.isArray(parsed.lessonAttendance)
        ? parsed.lessonAttendance
        : cleanMode
          ? []
          : defaults.lessonAttendance,
      programGroups: Array.isArray(parsed.programGroups)
        ? parsed.programGroups
        : cleanMode
          ? []
          : defaults.programGroups,
      dutySchedules: Array.isArray(parsed.dutySchedules)
        ? parsed.dutySchedules
        : cleanMode
          ? []
          : defaults.dutySchedules,
    };

    // Reconcile Kelas/Rombel ↔ Penugasan Guru Kelas & sync Jadwal Piket + Koordinator into teacher accounts
    const reconciled = reconcileClassesAndAssignments({
      classes: hydrated.classes,
      assignments: hydrated.teacherAssignments,
      teachers: hydrated.teachers,
      academicYear: hydrated.settings.activeAcademicYear,
      semester: hydrated.settings.activeSemester,
      ownerId,
    });
    hydrated.classes = reconciled.classes;
    hydrated.teacherAssignments = reconciled.assignments;

    const synced = syncMissingManagedAccounts(
      hydrated.students,
      hydrated.teachers,
      hydrated.managedUsers,
      ownerId,
    );
    const dutySynced = syncDutySchedulesToManagedUsers(
      hydrated.dutySchedules,
      hydrated.teachers,
      synced.users,
    );
    const coordSynced = syncCoordinatorAssignmentsToManagedUsers(
      hydrated.teacherAssignments,
      hydrated.teachers,
      dutySynced.users,
    );
    hydrated.managedUsers = coordSynced.users;

    if (!cleanMode && hydrated.backups.length === 0) {
      hydrated.backups = [
        buildBackupRecord({
          snapshot: hydrated as unknown as Record<string, unknown>,
          label: 'Backup Otomatis Awal (Migrasi BAGIAN 29)',
          type: 'Terjadwal',
          createdBy: 'Sistem Demo',
          ownerId,
        }),
      ];
    }

    if (
      synced.addedCount > 0 ||
      dutySynced.changedCount > 0 ||
      coordSynced.changedCount > 0 ||
      reconciled.changedCount > 0
    ) {
      window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(hydrated));
    }

    return hydrated;
  } catch {
    return createInitialDemoSnapshot(ownerId);
  }
}

export function saveDemoSnapshot(snapshot: SchoolSnapshot): void {
  try {
    window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetDemoSnapshot(ownerId = 'demo_admin'): SchoolSnapshot {
  try {
    window.localStorage.removeItem(DEMO_CLEAN_MODE_KEY);
  } catch {
    // Ignore
  }
  const fresh = createInitialDemoSnapshot(ownerId);
  fresh.managedUsers = syncMissingManagedAccounts(
    fresh.students,
    fresh.teachers,
    fresh.managedUsers,
    ownerId,
  ).users;
  fresh.managedUsers = syncDutySchedulesToManagedUsers(
    fresh.dutySchedules,
    fresh.teachers,
    fresh.managedUsers,
  ).users;
  fresh.managedUsers = syncCoordinatorAssignmentsToManagedUsers(
    fresh.teacherAssignments,
    fresh.teachers,
    fresh.managedUsers,
  ).users;
  saveDemoSnapshot(fresh);
  return fresh;
}

export function clearAllSchoolData(
  ownerId = 'demo_admin',
  preserveSettings?: Partial<SchoolSnapshot['settings']>,
  preserveAdminUsers?: ManagedUser[],
): SchoolSnapshot {
  try {
    window.localStorage.setItem(DEMO_CLEAN_MODE_KEY, '1');
  } catch {
    // Ignore
  }
  const clean = createCleanSchoolSnapshot(ownerId, preserveSettings, preserveAdminUsers);
  saveDemoSnapshot(clean);
  return clean;
}
