/**
 * Penjaga aplikasi native Tauri (Rust) untuk in.torma.
 *
 * Cangkang desktop memuat situs produksi di WebView dan membuka tautan luar di
 * browser sistem. Berkas ini mengunci keputusan arsitektur yang mudah rusak
 * saat upgrade: origin produksi, jendela tanpa IPC remote berbahaya, kebijakan
 * navigasi Rust, ikon nyata, dan skrip build native.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const json = (rel: string) => JSON.parse(read(rel));

const pkg = json('package.json');
const conf = json('src-tauri/tauri.conf.json');
const capabilities = json('src-tauri/capabilities/default.json');
const cargoToml = read('src-tauri/Cargo.toml');
const libRs = read('src-tauri/src/lib.rs').replace(/\r\n/g, '\n');
const policyRs = read('src-tauri/src/policy.rs').replace(/\r\n/g, '\n');
const mainRs = read('src-tauri/src/main.rs').replace(/\r\n/g, '\n');

test('skrip native dan CLI Tauri tersedia tanpa mengubah skrip web', () => {
  assert.equal(pkg.scripts['native:dev'], 'tauri dev');
  assert.equal(pkg.scripts['native:build'], 'tauri build');
  assert.equal(pkg.scripts['native:check'], 'cargo check --manifest-path src-tauri/Cargo.toml');
  assert.equal(pkg.scripts['native:test'], 'cargo test --manifest-path src-tauri/Cargo.toml');
  assert.match(pkg.devDependencies['@tauri-apps/cli'], /^\^?2\./);
  assert.ok(pkg.scripts['build:web'] && pkg.scripts['build:api'], 'skrip web tetap ada');
});

test('konfigurasi Tauri memuat produksi & dev lokal yang benar tanpa IPC remote', () => {
  assert.equal(conf.productName, 'in.torma');
  assert.equal(conf.version, pkg.version, 'versi native harus sama dengan package.json');
  assert.equal(conf.identifier, 'id.intorma.app');
  assert.equal(conf.build.frontendDist, 'https://in-torma.vercel.app');
  assert.equal(conf.build.devUrl, 'http://localhost:3000');
  assert.equal(conf.build.beforeDevCommand, 'npm run dev');
  assert.equal(conf.build.beforeBuildCommand ?? '', '', 'build native tidak boleh membangun ulang dist lokal');

  // Port devUrl harus sama dengan default server.ts.
  const serverSource = read('server.ts');
  assert.match(serverSource, /process\.env\.PORT \|\| 3000/, 'devUrl 3000 harus cocok dengan server.ts');
  assert.equal(new URL(conf.build.devUrl).port, '3000');

  assert.deepEqual(conf.app.windows, [], 'jendela dibuat Rust agar on_navigation/on_new_window aktif');
  assert.equal(conf.app.withGlobalTauri ?? false, false);
  assert.equal(conf.app.security.dangerousRemoteDomainIpcAccess, undefined);
  assert.equal(conf.app.security.dangerousDisableAssetCspModification ?? false, false);

  assert.equal(capabilities.identifier, 'default');
  assert.deepEqual(capabilities.windows, ['main']);
  assert.deepEqual(capabilities.permissions, ['core:default']);
  assert.equal(capabilities.remote, undefined, 'halaman remote tidak boleh diberi akses IPC');
});

test('Rust membuat jendela native dan menegakkan kebijakan navigasi', () => {
  assert.match(cargoToml, /^name = "intorma"$/m);
  assert.match(cargoToml, /^version = "1\.0\.0"$/m);
  assert.match(cargoToml, /^tauri = \{ version = "2"/m);
  assert.match(cargoToml, /^open = "5"$/m);
  assert.doesNotMatch(cargoToml, /tauri-plugin-shell|tauri-plugin-http/, 'tidak ada plugin akses shell/HTTP bebas');

  assert.match(mainRs, /intorma_lib::run\(\)/);
  assert.match(libRs, /WebviewWindowBuilder::new\(/);
  assert.match(libRs, /WebviewUrl::External\(app_url\)/);
  assert.match(libRs, /\.on_navigation\(/);
  assert.match(libRs, /\.on_new_window\(/);
  assert.match(libRs, /NewWindowResponse::Deny/);
  assert.match(libRs, /open::that\(/);
  assert.match(libRs, /INTORMA_NATIVE_URL/);
  assert.match(libRs, /Theme::Dark/);
  assert.match(libRs, /Color\(9, 9, 11, 255\)/);
  assert.match(libRs, /min_inner_size\(360\.0, 600\.0\)/);

  assert.match(policyRs, /PRODUCTION_URL: &str = "https:\/\/in-torma\.vercel\.app"/);
  assert.match(policyRs, /DEVELOPMENT_URL: &str = "http:\/\/localhost:3000"/);
  assert.match(policyRs, /pub fn decide_navigation/);
  assert.match(policyRs, /pub fn parse_app_url/);
  assert.match(policyRs, /#\[cfg\(test\)\]/);
  assert.match(policyRs, /javascript:alert\(1\)/);
});

test('ikon native memakai merek in.torma dan berkas biner nyata', () => {
  const iconList: string[] = conf.bundle.icon;
  for (const rel of iconList) {
    const full = path.join(root, 'src-tauri', rel);
    assert.ok(fs.existsSync(full), `ikon ${rel} harus ada`);
    assert.ok(fs.statSync(full).size > 1000, `ikon ${rel} tidak boleh placeholder kosong`);
  }
  const ico = fs.readFileSync(path.join(root, 'src-tauri/icons/icon.ico'));
  assert.deepEqual([...ico.subarray(0, 4)], [0, 0, 1, 0], 'icon.ico harus berformat ICO');
  const icns = fs.readFileSync(path.join(root, 'src-tauri/icons/icon.icns'));
  assert.equal(icns.subarray(0, 4).toString('ascii'), 'icns');
  assert.equal(conf.bundle.active, true);
  assert.equal(conf.bundle.targets, 'all');
});
