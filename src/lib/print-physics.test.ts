import test from 'node:test';
import assert from 'node:assert/strict';
import { dryTime, inkUsage, paperStack, rollGeometry } from './print-physics';

test('tumpukan HVS 80 gsm: kaliber, tinggi, berat, dan tekanan', () => {
  const result = paperStack({ sheets: 500, gsm: 80, bulk: 1.25, widthMm: 210, heightMm: 297 });
  assert.ok(result);
  assert.equal(result.caliperMicron, 100);
  assert.equal(result.heightMm, 50);
  assert.equal(result.heightCm, 5);
  assert.equal(result.sheetAreaM2, 0.0624);
  assert.equal(result.weightKg, 2.495);
  assert.equal(result.pressureKPa, 0.39);
});

test('tumpukan menolak input nol atau negatif', () => {
  const base = { sheets: 100, gsm: 80, bulk: 1.2, widthMm: 210, heightMm: 297 };
  assert.equal(paperStack({ ...base, sheets: 0 }), null);
  assert.equal(paperStack({ ...base, gsm: 0 }), null);
  assert.equal(paperStack({ ...base, bulk: -1 }), null);
  assert.equal(paperStack({ ...base, widthMm: 0 }), null);
  assert.equal(paperStack({ ...base, sheets: 2_000_000 }), null);
});

test('geometri gulungan memakai selisih luas penampang', () => {
  const result = rollGeometry({
    outerDiameterMm: 200,
    coreDiameterMm: 76,
    thicknessMm: 0.1,
    widthMm: 1000,
    gsm: 80,
  });
  assert.ok(result);
  assert.equal(result.turns, 620);
  assert.equal(result.lengthM, 268.79);
  assert.equal(result.areaM2, 268.795);
  assert.equal(result.massKg, 21.504);
  assert.equal(result.volumeCm3, 26879.5);
});

test('gulungan menolak inti yang lebih besar dari diameter luar', () => {
  assert.equal(
    rollGeometry({ outerDiameterMm: 76, coreDiameterMm: 200, thicknessMm: 0.1, widthMm: 100 }),
    null,
  );
  assert.equal(
    rollGeometry({ outerDiameterMm: 200, coreDiameterMm: 76, thicknessMm: 0, widthMm: 100 }),
    null,
  );
});

test('pemakaian tinta: volume, berat, dan film basah', () => {
  const result = inkUsage({ areaM2: 2, coveragePercent: 25, mlPerM2Full: 9, inkKind: 'air' });
  assert.ok(result);
  assert.equal(result.coverageAreaM2, 0.5);
  assert.equal(result.volumeMl, 4.5);
  assert.equal(result.massG, 4.59);
  assert.equal(result.filmMicron, 9);
});

test('pemakaian tinta menolak cakupan di luar batas', () => {
  assert.equal(inkUsage({ areaM2: 1, coveragePercent: -1 }), null);
  assert.equal(inkUsage({ areaM2: 1, coveragePercent: 201 }), null);
  assert.equal(inkUsage({ areaM2: 0, coveragePercent: 50 }), null);
});

test('waktu kering mengikuti aturan Q10 dan kelembapan', () => {
  const base = dryTime({ tempC: 20, humidityPercent: 50, inkKind: 'air' });
  assert.ok(base);
  assert.equal(base.seconds, 25);
  assert.equal(base.tempFactor, 1);
  assert.equal(base.humidityFactor, 1);

  const warm = dryTime({ tempC: 30, humidityPercent: 50, inkKind: 'air' });
  assert.ok(warm);
  assert.equal(warm.seconds, 12.5);

  const humid = dryTime({ tempC: 20, humidityPercent: 100, inkKind: 'air' });
  assert.ok(humid);
  assert.equal(humid.humidityFactor, 1.45);
  assert.equal(humid.seconds, 36.3);
});

test('tinta UV tidak terpengaruh kelembapan dan menolak suhu ekstrem', () => {
  const uv = dryTime({ tempC: 20, humidityPercent: 95, inkKind: 'uv' });
  assert.ok(uv);
  assert.equal(uv.humidityFactor, 1);
  assert.equal(uv.seconds, 1.5);
  assert.equal(dryTime({ tempC: 90, humidityPercent: 50, inkKind: 'uv' }), null);
  assert.equal(dryTime({ tempC: 20, humidityPercent: 120, inkKind: 'air' }), null);
});

test('aliran udara mempercepat pengeringan', () => {
  const still = dryTime({ tempC: 20, humidityPercent: 50, inkKind: 'solvent', airFlowMps: 0 });
  const blown = dryTime({ tempC: 20, humidityPercent: 50, inkKind: 'solvent', airFlowMps: 2 });
  assert.ok(still && blown);
  assert.ok(blown.seconds < still.seconds);
  assert.equal(blown.airflowFactor, 0.526);
});