/**
 * Verifikasi Batch 7 & 8:
 * - Blood WASM `bloodEstimateProductionDays`
 * - Google Maps Routes API + Haversine lokal
 * - Accurate Online invoice mapper + single source of truth
 */
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';

const dataDir = await mkdtemp(join(tmpdir(), 'intorma-erp-ext-test-'));
process.env.INTORMA_DATA_DIR = dataDir;
process.env.DATABASE_URL = '';
process.env.LOG_LEVEL = 'error';
(process.env as Record<string, string | undefined>).NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'erp-ext-test-password';
process.env.ADMIN_SECRET = 'erp-ext-test-secret-0123456789abcdef';
delete process.env.GOOGLE_MAPS_API_KEY;
delete process.env.ACCURATE_API_TOKEN;
delete process.env.ACCURATE_HOST;

const {
  bloodChurnScore,
  bloodEstimateProductionDays,
  bloodImposeSheets,
  bloodRfmTotal,
  bloodRunwayTenths,
  bloodSpandukAreaTotal,
  bloodThrAllowance,
} = await import('../lib/blood-wasm');
const { haversineDistanceKm } = await import('../gateways/maps-routes');
const { buildAccurateInvoicePayload } = await import('../gateways/accurate');
const { createApiApp } = await import('../app');

const app = createApiApp();
const server: Server = createServer(app);
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(dataDir, { recursive: true, force: true });
});

test('blood-wasm SLA days estimator dan Haversine jarak bekerja akurat', async () => {
  const normal = await bloodEstimateProductionDays(12, 6, false);
  assert.equal(normal.engine, 'blood-wasm');
  assert.equal(normal.days, 3);

  const express = await bloodEstimateProductionDays(20, 6, true);
  assert.equal(express.engine, 'blood-wasm');
  assert.equal(express.days, 2);

  // Singkawang (~0.906, 108.987) ke Pontianak (~-0.026, 109.342) ~ 111 km garis lurus
  const km = haversineDistanceKm(
    { lat: 0.906, lng: 108.987 },
    { lat: -0.026, lng: 109.342 },
  );
  assert.ok(km > 100 && km < 125, `jarak tak terduga: ${km}`);
});

test('mapper faktur Accurate Online menjaga format DD/MM/YYYY dan sourceOfTruth=intorma', () => {
  const built = buildAccurateInvoicePayload({
    orderCode: 'INT-011226001',
    customerName: 'Raka Pratama',
    customerPhone: '081234567890',
    transDateIso: '2026-12-31T03:00:00.000Z',
    itemName: 'Spanduk Flexi 3x2m',
    quantity: 2,
    unitPrice: 120_000,
    discountAmount: 10_000,
  });
  assert.equal(built.ok, true);
  if (built.ok) {
    assert.equal(built.payload.transDate, '31/12/2026');
    assert.equal(built.payload.sourceOfTruth, 'intorma');
    assert.equal(built.payload.detailItem[0].itemCashDiscount, 10_000);
  }
});

