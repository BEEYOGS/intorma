import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { driveFileViewUrl, linkFileName, parseGoogleDriveFileId, parseHttpUrl } from "../src/lib/drive-links";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const route = source("src/app/api/drive/index-link/route.ts");
const form = source("src/components/OrderForm.tsx");
const client = source("src/lib/upload-client.ts");
const actions = source("src/app/actions.ts");
const admin = source("src/app/admin/page.tsx");

test("Google Drive file links are distinguished from folders and other hosts", () => {
  assert.equal(driveFileViewUrl("1AbC_-xYz0123456789"), "https://drive.google.com/file/d/1AbC_-xYz0123456789/view");
  assert.equal(driveFileViewUrl("invalid id"), null);
  assert.equal(
    parseGoogleDriveFileId("https://drive.google.com/file/d/1AbC_-xYz0123456789/view?usp=sharing"),
    "1AbC_-xYz0123456789",
  );
  assert.equal(parseGoogleDriveFileId("https://drive.google.com/open?id=1AbC_-xYz0123456789"), "1AbC_-xYz0123456789");
  assert.equal(parseGoogleDriveFileId("https://docs.google.com/uc?id=1AbC_-xYz0123456789"), "1AbC_-xYz0123456789");
  assert.equal(parseGoogleDriveFileId("https://drive.google.com/drive/folders/1AbC_-xYz0123456789"), null);
  assert.equal(parseGoogleDriveFileId("https://wetransfer.com/downloads/abc"), null);
  assert.equal(parseGoogleDriveFileId("javascript:alert(1)"), null);
  assert.equal(parseHttpUrl("https://example.com/a", 5), null);
  assert.equal(linkFileName("we.transfer.com"), "we.transfer.com-link.txt");
});

test("admin opens the uploaded order file directly in Google Drive", () => {
  assert.match(admin, /split_part\(split_part\(o\.file_url, '\/api\/upload\/', 2\), '\?', 1\) = u\.code/);
  assert.match(admin, /driveFileUrlByOrder\.get\(String\(o\.id\)\) \|\| o\.file_url/);
  assert.match(admin, /action=\{\s*driveFileUrlByOrder\.get\(String\(o\.id\)\) \?/);
  assert.match(admin, /aria-label=\{`Buka file pesanan \$\{o\.code\} di Google Drive`\}/);
  assert.match(admin, /Buka file di Google Drive/);
});

test("one rate-limited, session-bound endpoint indexes both link kinds", () => {
  assert.match(route, /guardRate\("drive_index_link", 20\)/);
  assert.match(route, /verifyUploadToken\(/);
  assert.match(route, /!sessionId/);
  assert.match(route, /driveCreateShortcut\(/);
  assert.match(route, /driveUpload\(\{/);
  assert.match(route, /kind: "shortcut"/);
  assert.match(route, /kind: "link"/);
  assert.doesNotMatch(route, /from "@\/lib\/db"/);
  assert.match(client, /indexLinkToDrive\(/);
});

test("order form promises one destination for upload and pasted links", () => {
  assert.match(form, /Satu folder sharing untuk semua pesanan/);
  assert.match(form, /Unggah dari perangkat · otomatis masuk folder sharing/);
  assert.match(form, /Link Google Drive dibuatkan shortcut di folder sharing/);
  assert.match(form, /berkas \.txt berisi tautannya/);
  assert.match(form, /Tautan akan disimpan ke folder sharing saat pesanan dikirim/);
  assert.match(form, /indexLinkToDrive\(link/);
  assert.match(form, /linkIndexedRef\.current = ""/);
  assert.match(form, /linkIndexKind === "shortcut"/);
  assert.doesNotMatch(form, /Bisa juga tempel link Google Drive\/WeTransfer/);
  assert.match(actions, /Unggah file atau tempel link file siap cetak dulu/);
});
