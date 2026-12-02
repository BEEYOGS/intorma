import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function source(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const css = source("src/app/globals.css");
const homepage = source("src/app/page.tsx");
const catalog = source("src/components/CatalogBrowser.tsx");
const scrollProgress = source("src/components/ScrollProgress.tsx");
const orderForm = source("src/components/OrderForm.tsx");
const printCalculator = source("src/components/PrintCalculator.tsx");
const trackingPage = source("src/app/lacak/page.tsx");
const customerPortal = source("src/app/portal/page.tsx");
const faqBrowser = source("src/components/FaqBrowser.tsx");
const customerAuth = source("src/components/CustomerAuthForm.tsx");
const paymentPage = source("src/app/bayar/[kode]/page.tsx");
const trackedOrderPage = source("src/app/lacak/[kode]/page.tsx");
const adminDashboard = source("src/app/admin/page.tsx");
const adminAnalytics = source("src/app/admin/analitik/page.tsx");
const dailyChart = source("src/components/DailyChart.tsx");
const contactPage = source("src/app/contact/page.tsx");
const downloadPage = source("src/app/download/page.tsx");
const installPage = source("src/app/install/page.tsx");
const passwordRecoveryPage = source("src/app/lupa-password/page.tsx");
const filesPage = source("src/app/portal/files/page.tsx");
const dashboardPage = source("src/app/dashboard/page.tsx");
const termsPage = source("src/app/terms/page.tsx");
const privacyPage = source("src/app/privacy/page.tsx");
const devAgent = source("src/components/DevAgentConsole.tsx");
const adminAccounts = source("src/app/admin/akun/page.tsx");
const adminReviews = source("src/app/admin/ulasan/page.tsx");
const adminPayments = source("src/app/admin/pembayaran/page.tsx");
const adminNotifications = source("src/app/admin/notifikasi/page.tsx");
const motionStyles = css.slice(css.indexOf("/* GSAP-inspired motion"), css.indexOf("/* Garis alur"));

test("storefront motion uses the existing brand and progressive scroll timelines", () => {
  assert.match(motionStyles, /@supports \(animation-timeline: view\(\)\)/);
  assert.match(motionStyles, /animation-range: entry 0% entry 42%/);
  assert.match(homepage, /data-motion="hero-section"/);
  assert.match(homepage, /<HomeHeroPreview services=\{previewServices\} \/>/);
  assert.match(homepage, /data-motion="reveal"/);
  assert.match(catalog, /data-motion="reveal"/);
  assert.match(scrollProgress, /scroll-progress-fill/);
});

test("motion carries through ordering, print calculator, tracking, and customer portal", () => {
  assert.match(orderForm, /className="service-option block cursor-pointer"/);
  assert.match(orderForm, /data-motion-stagger className="grid gap-1\.5 sm:grid-cols-2"/);
  assert.match(printCalculator, /className={`preset-tile/);
  assert.match(trackingPage, /data-motion-stagger className="wrap grid/);
  assert.match(customerPortal, /data-motion-stagger className="mt-7 grid/);
  assert.match(css, /\.service-option:hover \.service-option__surface/);
  assert.match(css, /\.preset-tile:hover/);
});

test("motion also supports FAQ, account, order status, payment, and admin metrics", () => {
  assert.match(faqBrowser, /data-motion-stagger className="space-y-3"/);
  assert.match(customerAuth, /data-motion="reveal"/);
  assert.match(paymentPage, /data-motion-stagger/);
  assert.match(trackedOrderPage, /data-motion="reveal"/);
  assert.match(adminDashboard, /data-motion-stagger/);
  assert.match(adminAnalytics, /data-motion-stagger/);
  assert.match(dailyChart, /daily-chart-bar/);
  assert.match(css, /\.daily-chart-bar\s*\{[^}]*transition:\s*height/);
});

test("motion extends to support, install, account recovery, files, and legal pages", () => {
  assert.match(contactPage, /data-motion="reveal-left"/);
  assert.match(downloadPage, /data-motion-stagger/);
  assert.match(installPage, /data-motion="reveal"/);
  assert.match(passwordRecoveryPage, /data-motion="reveal-right"/);
  assert.match(filesPage, /data-motion-stagger/);
  assert.match(dashboardPage, /data-motion="reveal-left"/);
  assert.match(termsPage, /data-motion-stagger/);
  assert.match(privacyPage, /data-motion-stagger/);
});

test("admin workspace uses varied scroll reveals and staggered execution cards", () => {
  assert.match(devAgent, /data-motion-stagger aria-label="Status layanan"/);
  assert.match(devAgent, /data-motion="reveal-right"/);
  assert.match(devAgent, /data-motion-stagger className="mt-4 grid/);
  assert.match(adminAccounts, /data-motion="reveal"/);
  assert.match(adminReviews, /data-motion="reveal-left"/);
  assert.match(adminPayments, /data-motion-stagger/);
  assert.match(adminNotifications, /data-motion-stagger/);
  assert.match(motionStyles, /@keyframes scroll-reveal-left/);
  assert.match(motionStyles, /@keyframes scroll-reveal-right/);
  assert.match(motionStyles, /@keyframes scroll-reveal-scale/);
});

test("interactive controls get restrained hover, focus, and press feedback", () => {
  assert.match(css, /@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\) \{\s*\.btn:not\(:disabled\):hover/);
  assert.match(css, /\.btn:not\(:disabled\):active\s*\{[^}]*scale\(0\.98\)/);
  assert.match(css, /\.input:focus-visible,\s*\.field:focus-visible/);
  assert.match(css, /\.field:focus-visible\s*\{[^}]*box-shadow:/);
  assert.match(css, /\.check-tile:hover,\s*\.check-tile:focus-within\s*\{[^}]*translateY\(-1px\)/);
});

test("custom movement is disabled when reduced motion is requested", () => {
  const reducedMotion = motionStyles.slice(motionStyles.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /\.hero-motion::before/);
  assert.match(reducedMotion, /\[data-motion\^="reveal"\]/);
  assert.match(reducedMotion, /animation: none !important/);
  assert.match(reducedMotion, /transform: none/);
});
