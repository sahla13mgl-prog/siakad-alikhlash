import type { ClassRoom, Student } from '../types';

export interface StudentImportResult {
  students: Student[];
  errors: string[];
  skipped: number;
}

const normalizeHeader = (key: string): string =>
  key.toLowerCase().replace(/[^a-z0-9]/g, '');

const pickField = (row: Record<string, unknown>, aliases: string[]): string => {
  const normalizedEntries = Object.entries(row).map(([k, v]) => [
    normalizeHeader(k),
    String(v ?? '').trim(),
  ] as const);
  for (const alias of aliases) {
    const target = normalizeHeader(alias);
    const found = normalizedEntries.find(([k]) => k === target);
    if (found && found[1]) return found[1];
  }
  return '';
};

const VALID_STATUSES: Student['status'][] = ['Aktif', 'Nonaktif', 'Lulus', 'Pindah'];

export function buildStudentTemplateRows(defaultClassName = 'Kelas 1 Abu Bakar'): Record<string, string>[] {
  return [
    {
      NIS: '20261010',
      NISN: '0164829110',
      'Nama Lengkap': 'Abdullah Faqih',
      'Jenis Kelamin': 'L',
      Kelas: defaultClassName,
      'Tempat Tanggal Lahir': 'Jakarta, 12 April 2018',
      'Tahun Masuk': '2026',
      Status: 'Aktif',
      'Nama Ayah': 'Bpk. Hasanudin',
      'Nama Ibu': 'Ibu Fatimah',
      'No HP Ortu': '0812-3344-5566',
      'Email Ortu': 'hasanudin@contoh.id',
      Alamat: 'Jl. Harmoni No. 10, Jakarta',
      'Sekolah Asal': 'TK Islam Al-Furqan',
    },
    {
      NIS: '20261011',
      NISN: '',
      'Nama Lengkap': 'Salma Nadia',
      'Jenis Kelamin': 'P',
      Kelas: defaultClassName,
      'Tempat Tanggal Lahir': 'Depok, 05 Juni 2018',
      'Tahun Masuk': '2026',
      Status: 'Aktif',
      'Nama Ayah': 'Bpk. Rahman',
      'Nama Ibu': 'Ibu Zahra',
      'No HP Ortu': '0813-4455-6677',
      'Email Ortu': 'rahman@contoh.id',
      Alamat: 'Jl. Melati No. 4, Depok',
      'Sekolah Asal': 'PAUD Permata',
    },
  ];
}

export function parseStudentImportRows(
  rawRows: Record<string, unknown>[],
  classes: ClassRoom[],
  ownerId: string,
  existingStudents: Student[] = [],
): StudentImportResult {
  const students: Student[] = [];
  const errors: string[] = [];
  let skipped = 0;

  const existingKeys = new Set(
    existingStudents.flatMap((s) =>
      [s.nisn?.trim(), s.nis?.trim()].filter((v): v is string => Boolean(v)),
    ),
  );
  const seenKeys = new Set<string>();
  const nowSuffix = Date.now().toString(36);

  rawRows.forEach((row, idx) => {
    const rowNum = idx + 2; // Excel row number (header = row 1)
    const name = pickField(row, ['Nama Lengkap', 'Nama', 'Name', 'Student Name']);
    const nis = pickField(row, ['NIS', 'No Induk', 'Nomor Induk']);
    const nisn = pickField(row, ['NISN']);
    const classNameRaw = pickField(row, ['Kelas', 'Class', 'Rombel']);
    const genderRaw = pickField(row, ['Jenis Kelamin', 'JK', 'Gender', 'L/P']).toUpperCase();
    const birthPlaceDate = pickField(row, ['Tempat Tanggal Lahir', 'TTL', 'Birth']);
    const entryYear = pickField(row, ['Tahun Masuk', 'Entry Year']) || String(new Date().getFullYear());
    const statusRaw = pickField(row, ['Status']);
    const fatherName = pickField(row, ['Nama Ayah', 'Ayah', 'Father']);
    const motherName = pickField(row, ['Nama Ibu', 'Ibu', 'Mother']);
    const parentPhone = pickField(row, ['No HP Ortu', 'HP Ortu', 'No HP', 'Telepon', 'Phone']);
    const parentEmail = pickField(row, ['Email Ortu', 'Email']);
    const address = pickField(row, ['Alamat', 'Address']);
    const previousSchool = pickField(row, ['Sekolah Asal', 'Previous School']);

    if (!name && !nis && !nisn) {
      skipped += 1;
      return;
    }

    if (!name) {
      errors.push(`Baris ${rowNum}: Nama Lengkap wajib diisi.`);
      skipped += 1;
      return;
    }
    if (!nis && !nisn) {
      errors.push(`Baris ${rowNum} (${name}): Isi minimal NISN atau NIS untuk akun siswa.`);
      skipped += 1;
      return;
    }

    const dedupeKey = nisn || nis;
    if (existingKeys.has(dedupeKey) || seenKeys.has(dedupeKey)) {
      errors.push(`Baris ${rowNum} (${name}): NISN/NIS "${dedupeKey}" sudah terdaftar, baris dilewati.`);
      skipped += 1;
      return;
    }
    seenKeys.add(dedupeKey);

    const matchedClass = classNameRaw
      ? classes.find(
          (c) =>
            c.name.toLowerCase() === classNameRaw.toLowerCase() ||
            c.name.toLowerCase().includes(classNameRaw.toLowerCase()),
        )
      : undefined;

    const finalClassId = matchedClass?.id ?? '';
    const finalClassName = matchedClass?.name ?? classNameRaw;

    const gender: 'L' | 'P' = genderRaw.startsWith('P') || genderRaw === 'F' ? 'P' : 'L';
    const matchedStatus = VALID_STATUSES.find(
      (s) => s.toLowerCase() === statusRaw.toLowerCase(),
    );

    students.push({
      id: `stu_imp_${nowSuffix}_${idx}`,
      nis: nis || nisn,
      nisn,
      name,
      gender,
      birthPlaceDate,
      address,
      classId: finalClassId,
      className: finalClassName,
      entryYear,
      entryDate: new Date().toISOString().slice(0, 10),
      previousSchool,
      status: matchedStatus ?? 'Aktif',
      fatherName,
      motherName,
      parentPhone,
      parentEmail,
      ownerId,
      updatedAt: new Date().toISOString(),
    });
  });

  return { students, errors, skipped };
}
