import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deadlineInputToIso,
  deadlineInputValue,
  shiftDeadlineInput,
} from './deadline-input';

test('nilai input tenggat bolak-balik dengan waktu lokal yang sama', () => {
  const iso = '2026-12-06T07:49:00.000Z';
  const input = deadlineInputValue(iso);
  assert.match(input, /^2026-12-\d{2}T\d{2}:\d{2}$/);
  assert.equal(deadlineInputToIso(input), iso);
});

test('input tenggat kosong atau tidak valid dianggap tanpa tenggat', () => {
  assert.equal(deadlineInputValue(null), '');
  assert.equal(deadlineInputValue('bukan-tanggal'), '');
  assert.equal(deadlineInputToIso(''), null);
  assert.equal(deadlineInputToIso('bukan-tanggal'), null);
});

test('geser tenggat menambah hari tanpa mengubah jam', () => {
  const input = '2026-12-06T14:49';
  const shifted = shiftDeadlineInput(input, 3);
  assert.equal(shifted.slice(0, 10), '2026-12-09');
  assert.equal(shifted.slice(11), '14:49');
});

test('geser tenggat tanpa nilai mulai dari waktu sekarang', () => {
  const now = Date.UTC(2026, 11, 4, 3, 0, 0);
  const iso = deadlineInputToIso(shiftDeadlineInput('', 2, now));
  assert.ok(iso);
  assert.equal(new Date(iso).getTime() - now, 2 * 86_400_000);
});
