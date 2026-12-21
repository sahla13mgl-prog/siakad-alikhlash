import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentTemplateRows, parseStudentImportRows } from './studentImport.ts';
import type { ClassRoom, Student } from '../types.ts';

const CLASSES: ClassRoom[] = [
  {
    id: 'cls_1a',
    name: 'Kelas 1 Abu Bakar',
    level: '1',
    homeroomTeacher: 'Ustadzah Nurhayati',
    academicYear: '2026/2027',
    capacity: 28,
    room: 'R-101',
    ownerId: 'demo',
  },
];

test('buildStudentTemplateRows produces expected headers including NISN and NIS', () => {
  const rows = buildStudentTemplateRows('Kelas 1 Abu Bakar');
  assert.ok(rows.length >= 1);
  assert.equal(rows[0].Kelas, 'Kelas 1 Abu Bakar');
  assert.ok('NISN' in rows[0]);
  assert.ok('NIS' in rows[0]);
  assert.ok('Nama Lengkap' in rows[0]);
});

test('parseStudentImportRows accepts valid rows, falls back NIS when NISN empty, skips duplicates and invalid rows', () => {
  const existing: Student[] = [
    {
      id: 'stu_exist',
      nis: '20260001',
      nisn: '0150000001',
      name: 'Existing Student',
      gender: 'L',
      birthPlaceDate: '',
      address: '',
      classId: 'cls_1a',
      className: 'Kelas 1 Abu Bakar',
      entryYear: '2026',
      status: 'Aktif',
      fatherName: '',
      motherName: '',
      parentPhone: '',
      parentEmail: '',
      ownerId: 'demo',
    },
  ];

  const result = parseStudentImportRows(
    [
      {
        NIS: '20261010',
        NISN: '0164829110',
        'Nama Lengkap': 'Abdullah Faqih',
        'Jenis Kelamin': 'L',
        Kelas: 'Kelas 1 Abu Bakar',
        'No HP Ortu': '0812-3344-5566',
      },
      {
        NIS: '20261011',
        NISN: '',
        'Nama Lengkap': 'Salma Nadia',
        'Jenis Kelamin': 'P',
        Kelas: 'Kelas 1',
      },
      {
        NIS: '20260001',
        NISN: '0150000001',
        'Nama Lengkap': 'Duplikat',
      },
      {
        NIS: '',
        NISN: '',
        'Nama Lengkap': 'Tanpa ID',
      },
    ],
    CLASSES,
    'demo',
    existing,
  );

  assert.equal(result.students.length, 2);
  assert.equal(result.students[0].classId, 'cls_1a');
  assert.equal(result.students[1].nisn, '');
  assert.equal(result.students[1].nis, '20261011');
  assert.equal(result.students[1].gender, 'P');
  assert.equal(result.students[1].classId, 'cls_1a');
  assert.equal(result.skipped, 2);
  assert.equal(result.errors.length, 2);
});
