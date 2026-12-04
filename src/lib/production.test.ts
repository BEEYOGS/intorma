import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PRODUCTION_LABEL_MAX,
  PRODUCTION_TASK_MAX,
  appendProductionTask,
  defaultProductionTasks,
  mergeProductionTemplate,
  moveProductionTask,
  productionLabelError,
  productionProgress,
  removeProductionTask,
  sanitizeProductionTasks,
  toggleProductionTask,
} from './production';

const NOW = Date.UTC(2026, 11, 6, 3, 20, 0);

test('template checklist mengikuti layanan dan kategori', () => {
  const logo = defaultProductionTasks('logo', 'design', NOW);
  const banner = defaultProductionTasks('spanduk-flexi', 'print', NOW);
  const unknown = defaultProductionTasks('tidak-ada', 'design', NOW);
  assert.equal(logo[0]?.label, 'Brief & riset brand');
  assert.ok(banner.some((task) => task.label.includes('Cetak flexi')));
  assert.equal(unknown.length, 5);
  assert.ok(logo.every((task) => !task.done && task.done_at === null));
});

test('progres checklist dihitung dan aman untuk daftar kosong', () => {
  const tasks = defaultProductionTasks('kartu-nama', 'print', NOW);
  const done = tasks.map((task, index) => ({ ...task, done: index < 3 }));
  const progress = productionProgress(done);
  assert.equal(progress.total, tasks.length);
  assert.equal(progress.done, 3);
  assert.equal(progress.remaining, tasks.length - 3);
  assert.equal(progress.percent, Math.round((3 / tasks.length) * 100));
  assert.equal(progress.complete, false);
  assert.deepEqual(productionProgress([]), {
    total: 0,
    done: 0,
    remaining: 0,
    percent: 0,
    complete: false,
  });
});

test('tambah, centang, pindah, dan hapus tahap tetap konsisten', () => {
  const base = defaultProductionTasks('logo', 'design', NOW);
  const added = appendProductionTask(base, '  Kirim   file sumber  ', NOW + 1000);
  assert.equal(added.length, base.length + 1);
  assert.equal(added.at(-1)?.label, 'Kirim file sumber');

  const toggled = toggleProductionTask(added, added[0]!.id, NOW + 2000);
  assert.equal(toggled[0]?.done, true);
  assert.equal(toggled[0]?.done_at, new Date(NOW + 2000).toISOString());
  const untoggled = toggleProductionTask(toggled, added[0]!.id, NOW + 3000);
  assert.equal(untoggled[0]?.done, false);
  assert.equal(untoggled[0]?.done_at, null);

  const moved = moveProductionTask(untoggled, untoggled[1]!.id, 'up');
  assert.equal(moved[0]?.id, untoggled[1]?.id);
  assert.equal(moveProductionTask(moved, moved[0]!.id, 'up')[0]?.id, moved[0]?.id);

  const removed = removeProductionTask(moved, moved[0]!.id);
  assert.equal(removed.length, moved.length - 1);
});

test('label kosong, terlalu panjang, dan duplikat ditolak', () => {
  const tasks = defaultProductionTasks('logo', 'design', NOW);
  assert.match(productionLabelError(tasks, '   ') ?? '', /Tulis nama tahap/);
  assert.match(
    productionLabelError(tasks, 'x'.repeat(PRODUCTION_LABEL_MAX + 1)) ?? '',
    /maksimal/,
  );
  assert.match(
    productionLabelError(tasks, tasks[0]!.label.toUpperCase()) ?? '',
    /sudah ada/,
  );
  assert.equal(productionLabelError(tasks, 'Tahap baru'), null);
});

test('validator API menolak bentuk asing dan mempertahankan waktu lama', () => {
  const previous = defaultProductionTasks('logo', 'design', NOW).map((task, index) => ({
    ...task,
    done: index === 0,
    done_at: index === 0 ? new Date(NOW + 500).toISOString() : null,
  }));
  const valid = sanitizeProductionTasks(
    [
      {
        ...previous[0],
        done: true,
        done_at: undefined,
        label: '  Brief    final  ',
      },
    ],
    previous,
    NOW + 5000,
  );
  assert.equal(valid?.length, 1);
  assert.equal(valid?.[0]?.label, 'Brief final');
  assert.equal(valid?.[0]?.done_at, new Date(NOW + 500).toISOString());
  assert.equal(valid?.[0]?.created_at, previous[0]?.created_at);

  assert.equal(sanitizeProductionTasks('bukan-array', previous), null);
  assert.equal(sanitizeProductionTasks([{ label: '' }], previous), null);
  assert.equal(
    sanitizeProductionTasks(
      Array.from({ length: PRODUCTION_TASK_MAX + 1 }, () => ({ label: 'Tahap' })),
      previous,
    ),
    null,
  );
});

test('gabung template tidak menggandakan tahap dan menghormati batas', () => {
  const tasks = defaultProductionTasks('spanduk-flexi', 'print', NOW);
  const merged = mergeProductionTemplate(tasks, 'spanduk-flexi', 'print', NOW + 1000);
  assert.equal(merged.length, tasks.length);

  const logo = defaultProductionTasks('logo', 'design', NOW).slice(0, 2);
  const expanded = mergeProductionTemplate(logo, 'spanduk-flexi', 'print', NOW + 1000);
  assert.ok(expanded.length > logo.length);
  assert.equal(new Set(expanded.map((task) => task.label.toLowerCase())).size, expanded.length);
});
