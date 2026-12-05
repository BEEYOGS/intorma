import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCommands, nextCommandIndex, scoreCommand, type CommandEntry } from './command';

const entries: CommandEntry[] = [
  { id: 'fisika', label: 'Lab Fisika Cetak', group: 'Produksi', keywords: ['paper', 'roll', 'tinta'] },
  { id: 'orders', label: 'Pesanan', group: 'Produksi', keywords: ['order', 'kanban'] },
  { id: 'settings', label: 'Pengaturan', group: 'Sistem', keywords: ['setting', 'config'] },
  { id: 'theme', label: 'Ganti tema', group: 'Aksi', action: 'toggle-theme' },
];

test('pencarian label dan kata kunci mengembalikan perintah yang tepat', () => {
  assert.equal(filterCommands(entries, 'fisika')[0]?.id, 'fisika');
  assert.equal(filterCommands(entries, 'tinta')[0]?.id, 'fisika');
  assert.equal(filterCommands(entries, 'config')[0]?.id, 'settings');
});

test('urutan subsequence longgar tetap cocok', () => {
  assert.ok(scoreCommand(entries[0], 'lfis') > 0);
  assert.equal(scoreCommand(entries[0], 'zzz'), 0);
  assert.deepEqual(filterCommands(entries, 'zzz'), []);
});

test('query kosong memotong daftar sesuai batas', () => {
  assert.deepEqual(
    filterCommands(entries, '  ', 2).map((entry) => entry.id),
    ['fisika', 'orders'],
  );
});

test('indeks navigasi membungkus dua arah', () => {
  assert.equal(nextCommandIndex(0, 1, 4), 1);
  assert.equal(nextCommandIndex(3, 1, 4), 0);
  assert.equal(nextCommandIndex(0, -1, 4), 3);
  assert.equal(nextCommandIndex(5, 1, 0), 0);
});
