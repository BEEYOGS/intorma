import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { getRouteMeta } from '../src/lib/route-meta';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-v4-w8-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_SECRET = 'test-v4-wave8-secret-key-32-chars!!';
delete process.env.ADMIN_PASSWORD;

const { createApiApp } = await import('./app');
const server: Server = createServer(createApiApp());
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
}

test('Gelombang 8: toleransi telat absensi dari Registry, validasi SK UMK, export config, dan meta /varian', async () => {
  assert.equal(getRouteMeta('/varian').title, 'Halaman Tidak Ditemukan — in.torma');
  assert.equal(getRouteMeta('/admin/pengaturan/control-center').title, 'Pusat Kebijakan & UMK — Admin in.torma');

  const boot = await api('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OwnerWave8Password!' }),
  });
  assert.equal(boot.status, 201);
  const ownerToken = String(boot.body.token);

  // Publish hr.late_tolerance_minutes = 20
  const tolDraft = await api('/api/admin/config/draft', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ key: 'hr.late_tolerance_minutes', value: 20, reason: 'Toleransi hadir 20 menit' }),
  });
  assert.equal(tolDraft.status, 201);
  assert.equal(
    (await api(`/api/admin/config/${encodeURIComponent(tolDraft.body.draft.id)}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${ownerToken}` },
    })).status,
    200,
  );

  // Buat karyawan & uji clock_in 08:18 WIB (tidak telat) vs 08:25 WIB (telat)
  const empRes = await api('/api/admin/ops/hr/employees', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      employee_code: 'EMP-W8',
      full_name: 'Budi Uji',
      employment_type: 'PKWTT',
      regency_code: '6172',
      job_grade: 'G1',
      employment_start_date: '2026-01-01',
      basic_salary: 3_600_000,
    }),
  });
  assert.equal(empRes.status, 201);
  const empId = String(empRes.body.employee.id);

  const onTime = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', eventAt: '2026-12-28T01:18:00.000Z' }),
  });
  assert.equal(onTime.status, 201);
  assert.equal(onTime.body.attendanceCheck.lateToleranceMinutes, 20);
  assert.equal(onTime.body.attendanceCheck.lateMinutes, 18);
  assert.equal(onTime.body.attendanceCheck.isLate, false);

  const late = await api('/api/admin/ops/hr/attendance', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({ employeeId: empId, eventType: 'clock_in', eventAt: '2026-12-28T01:25:00.000Z' }),
  });
  assert.equal(late.status, 201);
  assert.equal(late.body.attendanceCheck.lateMinutes, 25);
  assert.equal(late.body.attendanceCheck.isLate, true);

  // UMK verified wajib nomor SK & URL dokumen sumber
  const badUmk = await api('/api/admin/config/wage-rules', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      province_code: '61',
      province_name: 'Kalimantan Barat',
      regency_code: '6172',
      regency_name: 'Kota Singkawang',
      minimum_type: 'UMK',
      amount: 3_563_682,
      valid_from: '2027-01-01',
      verification_status: 'verified',
      decree_number: '',
      source_document_url: '',
    }),
  });
  assert.equal(badUmk.status, 400);

  const okUmk = await api('/api/admin/config/wage-rules', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ownerToken}` },
    body: JSON.stringify({
      province_code: '61',
      province_name: 'Kalimantan Barat',
      regency_code: '6172',
      regency_name: 'Kota Singkawang',
      minimum_type: 'UMK',
      amount: 3_563_682,
      valid_from: '2027-01-01',
      verification_status: 'verified',
      decree_number: 'SK-UJI-2027/01',
      source_document_url: 'https://example.go.id/sk-umk-2027.pdf',
    }),
  });
  assert.equal(okUmk.status, 201);

  // Export non-secret endpoint memerlukan auth dan sukses 200
  assert.equal((await api('/api/admin/config/export')).status, 401);
  const exp = await api('/api/admin/config/export', { headers: { authorization: `Bearer ${ownerToken}` } });
  assert.equal(exp.status, 200);
});
