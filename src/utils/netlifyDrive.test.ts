import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildBackupRecord, validateBackupPayload } from './advancedSchool';

test('netlify.toml and public/_redirects exist with SPA fallback and cache safety rules', () => {
  const tomlPath = path.resolve(process.cwd(), 'netlify.toml');
  const redirectsPath = path.resolve(process.cwd(), 'public/_redirects');
  assert.equal(fs.existsSync(tomlPath), true);
  assert.equal(fs.existsSync(redirectsPath), true);

  const toml = fs.readFileSync(tomlPath, 'utf8');
  assert.match(toml, /command\s*=\s*"npm run build"/);
  assert.match(toml, /publish\s*=\s*"dist"/);
  assert.match(toml, /to\s*=\s*"\/index\.html"/);
  assert.match(toml, /status\s*=\s*200/);
  assert.match(toml, /camera=\(self\)/);
  assert.match(toml, /for\s*=\s*"\/sw\.js"/);

  const redirects = fs.readFileSync(redirectsPath, 'utf8');
  assert.match(redirects, /\/\*\s+\/index\.html\s+200/);
});

test('Google Drive backup JSON wrapper round-trips cleanly with checksum validation', () => {
  const record = buildBackupRecord({
    snapshot: {
      students: [{ id: 'stu_1', name: 'Fatih' }],
      teachers: [{ id: 'tch_1', name: 'Ustadz Salman' }],
      documents: [{ id: 'doc_1', driveFileId: 'drv_123' }],
      backups: [],
    },
    label: 'Backup Drive Netlify',
    type: 'Manual',
    createdBy: 'Admin',
    ownerId: 'demo_admin',
    nowIso: '2026-12-21T02:50:00.000Z',
  });

  const driveJson = JSON.stringify(
    {
      id: record.id,
      label: record.label,
      checksum: record.checksum,
      createdAt: record.createdAt,
      payloadJson: record.payloadJson,
    },
    null,
    2,
  );

  const parsedWrapper = JSON.parse(driveJson) as { payloadJson?: string; checksum?: string };
  assert.ok(parsedWrapper.payloadJson);
  const check = validateBackupPayload(parsedWrapper.payloadJson, parsedWrapper.checksum);
  assert.equal(check.ok, true);
  assert.equal(check.totalRecords, 3);
  assert.equal(check.checksum, record.checksum);

  const tampered = validateBackupPayload(`${parsedWrapper.payloadJson} `, parsedWrapper.checksum);
  assert.equal(tampered.ok, false);
});