test('endpoint /api/integrations/sla-estimate, maps/route, dan accurate/preview-invoice', async () => {
  const slaRes = await fetch(`${baseUrl}/api/integrations/sla-estimate?queue=6&capacity=6`);
  assert.equal(slaRes.status, 200);
  const slaJson = (await slaRes.json()) as { estimatedDays: number; engine: string };
  assert.equal(slaJson.estimatedDays, 2);
  assert.equal(slaJson.engine, 'blood-wasm');

  const anonMaps = await fetch(`${baseUrl}/api/integrations/maps/route`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ origin: { lat: 0.9, lng: 108.9 }, destination: { lat: 0, lng: 109.3 } }),
  });
  assert.equal(anonMaps.status, 401);

  const login = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'erp-ext-test-password' }),
  });
  const { token } = (await login.json()) as { token: string };
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

  const mapsRes = await fetch(`${baseUrl}/api/integrations/maps/route`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      origin: { lat: 0.906, lng: 108.987 },
      destination: { lat: -0.026, lng: 109.342 },
    }),
  });
  assert.equal(mapsRes.status, 503);
  const mapsJson = (await mapsRes.json()) as { estimateOnly: boolean; straightLineKm: number };
  assert.equal(mapsJson.estimateOnly, true);
  assert.ok(mapsJson.straightLineKm > 100);

  const accRes = await fetch(`${baseUrl}/api/integrations/accurate/preview-invoice`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      orderCode: 'INT-011226001',
      customerName: 'Raka',
      transDateIso: '2026-12-31T03:00:00.000Z',
      itemName: 'Banner',
      quantity: 1,
      unitPrice: 50000,
    }),
  });
  assert.equal(accRes.status, 200);
  const accJson = (await accRes.json()) as { ok: boolean; configured: boolean; payload: { sourceOfTruth: string } };
  assert.equal(accJson.ok, true);
  assert.equal(accJson.configured, false);
  assert.equal(accJson.payload.sourceOfTruth, 'intorma');

  // Blood WASM unified compute endpoint + parity untuk seluruh 6 simbol tambahan
  const [area, sheets, rfm, thr, churn, runway] = await Promise.all([
    bloodSpandukAreaTotal(300, 100, 25_000),
    bloodImposeSheets(325, 485, 90, 55, 100),
    bloodRfmTotal(10, 12, 12_000_000),
    bloodThrAllowance(6, 3_600_000),
    bloodChurnScore(95, 30, 5, 1),
    bloodRunwayTenths(30_000_000, 10_000_000, 4_000_000),
  ]);
  for (const r of [area, sheets, rfm, thr, churn, runway]) {
    assert.equal(r.engine, 'blood-wasm');
  }
  assert.equal(area.total, 75_000);
  assert.ok(sheets.sheets > 0);
  assert.equal(rfm.total, 15);
  assert.equal(thr.amount, 1_800_000);
  assert.equal(churn.score, 90);
  assert.equal(runway.tenths, 50);

  const computeRes = await fetch(`${baseUrl}/api/integrations/blood/compute`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ op: 'thr_allowance', args: { tenureMonths: 12, fixedWage: 4_000_000 } }),
  });
  assert.equal(computeRes.status, 200);
  const computeJson = (await computeRes.json()) as { ok: boolean; result: number; engine: string };
  assert.equal(computeJson.ok, true);
  assert.equal(computeJson.result, 4_000_000);
  assert.equal(computeJson.engine, 'blood-wasm');

  const badOp = await fetch(`${baseUrl}/api/integrations/blood/compute`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ op: 'unknown_op' }),
  });
  assert.equal(badOp.status, 400);

  // 5 operasi finansial & komersial Blood WASM aktif langsung di API
  const liveOps: Array<{ op: string; args: Record<string, unknown>; expected: number }> = [
    { op: 'tax_invoice', args: { amount: 1_000_000, ppnRatePercent: 11, ppnIncluded: false, applyPph23: true }, expected: 1_090_000 },
    { op: 'dp_split', args: { totalAmount: 105_000, dpPercent: 50 }, expected: 53_000 },
    { op: 'pretty_price', args: { value: 12_340, step: 500 }, expected: 12_500 },
    { op: 'express_quote', args: { basePrice: 100_000, tierCode: 2 }, expected: 150_000 },
    { op: 'bulk_discount', args: { unitPrice: 10_000, qty: 100 }, expected: 820_000 },
    { op: 'preflight_dpi', args: { pixelWidth: 3543, pixelHeight: 4724, targetWidthCm: 30, targetHeightCm: 40, usage: 'indoor_a3' }, expected: 300 },
    { op: 'loyalty_points', args: { totalSpendRupiah: 3_030_000 }, expected: 455 },
    { op: 'sticker_sheets', args: { itemWidthCm: 5, itemHeightCm: 5, qty: 100, gapCm: 0.3 }, expected: 3 },
    { op: 'margin_min_price', args: { hpp: 65_000 }, expected: 100_000 },
    { op: 'seasonal_cashback', args: { amount: 400_000, minOrder: 300_000, cashbackPercent: 10, maxCashback: 75_000 }, expected: 40_000 },
  ];
  for (const item of liveOps) {
    const r = await fetch(`${baseUrl}/api/integrations/blood/compute`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ op: item.op, args: item.args }),
    });
    assert.equal(r.status, 200, `${item.op} HTTP status`);
    const j = (await r.json()) as { ok: boolean; result: number; engine: string };
    assert.equal(j.ok, true);
    assert.equal(j.engine, 'blood-wasm', `${item.op} must use blood-wasm`);
    assert.equal(j.result, item.expected, `${item.op} result mismatch`);
  }
});
