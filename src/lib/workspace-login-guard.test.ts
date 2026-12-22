import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loginPage = fs.readFileSync(
  path.join(root, 'src', 'pages', 'admin', 'AdminLoginPage.tsx'),
  'utf8',
);
const selectorPage = fs.readFileSync(
  path.join(root, 'src', 'pages', 'WorkspaceSelectorPage.tsx'),
  'utf8',
);

test('login admin menolak divisi yang tidak dimiliki dan tidak redirect diam-diam ke role lain', () => {
  assert.match(loginPage, /resolveLoginWorkspace\(selectedRole, roles\)/);
  assert.match(loginPage, /decision\.status === 'denied'/);
  assert.match(loginPage, /tidak memiliki akses ke workspace/);
  assert.match(loginPage, /decision\.allowed\.map/);
  assert.doesNotMatch(loginPage, /roles\.includes\(selectedRole\)/);

  const decisionIdx = loginPage.indexOf('resolveLoginWorkspace(selectedRole, roles)');
  const deniedIdx = loginPage.indexOf("decision.status === 'denied'");
  const tokenIdx = loginPage.indexOf('setAdminToken(res.token)');
  assert.ok(decisionIdx >= 0, 'resolver tujuan login harus dipanggil');
  assert.ok(deniedIdx > decisionIdx, 'cabang penolakan harus ada setelah resolusi');
  assert.ok(tokenIdx > deniedIdx, 'token admin baru boleh disimpan setelah divisi lolos');
});

test('selector workspace menyegarkan role dari server sebelum menampilkan pilihan', () => {
  assert.match(selectorPage, /\.adminMe\(\)/);
  assert.match(selectorPage, /setServerWorkspaceRoles\(roles\)/);
  assert.match(selectorPage, /setAllowedRoles\(getAllowedWorkspaceRoles\(roles\)\)/);
  assert.match(selectorPage, /getAvailableWorkspaces\(allowedRoles\)/);
});
