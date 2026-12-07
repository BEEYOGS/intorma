import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const inspection = source("src/components/OrderInspection.tsx");
const editor = source("src/components/OrderEditor.tsx");
const sheet = source("src/components/MobileSheet.tsx");

test("order inspection opens focused at the top and fills the viewport", () => {
  assert.match(inspection, /initialFocusSelector="\[data-inspection-close\]"/);
  assert.match(inspection, /data-inspection-close/);
  assert.match(inspection, /!h-dvh !max-h-none !rounded-none/);
  assert.match(sheet, /min-h-0 flex-1 overflow-y-auto overscroll-contain/);
  assert.match(sheet, /pb-\[calc\(1\.5rem_\+_env\(safe-area-inset-bottom\)\)\]/);
});

test("order checkboxes use a visible focus target instead of a clipped input", () => {
  assert.doesNotMatch(editor, /type="checkbox"[^>]*peer sr-only/);
  assert.match(editor, /peer absolute inset-0 z-10 size-full cursor-pointer opacity-0/g);
  assert.equal((editor.match(/name="(?:paid|notify)"/g) ?? []).length, 2);
  assert.match(editor, /Kabari klien lewat WhatsApp/);
  assert.match(editor, /Pesan otomatis berisi status, harga, dan catatan\./);
});
