import assert from "node:assert/strict";
import test from "node:test";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  jsonLdHtml,
  organizationJsonLd,
  servicesJsonLd,
  websiteJsonLd,
} from "../src/lib/structured-data";

test("JSON-LD di-escape supaya teks database tidak bisa menutup script", () => {
  const html = jsonLdHtml({ name: "</script><script>alert(1)</script>" });
  assert.ok(!html.includes("</script>"));
  assert.ok(html.includes("\\u003c/script\\u003e"));
});

test("organization dan website memakai data nyata tanpa rating buatan", () => {
  const org = organizationJsonLd() as Record<string, unknown>;
  const site = websiteJsonLd() as Record<string, unknown>;
  assert.equal(org["@type"], "Organization");
  assert.equal(site["@type"], "WebSite");
  assert.equal(org.name, "in.torma");
  assert.ok(!JSON.stringify([org, site]).includes("aggregateRating"));
});

test("service JSON-LD hanya memakai layanan aktif dan harga asli", () => {
  const result = servicesJsonLd([
    { id: "poster", name: "Poster", blurb: "Cetak poster", price_from: 25000, active: true },
    { id: "custom", name: "Custom", blurb: "Diskusi dulu", price_from: 0, active: true },
    { id: "mati", name: "Mati", blurb: "Tidak dipakai", price_from: 10000, active: false },
  ]) as Array<Record<string, any>>;
  assert.equal(result.length, 2);
  assert.equal(result[0].offers.lowPrice, 25000);
  assert.equal(result[1].offers, undefined);
  assert.ok(!JSON.stringify(result).includes("aggregateRating"));
});

test("breadcrumb dan FAQ menghasilkan struktur schema.org", () => {
  const crumb = breadcrumbJsonLd([{ name: "Beranda", path: "/" }, { name: "FAQ", path: "/faq" }]) as any;
  assert.equal(crumb["@type"], "BreadcrumbList");
  assert.deepEqual(crumb.itemListElement.map((item: any) => item.position), [1, 2]);
  assert.match(crumb.itemListElement[1].item, /\/faq$/);
  const faq = faqJsonLd([{ q: "Berapa?", a: "Harga muncul otomatis." }]) as any;
  assert.equal(faq.mainEntity[0].acceptedAnswer.text, "Harga muncul otomatis.");
});
