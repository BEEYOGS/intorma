import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const form = source("src/components/OrderForm.tsx");
const actions = source("src/app/actions.ts");

test("design package notice comes from the selected service option groups", () => {
  assert.match(form, /chosen\?\.option_groups\.find\(\(group\) => group\.code === "paket"\)/);
  assert.match(form, /packageGroup\.options\.map\(\(option\) =>/);
  assert.match(form, /\{option\.label\}/);
  assert.match(form, /\{option\.description &&/);
  assert.match(form, /optionPriceLabel\(chosen, option\)/);
  assert.match(form, /Harga desain mengikuti paket yang kamu pilih/);
  assert.match(form, /jumlah konsep, revisi, atau postingan/);
  assert.match(form, /Cakupan yang\s+lebih besar biasanya lebih mahal/);
  assert.match(form, /paket masih bisa diganti sebelum checkout/);
  assert.match(form, /Rincian paket belum tersedia/);
  assert.doesNotMatch(form, /(?:200|250|300|550)[.,_]0{3}/);
  assert.doesNotMatch(form, /Basic — 1 konsep, 2× revisi/);
});

test("design acknowledgment is visible, validated, and stored with the draft", () => {
  assert.match(form, /name="design_ack"/);
  assert.match(form, /value=\{isDesign && designAck \? "1" : ""\}/);
  assert.match(form, /Saya sudah memilih paket desain dan memahami jumlah konsep\/revisi serta harganya\./);
  assert.match(form, /required=\{isDesign\}/);
  assert.match(form, /className="check-tile mt-4 flex min-h-12/);
  assert.match(form, /setDesignAck\(Boolean\(draft\.designAck\)\)/);
  assert.match(form, /designAck,\s+at: Date\.now\(\)/);
  assert.match(form, /setDesignAck\(false\)/);
  assert.match(form, /requestSubmit\(\)/);
});

test("server rejects design orders without the acknowledgment", () => {
  assert.match(actions, /designAck: str\(f, "design_ack"\)/);
  assert.match(actions, /svc\.category === "design" && !designAcknowledged/);
  assert.match(
    actions,
    /Centang konfirmasi paket desain: kamu harus memilih paket dan memahami jumlah konsep, revisi/,
  );
  assert.match(actions, /calculateQuote\(svc, \{/);
});
