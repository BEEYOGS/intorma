import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8');

function extractZIndex(source: string, pattern: RegExp, label: string): number {
  const match = source.match(pattern);
  assert.ok(match, `z-index tidak ditemukan untuk ${label}`);
  return Number(match[1]);
}

test('navigasi bawah mobile tidak menutupi modal, drawer, dan toast', () => {
  const mobileNav = read('src', 'components', 'layout', 'MobileBottomNav.tsx');
  const adminShell = read('src', 'components', 'layout', 'AdminShell.tsx');
  const studioModal = read('src', 'components', 'ui', 'StudioModal.tsx');
  const confirmDialog = read('src', 'components', 'ui', 'ConfirmationDialog.tsx');
  const toast = read('src', 'components', 'ui', 'Toast.tsx');
  const header = read('src', 'components', 'layout', 'Header.tsx');

  const navZ = extractZIndex(mobileNav, /data-testid="mobile-bottom-nav"[\s\S]*?\bz-(\d+)\b/, 'MobileBottomNav');
  const adminNavZ = extractZIndex(adminShell, /data-testid="admin-mobile-bottom-nav"[\s\S]*?\bz-(\d+)\b/, 'AdminMobileBottomNav');
  const modalZ = extractZIndex(studioModal, /fixed inset-0 z-\[(\d+)\]/, 'StudioModal');
  const confirmZ = extractZIndex(confirmDialog, /fixed inset-0 z-\[(\d+)\]/, 'ConfirmationDialog');
  const toastZ = extractZIndex(toast, /aria-live="polite"[\s\S]*?z-\[(\d+)\]/, 'Toast');
  const drawerZ = extractZIndex(header, /id="navigasi-mobile"[\s\S]*?z-\[(\d+)\]/, 'Header mobile drawer');

  assert.doesNotMatch(mobileNav, /z-\[9999\]/);
  assert.doesNotMatch(adminShell, /z-\[9999\]/);
  assert.ok(drawerZ > navZ, `drawer (${drawerZ}) harus di atas bottom nav (${navZ})`);
  assert.ok(modalZ > navZ && modalZ > adminNavZ, `StudioModal (${modalZ}) harus di atas bottom nav`);
  assert.ok(confirmZ > navZ && confirmZ > adminNavZ, `ConfirmationDialog (${confirmZ}) harus di atas bottom nav`);
  assert.ok(toastZ > confirmZ && toastZ > modalZ, `Toast (${toastZ}) harus di atas modal/dialog`);
});

test('StudioModal dan ConfirmationDialog memakai portal ke document.body', () => {
  const studioModal = read('src', 'components', 'ui', 'StudioModal.tsx');
  const confirmDialog = read('src', 'components', 'ui', 'ConfirmationDialog.tsx');

  assert.match(studioModal, /createPortal\(/);
  assert.match(confirmDialog, /createPortal\(/);
  assert.match(studioModal, /overscroll-contain/);
  assert.match(confirmDialog, /safe-area-inset-bottom/);
});

test('input dasar mencegah auto-zoom iOS Safari pada layar kecil', () => {
  const input = read('src', 'components', 'ui', 'Input.tsx');
  assert.match(input, /text-base sm:text-sm/);
});

test('tombol tutup Toast memiliki perluasan target sentuh >= 44px', () => {
  const toast = read('src', 'components', 'ui', 'Toast.tsx');
  assert.match(toast, /aria-label="Tutup notifikasi"/);
  assert.match(toast, /before:-inset-1\.5/);
});
