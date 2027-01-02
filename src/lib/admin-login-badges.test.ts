import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const page = fs.readFileSync(
  path.join(root, 'src', 'pages', 'admin', 'AdminLoginPage.tsx'),
  'utf8',
);

test('halaman login admin menampilkan badge per divisi', () => {
  for (const role of ['OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM']) {
    assert.match(page, new RegExp(role), `role ${role} harus muncul`);
  }
  assert.match(page, /ROLE_LABELS\[role\]/);
  assert.match(page, /aria-label="Pilih divisi untuk masuk"/);
});

test('divisi dapat dipilih dan password baru muncul setelahnya', () => {
  assert.match(page, /const \[selectedRole, setSelectedRole\] = useState<RoleKey \| null>\(null\)/);
  assert.match(page, /onClick=\{\(\) => \{/);
  assert.match(page, /setSelectedRole\(role\)/);
  assert.match(page, /aria-pressed=\{active\}/);
  assert.match(page, /!needsSetup && !selectedRole/);
});

test('setiap badge memakai ikon peran yang sama dengan sidebar', () => {
  assert.match(page, /Crown/);
  assert.match(page, /ShieldCheck/);
  assert.match(page, /PenTool/);
  assert.match(page, /Printer/);
  assert.match(page, /Boxes/);
  assert.match(page, /Truck/);
});

test('halaman login bebas dekorasi crop marks dan daftar divisi ganda', () => {
  assert.doesNotMatch(page, /CropMarks|OPS-CONSOLE|CMYK · WIB|STASIUN DIVISI/);
  assert.match(page, /getWorkspaceHome\(selectedRole\)/);
});

test('selector workspace memakai grid 3 kolom dan ikon divisi selaras dengan login', () => {
  const workspacePage = fs.readFileSync(
    path.join(root, 'src', 'pages', 'WorkspaceSelectorPage.tsx'),
    'utf8',
  );
  assert.match(workspacePage, /lg:grid-cols-3/);
  for (const icon of ['Crown', 'ShieldCheck', 'PenTool', 'Printer', 'Boxes', 'Truck']) {
    assert.match(workspacePage, new RegExp(icon), `WorkspaceSelectorPage harus memakai ikon ${icon}`);
  }
});

test('kedua halaman login menormalisasi /api/health data.db (hindari [object Object])', () => {
  for (const rel of ['src/pages/admin/AdminLoginPage.tsx', 'app/admin/login/page.tsx']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(src, /db:\s*data\.db\b/, `${rel} tidak boleh langsung memakai db: data.db tanpa normalisasi`);
    assert.match(src, /typeof data\.db === 'string'/);
  }
});

test('kelas tombol utama .oc-btn-contrast didefinisikan di src/index.css dan app/globals.css', () => {
  for (const rel of ['src/index.css', 'app/globals.css']) {
    const css = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(css, /\.oc-btn-contrast\s*\{/, `${rel} wajib mendefinisikan .oc-btn-contrast`);
  }
});
