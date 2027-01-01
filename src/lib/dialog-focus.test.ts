import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveDialogTabTarget } from './dialog-focus';

const panelSource = fs
  .readFileSync(path.join(process.cwd(), 'src/components/payment/MidtransCheckoutPanel.tsx'), 'utf8')
  .replace(/\r\n/g, '\n');

test('resolveDialogTabTarget: Tab biasa di tengah daftar dibiarkan alami', () => {
  assert.equal(resolveDialogTabTarget(4, 1, false), null);
  assert.equal(resolveDialogTabTarget(4, 2, false), null);
});

test('resolveDialogTabTarget: Tab di elemen terakhir membungkus ke elemen pertama', () => {
  assert.equal(resolveDialogTabTarget(4, 3, false), 0);
});

test('resolveDialogTabTarget: Shift+Tab di elemen pertama membungkus ke elemen terakhir', () => {
  assert.equal(resolveDialogTabTarget(4, 0, true), 3);
  assert.equal(resolveDialogTabTarget(4, 1, true), null);
  assert.equal(resolveDialogTabTarget(4, 3, true), null);
});

test('resolveDialogTabTarget: fokus di luar dialog diarahkan kembali ke dalam', () => {
  assert.equal(resolveDialogTabTarget(3, -1, false), 0);
  assert.equal(resolveDialogTabTarget(3, -1, true), 2);
  assert.equal(resolveDialogTabTarget(3, 99, false), 0);
  assert.equal(resolveDialogTabTarget(3, 99, true), 2);
});

test('resolveDialogTabTarget: satu elemen fokus tetap terkurung', () => {
  assert.equal(resolveDialogTabTarget(1, 0, false), 0);
  assert.equal(resolveDialogTabTarget(1, 0, true), 0);
});

test('resolveDialogTabTarget: dialog tanpa elemen fokus tidak melempar', () => {
  assert.equal(resolveDialogTabTarget(0, -1, false), null);
  assert.equal(resolveDialogTabTarget(-1, 0, true), null);
});

test('MidtransCheckoutPanel mengunci fokus & gulir pada kedua modal dan memulihkannya', () => {
  assert.match(
    panelSource,
    /import \{ DIALOG_FOCUSABLE_SELECTOR, resolveDialogTabTarget \} from '\.\.\/\.\.\/lib\/dialog-focus'/,
  );
  assert.match(panelSource, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(panelSource, /document\.body\.style\.overflow = previousOverflow/);
  assert.match(panelSource, /previousFocus\.focus\(\{ preventScroll: true \}\)/);
  assert.match(panelSource, /resolveDialogTabTarget\(items\.length, activeIndex, e\.shiftKey\)/);
  assert.match(panelSource, /if \(e\.key === 'Escape'\)/);
  assert.match(panelSource, /ref=\{qrisDialogRef\}/);
  assert.match(panelSource, /ref=\{snapDialogRef\}/);
  assert.equal(
    (panelSource.match(/<button\s+type="button"\s+data-dialog-initial-focus/g) ?? []).length,
    2,
    'kedua modal (QRIS & Snap) harus punya tombol fokus awal',
  );
});
