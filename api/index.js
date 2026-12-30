import express from "express";
import helmet from "helmet";
import crypto, { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import "dotenv/config";
import * as webpush from "web-push";
import { promisify } from "node:util";
import { Pool } from "pg";
import rateLimit, { MemoryStore } from "express-rate-limit";
import { z } from "zod";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
// \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __esmMin = (fn, res, err) => () => {
	if (err) throw err[0];
	try {
		return fn && (res = fn(fn = 0)), res;
	} catch (e) {
		throw err = [e], e;
	}
};
var __exportAll = (all, flags) => {
	let target = Object.setPrototypeOf({}, null);
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!(flags & 1)) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return flags & 2 ? target : Object.preventExtensions(target);
};
// server/logger.ts
/**
* Logger terstruktur untuk server in.torma.
*
* Tujuan:
* - Menggantikan `console.log` ad-hoc dan `.catch(() => null)` silent.
* - Format konsisten (JSON di produksi, human-readable di dev) agar mudah
*   di-aggregasi oleh Vercel Logs / Logflare / Loki.
* - Mendukung child logger dengan request ID untuk correlation.
*
* Level: 'debug' | 'info' | 'warn' | 'error'.
* Set LOG_LEVEL env (default: 'info'). Set LOG_PRETTY=1 untuk pretty output.
*/
var LEVEL_ORDER = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40
};
function resolveMinLevel() {
	return LEVEL_ORDER[(process.env.LOG_LEVEL ?? "info").toLowerCase()] ?? LEVEL_ORDER.info;
}
var MIN_LEVEL = resolveMinLevel();
var PRETTY = process.env.LOG_PRETTY === "1" || process.env.NODE_ENV !== "production";
var PHONE_FIELD_KEYS = /* @__PURE__ */ new Set([
	"wa",
	"phone",
	"whatsapp",
	"customer_wa",
	"customerWa",
	"to",
	"from",
	"recipient"
]);
function maskPhoneString(value) {
	if (!/(?<!\d)(?:\+?62|0)\d{8,13}\b/.test(value)) return value;
	return value.replace(/(?<!\d)(?:\+?62|0)\d{8,13}\b/g, (m) => {
		const d = m.replace(/\D/g, "");
		if (d.length <= 4) return "****";
		return `***${d.slice(-4)}`;
	});
}
function sanitizeValue(value, keyHint, seen) {
	if (typeof value === "string") {
		if (keyHint && PHONE_FIELD_KEYS.has(keyHint)) return maskPhoneString(value);
		return maskPhoneString(value);
	}
	if (value instanceof Error) return {
		name: value.name,
		message: maskPhoneString(value.message),
		stack: value.stack
	};
	if (Array.isArray(value)) return value.map((v) => sanitizeValue(v, void 0, seen));
	if (value && typeof value === "object") {
		const obj = value;
		const s = seen ?? /* @__PURE__ */ new WeakSet();
		if (s.has(obj)) return "[Circular]";
		s.add(obj);
		return sanitizeFields(obj, s);
	}
	return value;
}
function sanitizeFields(fields, seen) {
	const out = {};
	for (const [k, v] of Object.entries(fields)) out[k] = sanitizeValue(v, k, seen);
	return out;
}
function replaceError(_key, value) {
	if (value instanceof Error) return {
		name: value.name,
		message: value.message,
		stack: value.stack
	};
	return value;
}
function emit(level, msg, fields) {
	if (LEVEL_ORDER[level] < MIN_LEVEL) return;
	const safeFields = fields ? sanitizeFields(fields) : void 0;
	const safeMsg = maskPhoneString(msg);
	const payload = {
		ts: (/* @__PURE__ */ new Date()).toISOString(),
		level,
		msg: safeMsg,
		...safeFields ?? {}
	};
	const line = PRETTY ? `${payload.ts} ${level.toUpperCase().padEnd(5)} ${safeMsg}` + (safeFields && Object.keys(safeFields).length ? " " + JSON.stringify(safeFields, replaceError) : "") : JSON.stringify(payload, replaceError);
	if (level === "warn" || level === "error") process.stderr.write(line + "\n");
	else process.stdout.write(line + "\n");
}
var logger = {
	debug: (msg, fields) => emit("debug", msg, fields),
	info: (msg, fields) => emit("info", msg, fields),
	warn: (msg, fields) => emit("warn", msg, fields),
	error: (msg, fields) => emit("error", msg, fields),
	/**
	* Buat child logger dengan request ID tetap untuk correlation antar log.
	*/
	child: (bindings) => {
		const safeBindings = sanitizeFields(bindings);
		const log = (level) => (msg, fields) => emit(level, msg, {
			...safeBindings,
			...fields
		});
		return {
			debug: log("debug"),
			info: log("info"),
			warn: log("warn"),
			error: log("error")
		};
	},
	/** Convenience: log error + return fallback supaya promise chain tidak pecah. */
	swallow: (fallback, context) => (err) => {
		logger.error(context.msg, {
			...context.fields,
			err: err instanceof Error ? {
				message: err.message,
				stack: err.stack
			} : { value: String(err) }
		});
		return fallback;
	}
};
function newRequestId() {
	return randomUUID();
}
// server/lib/csp.ts
/**
* Content-Security-Policy aplikasi.
*
* Kenapa ada: helmet selama ini mematikan CSP ("diurus Vercel"), tetapi
* `vercel.json` tidak pernah mengirimnya - jadi SPA berjalan tanpa CSP sama
* sekali. Kebijakan di sini adalah satu-satunya sumber kebenaran; nilai untuk
* `vercel.json` (HTML statis di produksi) dijaga sama oleh tes paritas.
*
* Prinsip:
* - Produksi ketat: tanpa `unsafe-inline`/`unsafe-eval` untuk skrip. Skrip tema
*   di `index.html` dipindah ke `public/theme-init.js` supaya tidak butuh hash.
* - `style-src 'unsafe-inline'` dipertahankan karena React memakai atribut
*   `style` (progres bar, lebar dinamis). Ini tradeoff yang dicatat, bukan lupa.
* - Google Fonts masih dimuat dari `index.html`, jadi domainnya diizinkan
*   untuk CSS dan berkas font.
* - Dev perlu pelonggaran untuk HMR Vite (skrip inline, websocket, eval).
*/
var CSP_HEADER = "Content-Security-Policy";
var PRODUCTION = {
	"default-src": ["'self'"],
	"base-uri": ["'self'"],
	"object-src": ["'none'"],
	"frame-ancestors": ["'none'"],
	"form-action": ["'self'"],
	"script-src": ["'self'"],
	"style-src": [
		"'self'",
		"'unsafe-inline'",
		"https://fonts.googleapis.com"
	],
	"font-src": [
		"'self'",
		"data:",
		"https://fonts.gstatic.com"
	],
	"img-src": [
		"'self'",
		"data:",
		"blob:"
	],
	"connect-src": ["'self'"],
	"frame-src": [
		"'self'",
		"https://app.midtrans.com",
		"https://app.sandbox.midtrans.com"
	],
	"worker-src": ["'self'"],
	"manifest-src": ["'self'"]
};
var DEVELOPMENT = {
	...PRODUCTION,
	"script-src": [
		"'self'",
		"'unsafe-inline'",
		"'unsafe-eval'"
	],
	"connect-src": [
		"'self'",
		"ws:",
		"wss:",
		"http:",
		"https:"
	],
	"worker-src": ["'self'", "blob:"]
};
function buildCsp(mode) {
	return Object.entries(mode === "production" ? PRODUCTION : DEVELOPMENT).map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
// src/lib/format.ts
function rupiah(value) {
	if (value == null || !Number.isFinite(Number(value))) return "-";
	return "Rp" + new Intl.NumberFormat("id-ID").format(Math.round(Number(value)));
}
function formatQty(value) {
	return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value);
}
function tanggalJam(d) {
	if (!d) return "-";
	const date = new Date(d);
	if (Number.isNaN(date.getTime())) return "-";
	return date.toLocaleString("id-ID", {
		day: "numeric",
		month: "long",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Jakarta"
	});
}
/**
* Normalkan nomor WhatsApp Indonesia menjadi SATU bentuk baku: `62` + 8..13 digit.
*
* CACAT YANG DIPERBAIKI (diukur, bukan dugaan): versi lama hanya menangani
* awalan `0` dan `8`, lalu memotong semua non-digit.
*
* Gagal pada awalan `0062` (gaya internasional lama):
*   '006281234567890' -> ''      <-- nomor hilang tanpa jejak
*   '0062 812-3456-7890' -> ''
*
* TIDAK gagal pada `+62` — tanda `+` ikut terbuang sehingga tersisa `62812...`
* yang sudah cocok. Klaim awal saya menyebut `+62` juga gagal; itu keliru dan
* sudah dikoreksi.
*
* Akibat nyata: satu pelanggan bisa tersimpan dalam bentuk berbeda, sehingga
* `customers.wa = $1` dan `o.wa === wa` tidak menemukannya kembali.
*
* Aturan sekarang: buang non-digit -> tangani awalan negara apa pun bentuknya
* (`+62`, `62`, `0062`) -> `0` menjadi `62` -> `8` menjadi `628`.
* Validasi TIDAK dilonggarkan: `^62\d{8,13}$` tetap ditegakkan.
*/
function normalizeWA(input) {
	if (typeof input !== "string" && typeof input !== "number") return "";
	let n = String(input).trim().replace(/[^\d+]/g, "");
	if (n.startsWith("+")) n = n.slice(1);
	if (n.startsWith("0062")) n = n.slice(2);
	if (n.startsWith("0")) n = "62" + n.slice(1);
	else if (n.startsWith("8")) n = "62" + n;
	return /^62\d{8,13}$/.test(n) ? n : "";
}
function normalizeCode(raw) {
	return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}
function isValidCode(code) {
	return /^INT-[A-Z0-9]{4,16}$/.test(normalizeCode(code));
}
// src/lib/status.ts
function isStatus(value) {
	return STATUSES.includes(value);
}
function asStatus(value) {
	return isStatus(value) ? value : "menunggu";
}
function canTransition(from, to) {
	if (!isStatus(from) || !isStatus(to)) return false;
	return from === to || NEXT_STATUS[from].includes(to);
}
var STATUSES, STATUS_META, NEXT_STATUS;
var init_status = __esmMin((() => {
	STATUSES = [
		"menunggu",
		"dikerjakan",
		"revisi",
		"selesai",
		"batal"
	];
	STATUS_META = {
		menunggu: {
			label: "Menunggu konfirmasi",
			short: "Menunggu",
			color: "var(--warning)",
			printColor: "#96590a",
			bgClass: "bg-[var(--v2-warning-bg)]",
			textClass: "text-[var(--v2-warning-fg)]",
			borderClass: "border-[var(--v2-warning-border)]",
			icon: "clock",
			wa: (c, n) => `Halo ${n}, pesananmu ${c} sudah kami terima. Kami cek brief-nya dulu, lalu kabari soal jadwal produksi.`
		},
		dikerjakan: {
			label: "Sedang dikerjakan",
			short: "Dikerjakan",
			color: "var(--accent)",
			printColor: "#0a0a0a",
			bgClass: "bg-[var(--v2-info-bg)]",
			textClass: "text-[var(--v2-info-fg)]",
			borderClass: "border-[var(--v2-info-border)]",
			icon: "hammer",
			wa: (c, n) => `Halo ${n}, pesanan ${c} sekarang sedang dikerjakan oleh tim studio.`
		},
		revisi: {
			label: "Revisi",
			short: "Revisi",
			color: "var(--accent)",
			printColor: "#0a0a0a",
			bgClass: "bg-[var(--v2-bg-layer-02)]",
			textClass: "text-[var(--v2-text-base)]",
			borderClass: "border-[var(--v2-border-strong)]",
			icon: "rotate",
			wa: (c, n) => `Halo ${n}, pesanan ${c} masuk tahap revisi. Kami lanjutkan sesuai catatanmu.`
		},
		selesai: {
			label: "Selesai",
			short: "Selesai",
			color: "var(--success)",
			printColor: "#08754a",
			bgClass: "bg-[var(--v2-success-bg)]",
			textClass: "text-[var(--v2-success-fg)]",
			borderClass: "border-[var(--v2-success-border)]",
			icon: "check",
			wa: (c, n) => `Halo ${n}, pesanan ${c} sudah selesai. File final atau jadwal pengambilan siap dikirim.`
		},
		batal: {
			label: "Dibatalkan",
			short: "Batal",
			color: "var(--danger)",
			printColor: "#a71f16",
			bgClass: "bg-[var(--v2-danger-bg)]",
			textClass: "text-[var(--v2-danger-fg)]",
			borderClass: "border-[var(--v2-danger-border)]",
			icon: "ban",
			wa: (c, n) => `Halo ${n}, pesanan ${c} dibatalkan. Kalau ini keliru, balas chat ini.`
		}
	};
	NEXT_STATUS = {
		menunggu: ["dikerjakan", "batal"],
		dikerjakan: [
			"selesai",
			"revisi",
			"batal"
		],
		revisi: [
			"dikerjakan",
			"selesai",
			"batal"
		],
		selesai: ["dikerjakan"],
		batal: ["menunggu"]
	};
}));
// src/lib/gateway-config.ts
function resolveSiteUrl(env = {}) {
	const candidates = [
		env.nextPublicSiteUrl,
		env.viteSiteUrl,
		env.appUrl
	].map((v) => v?.trim().replace(/\/+$/, "")).filter((v) => Boolean(v));
	for (const val of candidates) if (val && val !== LEGACY_SITE_URL && val !== RESERVED_SITE_URL) return val;
	const vercelHost = env.vercelProductionUrl?.trim() || env.vercelUrl?.trim();
	if (vercelHost) {
		const cleanHost = vercelHost.replace(/^https?:\/\//, "").replace(/\/+$/, "");
		if (cleanHost && `https://${cleanHost}` !== RESERVED_SITE_URL) return `https://${cleanHost}`;
	}
	return CANONICAL_SITE_URL;
}
function trustedUploadOrigin(originHeader, siteUrl, isProduction) {
	const fallback = new URL(siteUrl).origin;
	if (!originHeader) return fallback;
	try {
		const given = new URL(originHeader).origin;
		const allowed = /* @__PURE__ */ new Set([
			fallback,
			new URL(CANONICAL_SITE_URL).origin,
			new URL(LEGACY_SITE_URL).origin
		]);
		if (!isProduction || given.startsWith("http://localhost:") || given.startsWith("http://127.0.0.1:")) allowed.add(given);
		return allowed.has(given) ? given : fallback;
	} catch {
		return fallback;
	}
}
function resolveWaProvider(env) {
	const configured = (env.waProvider || "").trim().toLowerCase();
	if (configured === "cloud" || configured === "fonnte" || configured === "openwa" || configured === "gowa") return configured;
	if (env.fonnteToken?.trim()) return "fonnte";
	if (env.openwaBaseUrl?.trim() && env.openwaApiKey?.trim()) return "openwa";
	if (env.gowaBaseUrl?.trim() && env.gowaUsername?.trim() && env.gowaPassword?.trim()) return "gowa";
	if (env.metaToken?.trim() && env.metaPhoneId?.trim()) return "cloud";
	return "fonnte";
}
function isWaConfigured(env) {
	const provider = resolveWaProvider(env);
	if (provider === "fonnte") return Boolean(env.fonnteToken?.trim());
	if (provider === "cloud") return Boolean(env.metaToken?.trim() && env.metaPhoneId?.trim());
	if (provider === "gowa") return Boolean(env.gowaBaseUrl?.trim() && env.gowaUsername?.trim() && env.gowaPassword?.trim());
	return Boolean(env.openwaBaseUrl?.trim() && env.openwaApiKey?.trim());
}
function midtransConfiguration(serverKey, productionFlag) {
	const key = (serverKey || "").trim();
	const flag = (productionFlag || "").trim();
	const keyEnvironment = !key ? "missing" : key.startsWith("SB-Mid-server-") ? "sandbox" : key.startsWith("Mid-server-") ? "production" : "unknown";
	const environment = flag === "1" || flag.toLowerCase() === "true" ? "production" : flag === "0" || flag.toLowerCase() === "false" ? "sandbox" : keyEnvironment === "production" ? "production" : "sandbox";
	return {
		enabled: Boolean(key),
		environment,
		keyEnvironment,
		mismatch: keyEnvironment === "production" && environment !== "production" || keyEnvironment === "sandbox" && environment !== "sandbox"
	};
}
function orderCodeFromMidtransId(orderIdUsed) {
	return orderIdUsed.replace(/-P[A-Z0-9-]+$/i, "").toUpperCase();
}
/** Cocokkan notifikasi/status dengan invoice aktif sebelum menandai pesanan lunas. */
function matchesMidtransInvoice(input) {
	const notificationAmount = Number(input.notificationAmount);
	const transactionAmount = Number(input.transactionAmount);
	const invoiceAmount = Number(input.invoiceAmount);
	const orderAmount = Number(input.orderAmount);
	return Boolean(input.receivedOrderId && input.receivedOrderId === input.expectedOrderId && Number.isFinite(notificationAmount) && Number.isFinite(transactionAmount) && Number.isFinite(invoiceAmount) && Number.isFinite(orderAmount) && Math.round(notificationAmount) === Math.round(invoiceAmount) && Math.round(transactionAmount) === Math.round(invoiceAmount) && Math.round(invoiceAmount) === Math.round(orderAmount));
}
function resolveStudioWaNumber(configured) {
	return normalizeWA(configured?.trim() || "6289617607952") || "6289617607952";
}
function formatStudioWhatsAppOrderCreated(input) {
	const totalText = input.total != null ? rupiah(input.total) : "Menunggu konfirmasi admin";
	const deadlineText = input.deadlineAt ? tanggalJam(input.deadlineAt) : "Sesuai estimasi studio";
	return [
		`Halo ${input.name}, pesananmu ${input.code} sudah kami terima.`,
		`${input.service}`,
		`Total: ${totalText}`,
		`Target selesai: ${deadlineText}`,
		`Pantau & bayar: ${input.trackUrl}`
	].join("\n");
}
function formatStudioWhatsAppStatusUpdate(input) {
	const label = STATUS_META[input.status]?.label ?? input.status;
	return [
		`Halo ${input.name}, update pesanan ${input.code}: ${label}.`,
		input.price != null ? `Total: ${rupiah(input.price)}` : "",
		input.paid ? "Pembayaran: Lunas." : input.price != null ? "Pembayaran: Menunggu pelunasan." : "",
		input.note ? `Catatan studio: ${input.note}` : "",
		`Pantau di: ${input.trackUrl}`
	].filter(Boolean).join("\n");
}
var GATEWAY_PAYMENT_METHODS, CANONICAL_SITE_URL, LEGACY_SITE_URL, RESERVED_SITE_URL;
var init_gateway_config = __esmMin((() => {
	init_status();
	GATEWAY_PAYMENT_METHODS = [
		{
			id: "qris",
			label: "QRIS Otomatis",
			hint: "Scan GoPay, OVO, DANA, ShopeePay, BCA Mobile, atau m-banking apa saja.",
			kind: "qris"
		},
		{
			id: "bca_va",
			label: "BCA Virtual Account",
			hint: "Transfer otomatis via m-BCA, KlikBCA, atau ATM BCA.",
			kind: "va",
			bank: "BCA"
		},
		{
			id: "bni_va",
			label: "BNI Virtual Account",
			hint: "Transfer otomatis via BNI Mobile Banking atau ATM.",
			kind: "va",
			bank: "BNI"
		},
		{
			id: "bri_va",
			label: "BRI Virtual Account",
			hint: "Transfer otomatis via BRImo atau ATM BRI.",
			kind: "va",
			bank: "BRI"
		},
		{
			id: "permata_va",
			label: "Permata Virtual Account",
			hint: "Transfer otomatis via PermataMobile atau jaringan ATM Bersama.",
			kind: "va",
			bank: "Permata"
		}
	];
	CANONICAL_SITE_URL = "https://in-torma.vercel.app";
	LEGACY_SITE_URL = "https://intorma-psi.vercel.app";
	RESERVED_SITE_URL = "https://in.torma.vercel.app";
}));
// server/env.ts
/**
* Web Push butuh pasangan VAPID yang stabil. Di production wajib lewat env.
* Untuk pengembangan lokal, kunci dibuat sekali dan disimpan di .data supaya
* langganan browser tetap valid setelah server restart.
*/
function resolveDevVapidKeys() {
	if (cachedDevVapid !== void 0) return cachedDevVapid;
	cachedDevVapid = null;
	if (process.env.NODE_ENV === "production") return null;
	const file = path.join(process.cwd(), ".data", "vapid-keys.json");
	try {
		if (fs.existsSync(file)) {
			const parsed = JSON.parse(fs.readFileSync(file, "utf-8"));
			if (typeof parsed.publicKey === "string" && typeof parsed.privateKey === "string" && parsed.publicKey && parsed.privateKey) {
				cachedDevVapid = {
					publicKey: parsed.publicKey,
					privateKey: parsed.privateKey
				};
				return cachedDevVapid;
			}
		}
		const ecdh = crypto.createECDH("prime256v1");
		ecdh.generateKeys();
		const keys = {
			publicKey: ecdh.getPublicKey("base64url"),
			privateKey: ecdh.getPrivateKey("base64url")
		};
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, JSON.stringify(keys, null, 2), { mode: 384 });
		cachedDevVapid = keys;
		return cachedDevVapid;
	} catch {
		return null;
	}
}
function getEnv() {
	const siteUrl = resolveSiteUrl({
		nextPublicSiteUrl: process.env.NEXT_PUBLIC_SITE_URL,
		viteSiteUrl: process.env.VITE_SITE_URL,
		appUrl: process.env.APP_URL,
		vercelProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
		vercelUrl: process.env.VERCEL_URL
	});
	const gowaBaseUrl = (process.env.GOWA_BASE_URL || process.env.GOWA_URL || "").trim().replace(/\/+$/, "");
	const gowaUsername = (process.env.GOWA_USERNAME || process.env.GOWA_USER || "").trim();
	const gowaPassword = (process.env.GOWA_PASSWORD || process.env.GOWA_PASS || "").trim();
	const gowaDeviceId = (process.env.GOWA_DEVICE_ID || "").trim();
	const waProvider = resolveWaProvider({
		waProvider: process.env.WA_PROVIDER,
		fonnteToken: process.env.FONNTE_TOKEN,
		metaToken: process.env.META_WA_TOKEN,
		metaPhoneId: process.env.META_WA_PHONE_ID,
		openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
		openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
		gowaBaseUrl,
		gowaUsername,
		gowaPassword
	});
	const waConfigured = isWaConfigured({
		waProvider: process.env.WA_PROVIDER,
		fonnteToken: process.env.FONNTE_TOKEN,
		metaToken: process.env.META_WA_TOKEN,
		metaPhoneId: process.env.META_WA_PHONE_ID,
		openwaBaseUrl: process.env.OPENWA_BASE_URL || process.env.OPENWA_URL,
		openwaApiKey: process.env.OPENWA_API_KEY || process.env.OPENWA_KEY,
		gowaBaseUrl,
		gowaUsername,
		gowaPassword
	});
	const midtrans = midtransConfiguration(process.env.MIDTRANS_SERVER_KEY, process.env.MIDTRANS_IS_PRODUCTION);
	const midtransClientKey = (process.env.MIDTRANS_CLIENT_KEY || process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "").trim();
	const requestedDriveAuth = (process.env.GOOGLE_DRIVE_AUTH || "").trim().toLowerCase();
	const driveOAuthReady = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim() && process.env.GOOGLE_REFRESH_TOKEN?.trim());
	const driveServiceReady = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || process.env.GDRIVE_SERVICE_ACCOUNT?.trim());
	let driveAuthMode = "none";
	if (requestedDriveAuth === "service_account") driveAuthMode = driveServiceReady ? "service_account" : driveOAuthReady ? "oauth" : "none";
	else if (requestedDriveAuth === "oauth") driveAuthMode = driveOAuthReady ? "oauth" : driveServiceReady ? "service_account" : "none";
	else driveAuthMode = driveOAuthReady ? "oauth" : driveServiceReady ? "service_account" : "none";
	const driveFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || process.env.GDRIVE_FOLDER?.trim() || "";
	const driveEnabled = Boolean(driveFolderId && driveAuthMode !== "none");
	const databaseUrl = (process.env.DATABASE_URL || "").trim();
	const isVercel = Boolean(process.env.VERCEL);
	const isProduction = process.env.NODE_ENV === "production";
	const configuredAdminSecret = (process.env.ADMIN_SECRET || process.env.SESSION_SECRET || "").trim();
	const adminSecret = configuredAdminSecret || EPHEMERAL_ADMIN_SECRET;
	const adminPassword = (process.env.ADMIN_PASSWORD || "").trim();
	const adminPasswordEnabled = process.env.ADMIN_PASSWORD_ENABLED !== "0";
	const uploadSecret = (process.env.UPLOAD_TOKEN_SECRET || "").trim() || adminSecret;
	const parsedDailyCapacity = Number(process.env.STUDIO_DAILY_CAPACITY);
	const studioDailyCapacity = Number.isFinite(parsedDailyCapacity) && parsedDailyCapacity >= 1 && parsedDailyCapacity <= 100 ? Math.round(parsedDailyCapacity) : 6;
	const waNumber = resolveStudioWaNumber(process.env.NEXT_PUBLIC_WA_NUMBER || process.env.VITE_WA_NUMBER);
	const adminWaNumber = resolveStudioWaNumber(process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_WA || waNumber);
	const configuredVapidPublicKey = (process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || "").trim();
	const configuredVapidPrivateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
	const devVapid = !configuredVapidPublicKey || !configuredVapidPrivateKey ? resolveDevVapidKeys() : null;
	const vapidPublicKey = configuredVapidPublicKey || devVapid?.publicKey || "";
	const vapidPrivateKey = configuredVapidPrivateKey || devVapid?.privateKey || "";
	const vapidSubject = (process.env.VAPID_SUBJECT || "").trim() || `mailto:admin@${new URL(siteUrl).hostname}`;
	const vapidConfigured = Boolean(vapidPublicKey && vapidPrivateKey);
	return {
		siteUrl,
		isVercel,
		isProduction,
		databaseUrl,
		databaseDriver: databaseUrl ? "postgres" : "local-json",
		adminSecret,
		adminSecretEphemeral: !configuredAdminSecret,
		adminPassword,
		adminPasswordEnabled,
		uploadSecret,
		cronSecret: (process.env.CRON_SECRET || "").trim(),
		allowLocalCron: process.env.ALLOW_LOCAL_CRON === "1",
		studioDailyCapacity,
		waNumber,
		adminWaNumber,
		waProvider,
		waConfigured,
		fonnteToken: (process.env.FONNTE_TOKEN || "").trim(),
		waWebhookSecret: (process.env.WA_WEBHOOK_SECRET || process.env.OPENWA_WEBHOOK_SECRET || "").trim(),
		metaWaToken: (process.env.META_WA_TOKEN || "").trim(),
		metaWaPhoneId: (process.env.META_WA_PHONE_ID || "").trim(),
		metaWaVersion: (process.env.META_WA_VERSION || "v25.0").trim(),
		metaWaVerifyToken: (process.env.META_WA_VERIFY_TOKEN || "").trim(),
		metaWaAppSecret: (process.env.META_WA_APP_SECRET || "").trim(),
		openwaBaseUrl: (process.env.OPENWA_BASE_URL || process.env.OPENWA_URL || "").trim().replace(/\/+$/, ""),
		openwaApiKey: (process.env.OPENWA_API_KEY || process.env.OPENWA_KEY || "").trim(),
		openwaSession: (process.env.OPENWA_SESSION || "intorma").trim(),
		gowaBaseUrl,
		gowaUsername,
		gowaPassword,
		gowaDeviceId,
		midtrans,
		midtransClientKey,
		midtransClientKeyConfigured: Boolean(midtransClientKey),
		midtransServerKey: (process.env.MIDTRANS_SERVER_KEY || "").trim(),
		midtransSignatureKey: (process.env.MIDTRANS_SIGNATURE_SECRET_KEY || "").trim(),
		driveEnabled,
		driveAuthMode,
		driveFolderId,
		vapidPublicKey,
		vapidPrivateKey,
		vapidSubject,
		vapidConfigured
	};
}
var EPHEMERAL_ADMIN_SECRET, cachedDevVapid;
var init_env = __esmMin((() => {
	init_gateway_config();
	EPHEMERAL_ADMIN_SECRET = crypto.randomBytes(32).toString("hex");
}));
// src/lib/production.ts
/** Tahap awal yang masuk akal untuk tiap layanan. */
function productionTemplateFor(serviceId, category) {
	return SERVICE_TEMPLATES[serviceId] ?? (category === "design" ? DESIGN_TEMPLATE : PRINT_TEMPLATE);
}
function cleanLabel(raw) {
	return raw.replace(/\s+/g, " ").trim();
}
function toIso$1(value) {
	if (typeof value !== "string" || !value.trim()) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function randomTaskId() {
	const uuid = globalThis.crypto?.randomUUID?.();
	if (uuid) return `task-${uuid.slice(0, 8)}`;
	return `task-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
function uniqueTaskId(used) {
	let id = randomTaskId();
	while (used.has(id)) id = randomTaskId();
	return id;
}
/** Buat checklist bawaan tanpa menyentuh data yang sudah ada. */
function defaultProductionTasks(serviceId, category, now = Date.now()) {
	const createdAt = new Date(now).toISOString();
	const used = /* @__PURE__ */ new Set();
	return productionTemplateFor(serviceId, category).map((label) => {
		const id = uniqueTaskId(used);
		used.add(id);
		return {
			id,
			label,
			done: false,
			done_at: null,
			created_at: createdAt
		};
	});
}
/** Checklist contoh untuk data awal: beberapa tahap pertama sudah selesai. */
function seedProductionTasks(serviceId, category, completed = 0, now = Date.now()) {
	return defaultProductionTasks(serviceId, category, now).map((task, index) => index < completed ? {
		...task,
		done: true,
		done_at: (/* @__PURE__ */ new Date(now - (completed - index) * DAY_MS$1)).toISOString()
	} : task);
}
/**
* Validasi data checklist dari klien.
* Mengembalikan null bila bentuknya tidak sah; data lama dipakai untuk menjaga
* waktu selesai/dibuat agar tidak berubah saat toggle.
*/
function sanitizeProductionTasks(input, previous = [], now = Date.now()) {
	if (!Array.isArray(input) || input.length > 40) return null;
	const prevById = new Map(previous.map((task) => [task.id, task]));
	const used = /* @__PURE__ */ new Set();
	const result = [];
	for (const raw of input) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
		const item = raw;
		const label = cleanLabel(typeof item.label === "string" ? item.label : "");
		if (!label || label.length > 80) return null;
		const rawId = typeof item.id === "string" ? item.id.trim() : "";
		let id = /^[a-zA-Z0-9_-]{3,64}$/.test(rawId) && !used.has(rawId) ? rawId : uniqueTaskId(used);
		while (used.has(id)) id = uniqueTaskId(used);
		used.add(id);
		const previousTask = prevById.get(id) ?? (rawId ? prevById.get(rawId) : void 0);
		const done = item.done === true;
		const doneAt = done ? toIso$1(item.done_at) ?? previousTask?.done_at ?? new Date(now).toISOString() : null;
		const createdAt = toIso$1(item.created_at) ?? previousTask?.created_at ?? new Date(now).toISOString();
		result.push({
			id,
			label,
			done,
			done_at: doneAt,
			created_at: createdAt
		});
	}
	return result;
}
var DAY_MS$1, DESIGN_TEMPLATE, PRINT_TEMPLATE, SERVICE_TEMPLATES;
var init_production = __esmMin((() => {
	DAY_MS$1 = 864e5;
	DESIGN_TEMPLATE = [
		"Brief & riset arah visual",
		"Eksplorasi konsep",
		"Revisi & approval",
		"Finalisasi file",
		"Serah terima"
	];
	PRINT_TEMPLATE = [
		"Cek materi & spesifikasi",
		"Siapkan desain layout",
		"Approval desain",
		"Produksi cetak",
		"Quality check",
		"Packing & serah terima"
	];
	SERVICE_TEMPLATES = {
		logo: [
			"Brief & riset brand",
			"Eksplorasi konsep",
			"Revisi & penyempurnaan",
			"Finalisasi file",
			"Serah terima paket logo"
		],
		"kaos-dtf": [
			"Cek brief, ukuran & jumlah",
			"Mockup desain",
			"Approval desain",
			"Cetak DTF",
			"Press & jahit",
			"Quality check",
			"Packing & serah terima"
		],
		"spanduk-flexi": [
			"Cek materi & ukuran",
			"Siapkan desain layout",
			"Approval desain",
			"Cetak flexi",
			"Mata ayam & finishing",
			"Quality check",
			"Packing & serah terima"
		],
		"kartu-nama": [
			"Cek data & jumlah",
			"Siapkan desain layout",
			"Approval desain",
			"Cetak & potong",
			"Quality check",
			"Packing & serah terima"
		],
		"kemasan": [
			"Cek brief & dieline",
			"Siapkan desain label",
			"Approval desain",
			"Produksi cetak",
			"Finishing & lem",
			"Quality check",
			"Packing & serah terima"
		]
	};
}));
// src/lib/rework.ts
function isStatusRework(v) {
	return STATUS_REWORK_VALID.includes(v);
}
function rapikanTeks(raw, max) {
	return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}
function keIso(raw) {
	if (typeof raw !== "string" || !raw.trim()) return null;
	const date = new Date(raw);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
/** Menyelamatkan tugas rework dari JSON lama/rusak tanpa melempar error. */
function normalisasiTugasRework(raw, orderCodeFallback = "") {
	if (!Array.isArray(raw)) return [];
	const out = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const row = item;
		const id = rapikanTeks(row.id, 80);
		const status = typeof row.status === "string" && isStatusRework(row.status) ? row.status : null;
		const alasan = rapikanTeks(row.alasan, 500);
		const createdAt = keIso(row.createdAt);
		if (!id || !status || !alasan || !createdAt) continue;
		const updatedAt = keIso(row.updatedAt) ?? createdAt;
		const orderCode = rapikanTeks(row.orderCode, 40) || rapikanTeks(orderCodeFallback, 40);
		const penanggung = rapikanTeks(row.penanggungJawab, 80);
		const riwayat = (Array.isArray(row.riwayat) ? row.riwayat : []).flatMap((event) => {
			if (!event || typeof event !== "object" || Array.isArray(event)) return [];
			const e = event;
			const at = keIso(e.at) ?? createdAt;
			const eventStatus = typeof e.status === "string" && isStatusRework(e.status) ? e.status : status;
			const note = rapikanTeks(e.note, 200);
			return [{
				at,
				status: eventStatus,
				...note ? { note } : {}
			}];
		}).slice(-40);
		out.push({
			id,
			orderCode,
			alasan,
			...penanggung ? { penanggungJawab: penanggung } : {},
			status,
			createdAt,
			updatedAt,
			riwayat: riwayat.length > 0 ? riwayat : [{
				at: createdAt,
				status,
				...status === "open" ? { note: "Dibuat dari QC gagal" } : {}
			}]
		});
	}
	return out.slice(-20);
}
function buatRework(input) {
	const now = input.now ?? (/* @__PURE__ */ new Date()).toISOString();
	return {
		id: input.id,
		orderCode: input.orderCode,
		alasan: input.alasan,
		penanggungJawab: input.penanggungJawab,
		status: "open",
		createdAt: now,
		updatedAt: now,
		riwayat: [{
			at: now,
			status: "open",
			note: "Dibuat dari QC gagal"
		}]
	};
}
function transisiRework(tugas, next, note, now) {
	if (!isStatusRework(next)) throw new Error("status tidak valid");
	const time = now ?? (/* @__PURE__ */ new Date()).toISOString();
	return {
		...tugas,
		status: next,
		updatedAt: time,
		riwayat: [...tugas.riwayat, {
			at: time,
			status: next,
			note
		}]
	};
}
var STATUS_REWORK_VALID;
var init_rework = __esmMin((() => {
	STATUS_REWORK_VALID = [
		"open",
		"in_progress",
		"done",
		"cancelled"
	];
}));
// src/lib/qc.ts
function asQcStatus(raw) {
	return typeof raw === "string" && QC_STATUSES.includes(raw) ? raw : null;
}
function asQcWasteUnit(raw) {
	return typeof raw === "string" && QC_WASTE_UNITS.includes(raw) ? raw : null;
}
function emptyQcRecord(status = "tidak_wajib") {
	return {
		status,
		note: "",
		waste_qty: null,
		waste_unit: "",
		waste_note: "",
		checked_at: null,
		rework_count: 0,
		rework_tasks: []
	};
}
function cleanText(raw, max) {
	return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}
function toIso(raw) {
	if (typeof raw !== "string" || !raw.trim()) return null;
	const date = new Date(raw);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
/**
* Normalisasi data dari JSON lama/kolom baru. Nilai yang tidak dikenal tidak
* pernah membuat pesanan hilang; fallback-nya adalah `tidak_wajib`.
*/
function normalizeQcRecord(raw, fallback = "tidak_wajib") {
	const directStatus = asQcStatus(raw);
	if (directStatus) return emptyQcRecord(directStatus);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyQcRecord(fallback);
	const row = raw;
	const status = asQcStatus(row.status) ?? fallback;
	let wasteQty = null;
	if (row.waste_qty !== null && row.waste_qty !== void 0 && row.waste_qty !== "") {
		const n = Number(row.waste_qty);
		if (Number.isFinite(n) && n >= 0 && n <= 1e6) wasteQty = n;
	}
	let wasteUnit = asQcWasteUnit(row.waste_unit) ?? "";
	if (wasteQty === null || wasteQty <= 0) {
		wasteQty = null;
		wasteUnit = "";
	}
	const checkedAt = status === "lolos" || status === "rework" ? toIso(row.checked_at) : null;
	let reworkCount = Number.isFinite(Number(row.rework_count)) ? Math.max(0, Math.floor(Number(row.rework_count))) : 0;
	if (status === "rework") reworkCount = Math.max(1, reworkCount);
	return {
		status,
		note: cleanText(row.note, 500),
		waste_qty: wasteQty,
		waste_unit: wasteUnit,
		waste_note: cleanText(row.waste_note, 200),
		checked_at: checkedAt,
		rework_count: reworkCount,
		rework_tasks: normalisasiTugasRework(row.rework_tasks)
	};
}
/**
* Terapkan patch parsial ke catatan QC sebelumnya.
* Mengembalikan string berisi pesan kesalahan bila patch tidak valid.
*/
function sanitizeQcPatch(input, previous, now = Date.now(), orderCode = "") {
	if (!input || typeof input !== "object" || Array.isArray(input)) return "Data QC tidak valid.";
	const row = input;
	let status = previous.status;
	if (row.status !== void 0) {
		const parsed = asQcStatus(row.status);
		if (!parsed) return "Status QC tidak valid.";
		status = parsed;
	}
	let note = previous.note;
	if (row.note !== void 0) {
		if (typeof row.note !== "string") return "Catatan QC harus berupa teks.";
		note = cleanText(row.note, 501);
		if (note.length > 500) return `Catatan QC maksimal 500 karakter.`;
	}
	let wasteQty = previous.waste_qty;
	if (row.waste_qty !== void 0) {
		if (row.waste_qty === null || row.waste_qty === "") wasteQty = null;
		else {
			const n = typeof row.waste_qty === "number" ? row.waste_qty : Number(row.waste_qty);
			if (!Number.isFinite(n) || n < 0 || n > 1e6) return `Waste harus angka 0–${QC_WASTE_MAX.toLocaleString("id-ID")}.`;
			wasteQty = Math.round(n * 100) / 100;
		}
	}
	let wasteUnit = previous.waste_unit;
	if (row.waste_unit !== void 0) {
		if (row.waste_unit === null || row.waste_unit === "") wasteUnit = "";
		else {
			const parsed = asQcWasteUnit(row.waste_unit);
			if (!parsed) return "Satuan waste tidak dikenal.";
			wasteUnit = parsed;
		}
	}
	let wasteNote = previous.waste_note;
	if (row.waste_note !== void 0) {
		if (typeof row.waste_note !== "string") return "Catatan waste harus berupa teks.";
		wasteNote = cleanText(row.waste_note, 201);
		if (wasteNote.length > 200) return `Catatan waste maksimal 200 karakter.`;
	}
	if (wasteQty !== null && wasteQty <= 0) wasteQty = null;
	if (wasteQty === null) {
		wasteUnit = "";
		wasteNote = "";
	} else if (!wasteUnit) return "Pilih satuan waste (lembar, m², pcs, atau gram).";
	if (status === "rework" && note.length < 3) return "Tulis alasan rework minimal 3 karakter.";
	let checkedAt = previous.checked_at;
	if (status !== "lolos" && status !== "rework") checkedAt = null;
	else if (status !== previous.status || !checkedAt) checkedAt = new Date(now).toISOString();
	let reworkCount = previous.rework_count;
	let reworkTasks = normalisasiTugasRework(previous.rework_tasks, orderCode);
	if (status === "rework") {
		if (previous.status !== "rework") reworkCount += 1;
		reworkCount = Math.max(1, reworkCount);
		if (previous.status !== "rework" || reworkTasks.length === 0) {
			const idDasar = `rw-${orderCode || "order"}-${reworkCount}`;
			const tugasBaru = buatRework({
				id: reworkTasks.some((tugas) => tugas.id === idDasar) ? `${idDasar}-${now}` : idDasar,
				orderCode,
				alasan: note,
				now: new Date(now).toISOString()
			});
			reworkTasks = [...reworkTasks, tugasBaru].slice(-20);
		}
	} else if (status === "lolos") {
		const at = new Date(now).toISOString();
		reworkTasks = reworkTasks.map((tugas) => tugas.status === "open" || tugas.status === "in_progress" ? transisiRework(tugas, "done", "QC lolos", at) : tugas);
	}
	return {
		status,
		note,
		waste_qty: wasteQty,
		waste_unit: wasteUnit,
		waste_note: wasteNote,
		checked_at: checkedAt,
		rework_count: reworkCount,
		rework_tasks: reworkTasks
	};
}
/** Alasan pesanan belum boleh ditutup; null berarti boleh. */
function qcCompletionBlocker(qc) {
	if (!qc || qc.status === "lolos" || qc.status === "tidak_wajib") return null;
	if (qc.status === "rework") return "QC masih berstatus rework. Perbaiki dulu, lalu catat QC lolos sebelum menutup pesanan.";
	return "Catat hasil QC (lolos) sebelum menandai pesanan selesai.";
}
var QC_STATUSES, QC_WASTE_UNITS, QC_WASTE_MAX;
var init_qc = __esmMin((() => {
	init_rework();
	QC_STATUSES = [
		"belum",
		"lolos",
		"rework",
		"tidak_wajib"
	];
	QC_WASTE_UNITS = [
		"lembar",
		"m2",
		"pcs",
		"gram"
	];
	QC_WASTE_MAX = 1e6;
}));
// src/lib/spk-folder.ts
/**
* Standar penamaan folder kerja Google Drive / lokal untuk setiap SPK.
*
* Format konsisten: `{customer_name} {designer_code}`.
* Karakter yang dilarang filesystem/Drive dibuang dan spasi dirapikan.
*/
function sanitizeSegment(raw, maxLen) {
	return String(raw ?? "").replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen).trim();
}
function normalizeDesignerCode(raw) {
	return sanitizeSegment(String(raw ?? ""), 20).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
}
function buildDriveFolderName(customerName, designerCode) {
	const name = sanitizeSegment(String(customerName ?? ""), 80) || "TANPA NAMA";
	const code = normalizeDesignerCode(designerCode);
	return code ? `${name} ${code}` : name;
}
// src/lib/workflow.ts
function asDesignStage(value) {
	return typeof value === "string" && DESIGN_VALUES.has(value) ? value : null;
}
function asFieldStatus(value) {
	return typeof value === "string" && FIELD_VALUES.has(value) ? value : null;
}
function designStageLabel(stage) {
	return DESIGN_STAGES.find((entry) => entry.value === stage)?.label ?? stage;
}
function clean(value, max) {
	return String(value ?? "").trim().slice(0, max);
}
function normalizeIso(value) {
	if (!value) return null;
	const date = new Date(String(value));
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function isHttpUrl(value) {
	try {
		const url = new URL(value);
		return url.protocol === "http:" || url.protocol === "https:";
	} catch {
		return false;
	}
}
function emptyFieldTask() {
	return {
		enabled: false,
		status: "belum",
		scheduled_at: null,
		crew: "",
		address: "",
		contact_name: "",
		note: "",
		before_url: "",
		after_url: "",
		signature: "",
		completed_at: null
	};
}
function emptyWorkflow(code, overrides = {}) {
	return {
		spk_no: `SPK-${code.replace(/^INT-/, "")}`,
		designer: "",
		design_stage: "brief",
		design_note: "",
		folder_url: "",
		preflight_note: "",
		verified_at: null,
		verified_by: "",
		field: emptyFieldTask(),
		history: [],
		updated_at: null,
		...overrides
	};
}
function normalizeHistory(raw) {
	if (!Array.isArray(raw)) return [];
	const out = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const row = item;
		const at = normalizeIso(row.at);
		const to = asDesignStage(row.to);
		if (!at || !to) continue;
		const fromRaw = row.from;
		const from = fromRaw === null || fromRaw === void 0 ? null : asDesignStage(fromRaw);
		if (fromRaw !== null && fromRaw !== void 0 && !from) continue;
		out.push({
			at,
			actor: clean(row.actor, 80) || "admin",
			from,
			to,
			note: clean(row.note, 200)
		});
	}
	return out.slice(-40);
}
function normalizeField(raw) {
	const row = raw && typeof raw === "object" ? raw : {};
	const status = asFieldStatus(row.status) ?? "belum";
	return {
		enabled: row.enabled === true || status !== "belum",
		status,
		scheduled_at: normalizeIso(row.scheduled_at),
		crew: clean(row.crew, 120),
		address: clean(row.address, 300),
		contact_name: clean(row.contact_name, 80),
		note: clean(row.note, 400),
		before_url: clean(row.before_url, 500),
		after_url: clean(row.after_url, 500),
		signature: clean(row.signature, 80),
		completed_at: normalizeIso(row.completed_at)
	};
}
/** Menyelamatkan data lama yang belum punya workflow. */
function normalizeWorkflow(raw, code) {
	const base = emptyWorkflow(code);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
	const row = raw;
	const stage = asDesignStage(row.design_stage) ?? base.design_stage;
	return {
		spk_no: clean(row.spk_no, 60) || base.spk_no,
		designer: clean(row.designer, 80),
		design_stage: stage,
		design_note: clean(row.design_note, 600),
		folder_url: clean(row.folder_url, 500),
		preflight_note: clean(row.preflight_note, 500),
		verified_at: normalizeIso(row.verified_at),
		verified_by: clean(row.verified_by, 80),
		field: normalizeField(row.field),
		history: normalizeHistory(row.history),
		updated_at: normalizeIso(row.updated_at)
	};
}
function fieldPatch(input, previous, now) {
	const next = { ...previous };
	if (typeof input.enabled === "boolean") next.enabled = input.enabled;
	if (input.status !== void 0) {
		const status = asFieldStatus(input.status);
		if (!status) return "Status tim lapangan tidak valid.";
		next.status = status;
	}
	if (input.scheduled_at !== void 0) {
		next.scheduled_at = normalizeIso(input.scheduled_at);
		if (input.scheduled_at && !next.scheduled_at) return "Jadwal lapangan tidak valid.";
	}
	if (input.crew !== void 0) next.crew = clean(input.crew, 120);
	if (input.address !== void 0) next.address = clean(input.address, 300);
	if (input.contact_name !== void 0) next.contact_name = clean(input.contact_name, 80);
	if (input.note !== void 0) next.note = clean(input.note, 400);
	if (input.before_url !== void 0) next.before_url = clean(input.before_url, 500);
	if (input.after_url !== void 0) next.after_url = clean(input.after_url, 500);
	if (input.signature !== void 0) next.signature = clean(input.signature, 80);
	if (next.before_url && !isHttpUrl(next.before_url)) return "Foto sebelum harus berupa tautan http(s).";
	if (next.after_url && !isHttpUrl(next.after_url)) return "Foto sesudah harus berupa tautan http(s).";
	if (next.enabled && next.status !== "belum" && next.status !== "batal" && !next.address) return "Alamat lokasi wajib diisi untuk tugas lapangan.";
	if (next.status === "selesai") {
		if (!next.after_url) return "Foto sesudah wajib dilampirkan sebelum tugas lapangan selesai.";
		if (next.signature.length < 2) return "Nama penerima/tanda tangan wajib diisi.";
		next.completed_at = next.completed_at ?? new Date(now).toISOString();
	} else next.completed_at = null;
	return next;
}
/**
* Validasi patch workflow. Mengembalikan workflow baru atau pesan galat.
* Verifikasi hanya boleh disahkan bila desainer, folder kerja, dan pre-flight siap.
*/
function sanitizeWorkflowPatch(input, previous, actor, code, now = Date.now()) {
	if (!input || typeof input !== "object" || Array.isArray(input)) return "Data workflow tidak valid.";
	const row = input;
	const next = normalizeWorkflow(previous, code);
	const previousStage = next.design_stage;
	if (row.designer !== void 0) next.designer = clean(row.designer, 80);
	if (row.design_note !== void 0) next.design_note = clean(row.design_note, 600);
	if (row.preflight_note !== void 0) next.preflight_note = clean(row.preflight_note, 500);
	if (row.folder_url !== void 0) next.folder_url = clean(row.folder_url, 500);
	if (row.design_stage !== void 0) {
		const stage = asDesignStage(row.design_stage);
		if (!stage) return "Tahap desain tidak valid.";
		next.design_stage = stage;
	}
	if (next.design_stage === "revisi" && next.design_note.length < 3) return "Alasan revisi wajib diisi minimal 3 karakter.";
	if (next.design_stage === "siap") {
		if (!next.designer) return "Nama desainer wajib diisi sebelum verifikasi.";
		if (!next.folder_url) return "Folder kerja wajib diisi sebelum verifikasi.";
		if (!next.verified_at) {
			next.verified_at = new Date(now).toISOString();
			next.verified_by = clean(actor, 80) || "admin";
		}
	} else if (next.design_stage !== "tidak_wajib") {
		next.verified_at = null;
		next.verified_by = "";
	}
	if (row.field !== void 0) {
		if (!row.field || typeof row.field !== "object" || Array.isArray(row.field)) return "Data tugas lapangan tidak valid.";
		const field = fieldPatch(row.field, next.field, now);
		if (typeof field === "string") return field;
		next.field = field;
	}
	if (next.design_stage !== previousStage) next.history = [...next.history ?? [], {
		at: new Date(now).toISOString(),
		actor: clean(actor, 80) || "admin",
		from: previousStage,
		to: next.design_stage,
		note: clean(row.design_note !== void 0 ? row.design_note : next.design_note, 200)
	}].slice(-40);
	next.updated_at = new Date(now).toISOString();
	return next;
}
/** Gerbang sebelum status pesanan boleh menjadi 'selesai'. */
function workflowCompletionBlocker(workflow) {
	if (!workflow) return "Workflow desain/SPK belum diisi.";
	if (workflow.design_stage === "tidak_wajib") return workflow.field.enabled && workflow.field.status !== "selesai" ? "Tim lapangan belum menyelesaikan pekerjaan." : null;
	if (workflow.design_stage !== "siap") return `Desain belum siap produksi (tahap: ${designStageLabel(workflow.design_stage)}).`;
	if (!workflow.verified_at) return "Verifikasi desain belum dikunci.";
	if (workflow.field.enabled && workflow.field.status !== "selesai") return "Tim lapangan belum menyelesaikan pekerjaan.";
	return null;
}
var DESIGN_STAGES, FIELD_STATUSES, DESIGN_VALUES, FIELD_VALUES;
var init_workflow = __esmMin((() => {
	DESIGN_STAGES = [
		{
			value: "brief",
			label: "Brief masuk",
			tone: "neutral"
		},
		{
			value: "desain",
			label: "Desain",
			tone: "blue"
		},
		{
			value: "verifikasi",
			label: "Menunggu verifikasi",
			tone: "amber"
		},
		{
			value: "revisi",
			label: "Revisi desain",
			tone: "rose"
		},
		{
			value: "siap",
			label: "Siap produksi",
			tone: "emerald"
		},
		{
			value: "tidak_wajib",
			label: "Tanpa desain",
			tone: "neutral"
		}
	];
	FIELD_STATUSES = [
		{
			value: "belum",
			label: "Belum dijadwalkan"
		},
		{
			value: "dijadwalkan",
			label: "Dijadwalkan"
		},
		{
			value: "berangkat",
			label: "Berangkat"
		},
		{
			value: "dikerjakan",
			label: "Dikerjakan"
		},
		{
			value: "selesai",
			label: "Selesai"
		},
		{
			value: "batal",
			label: "Batal"
		}
	];
	DESIGN_VALUES = new Set(DESIGN_STAGES.map((stage) => stage.value));
	FIELD_VALUES = new Set(FIELD_STATUSES.map((status) => status.value));
}));
// src/lib/catalog-data.ts
var INITIAL_PAYMENT_SETTINGS, INITIAL_SERVICES, INITIAL_PROMOS, INITIAL_REVIEWS, INITIAL_ORDERS;
var init_catalog_data = __esmMin((() => {
	init_production();
	init_qc();
	init_workflow();
	INITIAL_PAYMENT_SETTINGS = {
		enabled: true,
		bankName: "BCA",
		bankAccount: "8171700213",
		bankHolder: "Yogi",
		note: "Transfer sesuai total, lalu konfirmasi lewat halaman lacak atau WhatsApp.",
		waNumber: "6289617607952",
		waDisplay: "+62 896-1760-7952",
		reminderEnabled: true,
		digestEnabled: true,
		reorderEnabled: true
	};
	INITIAL_SERVICES = [
		{
			id: "logo",
			name: "Logo dan identitas",
			blurb: "Logo, palet warna, dan panduan pemakaian dasar.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 25e4,
			min_price: 25e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 5,
			sort: 1,
			active: true,
			price_note: "Harga paket desain. Revisi sesuai paket yang dipilih.",
			option_groups: [{
				code: "paket",
				label: "Paket desain",
				help: "Pilih kedalaman proses dan jumlah revisi.",
				select_type: "single",
				required: true,
				options: [
					{
						code: "basic",
						label: "Basic — 1 konsep, 2× revisi",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "standard",
						label: "Standard — 3 konsep, 4× revisi",
						price_delta: 2e5,
						delta_basis: "order"
					},
					{
						code: "premium",
						label: "Premium — 5 konsep, 6× revisi + file master",
						price_delta: 55e4,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				help: "Opsional, boleh pilih lebih dari satu.",
				select_type: "multi",
				required: false,
				options: [
					{
						code: "rush",
						label: "Pengerjaan cepat 2 hari",
						price_delta: 1e5,
						delta_basis: "order"
					},
					{
						code: "brandguide",
						label: "Panduan warna & tipografi",
						price_delta: 15e4,
						delta_basis: "order"
					},
					{
						code: "sosmed",
						label: "Paket feed IG 3 post",
						price_delta: 15e4,
						delta_basis: "order"
					}
				]
			}]
		},
		{
			id: "poster",
			name: "Poster dan banner",
			blurb: "Poster acara, spanduk, atau materi promosi cetak.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 1e5,
			min_price: 1e5,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 2,
			sort: 2,
			active: true,
			price_note: "Harga desain. Cetak bisa ditambahkan terpisah.",
			option_groups: [{
				code: "paket",
				label: "Paket desain",
				select_type: "single",
				required: true,
				options: [
					{
						code: "basic",
						label: "Basic — 1 poster, 2× revisi",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "standard",
						label: "Standard — 3 ukuran poster",
						price_delta: 18e4,
						delta_basis: "order"
					},
					{
						code: "premium",
						label: "Premium — 5 materi + mockup",
						price_delta: 3e5,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				select_type: "multi",
				required: false,
				options: [{
					code: "rush",
					label: "Pengerjaan cepat 1 hari",
					price_delta: 5e4,
					delta_basis: "order"
				}, {
					code: "printready",
					label: "File siap cetak (PDF CMYK)",
					price_delta: 25e3,
					delta_basis: "order"
				}]
			}]
		},
		{
			id: "feed",
			name: "Feed Instagram",
			blurb: "Satu set postingan dengan gaya visual seragam.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 15e4,
			min_price: 15e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 3,
			sort: 3,
			active: true,
			price_note: "Harga per paket jumlah postingan, bukan per post.",
			option_groups: [{
				code: "paket",
				label: "Jumlah postingan",
				select_type: "single",
				required: true,
				options: [
					{
						code: "3post",
						label: "3 postingan",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "6post",
						label: "6 postingan",
						price_delta: 15e4,
						delta_basis: "order"
					},
					{
						code: "9post",
						label: "9 postingan",
						price_delta: 3e5,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				select_type: "multi",
				required: false,
				options: [
					{
						code: "caption",
						label: "Caption + hashtag",
						price_delta: 5e4,
						delta_basis: "order"
					},
					{
						code: "story",
						label: "Set story (3 slide)",
						price_delta: 75e3,
						delta_basis: "order"
					},
					{
						code: "rush",
						label: "Pengerjaan cepat 1 hari",
						price_delta: 75e3,
						delta_basis: "order"
					}
				]
			}]
		},
		{
			id: "kemasan",
			name: "Kemasan dan label",
			blurb: "Label produk, stiker, dan struktur desain kemasan.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 3e5,
			min_price: 3e5,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 4,
			sort: 4,
			active: true,
			price_note: "Harga desain kemasan. Cetak menyesuaikan bahan dan jumlah.",
			option_groups: [{
				code: "paket",
				label: "Jumlah varian",
				select_type: "single",
				required: true,
				options: [
					{
						code: "1varian",
						label: "1 varian",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "3varian",
						label: "3 varian",
						price_delta: 25e4,
						delta_basis: "order"
					},
					{
						code: "5varian",
						label: "5 varian",
						price_delta: 45e4,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				select_type: "multi",
				required: false,
				options: [
					{
						code: "mockup",
						label: "Mockup 3D",
						price_delta: 1e5,
						delta_basis: "order"
					},
					{
						code: "dieline",
						label: "Dieline siap cetak",
						price_delta: 75e3,
						delta_basis: "order"
					},
					{
						code: "rush",
						label: "Pengerjaan cepat 2 hari",
						price_delta: 1e5,
						delta_basis: "order"
					}
				]
			}]
		},
		{
			id: "thumbnail",
			name: "Thumbnail dan cover",
			blurb: "Thumbnail video, cover podcast, atau sampul publikasi.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 6e4,
			min_price: 6e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 1,
			sort: 5,
			active: true,
			price_note: "Harga desain thumbnail. File jadi dikirim lewat Drive / WhatsApp.",
			option_groups: [{
				code: "paket",
				label: "Jumlah thumbnail",
				select_type: "single",
				required: true,
				options: [
					{
						code: "1buah",
						label: "1 thumbnail",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "3buah",
						label: "3 thumbnail",
						price_delta: 1e5,
						delta_basis: "order"
					},
					{
						code: "5buah",
						label: "5 thumbnail",
						price_delta: 18e4,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				select_type: "multi",
				required: false,
				options: [{
					code: "psd",
					label: "File master PSD",
					price_delta: 25e3,
					delta_basis: "order"
				}, {
					code: "rush",
					label: "Pengerjaan cepat 1 hari",
					price_delta: 3e4,
					delta_basis: "order"
				}]
			}]
		},
		{
			id: "spanduk-flexi",
			name: "Spanduk Flexi",
			blurb: "Cetak banner outdoor tahan cuaca. Harga per meter persegi.",
			category: "print",
			pricing_model: "area",
			unit_label: "m²",
			price_from: 25e3,
			min_price: 3e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 1e3,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 6,
			active: true,
			price_note: "Harga per m² (lebar × tinggi). Minimal 1 m², dibulatkan ke Rp1.000.",
			option_groups: [
				{
					code: "bahan",
					label: "Bahan",
					help: "Bahan menentukan ketahanan di luar ruangan.",
					select_type: "single",
					required: true,
					options: [{
						code: "china280",
						label: "Flexi China 280gr — standar",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "korea440",
						label: "Flexi Korea 440gr — lebih tebal",
						price_delta: 7e3,
						delta_basis: "unit"
					}]
				},
				{
					code: "finishing",
					label: "Finishing",
					help: "Opsional. Dihitung per m².",
					select_type: "multi",
					required: false,
					options: [{
						code: "selongsong",
						label: "Selongsong atas–bawah",
						price_delta: 3e3,
						delta_basis: "unit"
					}, {
						code: "talang",
						label: "Talang keliling",
						price_delta: 2500,
						delta_basis: "unit"
					}]
				},
				{
					code: "mata-ayam",
					label: "Mata ayam",
					help: "4 pcs pertama gratis di setiap pesanan. Pcs berikutnya Rp2.000/pcs.",
					select_type: "count",
					required: false,
					options: [{
						code: "pcs",
						label: "Mata ayam",
						price_delta: 2e3,
						delta_basis: "unit",
						free_qty: 4
					}]
				}
			]
		},
		{
			id: "poster-a3",
			name: "Cetak Poster A3+",
			blurb: "Cetak poster A3+ full color, art paper 150gr. Harga per lembar.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "lembar",
			price_from: 5e3,
			min_price: 5e3,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 1,
			sort: 7,
			active: true,
			price_note: "Harga per lembar A3+, cetak full color satu sisi.",
			option_groups: [{
				code: "kertas",
				label: "Kertas",
				select_type: "single",
				required: true,
				options: [
					{
						code: "artpaper150",
						label: "Art Paper 150gr",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					},
					{
						code: "glossy",
						label: "Glossy 200gr",
						price_delta: 2e3,
						delta_basis: "unit"
					},
					{
						code: "artcarton260",
						label: "Art Carton 260gr",
						price_delta: 3e3,
						delta_basis: "unit"
					}
				]
			}, {
				code: "finishing",
				label: "Finishing",
				select_type: "multi",
				required: false,
				options: [
					{
						code: "laminasi-doff",
						label: "Laminasi doff",
						price_delta: 3e3,
						delta_basis: "unit"
					},
					{
						code: "laminasi-glossy",
						label: "Laminasi glossy",
						price_delta: 3e3,
						delta_basis: "unit"
					},
					{
						code: "potong",
						label: "Potong rapi",
						price_delta: 1e3,
						delta_basis: "unit"
					}
				]
			}]
		},
		{
			id: "kartu-nama",
			name: "Cetak Kartu Nama",
			blurb: "Kartu nama art carton, 1 box isi 100 lembar. Harga per box.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "box",
			price_from: 3e4,
			min_price: 3e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 8,
			active: true,
			price_note: "Harga per box (100 lembar), sudah termasuk box kartu nama.",
			option_groups: [
				{
					code: "sisi",
					label: "Cetak sisi",
					select_type: "single",
					required: true,
					options: [{
						code: "1sisi",
						label: "1 sisi",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "2sisi",
						label: "2 sisi",
						price_delta: 1e4,
						delta_basis: "unit"
					}]
				},
				{
					code: "bahan",
					label: "Bahan",
					select_type: "single",
					required: true,
					options: [{
						code: "ac260",
						label: "Art Carton 260gr",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "ac310",
						label: "Art Carton 310gr — lebih tebal",
						price_delta: 1e4,
						delta_basis: "unit"
					}]
				},
				{
					code: "finishing",
					label: "Finishing",
					select_type: "multi",
					required: false,
					options: [
						{
							code: "laminasi-doff",
							label: "Laminasi doff",
							price_delta: 15e3,
							delta_basis: "unit"
						},
						{
							code: "laminasi-glossy",
							label: "Laminasi glossy",
							price_delta: 15e3,
							delta_basis: "unit"
						},
						{
							code: "spot-uv",
							label: "Spot UV",
							price_delta: 3e4,
							delta_basis: "unit"
						}
					]
				}
			]
		},
		{
			id: "stiker-vinyl",
			name: "Cetak Stiker Vinyl A3+",
			blurb: "Stiker vinyl tahan air, ukuran A3+. Harga per lembar.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "lembar",
			price_from: 1e4,
			min_price: 1e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 9,
			active: true,
			price_note: "Harga per lembar A3+, pilihan potong kiss cut atau die cut tersedia.",
			option_groups: [
				{
					code: "bahan",
					label: "Bahan",
					select_type: "single",
					required: true,
					options: [
						{
							code: "vinyl",
							label: "Vinyl — tahan air",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "transparan",
							label: "Vinyl transparan",
							price_delta: 3e3,
							delta_basis: "unit"
						},
						{
							code: "chrome",
							label: "Vinyl chrome",
							price_delta: 8e3,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "cutting",
					label: "Potong",
					select_type: "single",
					required: true,
					options: [
						{
							code: "tanpa",
							label: "Tanpa potong",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "kiss",
							label: "Kiss cut",
							price_delta: 5e3,
							delta_basis: "unit"
						},
						{
							code: "die",
							label: "Die cut sesuai bentuk",
							price_delta: 1e4,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "finishing",
					label: "Finishing",
					select_type: "multi",
					required: false,
					options: [{
						code: "laminasi",
						label: "Laminasi doff/glossy",
						price_delta: 3e3,
						delta_basis: "unit"
					}]
				}
			]
		},
		{
			id: "kaos-dtf",
			name: "Kaos Sablon DTF",
			blurb: "Kaos cotton combed 30s, sablon DTF full color. Minimum 1 pcs.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "pcs",
			price_from: 65e3,
			min_price: 65e3,
			min_qty: 1,
			max_qty: 500,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 3,
			sort: 10,
			active: true,
			price_note: "Harga per pcs sudah termasuk kaos cotton combed + sablon DTF 1 titik.",
			option_groups: [
				{
					code: "jenis",
					label: "Jenis kaos",
					help: "Reguler: potongan standar. Oversized: lebih longgar dan lebih lebar.",
					select_type: "single",
					required: true,
					options: [{
						code: "reguler",
						label: "Reguler",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "oversized",
						label: "Oversized",
						price_delta: 1e4,
						delta_basis: "unit"
					}]
				},
				{
					code: "warna",
					label: "Warna kaos",
					select_type: "single",
					required: true,
					options: [
						{
							code: "putih",
							label: "Putih",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "hitam",
							label: "Hitam",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "navy",
							label: "Navy",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "abu",
							label: "Abu-abu",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "maroon",
							label: "Maroon",
							price_delta: 0,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "rincian",
					label: "Rincian ukuran",
					help: "Isi jumlah pcs per ukuran. Total harus sama dengan jumlah pesanan.",
					select_type: "breakdown",
					required: true,
					options: [
						{
							code: "s",
							label: "S",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "m",
							label: "M",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "l",
							label: "L",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "xl",
							label: "XL",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "xxl",
							label: "XXL",
							price_delta: 5e3,
							delta_basis: "unit"
						},
						{
							code: "xxxl",
							label: "XXXL",
							price_delta: 1e4,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "titik",
					label: "Jumlah titik sablon",
					help: "Titik tambahan dihitung per pcs.",
					select_type: "single",
					required: true,
					options: [
						{
							code: "1",
							label: "1 titik (depan)",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "2",
							label: "2 titik (depan + belakang)",
							price_delta: 1e4,
							delta_basis: "unit"
						},
						{
							code: "3",
							label: "3 titik (depan, belakang, lengan)",
							price_delta: 2e4,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "bahan",
					label: "Bahan kaos",
					select_type: "single",
					required: true,
					options: [
						{
							code: "combed30",
							label: "Cotton Combed 30s",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "combed24",
							label: "Cotton Combed 24s (lebih tebal)",
							price_delta: 5e3,
							delta_basis: "unit"
						},
						{
							code: "combed40",
							label: "Cotton Combed 40s (premium)",
							price_delta: 15e3,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "tambahan",
					label: "Tambahan",
					select_type: "multi",
					required: false,
					options: [{
						code: "lengan-panjang",
						label: "Lengan panjang",
						price_delta: 2e4,
						delta_basis: "unit"
					}, {
						code: "rush",
						label: "Pengerjaan cepat 1 hari",
						price_delta: 15e3,
						delta_basis: "unit"
					}]
				}
			]
		},
		{
			id: "id-card",
			name: "ID Card PVC",
			blurb: "Kartu identitas CR80 sudut membulat, cetak UV dua sisi, plus slot tali.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "pcs",
			price_from: 12e3,
			min_price: 12e3,
			min_qty: 1,
			max_qty: 1e3,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 8.5,
			active: true,
			price_note: "Harga per pcs. Ukuran CR80 8,6 × 5,4 cm, bahan PVC/PET 0,76 mm, sudut membulat. Sudah termasuk finishing standar.",
			option_groups: [
				{
					code: "orientasi",
					label: "Orientasi kartu",
					help: "Potret menukar sisi CR80 menjadi 5,4 × 8,6 cm.",
					select_type: "single",
					required: true,
					options: [{
						code: "lanskap",
						label: "Lanskap (8,6 × 5,4 cm)",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "potret",
						label: "Potret (5,4 × 8,6 cm)",
						price_delta: 0,
						delta_basis: "unit"
					}]
				},
				{
					code: "sisi",
					label: "Cetak sisi",
					help: "Pilih dua sisi untuk data atau desain di bagian belakang kartu.",
					select_type: "single",
					required: true,
					options: [{
						code: "1sisi",
						label: "1 sisi",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "2sisi",
						label: "2 sisi — bolak-balik",
						price_delta: 5e3,
						delta_basis: "unit"
					}]
				},
				{
					code: "bahan",
					label: "Bahan kartu",
					select_type: "single",
					required: true,
					options: [{
						code: "pvc",
						label: "PVC 0,76 mm — standar",
						price_delta: 0,
						delta_basis: "unit",
						is_default: true
					}, {
						code: "pet",
						label: "PET 0,76 mm — lebih ramah lingkungan",
						price_delta: 3e3,
						delta_basis: "unit"
					}]
				},
				{
					code: "finishing",
					label: "Finishing",
					select_type: "multi",
					required: false,
					options: [
						{
							code: "laminasi-doff",
							label: "Laminasi doff",
							price_delta: 2e3,
							delta_basis: "unit"
						},
						{
							code: "laminasi-glossy",
							label: "Laminasi glossy",
							price_delta: 2e3,
							delta_basis: "unit"
						},
						{
							code: "spot-uv",
							label: "Spot UV",
							price_delta: 5e3,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "tambahan",
					label: "Tambahan",
					select_type: "multi",
					required: false,
					options: [{
						code: "slot",
						label: "Slot tali + lubang",
						price_delta: 1500,
						delta_basis: "unit"
					}, {
						code: "lanyard",
						label: "Lanyard polos",
						price_delta: 3500,
						delta_basis: "unit"
					}]
				}
			]
		},
		{
			id: "x-banner",
			name: "X-Banner",
			blurb: "Banner portable dengan rangka X, ideal untuk pameran dan promo.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "unit",
			price_from: 85e3,
			min_price: 85e3,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 11,
			active: true,
			price_note: "Harga per unit X-Banner lengkap dengan rangka.",
			option_groups: [
				{
					code: "ukuran",
					label: "Ukuran",
					select_type: "single",
					required: true,
					options: [
						{
							code: "kecil",
							label: "60 × 160 cm",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "sedang",
							label: "80 × 180 cm",
							price_delta: 25e3,
							delta_basis: "unit"
						},
						{
							code: "besar",
							label: "90 × 200 cm",
							price_delta: 4e4,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "finishing",
					label: "Finishing",
					select_type: "multi",
					required: false,
					options: [{
						code: "laminasi",
						label: "Laminasi anti air",
						price_delta: 15e3,
						delta_basis: "unit"
					}, {
						code: "talang",
						label: "Talang bawah",
						price_delta: 1e4,
						delta_basis: "unit"
					}]
				},
				{
					code: "tambahan",
					label: "Tambahan",
					select_type: "multi",
					required: false,
					options: [{
						code: "2sisi",
						label: "Cetak dua sisi",
						price_delta: 3e4,
						delta_basis: "unit"
					}]
				}
			]
		},
		{
			id: "poster-a2",
			name: "Cetak Poster A2",
			blurb: "Poster A2 full color untuk display toko dan acara.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "lembar",
			price_from: 15e3,
			min_price: 15e3,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 1,
			sort: 12,
			active: true,
			price_note: "Harga per lembar A2, cetak full color satu sisi.",
			option_groups: [{
				code: "kertas",
				label: "Kertas",
				select_type: "single",
				required: true,
				options: [{
					code: "artpaper150",
					label: "Art Paper 150gr",
					price_delta: 0,
					delta_basis: "unit",
					is_default: true
				}, {
					code: "glossy",
					label: "Glossy 200gr",
					price_delta: 2e3,
					delta_basis: "unit"
				}]
			}, {
				code: "finishing",
				label: "Finishing",
				select_type: "multi",
				required: false,
				options: [{
					code: "laminasi",
					label: "Laminasi doff/glossy",
					price_delta: 4e3,
					delta_basis: "unit"
				}, {
					code: "potong",
					label: "Potong rapi",
					price_delta: 1e3,
					delta_basis: "unit"
				}]
			}]
		},
		{
			id: "kartu-pos",
			name: "Kartu Pos",
			blurb: "Kartu pos cetak full color untuk undangan dan merchandising.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "lembar",
			price_from: 3500,
			min_price: 3500,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 13,
			active: true,
			price_note: "Harga per lembar kartu pos, sudah termasuk cetak full color.",
			option_groups: [{
				code: "bahan",
				label: "Bahan",
				select_type: "single",
				required: true,
				options: [{
					code: "ac260",
					label: "Art Carton 260gr",
					price_delta: 0,
					delta_basis: "unit",
					is_default: true
				}, {
					code: "ac310",
					label: "Art Carton 310gr",
					price_delta: 800,
					delta_basis: "unit"
				}]
			}, {
				code: "finishing",
				label: "Finishing",
				select_type: "multi",
				required: false,
				options: [{
					code: "laminasi",
					label: "Laminasi doff",
					price_delta: 700,
					delta_basis: "unit"
				}, {
					code: "spot-uv",
					label: "Spot UV",
					price_delta: 1200,
					delta_basis: "unit"
				}]
			}]
		},
		{
			id: "stiker-label",
			name: "Stiker Label Produk",
			blurb: "Stiker label kemasan dalam berbagai ukuran, siap tempel.",
			category: "print",
			pricing_model: "per_unit",
			unit_label: "lembar",
			price_from: 500,
			min_price: 5e4,
			min_qty: 100,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: true,
			days: 2,
			sort: 14,
			active: true,
			price_note: "Harga per lembar label. Minimum cetak 100 lembar per desain.",
			option_groups: [
				{
					code: "bahan",
					label: "Bahan",
					select_type: "single",
					required: true,
					options: [
						{
							code: "vinyl",
							label: "Vinyl tahan air",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "kertas",
							label: "Kertas stiker",
							price_delta: 0,
							delta_basis: "unit"
						},
						{
							code: "transparan",
							label: "Transparan",
							price_delta: 200,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "bentuk",
					label: "Bentuk potong",
					select_type: "single",
					required: true,
					options: [
						{
							code: "kotak",
							label: "Kotak / persegi",
							price_delta: 0,
							delta_basis: "unit",
							is_default: true
						},
						{
							code: "bundar",
							label: "Bundar",
							price_delta: 100,
							delta_basis: "unit"
						},
						{
							code: "custom",
							label: "Die cut sesuai bentuk",
							price_delta: 250,
							delta_basis: "unit"
						}
					]
				},
				{
					code: "finishing",
					label: "Finishing",
					select_type: "multi",
					required: false,
					options: [{
						code: "laminasi",
						label: "Laminasi",
						price_delta: 150,
						delta_basis: "unit"
					}]
				}
			]
		},
		{
			id: "foto-produk",
			name: "Foto Produk",
			blurb: "Pemotretan dan editing foto produk untuk katalog dan marketplace.",
			category: "design",
			pricing_model: "flat",
			unit_label: "",
			price_from: 15e4,
			min_price: 15e4,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 3,
			sort: 15,
			active: true,
			price_note: "Harga paket foto produk. Produk dikirim ke studio sebelum sesi.",
			option_groups: [{
				code: "paket",
				label: "Jumlah foto",
				select_type: "single",
				required: true,
				options: [
					{
						code: "3foto",
						label: "3 foto",
						price_delta: 0,
						delta_basis: "order",
						is_default: true
					},
					{
						code: "5foto",
						label: "5 foto",
						price_delta: 8e4,
						delta_basis: "order"
					},
					{
						code: "10foto",
						label: "10 foto",
						price_delta: 18e4,
						delta_basis: "order"
					}
				]
			}, {
				code: "tambahan",
				label: "Tambahan",
				select_type: "multi",
				required: false,
				options: [
					{
						code: "model",
						label: "Model / props",
						price_delta: 15e4,
						delta_basis: "order"
					},
					{
						code: "styling",
						label: "Art direction & styling",
						price_delta: 1e5,
						delta_basis: "order"
					},
					{
						code: "rush",
						label: "Selesai 2 hari",
						price_delta: 5e4,
						delta_basis: "order"
					}
				]
			}]
		},
		{
			id: "lain",
			name: "Belum tahu butuh apa",
			blurb: "Ceritakan kebutuhanmu secara singkat, kami bantu susun spesifikasinya.",
			category: "other",
			pricing_model: "flat",
			unit_label: "",
			price_from: 0,
			min_price: 0,
			min_qty: 1,
			max_qty: 1e4,
			round_to: 0,
			min_area_m2: 1,
			requires_file: false,
			days: 3,
			sort: 18,
			active: true,
			price_note: "Kebutuhan khusus. Admin akan mengonfirmasi harga dan jadwal setelah brief masuk.",
			option_groups: []
		}
	];
	INITIAL_PROMOS = [{
		id: "promo-1",
		code: "HEMAT10",
		description: "Diskon 10% untuk semua layanan desain dan cetak (maks. Rp75.000)",
		type: "percent",
		value: 10,
		min_order: 1e5,
		max_discount: 75e3,
		active: true,
		used_count: 14
	}, {
		id: "promo-2",
		code: "DESAIN50",
		description: "Potongan langsung Rp50.000 untuk transaksi minimal Rp250.000",
		type: "fixed",
		value: 5e4,
		min_order: 25e4,
		max_discount: null,
		active: true,
		used_count: 6
	}];
	INITIAL_REVIEWS = [
		{
			id: "rev-1",
			order_code: "INT-281126001",
			name: "Yogi D.",
			role: "Pemilik Usaha Kuliner",
			rating: 5,
			comment: "Hasil rapi dan cepat, komunikasi enak dan spesifikasi cetak sesuai dengan hitungan di awal.",
			approved: true,
			created_at: "2026-11-28T10:15:00.000Z"
		},
		{
			id: "rev-2",
			order_code: "INT-291126002",
			name: "Raka Pratama",
			role: "Koordinator Event Kampus",
			rating: 5,
			comment: "Spanduk flexi dan X-Banner tepat waktu sebelum hari H. Warna hasil cetak akurat.",
			approved: true,
			created_at: "2026-11-29T14:20:00.000Z"
		},
		{
			id: "rev-3",
			order_code: "INT-301126001",
			name: "Nadia Kusuma",
			role: "Founder Brand Skincare Lokal",
			rating: 5,
			comment: "Desain kemasan dan stiker vinyl sangat presisi. Link pelacakan memudahkan tim memantau progres.",
			approved: true,
			created_at: "2026-11-30T09:40:00.000Z"
		}
	];
	INITIAL_ORDERS = [
		{
			id: 1,
			code: "INT-011226001",
			service_id: "logo",
			service_label: "Logo dan identitas",
			category: "design",
			name: "Raka Pratama",
			wa: "6281234567890",
			brief: "Rebranding kedai kopi artisan bernama Kopi Sumbu. Nuansa monokrom bersih dengan aksen tembaga.",
			file_link: "https://drive.google.com/drive/folders/kopi-sumbu-brief",
			qty: 1,
			width_cm: null,
			height_cm: null,
			unit_label: "paket",
			unit_rate: 25e4,
			subtotal: 6e5,
			discount_amount: 6e4,
			promo_code: "HEMAT10",
			price: 54e4,
			paid: true,
			payment_status: "approved",
			payment_proof_note: "BCA ref #88412 a.n. Raka Pratama",
			status: "dikerjakan",
			deadline_at: new Date(Date.now() + 1728e5).toISOString(),
			production_tasks: seedProductionTasks("logo", "design", 2),
			qc: emptyQcRecord("belum"),
			workflow: emptyWorkflow("INT-011226001", {
				designer: "Dinda",
				design_stage: "desain",
				design_note: "Konsep 1 monokrom + tembaga sedang difinalkan.",
				folder_url: "https://drive.google.com/drive/folders/kopi-sumbu-kerja",
				preflight_note: "Vektor AI, CMYK, teks sudah outline."
			}),
			admin_note: "Konsep 1 dan 2 sudah masuk tahap vektorisasi.",
			snapshot: {
				version: 1,
				mode: "flat",
				summary: "Paket desain: Standard — 3 konsep, 4× revisi\nTambahan: Panduan warna & tipografi",
				qty: null,
				unit: "unit",
				width_cm: null,
				height_cm: null,
				area_m2: null,
				rate: 25e4,
				base_amount: 25e4,
				lines: [
					{
						label: "Logo dan identitas",
						detail: "Harga paket dasar",
						amount: 25e4
					},
					{
						label: "Paket desain: Standard — 3 konsep, 4× revisi",
						detail: "+Rp200.000 sekali",
						amount: 2e5
					},
					{
						label: "Tambahan: Panduan warna & tipografi",
						detail: "+Rp150.000 sekali",
						amount: 15e4
					}
				],
				options: [{
					group: "paket",
					group_label: "Paket desain",
					code: "standard",
					label: "Standard — 3 konsep, 4× revisi",
					amount: 2e5
				}, {
					group: "tambahan",
					group_label: "Tambahan",
					code: "brandguide",
					label: "Panduan warna & tipografi",
					amount: 15e4
				}],
				subtotal: 6e5,
				min_adjustment: 0,
				rounding_adjustment: 0,
				total: 6e5
			},
			created_at: (/* @__PURE__ */ new Date(Date.now() - 2592e5)).toISOString(),
			updated_at: (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString()
		},
		{
			id: 2,
			code: "INT-011226002",
			service_id: "spanduk-flexi",
			service_label: "Spanduk Flexi",
			category: "print",
			name: "Nadia Kusuma",
			wa: "6281398765432",
			brief: "Spanduk grand opening booth pameran. Mata ayam tiap 50 cm keliling.",
			file_link: "https://drive.google.com/file/d/booth-banner-cmyk",
			qty: 6,
			width_cm: 300,
			height_cm: 200,
			unit_label: "m²",
			unit_rate: 25e3,
			subtotal: 204e3,
			discount_amount: 0,
			promo_code: "",
			price: 204e3,
			paid: false,
			payment_status: "pending_review",
			payment_proof_note: "Sudah transfer BCA Rp204.000 atas nama Nadia K.",
			payment_proof_at: (/* @__PURE__ */ new Date(Date.now() - 108e5)).toISOString(),
			status: "menunggu",
			deadline_at: new Date(Date.now() + 18e6).toISOString(),
			production_tasks: seedProductionTasks("spanduk-flexi", "print", 0),
			qc: emptyQcRecord("belum"),
			workflow: emptyWorkflow("INT-011226002", {
				designer: "Bagas",
				design_stage: "verifikasi",
				design_note: "Layout 300x200 cm, mata ayam 50 cm sudah siap dicek.",
				folder_url: "https://drive.google.com/drive/folders/booth-banner-kerja",
				preflight_note: "Resolusi 150 dpi, bleed 2 cm, mode CMYK."
			}),
			admin_note: "Menunggu verifikasi mutasi BCA sebelum masuk antrean mesin.",
			snapshot: {
				version: 1,
				mode: "area",
				summary: "Ukuran: 300 × 200 cm (6 m², tagih 6 m²)\nBahan: Flexi Korea 440gr — lebih tebal\nFinishing: Mata ayam",
				qty: 6,
				unit: "m²",
				width_cm: 300,
				height_cm: 200,
				area_m2: 6,
				rate: 25e3,
				base_amount: 15e4,
				lines: [
					{
						label: "Spanduk Flexi",
						detail: "6 m² × Rp25.000",
						amount: 15e4
					},
					{
						label: "Bahan: Flexi Korea 440gr — lebih tebal",
						detail: "+Rp7.000/m²",
						amount: 42e3
					},
					{
						label: "Finishing: Mata ayam",
						detail: "+Rp2.000/m²",
						amount: 12e3
					}
				],
				options: [{
					group: "bahan",
					group_label: "Bahan",
					code: "korea440",
					label: "Flexi Korea 440gr — lebih tebal",
					amount: 42e3
				}, {
					group: "finishing",
					group_label: "Finishing",
					code: "mata-ayam",
					label: "Mata ayam",
					amount: 12e3
				}],
				subtotal: 204e3,
				min_adjustment: 0,
				rounding_adjustment: 0,
				total: 204e3
			},
			created_at: (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString(),
			updated_at: (/* @__PURE__ */ new Date(Date.now() - 108e5)).toISOString()
		},
		{
			id: 3,
			code: "INT-301126001",
			service_id: "kaos-dtf",
			service_label: "Kaos Sablon DTF",
			category: "print",
			name: "Dimas Wijaya",
			wa: "6285711223344",
			brief: "Kaos panitia seminar teknologi warna hitam pekat, logo depan kiri dan tipografi besar di punggung.",
			file_link: "https://drive.google.com/drive/folders/kaos-panitia",
			qty: 12,
			width_cm: null,
			height_cm: null,
			unit_label: "pcs",
			unit_rate: 65e3,
			subtotal: 96e4,
			discount_amount: 5e4,
			promo_code: "DESAIN50",
			price: 91e4,
			paid: true,
			payment_status: "approved",
			status: "selesai",
			deadline_at: (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString(),
			production_tasks: seedProductionTasks("kaos-dtf", "print", 7),
			qc: {
				...emptyQcRecord("lolos"),
				note: "Warna, potong, dan mata ayam sudah diperiksa.",
				checked_at: "2026-12-01T09:30:00.000Z"
			},
			workflow: emptyWorkflow("INT-301126001", {
				designer: "Dinda",
				design_stage: "siap",
				design_note: "Mockup depan-belakang disetujui klien.",
				folder_url: "https://drive.google.com/drive/folders/kaos-panitia-kerja",
				preflight_note: "300 dpi, DTF mirror, ukuran cetak sesuai.",
				verified_at: (/* @__PURE__ */ new Date(Date.now() - 1728e5)).toISOString(),
				verified_by: "Yogi"
			}),
			admin_note: "Sudah dipacking dan diambil kurir.",
			snapshot: {
				version: 1,
				mode: "per_unit",
				summary: "Jumlah: 12 pcs\nUkuran kaos: L\nPosisi sablon: Depan + belakang\nBahan kaos: Cotton Combed 24s (lebih tebal)",
				qty: 12,
				unit: "pcs",
				width_cm: null,
				height_cm: null,
				area_m2: null,
				rate: 65e3,
				base_amount: 78e4,
				lines: [
					{
						label: "Kaos Sablon DTF",
						detail: "12 pcs × Rp65.000",
						amount: 78e4
					},
					{
						label: "Posisi sablon: Depan + belakang",
						detail: "+Rp10.000/pcs",
						amount: 12e4
					},
					{
						label: "Bahan kaos: Cotton Combed 24s (lebih tebal)",
						detail: "+Rp5.000/pcs",
						amount: 6e4
					}
				],
				options: [],
				subtotal: 96e4,
				min_adjustment: 0,
				rounding_adjustment: 0,
				total: 96e4
			},
			created_at: (/* @__PURE__ */ new Date(Date.now() - 432e6)).toISOString(),
			updated_at: (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString()
		},
		{
			id: 4,
			code: "INT-291126003",
			service_id: "kartu-nama",
			service_label: "Cetak Kartu Nama",
			category: "print",
			name: "Raka Pratama",
			wa: "6281234567890",
			brief: "Kartu nama tim sales dengan laminasi doff dan cetak bolak-balik.",
			file_link: "https://drive.google.com/file/d/kartu-nama-raka",
			qty: 4,
			width_cm: null,
			height_cm: null,
			unit_label: "box",
			unit_rate: 3e4,
			subtotal: 22e4,
			discount_amount: 0,
			promo_code: "",
			price: 22e4,
			paid: true,
			payment_status: "approved",
			status: "revisi",
			deadline_at: new Date(Date.now() + 864e5).toISOString(),
			production_tasks: seedProductionTasks("kartu-nama", "print", 3),
			qc: {
				...emptyQcRecord("rework"),
				note: "Margin QR terlalu mepet; layout perlu digeser 5 mm.",
				waste_qty: 2,
				waste_unit: "lembar",
				checked_at: "2026-11-30T14:10:00.000Z",
				rework_count: 1
			},
			workflow: emptyWorkflow("INT-291126003", {
				designer: "Bagas",
				design_stage: "revisi",
				design_note: "Geser margin QR 5 mm dan kirim proof v2.",
				folder_url: "https://drive.google.com/drive/folders/kartu-nama-kerja",
				preflight_note: "Ukuran jadi 90x55 mm, bleed 3 mm."
			}),
			admin_note: "Klien minta penyesuaian margin QR pada sisi belakang.",
			snapshot: {
				version: 1,
				mode: "per_unit",
				summary: "Jumlah: 4 box\nCetak sisi: 2 sisi\nBahan: Art Carton 260gr\nFinishing: Laminasi doff",
				qty: 4,
				unit: "box",
				width_cm: null,
				height_cm: null,
				area_m2: null,
				rate: 3e4,
				base_amount: 12e4,
				lines: [
					{
						label: "Cetak Kartu Nama",
						detail: "4 box × Rp30.000",
						amount: 12e4
					},
					{
						label: "Cetak sisi: 2 sisi",
						detail: "+Rp10.000/box",
						amount: 4e4
					},
					{
						label: "Finishing: Laminasi doff",
						detail: "+Rp15.000/box",
						amount: 6e4
					}
				],
				options: [],
				subtotal: 22e4,
				min_adjustment: 0,
				rounding_adjustment: 0,
				total: 22e4
			},
			created_at: (/* @__PURE__ */ new Date(Date.now() - 3456e5)).toISOString(),
			updated_at: (/* @__PURE__ */ new Date(Date.now() - 216e5)).toISOString()
		},
		{
			id: 5,
			code: "INT-281126002",
			service_id: "kemasan",
			service_label: "Kemasan dan label",
			category: "design",
			name: "Sinta Maharani",
			wa: "6287899001122",
			brief: "Desain pouch kopi 250gr 3 varian rasa (Gayo, Toraja, Kintamani) dengan dieline cetak.",
			file_link: "",
			qty: 1,
			width_cm: null,
			height_cm: null,
			unit_label: "paket",
			unit_rate: 3e5,
			subtotal: 625e3,
			discount_amount: 0,
			promo_code: "",
			price: 625e3,
			paid: true,
			payment_status: "approved",
			status: "selesai",
			deadline_at: (/* @__PURE__ */ new Date(Date.now() - 1728e5)).toISOString(),
			production_tasks: seedProductionTasks("kemasan", "print", 7),
			qc: emptyQcRecord("tidak_wajib"),
			workflow: emptyWorkflow("INT-281126002", {
				designer: "Dinda",
				design_stage: "tidak_wajib",
				design_note: "Master desain sudah diserahkan, tanpa produksi cetak.",
				folder_url: "https://drive.google.com/drive/folders/kemasan-master",
				preflight_note: "File master final, tidak perlu verifikasi produksi."
			}),
			admin_note: "Master PDF & AI dikirim via Drive.",
			snapshot: null,
			created_at: (/* @__PURE__ */ new Date(Date.now() - 5184e5)).toISOString(),
			updated_at: (/* @__PURE__ */ new Date(Date.now() - 1728e5)).toISOString()
		}
	];
}));
// src/lib/quiet-hours.ts
/** `HH:MM` 24 jam yang valid, atau `null`. */
function parseClock(value) {
	if (typeof value !== "string") return null;
	const match = value.trim().match(HHMM);
	if (!match) return null;
	return {
		hour: Number(match[1]),
		minute: Number(match[2])
	};
}
function isValidTimezone(value) {
	if (typeof value !== "string" || !value.trim()) return false;
	try {
		new Intl.DateTimeFormat("en-GB", { timeZone: value.trim() });
		return true;
	} catch {
		return false;
	}
}
/** Jam dan menit lokal pada zona tertentu. */
function localClock(now, timeZone) {
	try {
		const parts = new Intl.DateTimeFormat("en-GB", {
			timeZone,
			hour: "2-digit",
			minute: "2-digit",
			hour12: false
		}).formatToParts(now);
		const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
		const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
		return {
			hour: hour % 24,
			minute
		};
	} catch {
		return {
			hour: now.getUTCHours(),
			minute: now.getUTCMinutes()
		};
	}
}
/**
* Apakah `now` berada di dalam jam tenang.
*
* - Rentang biasa (07:00 → 21:00) memakai 07:00 ≤ t < 21:00.
* - Rentang melewati tengah malam (21:00 → 07:00) memakai t ≥ 21:00 atau t < 07:00.
* - Jam mulai sama dengan jam selesai berarti **tidak ada** jam tenang, bukan
*   "sepanjang hari" — itu jebakan yang membuat push mati diam-diam.
*/
function isWithinQuietHours(now, prefs) {
	if (!prefs.quiet_hours_enabled) return false;
	const start = parseClock(prefs.quiet_start ?? "21:00");
	const end = parseClock(prefs.quiet_end ?? "07:00");
	if (!start || !end) return false;
	const startMin = start.hour * 60 + start.minute;
	const endMin = end.hour * 60 + end.minute;
	if (startMin === endMin) return false;
	const { hour, minute } = localClock(now, isValidTimezone(prefs.timezone) ? prefs.timezone.trim() : DEFAULT_TIMEZONE);
	const nowMin = hour * 60 + minute;
	return startMin < endMin ? nowMin >= startMin && nowMin < endMin : nowMin >= startMin || nowMin < endMin;
}
/** Normalisasi masukan klien menjadi preferensi jam tenang yang aman. */
function sanitizeQuietHours(patch) {
	const next = {};
	if (typeof patch.quiet_hours_enabled === "boolean") next.quiet_hours_enabled = patch.quiet_hours_enabled;
	if (parseClock(patch.quiet_start)) next.quiet_start = String(patch.quiet_start).trim();
	if (parseClock(patch.quiet_end)) next.quiet_end = String(patch.quiet_end).trim();
	if (isValidTimezone(patch.timezone)) next.timezone = String(patch.timezone).trim();
	return next;
}
var DEFAULT_TIMEZONE, HHMM;
var init_quiet_hours = __esmMin((() => {
	/**
	* Jam tenang (quiet hours) untuk notifikasi push.
	*
	* Aturannya sederhana tetapi mudah salah: rentang jam tenang boleh melewati
	* tengah malam (mis. 21:00 → 07:00), dan zona waktunya harus zona pengguna,
	* bukan zona server. Vercel berjalan di UTC, jadi memakai jam server akan
	* membuat "jam tenang" meleset 7 jam untuk pelanggan di WIB.
	*/
	DEFAULT_TIMEZONE = "Asia/Jakarta";
	HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
}));
// src/lib/messages.ts
/** Bersihkan input: normalisasi baris baru, buang karakter kontrol, rapikan spasi berlebih. */
function normalizeMessageBody(value) {
	return String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function messageBodyError(value) {
	const body = normalizeMessageBody(value);
	if (body.length < 2) return "Tulis pesan minimal 2 karakter.";
	if (body.length > 2e3) return `Pesan maksimal ${MESSAGE_BODY_MAX.toLocaleString("id-ID")} karakter.`;
	return null;
}
/** Potongan pesan satu baris untuk notifikasi WhatsApp dan ringkasan. */
function messageSnippet(value, maxLength = 90) {
	const flat = String(value ?? "").replace(/\s+/g, " ").trim();
	if (!flat) return "";
	return flat.length > maxLength ? `${flat.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…` : flat;
}
var MESSAGE_BODY_MAX;
var init_messages = __esmMin((() => {
	MESSAGE_BODY_MAX = 2e3;
}));
// src/lib/proofs.ts
/** Rapikan URL proof: buang spasi/karakter kontrol dan tanda kurung pembungkus. */
function normalizeProofLink(value) {
	return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/^<|>$/g, "").trim();
}
function proofLinkError(value) {
	const link = normalizeProofLink(value);
	if (!link) return "Tempel link file proof desain (Google Drive atau URL file lainnya).";
	if (link.length > 2048) return `Link proof maksimal ${PROOF_LINK_MAX.toLocaleString("id-ID")} karakter.`;
	let url;
	try {
		url = new URL(link);
	} catch {
		return "Link proof tidak valid. Sertakan alamat lengkap, misalnya https://drive.google.com/…";
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") return "Link proof harus diawali http:// atau https://.";
	if (!url.hostname.includes(".")) return "Alamat link proof tidak valid.";
	return null;
}
function normalizeProofNote(value) {
	return String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function proofNoteError(value) {
	if (normalizeProofNote(value).length > 1200) return `Catatan proof maksimal ${PROOF_NOTE_MAX.toLocaleString("id-ID")} karakter.`;
	return null;
}
function normalizeProofFeedback(value) {
	return String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
}
function proofFeedbackError(value) {
	const feedback = normalizeProofFeedback(value);
	if (feedback.length < 3) return "Tulis alasan revisi minimal 3 karakter agar studio paham.";
	if (feedback.length > 1e3) return `Catatan revisi maksimal ${PROOF_FEEDBACK_MAX.toLocaleString("id-ID")} karakter.`;
	return null;
}
function nextProofVersion(proofs) {
	return proofs.reduce((max, proof) => Math.max(max, Number(proof.version) || 0), 0) + 1;
}
function latestProof(proofs) {
	return proofs.reduce((latest, proof) => {
		if (!latest) return proof;
		return Number(proof.version) > Number(latest.version) ? proof : latest;
	}, null);
}
function formatProofPublishedWhatsApp(input) {
	const note = String(input.note ?? "").replace(/\s+/g, " ").trim();
	return [
		`Halo ${input.name}, proof desain v${input.version} untuk pesanan ${input.code} sudah siap ditinjau.`,
		note ? `Catatan studio: ${note.slice(0, 240)}` : "",
		`File proof: ${input.link}`,
		`Setujui atau minta revisi di ${input.siteUrl}/lacak/${input.code}`
	].filter(Boolean).join("\n");
}
function formatProofDecisionWhatsApp(input) {
	const feedback = String(input.feedback ?? "").replace(/\s+/g, " ").trim();
	return [
		input.decision === "approve" ? `Proof v${input.version} pesanan ${input.code} DISETUJUI ${input.name}.` : `Pelanggan ${input.name} meminta revisi proof v${input.version} pesanan ${input.code}.`,
		feedback ? `Catatan pelanggan: ${feedback.slice(0, 400)}` : "",
		`Buka panel admin: ${input.siteUrl}/admin`
	].filter(Boolean).join("\n");
}
var PROOF_LINK_MAX, PROOF_NOTE_MAX, PROOF_FEEDBACK_MAX;
var init_proofs = __esmMin((() => {
	PROOF_LINK_MAX = 2048;
	PROOF_NOTE_MAX = 1200;
	PROOF_FEEDBACK_MAX = 1e3;
}));
// src/lib/pickup.ts
function toPositiveInt(value) {
	const n = Math.floor(Number(value));
	return Number.isFinite(n) && n > 0 ? n : 0;
}
function cleanNote(value) {
	return String(value ?? "").trim().slice(0, 300);
}
/** Normalisasi data lama/rusak tanpa melempar. */
function normalizePickup(raw) {
	const source = raw && typeof raw === "object" ? raw : {};
	const historyRaw = Array.isArray(source.history) ? source.history : [];
	const history = [];
	for (const item of historyRaw) {
		if (!item || typeof item !== "object") continue;
		const entry = item;
		const qty = toPositiveInt(entry.qty);
		if (qty === 0) continue;
		history.push({
			qty,
			at: String(entry.at ?? ""),
			by: String(entry.by ?? ""),
			note: cleanNote(entry.note)
		});
	}
	const summed = history.reduce((total, entry) => total + entry.qty, 0);
	return {
		handed: Math.max(toPositiveInt(source.handed), summed),
		history
	};
}
/** Sisa item yang belum diserahkan (tidak pernah negatif). */
function remainingPickup(pickup, totalQty) {
	const total = Math.max(0, Math.floor(Number(totalQty) || 0));
	const handed = normalizePickup(pickup).handed;
	return Math.max(0, total - handed);
}
/** Pesan kesalahan bila penyerahan tidak boleh dilakukan. */
function pickupError(pickup, qty, totalQty, actor) {
	const add = Math.floor(Number(qty));
	if (!Number.isFinite(add) || add <= 0) return "Jumlah yang diserahkan harus lebih dari 0.";
	if (!String(actor ?? "").trim()) return "Petugas penyerahan wajib diketahui.";
	const remaining = remainingPickup(pickup, Math.max(0, Math.floor(Number(totalQty) || 0)));
	if (remaining === 0) return "Semua item pesanan ini sudah diserahkan.";
	if (add > remaining) return `Jumlah melebihi sisa: hanya ${remaining} item yang belum diserahkan.`;
	return null;
}
/**
* Tambahkan penyerahan baru. Mengembalikan record baru atau pesan kesalahan.
* Tidak pernah memutasi input.
*/
function applyPickup(pickup, qty, totalQty, actor, note, at = (/* @__PURE__ */ new Date()).toISOString()) {
	const error = pickupError(pickup, qty, totalQty, actor);
	if (error) return error;
	const current = normalizePickup(pickup);
	const entry = {
		qty: Math.floor(Number(qty)),
		at,
		by: String(actor).trim(),
		note: cleanNote(note)
	};
	return {
		handed: current.handed + entry.qty,
		history: [entry, ...current.history]
	};
}
var init_pickup = __esmMin((() => {}));
// src/lib/inventory.ts
function calculateInventoryBalance(current, type, quantity) {
	if (!Number.isFinite(current) || current < 0 || !Number.isFinite(quantity) || quantity <= 0) return null;
	const next = current + (type === "in" ? quantity : -quantity);
	if (next < 0 || !Number.isFinite(next)) return null;
	return {
		previous: current,
		next
	};
}
function validateInventoryOrderReference(type, value) {
	if (value === void 0 || value === null || value === "") return {
		orderCode: null,
		error: null
	};
	if (type !== "out") return {
		orderCode: null,
		error: "Pesanan hanya dapat ditautkan ke transaksi stok keluar."
	};
	if (typeof value !== "string" || !isValidCode(value)) return {
		orderCode: null,
		error: "Kode pesanan terkait tidak valid."
	};
	return {
		orderCode: normalizeCode(value),
		error: null
	};
}
function validateInventoryItemInput(input) {
	if (typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 100) return "Nama bahan wajib diisi (maksimal 100 karakter).";
	if (!INVENTORY_CATEGORIES.some((category) => category.value === input.category)) return "Kategori bahan tidak valid.";
	if (typeof input.unit !== "string" || !input.unit.trim() || input.unit.trim().length > 20) return "Satuan wajib diisi (maksimal 20 karakter).";
	const minimum = Number(input.minimum_quantity);
	if (!Number.isFinite(minimum) || minimum < 0 || minimum > 1e9) return "Batas stok minimum harus berupa angka nol atau lebih.";
	return null;
}
var INVENTORY_CATEGORIES;
var init_inventory = __esmMin((() => {
	INVENTORY_CATEGORIES = [
		{
			value: "media",
			label: "Media & bahan cetak"
		},
		{
			value: "ink",
			label: "Tinta"
		},
		{
			value: "paper",
			label: "Kertas"
		},
		{
			value: "finishing",
			label: "Finishing"
		},
		{
			value: "other",
			label: "Lainnya"
		}
	];
}));
// src/lib/phone-mask.ts
/** Normalisasi ke bentuk 62... agar 08..., 62..., dan +62 ... dibandingkan sama. */
function normalisasiNomor(nilai) {
	const digits = String(nilai ?? "").replace(/\D/g, "");
	if (digits.startsWith("62")) return digits;
	if (digits.startsWith("0")) return `62${digits.slice(1)}`;
	return digits;
}
/** Nomor seluler Indonesia: 628[1-9]..., panjang wajar 10-15 digit. */
function nomorSeluler(nilai) {
	const digits = normalisasiNomor(nilai);
	return digits.length >= 10 && digits.length <= 15 && /^628[1-9]/.test(digits);
}
function maskPhone(value) {
	const digits = String(value ?? "").replace(/\D/g, "");
	if (digits.length <= 4) return "****";
	return `***${digits.slice(-4)}`;
}
function maskPhonesInText(text) {
	if (!text) return text;
	return String(text).replace(KANDIDAT, (cocok) => nomorSeluler(cocok) ? maskPhone(cocok) : cocok);
}
var KANDIDAT;
var init_phone_mask = __esmMin((() => {
	/**
	* Penyamaran nomor telepon untuk log teknis.
	*
	* Nomor telepon pelanggan tidak boleh bocor ke log. Modul ini menyediakan
	* fungsi penyamaran yang menyisakan beberapa digit terakhir saja, plus
	* deteksi nomor telepon di dalam teks bebas untuk disamarkan.
	*
	* Kandidat angka hanya disamarkan bila benar-benar nomor seluler Indonesia
	* (`62 8xx` setelah normalisasi) dan berdiri sendiri - tidak menempel pada
	* huruf atau tanda hubung. Tanpa syarat itu, kode pesanan seperti
	* `INT-0812260012` (12 digit, diawali `08`) ikut tersamar dan menghilangkan
	* jejak yang justru dibutuhkan audit.
	*/
	/** Kandidat deret angka; batas kiri/kanan menolak potongan dari kode seperti INT-... */
	KANDIDAT = /(?<![\w-])\+?\d[\d\s\-()]{6,}\d(?![\w-])/g;
}));
// src/lib/rbac.ts
function isRoleKey(value) {
	return typeof value === "string" && ROLE_KEYS.includes(value);
}
function roleHasPermission(role, permission) {
	return ROLE_PERMISSIONS[role].includes(permission);
}
function rolesHavePermission(roles, permission) {
	return roles.some((r) => roleHasPermission(r, permission));
}
function getPermissionsForRoles(roles) {
	const normalized = roles.map((r) => normalizeRole(r)).filter((r) => Boolean(r));
	const set = /* @__PURE__ */ new Set();
	for (const role of normalized) for (const p of ROLE_PERMISSIONS[role]) set.add(p);
	return Array.from(set);
}
/** Normalisasi role legacy (admin token lama / string bebas) ke RoleKey. */
function normalizeRole(value) {
	if (typeof value !== "string") return null;
	const upper = value.trim().toUpperCase();
	if (isRoleKey(upper)) return upper;
	if (upper === "ADMIN" || upper === "STAFF") return "ADMIN";
	if (upper === "OWNER" || upper === "PEMILIK") return "OWNER";
	return null;
}
var ROLE_KEYS, ALL, ROLE_PERMISSIONS;
var init_rbac = __esmMin((() => {
	/**
	* Fondasi RBAC (Phase 1 roadmap PMS).
	*
	* Role berasal dari server/database. Konstanta ini hanya definisi stabil
	* untuk dipakai UI + server; tidak memberi akses dengan sendirinya.
	*/
	ROLE_KEYS = [
		"OWNER",
		"ADMIN",
		"DESIGNER",
		"PRODUCTION",
		"INVENTORY_QC",
		"FIELD_TEAM"
	];
	ALL = [
		"dashboard:own",
		"dashboard:all",
		"tools:creative",
		"spk:draft",
		"spk:submit",
		"order:review",
		"payment:confirm",
		"design:final_check",
		"production:view_queue",
		"production:update",
		"inventory:manage",
		"qc:manage",
		"pickup:manage",
		"field:view",
		"field:update",
		"whatsapp:send",
		"reviews:manage",
		"customers:followup",
		"users:manage",
		"settings:manage",
		"config:view",
		"config:draft",
		"config:publish",
		"config:approve_critical",
		"config:rollback",
		"billing:collect",
		"hr:manage",
		"wage_rules:manage",
		"payroll:view_own",
		"payroll:view_all",
		"payroll:manage",
		"payroll:approve"
	];
	ROLE_PERMISSIONS = {
		OWNER: ALL,
		ADMIN: [
			"dashboard:own",
			"order:review",
			"payment:confirm",
			"production:view_queue",
			"field:view",
			"field:update",
			"whatsapp:send",
			"reviews:manage",
			"customers:followup",
			"payroll:view_own"
		],
		DESIGNER: [
			"dashboard:own",
			"tools:creative",
			"spk:draft",
			"spk:submit",
			"design:final_check",
			"production:view_queue",
			"payroll:view_own"
		],
		PRODUCTION: [
			"dashboard:own",
			"production:view_queue",
			"production:update",
			"payroll:view_own"
		],
		INVENTORY_QC: [
			"dashboard:own",
			"production:view_queue",
			"inventory:manage",
			"qc:manage",
			"pickup:manage",
			"whatsapp:send",
			"payroll:view_own"
		],
		FIELD_TEAM: [
			"dashboard:own",
			"field:view",
			"field:update",
			"payroll:view_own"
		]
	};
}));
// src/lib/customer-followup.ts
function isCustomerFollowUpOutcome(value) {
	return typeof value === "string" && FOLLOW_UP_OUTCOMES.includes(value);
}
function parseNextFollowUpAt(raw, now) {
	if (raw === null || raw === void 0) return {
		ok: true,
		value: null
	};
	const text = String(raw).trim();
	if (!text) return {
		ok: true,
		value: null
	};
	const dateOnly = DATE_ONLY_RE.exec(text);
	if (dateOnly) {
		const year = Number(dateOnly[1]);
		const month = Number(dateOnly[2]);
		const day = Number(dateOnly[3]);
		const utcMs = Date.UTC(year, month - 1, day);
		const date = new Date(utcMs);
		if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return {
			ok: false,
			error: "Tanggal follow-up berikutnya tidak valid."
		};
		if (text < new Date(now.getTime()).toISOString().slice(0, 10)) return {
			ok: false,
			error: "Tanggal follow-up berikutnya tidak boleh di masa lalu."
		};
		return {
			ok: true,
			value: date.toISOString()
		};
	}
	const parsedMs = Date.parse(text);
	if (!Number.isFinite(parsedMs)) return {
		ok: false,
		error: "Tanggal follow-up berikutnya tidak valid."
	};
	if (parsedMs < now.getTime() - 6e4) return {
		ok: false,
		error: "Tanggal follow-up berikutnya tidak boleh di masa lalu."
	};
	return {
		ok: true,
		value: new Date(parsedMs).toISOString()
	};
}
/** Validasi + normalisasi input formulir follow-up; dipakai klien dan server. */
function parseCustomerFollowUpInput(input, now = /* @__PURE__ */ new Date()) {
	const source = input && typeof input === "object" ? input : {};
	const outcome = source.outcome;
	if (!isCustomerFollowUpOutcome(outcome)) return {
		ok: false,
		error: "Pilih hasil follow-up yang valid."
	};
	const rawNote = source.note;
	const note = rawNote === null || rawNote === void 0 ? "" : String(rawNote).trim();
	if (note.length > 280) return {
		ok: false,
		error: `Catatan follow-up maksimal 280 karakter.`
	};
	const next = parseNextFollowUpAt(source.nextFollowUpAt ?? source.next_follow_up_at, now);
	if (!next.ok) return next;
	return {
		ok: true,
		value: {
			outcome,
			note,
			nextFollowUpAt: next.value
		}
	};
}
var FOLLOW_UP_OUTCOMES, FOLLOW_UP_OUTCOME_META, DATE_ONLY_RE;
var init_customer_followup = __esmMin((() => {
	FOLLOW_UP_OUTCOMES = [
		"terhubung",
		"minat",
		"tidak_terjawab",
		"tidak_minat"
	];
	FOLLOW_UP_OUTCOME_META = {
		terhubung: {
			id: "terhubung",
			label: "Terhubung",
			hint: "Sudah bicara langsung dengan pelanggan.",
			tone: "neutral"
		},
		minat: {
			id: "minat",
			label: "Minat order",
			hint: "Minta penawaran atau siap membuat pesanan.",
			tone: "success"
		},
		tidak_terjawab: {
			id: "tidak_terjawab",
			label: "Belum dijawab",
			hint: "Pesan terkirim, belum ada balasan.",
			tone: "warning"
		},
		tidak_minat: {
			id: "tidak_minat",
			label: "Tidak minat",
			hint: "Minta tidak dihubungi lagi.",
			tone: "danger"
		}
	};
	FOLLOW_UP_OUTCOMES.map((id) => FOLLOW_UP_OUTCOME_META[id]);
	DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
}));
// src/lib/procurement.ts
function normalizeSupplierInput(input) {
	const rawWa = String(input.wa ?? "").trim();
	const lead = Number(input.lead_days ?? 0);
	return {
		name: String(input.name ?? "").trim(),
		contact_name: String(input.contact_name ?? "").trim(),
		wa: rawWa ? normalizeWA(rawWa) || rawWa.replace(/\D/g, "") : "",
		email: String(input.email ?? "").trim().toLowerCase(),
		address: String(input.address ?? "").trim(),
		lead_days: Number.isFinite(lead) ? Math.round(lead) : 0,
		materials: String(input.materials ?? "").trim(),
		shop_url: String(input.shop_url ?? "").trim(),
		notes: String(input.notes ?? "").trim()
	};
}
function validateSupplierInput(input) {
	const values = normalizeSupplierInput(input);
	if (!values.name) return "Nama pemasok wajib diisi.";
	if (values.name.length > 100) return "Nama pemasok maksimal 100 karakter.";
	if (values.contact_name.length > 100) return "Nama kontak maksimal 100 karakter.";
	if (values.wa && !normalizeWA(values.wa)) return "Nomor WhatsApp pemasok tidak valid.";
	if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return "Alamat email pemasok tidak valid.";
	if (values.email.length > 160) return "Email pemasok maksimal 160 karakter.";
	if (values.address.length > 240) return "Alamat pemasok maksimal 240 karakter.";
	if (values.materials.length > 160) return "Daftar bahan maksimal 160 karakter.";
	if (values.shop_url) try {
		const url = new URL(values.shop_url);
		if (url.protocol !== "http:" && url.protocol !== "https:") return "Link toko harus http(s).";
	} catch {
		return "Link toko online tidak valid.";
	}
	if (values.notes.length > 300) return "Catatan pemasok maksimal 300 karakter.";
	if (!Number.isInteger(values.lead_days) || values.lead_days < 0 || values.lead_days > 90) return "Estimasi hari kirim harus 0 sampai 90 hari.";
	return null;
}
/** Sisa barang yang belum diterima pada satu baris PO. */
function remainingPurchaseOrderQuantity(line) {
	return roundQuantity(Math.max(line.quantity - (Number(line.received_quantity) || 0), 0));
}
/** Validasi form penerimaan. Tanpa input, seluruh sisa PO diterima sekaligus. */
function normalizePurchaseOrderReceipts(order, raw) {
	const remaining = new Map(order.lines.map((line) => [line.item_id, {
		name: line.item_name,
		quantity: remainingPurchaseOrderQuantity(line)
	}]));
	if (raw === void 0 || raw === null) {
		const receipts = [...remaining.entries()].filter(([, info]) => info.quantity > 0).map(([itemId, info]) => ({
			item_id: itemId,
			quantity: info.quantity
		}));
		return receipts.length > 0 ? {
			receipts,
			error: null
		} : {
			receipts: [],
			error: "Semua barang pada PO ini sudah diterima."
		};
	}
	if (!Array.isArray(raw) || raw.length === 0) return {
		receipts: [],
		error: "Isi minimal satu jumlah penerimaan barang."
	};
	const seen = /* @__PURE__ */ new Set();
	const receipts = [];
	for (const value of raw) {
		if (!value || typeof value !== "object") return {
			receipts: [],
			error: "Baris penerimaan tidak valid."
		};
		const row = value;
		const itemId = String(row.item_id ?? "").trim();
		const line = remaining.get(itemId);
		if (!line) return {
			receipts: [],
			error: "Ada bahan yang tidak termasuk dalam PO ini."
		};
		if (seen.has(itemId)) return {
			receipts: [],
			error: `Bahan ${line.name} muncul lebih dari sekali.`
		};
		seen.add(itemId);
		const quantity = roundQuantity(Number(row.quantity));
		if (!Number.isFinite(quantity) || quantity <= 0) return {
			receipts: [],
			error: `Jumlah diterima ${line.name} harus lebih dari nol.`
		};
		if (quantity > line.quantity) return {
			receipts: [],
			error: `Jumlah diterima ${line.name} melebihi sisa PO (${line.quantity}).`
		};
		receipts.push({
			item_id: itemId,
			quantity
		});
	}
	return receipts.length > 0 ? {
		receipts,
		error: null
	} : {
		receipts: [],
		error: "Isi minimal satu jumlah penerimaan barang."
	};
}
function calculatePurchaseOrderTotal(lines) {
	return lines.reduce((sum, line) => sum + Math.round(line.quantity * line.unit_cost), 0);
}
function roundQuantity(value) {
	if (!Number.isFinite(value)) return 0;
	return Math.round(value * 1e3) / 1e3;
}
function normalizePurchaseOrderLines(raw, items) {
	if (!Array.isArray(raw) || raw.length === 0) return {
		lines: [],
		error: "Tambahkan minimal satu bahan untuk dipesan."
	};
	if (raw.length > 30) return {
		lines: [],
		error: "Satu PO maksimal berisi 30 baris bahan."
	};
	const byId = new Map(items.filter((item) => item.active).map((item) => [item.id, item]));
	const seen = /* @__PURE__ */ new Set();
	const lines = [];
	for (const value of raw) {
		if (!value || typeof value !== "object") return {
			lines: [],
			error: "Baris bahan tidak valid."
		};
		const row = value;
		const itemId = String(row.item_id ?? "").trim();
		const item = byId.get(itemId);
		if (!item) return {
			lines: [],
			error: "Ada bahan yang tidak aktif atau tidak ditemukan."
		};
		if (seen.has(itemId)) return {
			lines: [],
			error: `Bahan ${item.name} muncul lebih dari sekali.`
		};
		seen.add(itemId);
		const quantity = roundQuantity(Number(row.quantity));
		if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e6) return {
			lines: [],
			error: `Jumlah ${item.name} harus lebih dari nol.`
		};
		const unitCost = Number(row.unit_cost ?? 0);
		if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1e12) return {
			lines: [],
			error: `Harga satuan ${item.name} tidak valid.`
		};
		lines.push({
			item_id: item.id,
			item_name: item.name,
			unit: item.unit,
			quantity,
			received_quantity: 0,
			unit_cost: Math.round(unitCost)
		});
	}
	return {
		lines,
		error: null
	};
}
function validatePurchaseOrderInput(input) {
	if (!String(input.supplier_id ?? "").trim()) return "Pilih pemasok untuk pesanan pembelian ini.";
	if (String(input.note ?? "").trim().length > 300) return "Catatan PO maksimal 300 karakter.";
	const expected = String(input.expected_at ?? "").trim();
	if (expected) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(expected)) return "Tanggal perkiraan tiba tidak valid.";
		const parsed = /* @__PURE__ */ new Date(`${expected}T00:00:00Z`);
		if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== expected) return "Tanggal perkiraan tiba tidak valid.";
	}
	return null;
}
var init_procurement = __esmMin((() => {}));
// src/lib/config-registry.ts
function getConfigDefinition(key) {
	return DEFINITIONS_BY_KEY.get(key);
}
/**
* Kontrol akses domain konfigurasi di backend.
* Saat ini hanya OWNER yang memegang config:view/config:draft/config:publish.
*/
function canAccessConfigDomain(roles, domain) {
	if (rolesHavePermission(roles, "config:view") || rolesHavePermission(roles, "settings:manage")) return true;
	if (domain === "payroll" || domain === "hr") return rolesHavePermission(roles, "payroll:manage") || rolesHavePermission(roles, "hr:manage");
	return false;
}
function validateConfigValue(def, value) {
	if (def.lockedGuardrail && def.validation.requiredTrue && value !== true) return {
		ok: false,
		error: `Guardrail wajib "${def.label}" (${def.key}) dikunci sistem dan tidak dapat dinonaktifkan.`
	};
	switch (def.valueType) {
		case "boolean":
			if (typeof value !== "boolean") return {
				ok: false,
				error: "Nilai harus berupa boolean (true/false)."
			};
			if (def.validation.requiredTrue && value !== true) return {
				ok: false,
				error: "Pengaturan wajib ini tidak boleh bernilai false."
			};
			return {
				ok: true,
				value
			};
		case "integer": {
			const n = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(n) || !Number.isInteger(n)) return {
				ok: false,
				error: "Nilai harus berupa bilangan bulat."
			};
			if (def.validation.min !== void 0 && n < def.validation.min) return {
				ok: false,
				error: `Nilai minimal ${def.validation.min}.`
			};
			if (def.validation.max !== void 0 && n > def.validation.max) return {
				ok: false,
				error: `Nilai maksimal ${def.validation.max}.`
			};
			return {
				ok: true,
				value: n
			};
		}
		case "decimal": {
			const n = typeof value === "number" ? value : Number(value);
			if (!Number.isFinite(n)) return {
				ok: false,
				error: "Nilai harus berupa angka valid."
			};
			if (def.validation.min !== void 0 && n < def.validation.min) return {
				ok: false,
				error: `Nilai minimal ${def.validation.min}.`
			};
			if (def.validation.max !== void 0 && n > def.validation.max) return {
				ok: false,
				error: `Nilai maksimal ${def.validation.max}.`
			};
			return {
				ok: true,
				value: Math.round(n * 1e4) / 1e4
			};
		}
		case "string":
		case "time": {
			if (typeof value !== "string") return {
				ok: false,
				error: "Nilai harus berupa teks."
			};
			const trimmed = value.trim();
			if (FORBIDDEN_SCRIPT_PATTERN.test(trimmed)) return {
				ok: false,
				error: "Input mengandung pola skrip berbahaya yang ditolak sistem."
			};
			if (def.validation.minLength !== void 0 && trimmed.length < def.validation.minLength) return {
				ok: false,
				error: `Minimal ${def.validation.minLength} karakter.`
			};
			if (def.validation.maxLength !== void 0 && trimmed.length > def.validation.maxLength) return {
				ok: false,
				error: `Maksimal ${def.validation.maxLength} karakter.`
			};
			if (def.validation.pattern) {
				if (!new RegExp(def.validation.pattern).test(trimmed)) return {
					ok: false,
					error: "Format nilai tidak sesuai ketentuan."
				};
			}
			return {
				ok: true,
				value: trimmed
			};
		}
		case "enum":
			if (typeof value !== "string" || !def.validation.enumValues?.includes(value)) return {
				ok: false,
				error: `Pilihan tidak valid. Nilai yang diizinkan: ${(def.validation.enumValues ?? []).join(", ")}.`
			};
			return {
				ok: true,
				value
			};
		case "string_list": {
			if (!Array.isArray(value)) return {
				ok: false,
				error: "Nilai harus berupa daftar teks."
			};
			const maxItems = def.validation.maxItems ?? 100;
			if (value.length > maxItems) return {
				ok: false,
				error: `Maksimal ${maxItems} item.`
			};
			const cleaned = [];
			for (const item of value) {
				if (typeof item !== "string") return {
					ok: false,
					error: "Setiap item harus berupa teks."
				};
				const trimmed = item.trim();
				if (FORBIDDEN_SCRIPT_PATTERN.test(trimmed)) return {
					ok: false,
					error: "Daftar mengandung pola skrip berbahaya."
				};
				if (trimmed) cleaned.push(trimmed.slice(0, 200));
			}
			return {
				ok: true,
				value: cleaned
			};
		}
		case "json": return {
			ok: false,
			error: "Tipe json bebas tidak didukung tanpa skema khusus."
		};
	}
}
function matchesScope(version, ctx) {
	const companyId = ctx.companyId ?? "default";
	if (version.scope_type === "global") return true;
	if (version.company_id !== companyId) return false;
	if (version.scope_type === "company") return true;
	if (version.scope_type === "location") return Boolean(ctx.locationId) && version.location_id === ctx.locationId;
	if (version.scope_type === "department") return Boolean(ctx.departmentId) && version.scope_id === ctx.departmentId;
	if (version.scope_type === "grade") return Boolean(ctx.gradeId) && version.scope_id === ctx.gradeId;
	return false;
}
/**
* Resolusi konfigurasi deterministik:
* system_default -> company -> location -> department -> grade
* hanya memakai versi berstatus `published` dan aktif pada tanggal `at`.
*/
function resolveEffectiveConfig(key, versions, ctx = {}) {
	const def = getConfigDefinition(key);
	if (!def) throw new Error(`Config key tidak terdaftar di registry: ${key}`);
	const atMs = ctx.at ? new Date(ctx.at).getTime() : Date.now();
	const candidates = versions.filter((v) => {
		if (v.config_key !== key || v.status !== "published") return false;
		const fromMs = new Date(v.effective_from).getTime();
		const untilMs = v.effective_until ? new Date(v.effective_until).getTime() : Number.POSITIVE_INFINITY;
		if (!Number.isFinite(fromMs) || fromMs > atMs || atMs >= untilMs) return false;
		return matchesScope(v, ctx);
	});
	for (const scope of SCOPE_PRECEDENCE) {
		const matched = candidates.filter((v) => v.scope_type === scope).sort((a, b) => {
			const diffFrom = new Date(b.effective_from).getTime() - new Date(a.effective_from).getTime();
			return diffFrom !== 0 ? diffFrom : b.version_number - a.version_number;
		})[0];
		if (matched) return {
			key,
			value: matched.value_json,
			source: matched.scope_type,
			versionId: matched.id,
			versionNumber: matched.version_number,
			effectiveFrom: matched.effective_from
		};
	}
	return {
		key,
		value: def.defaultValue,
		source: "system_default",
		versionId: null,
		versionNumber: 0,
		effectiveFrom: null
	};
}
function fnv1a32(input, seed) {
	let h = seed >>> 0;
	for (let i = 0; i < input.length; i += 1) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619) >>> 0;
	}
	return h.toString(16).padStart(8, "0");
}
/** Hash deterministik 64-bit murni JS agar config-registry aman di browser & server. */
function hashConfigValue(value) {
	const serialized = JSON.stringify(value ?? null);
	return `${fnv1a32(serialized, 0x811c9dc5)}${fnv1a32(serialized, 0x9e3779b9)}`;
}
function computeConfigDiff(before, after) {
	const beforeHash = hashConfigValue(before);
	const afterHash = hashConfigValue(after);
	return {
		changed: beforeHash !== afterHash,
		before,
		after,
		beforeHash,
		afterHash
	};
}
function checkEffectiveWindowOverlap(candidate, existingPublished) {
	const cStart = new Date(candidate.effective_from).getTime();
	const cEnd = candidate.effective_until ? new Date(candidate.effective_until).getTime() : Number.POSITIVE_INFINITY;
	for (const row of existingPublished) {
		if (row.id === candidate.id || row.status !== "published") continue;
		if (row.config_key !== candidate.config_key || row.company_id !== candidate.company_id || row.location_id !== candidate.location_id || row.scope_type !== candidate.scope_type || row.scope_id !== candidate.scope_id) continue;
		const rStart = new Date(row.effective_from).getTime();
		const rEnd = row.effective_until ? new Date(row.effective_until).getTime() : Number.POSITIVE_INFINITY;
		if (rStart === cStart || rStart > cStart && rStart < cEnd || cStart > rStart && cStart < rEnd) return row;
	}
	return null;
}
function checkPublishEligibility(input) {
	const { def, draft, roles, existingPublished } = input;
	if (def.lockedGuardrail) return {
		ok: false,
		status: 403,
		error: `Pengaturan "${def.label}" adalah guardrail wajib sistem dan tidak boleh diubah dari Control Center.`
	};
	if (!def.allowedScopes.includes(draft.scope_type)) return {
		ok: false,
		status: 400,
		error: `Scope "${draft.scope_type}" tidak diizinkan untuk ${def.key}.`
	};
	const valueCheck = validateConfigValue(def, draft.value_json);
	if (!valueCheck.ok) return {
		ok: false,
		status: 400,
		error: valueCheck.error
	};
	if (def.riskLevel === "critical") {
		if (!rolesHavePermission(roles, "config:approve_critical")) return {
			ok: false,
			status: 403,
			error: "Konfigurasi berisiko CRITICAL memerlukan izin config:approve_critical."
		};
		if (!draft.reason.trim() || draft.reason.trim().length < 5) return {
			ok: false,
			status: 400,
			error: "Perubahan CRITICAL wajib menyertakan alasan minimal 5 karakter."
		};
		if (!draft.source_document.trim()) return {
			ok: false,
			status: 400,
			error: "Perubahan CRITICAL wajib menyertakan nomor/URL dokumen sumber resmi."
		};
	} else if (def.riskLevel === "high") {
		if (!rolesHavePermission(roles, "config:publish")) return {
			ok: false,
			status: 403,
			error: "Izin config:publish diperlukan."
		};
		if (!draft.reason.trim() || draft.reason.trim().length < 5) return {
			ok: false,
			status: 400,
			error: "Perubahan HIGH wajib menyertakan alasan minimal 5 karakter."
		};
	} else if (!rolesHavePermission(roles, "config:publish")) return {
		ok: false,
		status: 403,
		error: "Izin config:publish diperlukan."
	};
	const overlap = checkEffectiveWindowOverlap(draft, existingPublished);
	if (overlap && new Date(overlap.effective_from).getTime() === new Date(draft.effective_from).getTime()) return {
		ok: false,
		status: 409,
		error: `Tanggal efektif bertabrakan dengan versi aktif v${overlap.version_number} (${overlap.effective_from}). Gunakan tanggal efektif berbeda.`
	};
	return { ok: true };
}
/**
* Simulasi dampak read-only sebelum publish (Bab 57).
* Tidak pernah mengubah pesanan, invoice, stok, atau payroll nyata.
*/
function simulateConfigImpact(input) {
	const sampleOrder = input.sampleOrderTotal ?? 5e5;
	const sampleSalary = input.sampleBaseSalary ?? 3533412;
	const examples = [];
	let summary = "Perubahan berlaku untuk transaksi/proses baru sesuai tanggal efektif.";
	if (input.key === "billing.dp_min_percent") {
		const bPct = Number(input.before) || 0;
		const aPct = Number(input.after) || 0;
		examples.push({
			label: `DP minimum untuk order Rp${sampleOrder.toLocaleString("id-ID")}`,
			before: `Rp${Math.round(sampleOrder * bPct / 100).toLocaleString("id-ID")} (${bPct}%)`,
			after: `Rp${Math.round(sampleOrder * aPct / 100).toLocaleString("id-ID")} (${aPct}%)`
		});
		summary = "Hanya memengaruhi order baru; order & DP yang sudah tercatat tidak berubah.";
	} else if (input.key === "payroll.overtime_divisor") {
		const bDiv = Math.max(1, Number(input.before) || 173);
		const aDiv = Math.max(1, Number(input.after) || 173);
		examples.push({
			label: `Upah sejam lembur (gaji dasar Rp${sampleSalary.toLocaleString("id-ID")})`,
			before: `Rp${Math.round(sampleSalary / bDiv).toLocaleString("id-ID")}/jam`,
			after: `Rp${Math.round(sampleSalary / aDiv).toLocaleString("id-ID")}/jam`
		});
		summary = "Hanya berlaku untuk periode payroll baru sesuai tanggal efektif; payroll terkunci tetap utuh.";
	} else if (input.key === "payroll.tenure_increase_rate_pct") {
		const bRate = Number(input.before) || 0;
		const aRate = Number(input.after) || 0;
		examples.push({
			label: `Usulan kenaikan 1 tahun masa kerja (gaji Rp${sampleSalary.toLocaleString("id-ID")})`,
			before: `+Rp${Math.round(sampleSalary * bRate / 100).toLocaleString("id-ID")} (${bRate}%)`,
			after: `+Rp${Math.round(sampleSalary * aRate / 100).toLocaleString("id-ID")} (${aRate}%)`
		});
		summary = "Menjadi usulan pada siklus review berikutnya dan tetap memerlukan persetujuan manusia.";
	} else if (input.key === "billing.reminder_days_before_due") {
		examples.push({
			label: "Jadwal reminder otomatis",
			before: `H-${String(input.before)} sebelum jatuh tempo`,
			after: `H-${String(input.after)} sebelum jatuh tempo`
		});
		summary = "Tidak langsung mengirim ulang reminder lama secara massal tanpa preview & konfirmasi.";
	} else examples.push({
		label: input.key,
		before: String(input.before ?? "-"),
		after: String(input.after ?? "-")
	});
	return {
		summary,
		appliesToExistingTransactions: false,
		examples
	};
}
/** Export backup konfigurasi non-secret saja (Bab 56). */
function extractNonSecretConfigExport(definitions, versions) {
	const safeDefKeys = new Set(definitions.filter((d) => !d.sensitive).map((d) => d.key));
	return {
		exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
		definitions: definitions.filter((d) => !d.sensitive),
		publishedVersions: versions.filter((v) => safeDefKeys.has(v.config_key) && v.status === "published")
	};
}
var UNSUPPORTED_CAPABILITIES, CONFIG_DEFINITIONS, DEFINITIONS_BY_KEY, FORBIDDEN_SCRIPT_PATTERN, SCOPE_PRECEDENCE, VersionedConfigCache;
var init_config_registry = __esmMin((() => {
	init_rbac();
	/**
	* Daftar kapabilitas yang secara eksplisit memerlukan pengembangan kode,
	* bukan tombol palsu di Owner Control Center (Blueprint v4 Bab 46.1 & 48.1).
	*/
	UNSUPPORTED_CAPABILITIES = [
		{
			id: "new_payment_provider",
			area: "Integrasi",
			title: "Tambah payment gateway baru (di luar Midtrans / transfer manual)",
			reason: "Belum didukung — perlu pengembangan adaptor API, verifikasi signature webhook, dan uji idempotency."
		},
		{
			id: "custom_code_formula",
			area: "Rule Builder",
			title: "Menjalankan JavaScript, SQL, HTML bebas, atau webhook arbitrer",
			reason: "Dilarang demi keamanan. Gunakan Rule Builder allowlist deterministik."
		},
		{
			id: "fingerprint_hardware",
			area: "HR & Absensi",
			title: "Integrasi langsung mesin fingerprint merek tertentu",
			reason: "Belum didukung — perlu pengembangan adaptor impor/API perangkat setelah modul absensi aktif."
		},
		{
			id: "auto_bank_payout",
			area: "Payroll",
			title: "Auto-transfer payroll langsung ke rekening karyawan",
			reason: "Belum didukung — payroll tetap memerlukan preview, approval, lock periode, dan bukti transfer manual."
		},
		{
			id: "wa_business_webhook_auto",
			area: "Notifikasi",
			title: "Template resmi Meta WhatsApp Business & automasi penuh multi-kanal",
			reason: "Belum didukung penuh — perlu persetujuan template Meta dan secret provider di server."
		}
	];
	CONFIG_DEFINITIONS = [
		{
			key: "company.name",
			domain: "company",
			label: "Nama Badan Usaha / Studio",
			valueType: "string",
			defaultValue: "in.torma",
			validation: {
				minLength: 2,
				maxLength: 100
			},
			allowedScopes: ["company"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Nama resmi studio yang muncul pada nota, invoice, dan portal pelanggan.",
			helpText: "Perubahan berlaku langsung untuk dokumen baru; snapshot lama tidak berubah."
		},
		{
			key: "company.timezone",
			domain: "company",
			label: "Zona Waktu Operasional",
			valueType: "enum",
			defaultValue: "Asia/Pontianak",
			validation: { enumValues: [
				"Asia/Pontianak",
				"Asia/Jakarta",
				"Asia/Makassar",
				"Asia/Jayapura"
			] },
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Zona waktu tampilan deadline, absensi, dan laporan cabang.",
			helpText: "Database tetap menyimpan timestamp dalam UTC."
		},
		{
			key: "company.operating_hours_label",
			domain: "company",
			label: "Jam Operasional Studio",
			valueType: "string",
			defaultValue: "Senin–Sabtu, 08:30–17:30 WIB",
			validation: {
				minLength: 4,
				maxLength: 120
			},
			allowedScopes: ["company", "location"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Teks jam buka yang ditampilkan ke pelanggan.",
			helpText: "Dapat diatur berbeda per cabang."
		},
		{
			key: "billing.dp_min_percent",
			domain: "billing",
			label: "Persentase DP Minimum",
			valueType: "integer",
			defaultValue: 50,
			validation: {
				min: 0,
				max: 100
			},
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Persentase uang muka minimum sebelum pesanan dapat dilepas ke produksi.",
			unit: "%",
			helpText: "0% hanya berlaku bila perusahaan mengizinkan termin kredit yang disetujui."
		},
		{
			key: "billing.payment_terms_days",
			domain: "billing",
			label: "Termin Jatuh Tempo Default",
			valueType: "integer",
			defaultValue: 7,
			validation: {
				min: 0,
				max: 90
			},
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jumlah hari jatuh tempo invoice untuk pelanggan termin.",
			unit: "hari",
			helpText: "Invoice yang sudah terbit tetap menyimpan tanggal jatuh tempo aslinya."
		},
		{
			key: "billing.reminder_days_before_due",
			domain: "billing",
			label: "Reminder Sebelum Jatuh Tempo",
			valueType: "integer",
			defaultValue: 2,
			validation: {
				min: 0,
				max: 30
			},
			allowedScopes: ["company"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "H-berapa hari reminder penagihan sopan dibuat sebelum jatuh tempo.",
			unit: "hari",
			helpText: "Perubahan tidak langsung mengirim ulang reminder lama secara massal."
		},
		{
			key: "billing.max_discount_percent_admin",
			domain: "billing",
			label: "Batas Diskon Maksimum Admin",
			valueType: "integer",
			defaultValue: 10,
			validation: {
				min: 0,
				max: 50
			},
			allowedScopes: ["company", "location"],
			riskLevel: "high",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Diskon di atas batas ini memerlukan persetujuan Owner.",
			unit: "%",
			helpText: "Perubahan berisiko tinggi: wajib alasan & audit."
		},
		{
			key: "order.sla_warning_hours",
			domain: "order",
			label: "Ambang Peringatan SLA",
			valueType: "integer",
			defaultValue: 72,
			validation: {
				min: 6,
				max: 720
			},
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Batas jam menjelang deadline ketika desain belum siap diberi peringatan.",
			unit: "jam",
			helpText: "Contoh: 72 jam = 3 hari sebelum target selesai."
		},
		{
			key: "order.sla_critical_hours",
			domain: "order",
			label: "Ambang Kritis Verifikasi SLA",
			valueType: "integer",
			defaultValue: 24,
			validation: {
				min: 1,
				max: 168
			},
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Batas jam menjelang deadline ketika antrean verifikasi masuk prioritas kritis.",
			unit: "jam",
			helpText: "Harus lebih kecil dari ambang peringatan SLA."
		},
		{
			key: "design.default_revision_quota",
			domain: "design",
			label: "Kuota Revisi Proof Default",
			valueType: "integer",
			defaultValue: 3,
			validation: {
				min: 0,
				max: 20
			},
			allowedScopes: ["company"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jumlah revisi desain default pada tautan ACC baru.",
			unit: "kali",
			helpText: "Proof yang sudah terbit tetap memakai kuota snapshot awalnya."
		},
		{
			key: "production.daily_capacity",
			domain: "production",
			label: "Kapasitas Pesanan Harian Studio",
			valueType: "integer",
			defaultValue: 6,
			validation: {
				min: 1,
				max: 500
			},
			allowedScopes: ["company", "location"],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Acuan jumlah pesanan/SPK per hari untuk estimasi antrean & express.",
			unit: "order/hari",
			helpText: "Dapat dibedakan per cabang."
		},
		{
			key: "inventory.reorder_lead_days",
			domain: "inventory",
			label: "Lead Time Restock Default",
			valueType: "integer",
			defaultValue: 3,
			validation: {
				min: 0,
				max: 60
			},
			allowedScopes: ["company", "location"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Estimasi waktu kedatangan bahan default bila pemasok belum memiliki nilai sendiri.",
			unit: "hari",
			helpText: "Dipakai untuk saran restock dan peringatan stok menipis."
		},
		{
			key: "notifications.quiet_hours_start",
			domain: "notifications",
			label: "Mulai Jam Tenang Notifikasi",
			valueType: "time",
			defaultValue: "21:00",
			validation: { pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
			allowedScopes: ["company", "location"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jam mulai penahanan push/pengingat non-darurat.",
			helpText: "Format 24 jam HH:mm."
		},
		{
			key: "notifications.quiet_hours_end",
			domain: "notifications",
			label: "Selesai Jam Tenang Notifikasi",
			valueType: "time",
			defaultValue: "07:00",
			validation: { pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
			allowedScopes: ["company", "location"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jam berakhirnya penahanan notifikasi.",
			helpText: "Format 24 jam HH:mm."
		},
		{
			key: "hr.shift_start_time",
			domain: "hr",
			label: "Jam Masuk Kerja Standar",
			valueType: "string",
			defaultValue: "08:00",
			validation: { pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
			allowedScopes: [
				"company",
				"location",
				"department"
			],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jam mulai kerja harian (WIB) sebagai acuan status tepat waktu dan keterlambatan.",
			unit: "WIB",
			helpText: "Format 24 jam HH:mm, misalnya 08:00 atau 09:00."
		},
		{
			key: "hr.shift_end_time",
			domain: "hr",
			label: "Jam Pulang Kerja Standar",
			valueType: "string",
			defaultValue: "17:00",
			validation: { pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
			allowedScopes: [
				"company",
				"location",
				"department"
			],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jam selesai kerja harian (WIB) sebagai acuan pulang lebih awal.",
			unit: "WIB",
			helpText: "Format 24 jam HH:mm, misalnya 17:00 atau 18:00."
		},
		{
			key: "hr.break_duration_minutes",
			domain: "hr",
			label: "Durasi Istirahat Standar",
			valueType: "integer",
			defaultValue: 90,
			validation: {
				min: 0,
				max: 240
			},
			allowedScopes: [
				"company",
				"location",
				"department"
			],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jatah waktu istirahat harian karyawan (bawaan 90 menit / 1,5 jam). Fleksibel saat karyawan mencatat istirahat aktual.",
			unit: "menit",
			helpText: "Set 0 bila tidak memakai batas istirahat, atau 90 untuk 1,5 jam."
		},
		{
			key: "hr.late_tolerance_minutes",
			domain: "hr",
			label: "Toleransi Keterlambatan Absensi",
			valueType: "integer",
			defaultValue: 10,
			validation: {
				min: 0,
				max: 60
			},
			allowedScopes: [
				"company",
				"location",
				"department"
			],
			riskLevel: "medium",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Batas menit toleransi sebelum status kehadiran ditandai terlambat.",
			unit: "menit",
			helpText: "Keterlambatan tidak otomatis menjadi potongan gaji."
		},
		{
			key: "hr.annual_leave_days",
			domain: "hr",
			label: "Jatah Cuti Tahunan Bawaan",
			valueType: "integer",
			defaultValue: 12,
			validation: {
				min: 0,
				max: 365
			},
			allowedScopes: ["company", "department"],
			riskLevel: "low",
			requiresApproval: false,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Jatah cuti tahunan bawaan per karyawan bila belum ada saldo khusus di menu Cuti.",
			unit: "hari",
			helpText: "Saldo khusus per karyawan/tahun di menu HR & Payroll → Cuti akan mengalahkan nilai bawaan ini."
		},
		{
			key: "hr.salary_review_cycle_months",
			domain: "hr",
			label: "Siklus Review Gaji Berkala",
			valueType: "integer",
			defaultValue: 12,
			validation: {
				min: 3,
				max: 24
			},
			allowedScopes: ["company"],
			riskLevel: "high",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Interval peninjauan struktur & skala upah, masa kerja, dan performa.",
			unit: "bulan",
			helpText: "Hanya menghasilkan usulan review; perubahan gaji tetap butuh approval."
		},
		{
			key: "payroll.tenure_increase_rate_pct",
			domain: "payroll",
			label: "Tarif Kenaikan Masa Kerja / Tahun",
			valueType: "decimal",
			defaultValue: 1.5,
			validation: {
				min: 0,
				max: 10
			},
			allowedScopes: ["company", "grade"],
			riskLevel: "high",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Contoh kebijakan internal untuk usulan kenaikan per tahun masa kerja penuh.",
			unit: "%",
			helpText: "Bukan angka wajib UU; berlaku sebagai usulan dan hanya untuk periode baru."
		},
		{
			key: "payroll.tenure_increase_cap_pct",
			domain: "payroll",
			label: "Batas Akumulasi Kenaikan Masa Kerja",
			valueType: "decimal",
			defaultValue: 10,
			validation: {
				min: 0,
				max: 50
			},
			allowedScopes: ["company", "grade"],
			riskLevel: "high",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Batas akumulasi kenaikan masa kerja dalam grade yang sama.",
			unit: "%",
			helpText: "Mencegah gaji keluar dari rentang grade tanpa promosi."
		},
		{
			key: "payroll.max_cycle_increase_pct",
			domain: "payroll",
			label: "Batas Maksimal Kenaikan per Siklus",
			valueType: "decimal",
			defaultValue: 5,
			validation: {
				min: 0,
				max: 30
			},
			allowedScopes: ["company"],
			riskLevel: "high",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Batas gabungan usulan kenaikan masa kerja + merit sebelum promosi/penyesuaian hukum.",
			unit: "%",
			helpText: "Penyesuaian upah minimum wajib diproses terpisah."
		},
		{
			key: "payroll.overtime_divisor",
			domain: "payroll",
			label: "Pembagi Upah Sejam Lembur",
			valueType: "integer",
			defaultValue: 173,
			validation: {
				min: 100,
				max: 250
			},
			allowedScopes: ["company"],
			riskLevel: "critical",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Pembagi bulanan (upah pokok + tunjangan tetap) untuk menghitung upah lembur sejam.",
			helpText: "Acuan UU 27/2026: 173. Perubahan wajib menyertakan nomor/URL dasar hukum resmi."
		},
		{
			key: "payroll.micro_small_exception_verified",
			domain: "payroll",
			label: "Pengecualian Usaha Mikro/Kecil (Terverifikasi)",
			valueType: "boolean",
			defaultValue: false,
			validation: {},
			allowedScopes: ["company"],
			riskLevel: "critical",
			requiresApproval: true,
			lockedGuardrail: false,
			sensitive: false,
			editableWithoutDeploy: true,
			description: "Default nonaktif. Hanya boleh diaktifkan setelah klasifikasi usaha & kesepakatan tertulis diverifikasi ahli.",
			helpText: "Jangan mengaktifkan hanya karena badan usaha berbentuk CV."
		},
		{
			key: "security.audit_log.enabled",
			domain: "security",
			label: "Audit Log Wajib",
			valueType: "boolean",
			defaultValue: true,
			validation: { requiredTrue: true },
			allowedScopes: ["global"],
			riskLevel: "critical",
			requiresApproval: true,
			lockedGuardrail: true,
			sensitive: false,
			editableWithoutDeploy: false,
			description: "Mencatat seluruh aksi sensitif (harga, pembayaran, proof, QC, stok, role, konfigurasi).",
			helpText: "Dikunci sistem — tidak dapat dinonaktifkan oleh siapa pun."
		},
		{
			key: "security.proof_approval_gate.enabled",
			domain: "security",
			label: "Gerbang Persetujuan Proof Wajib",
			valueType: "boolean",
			defaultValue: true,
			validation: { requiredTrue: true },
			allowedScopes: ["global"],
			riskLevel: "critical",
			requiresApproval: true,
			lockedGuardrail: true,
			sensitive: false,
			editableWithoutDeploy: false,
			description: "Menolak penyelesaian SPK bila proof terbaru masih menunggu atau revisi.",
			helpText: "Dikunci sistem — tidak dapat dinonaktifkan melalui workflow/settings."
		},
		{
			key: "payroll.enforce_legal_minimum",
			domain: "security",
			label: "Validasi Upah Minimum Wajib",
			valueType: "boolean",
			defaultValue: true,
			validation: { requiredTrue: true },
			allowedScopes: ["global"],
			riskLevel: "critical",
			requiresApproval: true,
			lockedGuardrail: true,
			sensitive: false,
			editableWithoutDeploy: false,
			description: "Memblokir payroll yang berada di bawah UMK/UMP lokasi kerja yang berlaku.",
			helpText: "Dikunci sistem — tidak dapat dimatikan dari Owner Control Center."
		}
	];
	DEFINITIONS_BY_KEY = new Map(CONFIG_DEFINITIONS.map((def) => [def.key, def]));
	FORBIDDEN_SCRIPT_PATTERN = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b/i;
	SCOPE_PRECEDENCE = [
		"grade",
		"department",
		"location",
		"company",
		"global"
	];
	/** Cache in-memory ringan berbasis config_version (Bab 49.4). */
	VersionedConfigCache = class {
		constructor() {
			this.epoch = 0;
			this.entries = /* @__PURE__ */ new Map();
		}
		getVersionEpoch() {
			return this.epoch;
		}
		invalidate() {
			this.epoch += 1;
			this.entries.clear();
		}
		resolve(key, versions, ctx = {}) {
			const cacheKey = JSON.stringify({
				key,
				companyId: ctx.companyId ?? "default",
				locationId: ctx.locationId ?? "",
				departmentId: ctx.departmentId ?? "",
				gradeId: ctx.gradeId ?? "",
				at: ctx.at ? new Date(ctx.at).toISOString().slice(0, 13) : "now"
			});
			const hit = this.entries.get(cacheKey);
			if (hit && hit.epoch === this.epoch) return hit.result;
			const result = resolveEffectiveConfig(key, versions, ctx);
			this.entries.set(cacheKey, {
				epoch: this.epoch,
				result
			});
			return result;
		}
	};
}));
// src/lib/payroll-engine.ts
function toIntRupiah(value) {
	if (!Number.isFinite(value)) return 0;
	return Math.round(value);
}
/** Pilih aturan UMK/UMP aktif berdasarkan lokasi kerja & tanggal efektif. */
function resolveMinimumWageRule(rules, regencyCode, effectiveDate, options) {
	const sectorCode = options?.sectorCode ?? "";
	const chosen = rules.filter((r) => {
		if (r.regency_code !== regencyCode) return false;
		if (r.sector_code && r.sector_code !== sectorCode) return false;
		if (r.verification_status === "superseded") return false;
		if (r.valid_from > effectiveDate) return false;
		if (r.valid_to && r.valid_to < effectiveDate) return false;
		return true;
	}).sort((a, b) => {
		if (a.verification_status !== b.verification_status) return a.verification_status === "verified" ? -1 : 1;
		return b.valid_from.localeCompare(a.valid_from);
	})[0] ?? null;
	if (!chosen) return {
		rule: null,
		status: "MISSING"
	};
	if (chosen.verification_status !== "verified") return {
		rule: options?.requireVerified ? null : chosen,
		status: "NEEDS_VERIFICATION"
	};
	return {
		rule: chosen,
		status: "OK"
	};
}
/** Validasi aturan hukum UMK/UMP sebelum dipublikasikan sebagai `verified`. */
function validateWageMinimumRulePublish(rule) {
	if (!rule.regency_code?.trim() || !rule.regency_name?.trim()) return {
		ok: false,
		error: "Kode dan nama kabupaten/kota wajib diisi."
	};
	if (!Number.isInteger(rule.amount) || (rule.amount ?? -1) < 0) return {
		ok: false,
		error: "Nominal upah minimum harus berupa integer rupiah (>= 0)."
	};
	if (!rule.valid_from || !/^\d{4}-\d{2}-\d{2}$/.test(rule.valid_from)) return {
		ok: false,
		error: "Tanggal mulai berlaku wajib format YYYY-MM-DD."
	};
	if (rule.valid_to && rule.valid_to < rule.valid_from) return {
		ok: false,
		error: "Tanggal akhir berlaku tidak boleh lebih awal dari valid_from."
	};
	if (rule.verification_status === "verified") {
		if (!rule.decree_number?.trim()) return {
			ok: false,
			error: "Status verified wajib menyertakan nomor SK Gubernur (decree_number)."
		};
		if (!rule.source_document_url?.trim()) return {
			ok: false,
			error: "Status verified wajib menyertakan tautan/referensi dokumen sumber resmi."
		};
	}
	return { ok: true };
}
function completedMonthsBetween(startDate, asOfDate) {
	const s = /* @__PURE__ */ new Date(`${startDate}T00:00:00+07:00`);
	const a = /* @__PURE__ */ new Date(`${asOfDate}T00:00:00+07:00`);
	if (Number.isNaN(s.getTime()) || Number.isNaN(a.getTime()) || a < s) return 0;
	let months = (a.getUTCFullYear() - s.getUTCFullYear()) * 12 + (a.getUTCMonth() - s.getUTCMonth());
	if (a.getUTCDate() < s.getUTCDate()) months -= 1;
	return Math.max(0, months);
}
function validateEmploymentRules(input) {
	if (input.employmentType === "PKWT" && input.hasProbationFlag) return {
		ok: false,
		code: "PKWT_PROBATION_FORBIDDEN",
		error: "PKWT tidak boleh memiliki masa percobaan (batal demi hukum)."
	};
	if (input.employmentType === "PKWTT" && input.hasProbationFlag) {
		if (!input.hasWrittenContract) return {
			ok: false,
			code: "PROBATION_DOC_MISSING",
			error: "Masa percobaan PKWTT wajib dicantumkan secara tertulis."
		};
		if ((input.probationMonths ?? 0) > 3) return {
			ok: false,
			code: "PROBATION_DURATION_EXCEEDED",
			error: "Masa percobaan PKWTT maksimal 3 bulan."
		};
		if (input.positionSalary && input.probationSalary !== void 0) {
			const min75 = Math.ceil(input.positionSalary * .75);
			if (input.probationSalary < min75) return {
				ok: false,
				code: "PROBATION_SALARY_BELOW_75PCT",
				error: `Upah masa percobaan minimal 75% dari upah jabatan (Rp${min75.toLocaleString("id-ID")}).`
			};
		}
		if (input.applicableMinimumWage !== void 0 && input.probationSalary !== void 0 && input.probationSalary < input.applicableMinimumWage) return {
			ok: false,
			code: "PROBATION_SALARY_BELOW_UMK",
			error: `Upah masa percobaan tidak boleh di bawah upah minimum (Rp${input.applicableMinimumWage.toLocaleString("id-ID")}).`
		};
		if (input.socialSecurityEnrolled === false) return {
			ok: false,
			code: "PROBATION_BPJS_MISSING",
			error: "Pekerja dalam masa percobaan tetap wajib terdaftar jaminan sosial."
		};
	}
	if (input.employmentType === "APPRENTICESHIP") {
		const app = input.apprenticeship;
		if (!app || !app.hasWrittenAgreement) return {
			ok: false,
			code: "APPRENTICESHIP_AGREEMENT_MISSING",
			error: "Status pemagangan tidak boleh disahkan tanpa perjanjian pemagangan tertulis."
		};
		if (!app.hasMentor) return {
			ok: false,
			code: "APPRENTICESHIP_MENTOR_MISSING",
			error: "Program pemagangan wajib memiliki mentor."
		};
		if (!app.hasAllowance) return {
			ok: false,
			code: "APPRENTICESHIP_ALLOWANCE_MISSING",
			error: "Peserta pemagangan wajib menerima uang saku."
		};
		if (!app.hasWorkAccidentAndDeathCoverage) return {
			ok: false,
			code: "APPRENTICESHIP_COVERAGE_MISSING",
			error: "Peserta pemagangan wajib dilindungi jaminan kecelakaan kerja & kematian."
		};
		if (app.durationMonths > 6) return {
			ok: false,
			code: "APPRENTICESHIP_DURATION_EXCEEDED",
			error: "Durasi pemagangan maksimal 6 bulan sesuai ketentuan acuan."
		};
	}
	return { ok: true };
}
/**
* Validasi kelayakan upah minimum:
* - Masa kerja < 12 bulan: hanya upah pokok + tunjangan tetap yang dihitung.
*   Tunjangan tidak tetap (uang makan/transport hadir) TIDAK boleh menutup kekurangan UMK.
* - Jika ada komponen tidak tetap dan aturan UU mengharuskan pokok >= UMK,
*   set `requireBasicAtLeastMinimum: true`.
* - Masa kerja >= 12 bulan: mengarahkan ke struktur & skala upah (grade band).
*/
function validateMinimumWage(input) {
	if (!input.minimumRule) return {
		validationType: "LEGAL_MINIMUM_VALIDATION",
		ok: false,
		code: "UMK_RULE_MISSING",
		countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
		minimumRequired: 0,
		shortfall: 0,
		message: "Aturan UMK/UMP untuk lokasi kerja dan periode ini belum tersedia."
	};
	const verificationWarning = input.minimumRule.verification_status !== "verified" ? "NEEDS_VERIFICATION: nilai UMK masih draft dan wajib dicocokkan dengan SK Gubernur resmi." : void 0;
	if (input.tenureMonths >= 12) {
		if (!input.grade) return {
			validationType: "INTERNAL_PAY_SCALE_VALIDATION",
			ok: false,
			code: "SALARY_GRADE_REQUIRED",
			countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
			minimumRequired: input.minimumRule.amount,
			shortfall: 0,
			message: "Pekerja masa kerja >= 1 tahun wajib dipetakan ke grade & struktur/skala upah perusahaan.",
			verificationWarning
		};
		const band = (input.gradeBands ?? DEFAULT_GRADE_BANDS).find((b) => b.grade === input.grade);
		if (!band) return {
			validationType: "INTERNAL_PAY_SCALE_VALIDATION",
			ok: false,
			code: "SALARY_GRADE_UNKNOWN",
			countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
			minimumRequired: input.minimumRule.amount,
			shortfall: 0,
			message: `Grade "${input.grade}" tidak terdaftar dalam struktur skala upah.`,
			verificationWarning
		};
		const minBand = toIntRupiah(input.minimumRule.amount * band.minMultiplier);
		const maxBand = toIntRupiah(input.minimumRule.amount * band.maxMultiplier);
		const base = toIntRupiah(input.basicSalary + input.fixedAllowances);
		if (base < minBand) return {
			validationType: "INTERNAL_PAY_SCALE_VALIDATION",
			ok: false,
			code: "PAY_SCALE_BELOW_BAND",
			countedAmount: base,
			minimumRequired: minBand,
			shortfall: minBand - base,
			message: `Upah tetap di bawah batas bawah band ${band.grade} (kurang Rp${(minBand - base).toLocaleString("id-ID")}).`,
			verificationWarning
		};
		if (base > maxBand) return {
			validationType: "INTERNAL_PAY_SCALE_VALIDATION",
			ok: true,
			code: "PAY_SCALE_ABOVE_BAND_WARN",
			countedAmount: base,
			minimumRequired: minBand,
			shortfall: 0,
			message: `Upah tetap melampaui batas atas band ${band.grade} (Rp${maxBand.toLocaleString("id-ID")}); tinjau promosi grade.`,
			verificationWarning
		};
		return {
			validationType: "INTERNAL_PAY_SCALE_VALIDATION",
			ok: true,
			code: "OK",
			countedAmount: base,
			minimumRequired: minBand,
			shortfall: 0,
			message: `Sesuai struktur skala upah band ${band.grade}.`,
			verificationWarning
		};
	}
	if (input.microSmallVerifiedException) return {
		validationType: "LEGAL_MINIMUM_VALIDATION",
		ok: true,
		code: "MICRO_SMALL_EXCEPTION_VERIFIED",
		countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
		minimumRequired: input.minimumRule.amount,
		shortfall: 0,
		message: "Menggunakan pengecualian usaha mikro/kecil yang telah diverifikasi tertulis.",
		verificationWarning
	};
	const counted = input.requireBasicAtLeastMinimum && input.nonFixedAllowances > 0 ? toIntRupiah(input.basicSalary) : toIntRupiah(input.basicSalary + input.fixedAllowances);
	if (counted < input.minimumRule.amount) {
		const shortfall = input.minimumRule.amount - counted;
		return {
			validationType: "LEGAL_MINIMUM_VALIDATION",
			ok: false,
			code: "UPAH_MINIMUM_SHORTFALL",
			countedAmount: counted,
			minimumRequired: input.minimumRule.amount,
			shortfall,
			message: `UPAH_MINIMUM_SHORTFALL: ${input.requireBasicAtLeastMinimum && input.nonFixedAllowances > 0 ? "upah pokok" : "upah pokok + tunjangan tetap"} kurang Rp${shortfall.toLocaleString("id-ID")} dari ${input.minimumRule.minimum_type} ${input.minimumRule.regency_name} yang berlaku.`,
			verificationWarning
		};
	}
	return {
		validationType: "LEGAL_MINIMUM_VALIDATION",
		ok: true,
		code: "OK",
		countedAmount: counted,
		minimumRequired: input.minimumRule.amount,
		shortfall: 0,
		message: `Memenuhi ${input.minimumRule.minimum_type} ${input.minimumRule.regency_name}.`,
		verificationWarning
	};
}
/** Lembur sesuai UU 27/2026: hanya jam berstatus APPROVED_AND_VERIFIED. */
function calculateLegalOvertime(input) {
	const policy = input.policy ?? DEFAULT_SALARY_POLICY;
	const hourlyRate = toIntRupiah(Math.max(0, toIntRupiah(input.basicSalary + input.fixedAllowances)) / Math.max(1, policy.overtimeDivisor));
	let eligibleHours = 0;
	let excludedHours = 0;
	let firstHourPay = 0;
	let extraHoursPay = 0;
	let dailyOverLimit = false;
	for (const entry of input.entries) {
		const h = Math.max(0, Number(entry.hours) || 0);
		if (entry.status !== "APPROVED_AND_VERIFIED") {
			excludedHours += h;
			continue;
		}
		if (h > 4) dailyOverLimit = true;
		eligibleHours += h;
		const first = Math.min(1, h);
		const rest = Math.max(0, h - 1);
		firstHourPay += toIntRupiah(first * hourlyRate * policy.overtimeFirstHourMultiplier);
		extraHoursPay += toIntRupiah(rest * hourlyRate * policy.overtimeNextHourMultiplier);
	}
	let warning;
	if (dailyOverLimit) warning = "Terdapat entri lembur > 4 jam/hari; periksa batas ketentuan lembur.";
	else if (eligibleHours > 18) warning = "Total lembur > 18 jam/minggu; periksa batas ketentuan lembur.";
	return {
		hourlyRate,
		eligibleHours,
		excludedHours,
		firstHourPay,
		extraHoursPay,
		totalOvertimePay: firstHourPay + extraHoursPay,
		warning
	};
}
/**
* Hitung komponen payroll satu karyawan (tanpa auto-deduct cuti/sakit berhak upah).
* Porsi iuran pemberi kerja dipisahkan dari potongan pekerja.
*/
function calculatePayrollItem(input) {
	const workDays = Math.max(1, input.workingDaysInPeriod ?? 25);
	const unpaidDays = Math.max(0, input.unpaidAbsentDaysVerified ?? 0);
	const unpaidAbsenceDeduction = unpaidDays > 0 ? toIntRupiah((input.basicSalary + input.fixedAllowances) / workDays * unpaidDays) : 0;
	const grossPay = toIntRupiah(input.basicSalary + input.fixedAllowances + input.nonFixedAllowancesEarned + input.overtimePay + input.approvedCommission + input.approvedBonus + (input.otherEarnings ?? 0) + (input.approvedAdjustments ?? 0));
	const employeeDeductions = toIntRupiah(input.employeeSocialSecurityShare + input.incomeTaxWithholding + input.authorizedLoanRepayment + (input.otherLawfulDeductions ?? 0) + unpaidAbsenceDeduction);
	const takeHomePay = grossPay - employeeDeductions;
	const employerTotalCost = toIntRupiah(grossPay + input.employerSocialSecurityShare + (input.otherEmployerCosts ?? 0));
	return {
		employeeId: input.employeeId,
		periodKey: input.periodKey,
		grossPay,
		employeeDeductions,
		takeHomePay,
		employerTotalCost,
		bonusAmount: toIntRupiah(input.approvedBonus),
		thrSeparateAmount: toIntRupiah(input.thrSeparateAmount ?? 0),
		unpaidAbsenceDeduction,
		paidLeaveDeducted: false,
		policyVersion: input.policyVersion ?? "v3-default"
	};
}
/** Lindungi periode payroll yang sudah dikunci dari perubahan langsung (Bab 36.6). */
function assertPayrollEditable(status) {
	if (status === "LOCKED" || status === "PAYMENT_PROCESSING" || status === "PAID") return {
		ok: false,
		error: `Periode payroll berstatus ${status} terkunci. Gunakan adjustment periode berikutnya atau proses REOPENED_WITH_APPROVAL dengan audit.`
	};
	return { ok: true };
}
var SAMPLE_KALBAR_UMK_2027, DEFAULT_GRADE_BANDS, DEFAULT_SALARY_POLICY;
var init_payroll_engine = __esmMin((() => {
	/**
	* Data referensi awal Kalimantan Barat 2027 dari Blueprint Bab 32.2.
	* Status SENGAJA `draft` (NEEDS_VERIFICATION) sampai HR mencocokkan SK Gubernur resmi.
	*/
	SAMPLE_KALBAR_UMK_2027 = [
		{
			id: "umk-6102-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6102",
			regency_name: "Kabupaten Mempawah",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3533412,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		},
		{
			id: "umk-6104-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6104",
			regency_name: "Kabupaten Ketapang",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3837128,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		},
		{
			id: "umk-6171-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6171",
			regency_name: "Kota Pontianak",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3481574,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		},
		{
			id: "umk-6112-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6112",
			regency_name: "Kabupaten Kubu Raya",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3367918,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		},
		{
			id: "umk-6101-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6101",
			regency_name: "Kabupaten Sambas",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3455833,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		},
		{
			id: "umk-6172-2027",
			country_code: "ID",
			province_code: "61",
			province_name: "Kalimantan Barat",
			regency_code: "6172",
			regency_name: "Kota Singkawang",
			minimum_type: "UMK",
			sector_code: "",
			amount: 3563682,
			valid_from: "2027-01-01",
			valid_to: "2027-12-31",
			decree_number: "",
			source_document_url: "",
			verification_status: "draft"
		}
	];
	/** Rentang internal awal dari Blueprint Bab 34 (bukan ketentuan wajib pemerintah). */
	DEFAULT_GRADE_BANDS = [
		{
			grade: "G1",
			label: "Support",
			minMultiplier: 1,
			maxMultiplier: 1.05
		},
		{
			grade: "G2",
			label: "Junior",
			minMultiplier: 1.05,
			maxMultiplier: 1.12
		},
		{
			grade: "G3",
			label: "Skilled",
			minMultiplier: 1.12,
			maxMultiplier: 1.22
		},
		{
			grade: "G4",
			label: "Senior/Specialist",
			minMultiplier: 1.22,
			maxMultiplier: 1.4
		},
		{
			grade: "G5",
			label: "Team Lead",
			minMultiplier: 1.4,
			maxMultiplier: 1.6
		},
		{
			grade: "G6",
			label: "Supervisor/Manager",
			minMultiplier: 1.6,
			maxMultiplier: 1.9
		}
	];
	DEFAULT_SALARY_POLICY = {
		tenureRatePerYearPct: 1.5,
		tenureCapPct: 10,
		performanceRatesPct: {
			A: 3.5,
			B: 2.5,
			C: .5,
			D: 0
		},
		maxCycleIncreasePct: 5,
		overtimeDivisor: 173,
		overtimeFirstHourMultiplier: 1.5,
		overtimeNextHourMultiplier: 2
	};
}));
// server/lib/config-store.ts
/**
* Versioned Configuration Registry & UMK Repository (Blueprint v4 Bab 49, 53, 55, 56).
*
* - Mendukung PostgreSQL (termasuk PGlite uji via sqlOverride) dan cadangan JSON lokal.
* - Tidak pernah menyimpan secret/password/token ke JSON konfigurasi.
* - Setiap publish/rollback menulis `config_publish_events` dan `config_audit_logs`
*   secara append-only lalu meng-invalidate VersionedConfigCache.
*/
var config_store_exports = /* @__PURE__ */ __exportAll({
	configRepo: () => configRepo,
	ensureConfigSchema: () => ensureConfigSchema
});
async function ensureConfigSchema(sql) {
	await sql.query(`create table if not exists config_definitions (
    key text primary key,
    domain text not null,
    value_type text not null check (
      value_type in ('string', 'integer', 'decimal', 'boolean', 'enum', 'time', 'json', 'string_list')
    ),
    default_json jsonb not null default 'null'::jsonb,
    validation_json jsonb not null default '{}'::jsonb,
    allowed_scopes jsonb not null default '["global","company"]'::jsonb,
    risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
    requires_approval boolean not null default false,
    locked_guardrail boolean not null default false,
    sensitive boolean not null default false,
    editable_without_deploy boolean not null default true,
    description text not null default '',
    help_text text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create index if not exists config_definitions_domain_idx on config_definitions (domain)`);
	await sql.query(`create table if not exists config_versions (
    id text primary key,
    config_key text not null references config_definitions(key),
    company_id text not null default 'default',
    location_id text not null default '',
    scope_type text not null default 'company' check (
      scope_type in ('global', 'company', 'location', 'department', 'grade')
    ),
    scope_id text not null default 'default',
    value_json jsonb not null,
    version_number integer not null check (version_number >= 1),
    status text not null default 'draft' check (
      status in ('draft', 'published', 'superseded', 'rolled_back')
    ),
    effective_from timestamptz not null default now(),
    effective_until timestamptz,
    reason text not null default '',
    source_document text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    impact_summary_json jsonb not null default '{}'::jsonb,
    rolled_back_from_id text,
    created_by text not null,
    approved_by text,
    published_by text,
    created_at timestamptz not null default now(),
    approved_at timestamptz,
    published_at timestamptz,
    constraint config_versions_effective_window_check
      check (effective_until is null or effective_until > effective_from)
  )`);
	await sql.query(`create unique index if not exists config_versions_scope_number_key
      on config_versions (config_key, company_id, location_id, scope_type, scope_id, version_number)`);
	await sql.query(`create index if not exists config_versions_lookup_idx
      on config_versions (company_id, config_key, status, effective_from desc)`);
	await sql.query(`create table if not exists config_change_requests (
    id text primary key,
    version_id text not null references config_versions(id),
    config_key text not null references config_definitions(key),
    status text not null default 'draft' check (
      status in ('draft', 'pending_approval', 'approved', 'rejected', 'published', 'cancelled')
    ),
    reason text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    impact_summary_json jsonb not null default '{}'::jsonb,
    requested_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists config_approvals (
    id text primary key,
    change_request_id text not null references config_change_requests(id),
    approver text not null,
    decision text not null check (decision in ('approved', 'rejected')),
    comment text not null default '',
    auth_context text not null default 'session',
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists config_publish_events (
    id text primary key,
    version_id text not null references config_versions(id),
    config_key text not null references config_definitions(key),
    event_type text not null check (event_type in ('published', 'rollback', 'superseded')),
    actor text not null,
    environment text not null default 'development',
    outcome text not null default 'ok',
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists config_audit_logs (
    id bigserial primary key,
    config_key text not null,
    version_id text,
    action text not null,
    actor text not null,
    before_hash text not null default '',
    after_hash text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    reason text not null default '',
    correlation_id text not null default '',
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create index if not exists config_audit_logs_key_created_idx on config_audit_logs (config_key, created_at desc)`);
	await sql.query(`create table if not exists wage_minimum_rules (
    id text primary key,
    country_code text not null default 'ID',
    province_code text not null,
    province_name text not null,
    regency_code text not null,
    regency_name text not null,
    minimum_type text not null check (minimum_type in ('UMP', 'UMK', 'UMSP', 'UMSK')),
    sector_code text not null default '',
    amount bigint not null check (amount >= 0),
    valid_from date not null,
    valid_to date,
    decree_number text not null default '',
    source_document_url text not null default '',
    verification_status text not null default 'draft' check (
      verification_status in ('draft', 'verified', 'superseded')
    ),
    verified_by text,
    verified_at timestamptz,
    created_by text not null default 'system',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint wage_minimum_rules_window_check
      check (valid_to is null or valid_to >= valid_from),
    constraint wage_minimum_rules_verified_source_check
      check (
        verification_status <> 'verified'
        or (length(btrim(decree_number)) > 0 and length(btrim(source_document_url)) > 0)
      )
  )`);
	await sql.query(`create index if not exists wage_minimum_rules_lookup_idx
      on wage_minimum_rules (regency_code, minimum_type, verification_status, valid_from desc)`);
}
async function seedConfigDefinitions(sql) {
	for (const def of CONFIG_DEFINITIONS) await sql.query(`insert into config_definitions (
         key, domain, value_type, default_json, validation_json, allowed_scopes,
         risk_level, requires_approval, locked_guardrail, sensitive, editable_without_deploy,
         description, help_text
       ) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11,$12,$13)
       on conflict (key) do update set
         domain = excluded.domain,
         value_type = excluded.value_type,
         default_json = excluded.default_json,
         validation_json = excluded.validation_json,
         allowed_scopes = excluded.allowed_scopes,
         risk_level = excluded.risk_level,
         requires_approval = excluded.requires_approval,
         locked_guardrail = excluded.locked_guardrail,
         sensitive = excluded.sensitive,
         editable_without_deploy = excluded.editable_without_deploy,
         description = excluded.description,
         help_text = excluded.help_text,
         updated_at = now()`, [
		def.key,
		def.domain,
		def.valueType,
		JSON.stringify(def.defaultValue),
		JSON.stringify(def.validation),
		JSON.stringify(def.allowedScopes),
		def.riskLevel,
		def.requiresApproval,
		def.lockedGuardrail,
		def.sensitive,
		def.editableWithoutDeploy,
		def.description,
		def.helpText
	]);
}
function resolveLocalConfigPath() {
	const overrideDir = (process.env.INTORMA_DATA_DIR || "").trim();
	const dir = overrideDir ? path.resolve(overrideDir) : path.resolve(process.cwd(), ".data");
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	return path.join(dir, "intorma-config.json");
}
function readLocalConfig() {
	const file = resolveLocalConfigPath();
	if (!fs.existsSync(file)) return {
		versions: [],
		publishEvents: [],
		auditLogs: [],
		wageRules: SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }))
	};
	try {
		const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
		return {
			versions: Array.isArray(parsed.versions) ? parsed.versions : [],
			publishEvents: Array.isArray(parsed.publishEvents) ? parsed.publishEvents : [],
			auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
			wageRules: Array.isArray(parsed.wageRules) && parsed.wageRules.length > 0 ? parsed.wageRules : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }))
		};
	} catch {
		return {
			versions: [],
			publishEvents: [],
			auditLogs: [],
			wageRules: SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }))
		};
	}
}
function writeLocalConfig(state) {
	const file = resolveLocalConfigPath();
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
	fs.renameSync(tmp, file);
}
function mapVersionRow(row) {
	return {
		id: String(row.id),
		config_key: String(row.config_key),
		company_id: String(row.company_id ?? "default"),
		location_id: String(row.location_id ?? ""),
		scope_type: row.scope_type ?? "company",
		scope_id: String(row.scope_id ?? "default"),
		value_json: row.value_json,
		version_number: Number(row.version_number ?? 1),
		status: row.status,
		effective_from: new Date(String(row.effective_from)).toISOString(),
		effective_until: row.effective_until ? new Date(String(row.effective_until)).toISOString() : null,
		reason: String(row.reason ?? ""),
		source_document: String(row.source_document ?? ""),
		diff_json: row.diff_json ?? {},
		impact_summary_json: row.impact_summary_json ?? {},
		rolled_back_from_id: row.rolled_back_from_id ? String(row.rolled_back_from_id) : null,
		created_by: String(row.created_by ?? ""),
		approved_by: row.approved_by ? String(row.approved_by) : null,
		published_by: row.published_by ? String(row.published_by) : null,
		created_at: new Date(String(row.created_at)).toISOString(),
		approved_at: row.approved_at ? new Date(String(row.approved_at)).toISOString() : null,
		published_at: row.published_at ? new Date(String(row.published_at)).toISOString() : null
	};
}
function mapAuditRow(row) {
	return {
		id: String(row.id),
		config_key: String(row.config_key),
		version_id: row.version_id ? String(row.version_id) : null,
		action: String(row.action),
		actor: String(row.actor),
		before_hash: String(row.before_hash ?? ""),
		after_hash: String(row.after_hash ?? ""),
		diff_json: row.diff_json ?? {},
		reason: String(row.reason ?? ""),
		correlation_id: String(row.correlation_id ?? ""),
		created_at: new Date(String(row.created_at)).toISOString()
	};
}
function mapWageRow(row) {
	return {
		id: String(row.id),
		country_code: String(row.country_code ?? "ID"),
		province_code: String(row.province_code),
		province_name: String(row.province_name),
		regency_code: String(row.regency_code),
		regency_name: String(row.regency_name),
		minimum_type: row.minimum_type,
		sector_code: String(row.sector_code ?? ""),
		amount: Number(row.amount),
		valid_from: row.valid_from instanceof Date ? row.valid_from.toISOString().slice(0, 10) : String(row.valid_from).slice(0, 10),
		valid_to: row.valid_to ? row.valid_to instanceof Date ? row.valid_to.toISOString().slice(0, 10) : String(row.valid_to).slice(0, 10) : null,
		decree_number: String(row.decree_number ?? ""),
		source_document_url: String(row.source_document_url ?? ""),
		verification_status: row.verification_status,
		verified_by: row.verified_by ? String(row.verified_by) : null,
		verified_at: row.verified_at ? new Date(String(row.verified_at)).toISOString() : null
	};
}
async function listAllVersions() {
	const sql = await getReadyPgSql();
	if (!sql) return readLocalConfig().versions;
	await ensureConfigSchema(sql);
	return (await sql.query("select * from config_versions order by config_key asc, version_number desc")).map(mapVersionRow);
}
var configCache, configRepo;
var init_config_store = __esmMin((() => {
	init_config_registry();
	init_payroll_engine();
	init_store();
	configCache = new VersionedConfigCache();
	configRepo = {
		getCacheEpoch() {
			return configCache.getVersionEpoch();
		},
		invalidateCache() {
			configCache.invalidate();
		},
		async resolveValue(key, ctx = {}) {
			const versions = await listAllVersions();
			return configCache.resolve(key, versions, ctx);
		},
		async getSnapshot(roles, ctx = {}) {
			const visibleDefs = CONFIG_DEFINITIONS.filter((d) => canAccessConfigDomain(roles, d.domain));
			const visibleKeys = new Set(visibleDefs.map((d) => d.key));
			const sql = await getReadyPgSql();
			let allVersions;
			let auditLogs;
			let wageRules;
			if (!sql) {
				const local = readLocalConfig();
				allVersions = local.versions;
				auditLogs = local.auditLogs.slice(0, 100);
				wageRules = local.wageRules;
			} else {
				await ensureConfigSchema(sql);
				await seedConfigDefinitions(sql);
				const [vRows, aRows, wRows] = await Promise.all([
					sql.query("select * from config_versions order by created_at desc limit 500"),
					sql.query("select * from config_audit_logs order by created_at desc limit 100"),
					sql.query("select * from wage_minimum_rules order by regency_code asc, valid_from desc")
				]);
				allVersions = vRows.map(mapVersionRow);
				auditLogs = aRows.map(mapAuditRow);
				wageRules = wRows.length > 0 ? wRows.map(mapWageRow) : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }));
			}
			const effective = {};
			for (const def of visibleDefs) effective[def.key] = resolveEffectiveConfig(def.key, allVersions, ctx);
			return {
				cacheEpoch: configCache.getVersionEpoch(),
				definitions: visibleDefs,
				effective,
				versions: allVersions.filter((v) => visibleKeys.has(v.config_key)),
				auditLogs: auditLogs.filter((a) => visibleKeys.has(a.config_key) || a.config_key.startsWith("wage_rule.")),
				wageRules,
				unsupportedCapabilities: UNSUPPORTED_CAPABILITIES
			};
		},
		async createDraft(input) {
			const def = getConfigDefinition(input.key);
			if (!def) return {
				ok: false,
				status: 400,
				error: `Konfigurasi "${input.key}" belum didukung — perlu pengembangan schema registry.`
			};
			if (!canAccessConfigDomain(input.roles, def.domain)) return {
				ok: false,
				status: 403,
				error: "Akses ditolak untuk domain konfigurasi ini."
			};
			if (def.lockedGuardrail) return {
				ok: false,
				status: 403,
				error: `Guardrail wajib "${def.label}" dikunci sistem dan tidak dapat diubah dari Owner Control Center.`
			};
			const scopeType = input.scopeType ?? def.allowedScopes[0] ?? "company";
			if (!def.allowedScopes.includes(scopeType)) return {
				ok: false,
				status: 400,
				error: `Scope "${scopeType}" tidak diizinkan untuk ${def.key}.`
			};
			const valueCheck = validateConfigValue(def, input.value);
			if (!valueCheck.ok) return {
				ok: false,
				status: 400,
				error: valueCheck.error
			};
			const companyId = (input.companyId ?? "default").trim() || "default";
			const locationId = scopeType === "location" ? (input.locationId ?? "").trim() : "";
			const scopeId = scopeType === "location" ? locationId || "default" : (input.scopeId ?? companyId).trim() || "default";
			if (scopeType === "location" && !locationId) return {
				ok: false,
				status: 400,
				error: "locationId wajib diisi untuk scope location."
			};
			const effectiveFrom = input.effectiveFrom ? new Date(input.effectiveFrom).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
			const effectiveUntil = input.effectiveUntil ? new Date(input.effectiveUntil).toISOString() : null;
			if (Number.isNaN(new Date(effectiveFrom).getTime())) return {
				ok: false,
				status: 400,
				error: "Tanggal efektif tidak valid."
			};
			if (effectiveUntil && new Date(effectiveUntil).getTime() <= new Date(effectiveFrom).getTime()) return {
				ok: false,
				status: 400,
				error: "effectiveUntil harus setelah effectiveFrom."
			};
			const versions = await listAllVersions();
			const currentResolved = resolveEffectiveConfig(def.key, versions, {
				companyId,
				locationId: locationId || void 0,
				departmentId: scopeType === "department" ? scopeId : void 0,
				gradeId: scopeType === "grade" ? scopeId : void 0,
				at: effectiveFrom
			});
			const diff = computeConfigDiff(currentResolved.value, valueCheck.value);
			const impact = simulateConfigImpact({
				key: def.key,
				before: currentResolved.value,
				after: valueCheck.value
			});
			const maxVersion = versions.filter((v) => v.config_key === def.key && v.company_id === companyId && v.location_id === locationId && v.scope_type === scopeType && v.scope_id === scopeId).reduce((m, v) => Math.max(m, v.version_number), 0);
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const draft = {
				id: `cfg-${crypto.randomUUID()}`,
				config_key: def.key,
				company_id: companyId,
				location_id: locationId,
				scope_type: scopeType,
				scope_id: scopeId,
				value_json: valueCheck.value,
				version_number: maxVersion + 1,
				status: "draft",
				effective_from: effectiveFrom,
				effective_until: effectiveUntil,
				reason: String(input.reason ?? "").trim().slice(0, 500),
				source_document: String(input.sourceDocument ?? "").trim().slice(0, 500),
				diff_json: {
					before: diff.before,
					after: diff.after,
					changed: diff.changed
				},
				impact_summary_json: impact,
				rolled_back_from_id: null,
				created_by: input.actor,
				approved_by: null,
				published_by: null,
				created_at: now,
				approved_at: null,
				published_at: null
			};
			const auditEntry = {
				id: `ca-${crypto.randomUUID()}`,
				config_key: def.key,
				version_id: draft.id,
				action: "CONFIG_DRAFT_CREATED",
				actor: input.actor,
				before_hash: diff.beforeHash,
				after_hash: diff.afterHash,
				diff_json: draft.diff_json,
				reason: draft.reason,
				correlation_id: crypto.randomBytes(6).toString("hex"),
				created_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const local = readLocalConfig();
				local.versions.unshift(draft);
				local.auditLogs.unshift(auditEntry);
				writeLocalConfig(local);
				return {
					ok: true,
					draft,
					impact
				};
			}
			await ensureConfigSchema(sql);
			await seedConfigDefinitions(sql);
			await sql.transaction(async (tx) => {
				await tx.query(`insert into config_versions (
           id, config_key, company_id, location_id, scope_type, scope_id,
           value_json, version_number, status, effective_from, effective_until,
           reason, source_document, diff_json, impact_summary_json, created_by
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'draft',$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15)`, [
					draft.id,
					draft.config_key,
					draft.company_id,
					draft.location_id,
					draft.scope_type,
					draft.scope_id,
					JSON.stringify(draft.value_json),
					draft.version_number,
					draft.effective_from,
					draft.effective_until,
					draft.reason,
					draft.source_document,
					JSON.stringify(draft.diff_json),
					JSON.stringify(draft.impact_summary_json),
					draft.created_by
				]);
				await tx.query(`insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)`, [
					auditEntry.config_key,
					auditEntry.version_id,
					auditEntry.action,
					auditEntry.actor,
					auditEntry.before_hash,
					auditEntry.after_hash,
					JSON.stringify(auditEntry.diff_json),
					auditEntry.reason,
					auditEntry.correlation_id
				]);
			});
			return {
				ok: true,
				draft,
				impact
			};
		},
		async publishVersion(input) {
			const versions = await listAllVersions();
			const draft = versions.find((v) => v.id === input.versionId);
			if (!draft) return {
				ok: false,
				status: 404,
				error: "Versi konfigurasi tidak ditemukan."
			};
			if (draft.status !== "draft") return {
				ok: false,
				status: 409,
				error: `Hanya versi draft yang dapat dipublikasikan (status saat ini: ${draft.status}).`
			};
			const def = getConfigDefinition(draft.config_key);
			if (!def) return {
				ok: false,
				status: 400,
				error: "Definisi konfigurasi tidak dikenal."
			};
			const check = checkPublishEligibility({
				def,
				draft,
				roles: input.roles,
				existingPublished: versions.filter((v) => v.status === "published"),
				actor: input.actor
			});
			if (!check.ok) return check;
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const updated = {
				...draft,
				status: "published",
				approved_by: input.actor,
				approved_at: now,
				published_by: input.actor,
				published_at: now
			};
			const diff = computeConfigDiff(draft.diff_json.before, draft.value_json);
			const sql = await getReadyPgSql();
			if (!sql) {
				const local = readLocalConfig();
				local.versions = local.versions.map((v) => v.id === updated.id ? updated : v);
				local.publishEvents.unshift({
					id: `pe-${crypto.randomUUID()}`,
					version_id: updated.id,
					config_key: updated.config_key,
					event_type: "published",
					actor: input.actor,
					environment: input.environment ?? process.env.NODE_ENV ?? "development",
					outcome: "ok",
					created_at: now
				});
				local.auditLogs.unshift({
					id: `ca-${crypto.randomUUID()}`,
					config_key: updated.config_key,
					version_id: updated.id,
					action: "CONFIG_PUBLISHED",
					actor: input.actor,
					before_hash: diff.beforeHash,
					after_hash: diff.afterHash,
					diff_json: draft.diff_json,
					reason: updated.reason,
					correlation_id: crypto.randomBytes(6).toString("hex"),
					created_at: now
				});
				writeLocalConfig(local);
				configCache.invalidate();
				return {
					ok: true,
					published: updated,
					cacheEpoch: configCache.getVersionEpoch()
				};
			}
			await ensureConfigSchema(sql);
			await sql.transaction(async (tx) => {
				await tx.query(`update config_versions
            set status = 'published', approved_by = $2, approved_at = $3,
                published_by = $2, published_at = $3
          where id = $1 and status = 'draft'`, [
					updated.id,
					input.actor,
					now
				]);
				await tx.query(`insert into config_publish_events (id, version_id, config_key, event_type, actor, environment, outcome)
         values ($1,$2,$3,'published',$4,$5,'ok')`, [
					`pe-${crypto.randomUUID()}`,
					updated.id,
					updated.config_key,
					input.actor,
					input.environment ?? process.env.NODE_ENV ?? "development"
				]);
				await tx.query(`insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,'CONFIG_PUBLISHED',$3,$4,$5,$6::jsonb,$7,$8)`, [
					updated.config_key,
					updated.id,
					input.actor,
					diff.beforeHash,
					diff.afterHash,
					JSON.stringify(draft.diff_json),
					updated.reason,
					crypto.randomBytes(6).toString("hex")
				]);
			});
			configCache.invalidate();
			return {
				ok: true,
				published: updated,
				cacheEpoch: configCache.getVersionEpoch()
			};
		},
		/**
		* Rollback non-destruktif: membuat versi BARU yang mengembalikan nilai lama,
		* tanpa menghapus histori perubahan dan tanpa mengubah transaksi lama.
		*/
		async rollbackToVersion(input) {
			const versions = await listAllVersions();
			const target = versions.find((v) => v.id === input.versionId);
			if (!target) return {
				ok: false,
				status: 404,
				error: "Versi target rollback tidak ditemukan."
			};
			if (target.status !== "published" && target.status !== "superseded") return {
				ok: false,
				status: 409,
				error: "Rollback hanya dapat memulihkan versi yang pernah dipublikasikan."
			};
			const def = getConfigDefinition(target.config_key);
			if (!def || def.lockedGuardrail) return {
				ok: false,
				status: 403,
				error: "Pengaturan guardrail wajib tidak dapat di-rollback."
			};
			if (!canAccessConfigDomain(input.roles, def.domain)) return {
				ok: false,
				status: 403,
				error: "Akses ditolak untuk rollback domain konfigurasi ini."
			};
			const reason = input.reason.trim();
			if (reason.length < 5) return {
				ok: false,
				status: 400,
				error: "Alasan rollback wajib diisi minimal 5 karakter."
			};
			const maxVersion = versions.filter((v) => v.config_key === target.config_key && v.company_id === target.company_id && v.location_id === target.location_id && v.scope_type === target.scope_type && v.scope_id === target.scope_id).reduce((m, v) => Math.max(m, v.version_number), 0);
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const restored = {
				...target,
				id: `cfg-${crypto.randomUUID()}`,
				version_number: maxVersion + 1,
				status: "published",
				effective_from: now,
				effective_until: null,
				reason: `Rollback ke v${target.version_number}: ${reason}`,
				rolled_back_from_id: target.id,
				created_by: input.actor,
				approved_by: input.actor,
				published_by: input.actor,
				created_at: now,
				approved_at: now,
				published_at: now,
				diff_json: {
					restoredFromVersion: target.version_number,
					value: target.value_json
				}
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const local = readLocalConfig();
				local.versions.unshift(restored);
				local.publishEvents.unshift({
					id: `pe-${crypto.randomUUID()}`,
					version_id: restored.id,
					config_key: restored.config_key,
					event_type: "rollback",
					actor: input.actor,
					environment: process.env.NODE_ENV ?? "development",
					outcome: "ok",
					created_at: now
				});
				local.auditLogs.unshift({
					id: `ca-${crypto.randomUUID()}`,
					config_key: restored.config_key,
					version_id: restored.id,
					action: "CONFIG_ROLLED_BACK",
					actor: input.actor,
					before_hash: "",
					after_hash: hashConfigValue(restored.value_json),
					diff_json: restored.diff_json,
					reason: restored.reason,
					correlation_id: crypto.randomBytes(6).toString("hex"),
					created_at: now
				});
				writeLocalConfig(local);
				configCache.invalidate();
				return {
					ok: true,
					restored,
					cacheEpoch: configCache.getVersionEpoch()
				};
			}
			await ensureConfigSchema(sql);
			await sql.transaction(async (tx) => {
				await tx.query(`insert into config_versions (
           id, config_key, company_id, location_id, scope_type, scope_id,
           value_json, version_number, status, effective_from, effective_until,
           reason, source_document, diff_json, impact_summary_json, rolled_back_from_id,
           created_by, approved_by, published_by, approved_at, published_at
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'published',$9,null,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$15,$15,$9,$9)`, [
					restored.id,
					restored.config_key,
					restored.company_id,
					restored.location_id,
					restored.scope_type,
					restored.scope_id,
					JSON.stringify(restored.value_json),
					restored.version_number,
					now,
					restored.reason,
					restored.source_document,
					JSON.stringify(restored.diff_json),
					JSON.stringify(restored.impact_summary_json),
					restored.rolled_back_from_id,
					input.actor
				]);
				await tx.query(`insert into config_publish_events (id, version_id, config_key, event_type, actor, environment, outcome)
         values ($1,$2,$3,'rollback',$4,$5,'ok')`, [
					`pe-${crypto.randomUUID()}`,
					restored.id,
					restored.config_key,
					input.actor,
					process.env.NODE_ENV ?? "development"
				]);
				await tx.query(`insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,'CONFIG_ROLLED_BACK',$3,'',$4,$5::jsonb,$6,$7)`, [
					restored.config_key,
					restored.id,
					input.actor,
					hashConfigValue(restored.value_json),
					JSON.stringify(restored.diff_json),
					restored.reason,
					crypto.randomBytes(6).toString("hex")
				]);
			});
			configCache.invalidate();
			return {
				ok: true,
				restored,
				cacheEpoch: configCache.getVersionEpoch()
			};
		},
		async listWageRules() {
			const sql = await getReadyPgSql();
			if (!sql) return readLocalConfig().wageRules;
			await ensureConfigSchema(sql);
			const rows = await sql.query("select * from wage_minimum_rules order by regency_code asc, valid_from desc");
			return rows.length > 0 ? rows.map(mapWageRow) : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }));
		},
		async upsertWageRule(input, actor) {
			const check = validateWageMinimumRulePublish(input);
			if (!check.ok) return {
				ok: false,
				status: 400,
				error: check.error
			};
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const saved = {
				...input,
				id: input.id?.trim() || `umk-${input.regency_code}-${input.valid_from.slice(0, 4)}`,
				verified_by: input.verification_status === "verified" ? actor : input.verified_by ?? null,
				verified_at: input.verification_status === "verified" ? now : input.verified_at ?? null
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const local = readLocalConfig();
				const idx = local.wageRules.findIndex((r) => r.id === saved.id);
				if (idx >= 0) local.wageRules[idx] = saved;
				else local.wageRules.push(saved);
				local.auditLogs.unshift({
					id: `ca-${crypto.randomUUID()}`,
					config_key: `wage_rule.${saved.regency_code}`,
					version_id: saved.id,
					action: saved.verification_status === "verified" ? "WAGE_RULE_VERIFIED" : "WAGE_RULE_SAVED",
					actor,
					before_hash: "",
					after_hash: hashConfigValue(saved),
					diff_json: {
						amount: saved.amount,
						status: saved.verification_status,
						decree_number: saved.decree_number
					},
					reason: saved.decree_number || "Draft UMK",
					correlation_id: crypto.randomBytes(6).toString("hex"),
					created_at: now
				});
				writeLocalConfig(local);
				return {
					ok: true,
					rule: saved
				};
			}
			await ensureConfigSchema(sql);
			await sql.transaction(async (tx) => {
				await tx.query(`insert into wage_minimum_rules (
           id, country_code, province_code, province_name, regency_code, regency_name,
           minimum_type, sector_code, amount, valid_from, valid_to, decree_number,
           source_document_url, verification_status, verified_by, verified_at, created_by
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         on conflict (id) do update set
           amount = excluded.amount,
           valid_from = excluded.valid_from,
           valid_to = excluded.valid_to,
           decree_number = excluded.decree_number,
           source_document_url = excluded.source_document_url,
           verification_status = excluded.verification_status,
           verified_by = excluded.verified_by,
           verified_at = excluded.verified_at,
           updated_at = now()`, [
					saved.id,
					saved.country_code || "ID",
					saved.province_code,
					saved.province_name,
					saved.regency_code,
					saved.regency_name,
					saved.minimum_type,
					saved.sector_code || "",
					saved.amount,
					saved.valid_from,
					saved.valid_to,
					saved.decree_number || "",
					saved.source_document_url || "",
					saved.verification_status,
					saved.verified_by ?? null,
					saved.verified_at ?? null,
					actor
				]);
				await tx.query(`insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,$3,$4,'',$5,$6::jsonb,$7,$8)`, [
					`wage_rule.${saved.regency_code}`,
					saved.id,
					saved.verification_status === "verified" ? "WAGE_RULE_VERIFIED" : "WAGE_RULE_SAVED",
					actor,
					hashConfigValue(saved),
					JSON.stringify({
						amount: saved.amount,
						status: saved.verification_status,
						decree_number: saved.decree_number
					}),
					saved.decree_number || "Draft UMK",
					crypto.randomBytes(6).toString("hex")
				]);
			});
			return {
				ok: true,
				rule: saved
			};
		},
		async exportNonSecretConfig() {
			const versions = await listAllVersions();
			return extractNonSecretConfigExport(CONFIG_DEFINITIONS, versions);
		}
	};
}));
// src/lib/dp-payment.ts
function computePaymentBalance(input) {
	const totalAmount = typeof input.total === "number" && Number.isFinite(input.total) && input.total > 0 ? Math.round(input.total) : 0;
	if (input.paid) return {
		state: "PAID",
		totalAmount,
		dpAmount: totalAmount,
		remainingAmount: 0,
		paidPercent: totalAmount > 0 ? 100 : 0
	};
	const rawDp = typeof input.dpAmount === "number" && Number.isFinite(input.dpAmount) && input.dpAmount > 0 ? Math.round(input.dpAmount) : 0;
	const dpAmount = totalAmount > 0 ? Math.min(rawDp, totalAmount) : rawDp;
	const remainingAmount = Math.max(0, totalAmount - dpAmount);
	if (totalAmount > 0 && dpAmount >= totalAmount) return {
		state: "PAID",
		totalAmount,
		dpAmount: totalAmount,
		remainingAmount: 0,
		paidPercent: 100
	};
	if (dpAmount > 0) return {
		state: "DP_PAID",
		totalAmount,
		dpAmount,
		remainingAmount,
		paidPercent: totalAmount > 0 ? Math.round(dpAmount / totalAmount * 100) : 0
	};
	return {
		state: "UNPAID",
		totalAmount,
		dpAmount: 0,
		remainingAmount: totalAmount,
		paidPercent: 0
	};
}
// src/lib/attendance-recap.ts
/** Tanggal kalender WIB (YYYY-MM-DD) untuk sebuah timestamp ISO. */
function wibDateOf(iso) {
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return "";
	return new Date(ms + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
function parseHhMm(value) {
	const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ""));
	if (!m) return 0;
	return Number(m[1]) * 60 + Number(m[2]);
}
function wibMinuteOfDay(iso) {
	const dt = new Date(Date.parse(iso));
	return (dt.getUTCHours() + 7) % 24 * 60 + dt.getUTCMinutes();
}
function emptyAttendanceRecap() {
	return {
		presentDays: 0,
		lateDays: 0,
		lateMinutes: 0,
		earlyLeaveDays: 0,
		earlyLeaveMinutes: 0,
		missingClockOutDays: 0,
		breakMinutes: 0,
		netWorkMinutes: 0
	};
}
function summarizeAttendancePeriod(input) {
	const recap = emptyAttendanceRecap();
	if (!/^\d{4}-\d{2}$/.test(input.periodKey)) return recap;
	const superseded = /* @__PURE__ */ new Set();
	for (const adj of input.approvedAdjustments ?? []) if (adj.status === "approved" && adj.original_event_id) superseded.add(adj.original_event_id);
	const byDate = /* @__PURE__ */ new Map();
	for (const ev of input.events) {
		if (ev.employee_id !== input.employeeId) continue;
		if (ev.id && superseded.has(ev.id)) continue;
		const ms = Date.parse(ev.event_at);
		if (!Number.isFinite(ms)) continue;
		const date = wibDateOf(ev.event_at);
		if (!date.startsWith(`${input.periodKey}-`)) continue;
		const list = byDate.get(date) ?? [];
		list.push(ev);
		byDate.set(date, list);
	}
	const shiftStartMin = parseHhMm(input.schedule.shiftStartTime);
	const shiftEndMin = parseHhMm(input.schedule.shiftEndTime);
	for (const [, dayEvents] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
		const ordered = [...dayEvents].sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
		const firstIn = ordered.find((ev) => ev.event_type === "clock_in");
		if (!firstIn) continue;
		recap.presentDays += 1;
		const late = Math.max(0, wibMinuteOfDay(firstIn.event_at) - shiftStartMin);
		recap.lateMinutes += late;
		if (late > input.schedule.lateToleranceMinutes) recap.lateDays += 1;
		let activeBreakStart = null;
		let breakMs = 0;
		for (const ev of ordered) {
			const t = Date.parse(ev.event_at);
			if (ev.event_type === "break_start") {
				if (activeBreakStart === null) activeBreakStart = t;
			} else if (ev.event_type === "break_end") {
				if (activeBreakStart !== null) {
					breakMs += Math.max(0, t - activeBreakStart);
					activeBreakStart = null;
				}
			} else if (ev.event_type === "clock_out") {
				if (activeBreakStart !== null) {
					breakMs += Math.max(0, t - activeBreakStart);
					activeBreakStart = null;
				}
			}
		}
		const dayBreakMinutes = Math.round(breakMs / 6e4);
		recap.breakMinutes += dayBreakMinutes;
		const outs = ordered.filter((ev) => ev.event_type === "clock_out");
		const lastOut = outs[outs.length - 1];
		if (!lastOut) {
			recap.missingClockOutDays += 1;
			continue;
		}
		const early = Math.max(0, shiftEndMin - wibMinuteOfDay(lastOut.event_at));
		if (early > 0) {
			recap.earlyLeaveDays += 1;
			recap.earlyLeaveMinutes += early;
		}
		const grossMinutes = Math.max(0, Math.round((Date.parse(lastOut.event_at) - Date.parse(firstIn.event_at)) / 6e4));
		recap.netWorkMinutes += Math.max(0, grossMinutes - dayBreakMinutes);
	}
	return recap;
}
var WIB_OFFSET_MS;
var init_attendance_recap = __esmMin((() => {
	WIB_OFFSET_MS = 252e5;
}));
// server/lib/ops-store.ts
/**
* Operational Repository: HR/Absensi/Payroll Periods, Billing/AR Collection, dan System Incidents.
*
* - Mendukung PostgreSQL (termasuk PGlite uji) dan fallback JSON lokal (`intorma-ops.json`).
* - Attendance events bersifat append-only (koreksi disimpan di `attendance_adjustments`).
* - Periode payroll LOCKED menolak kalkulasi/edit ulang kecuali di-reopen dengan alasan + audit.
* - Tidak menyimpan password/token/API key atau nomor telepon mentah dalam log insiden.
*/
var ops_store_exports = /* @__PURE__ */ __exportAll({
	PAYROLL_ADJUSTMENT_KINDS: () => PAYROLL_ADJUSTMENT_KINDS,
	ensureOpsSchema: () => ensureOpsSchema,
	opsRepo: () => opsRepo
});
function sanitizeText(raw, max = 500) {
	return maskPhonesInText(String(raw ?? "").trim()).replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]").replace(/(password|secret|token|api[_-]?key)\s*[:=]\s*\S+/gi, "$1=[REDACTED]").slice(0, max);
}
function resolveOpsFile() {
	const override = (process.env.INTORMA_DATA_DIR || "").trim();
	const dir = override ? path.resolve(override) : path.resolve(process.cwd(), ".data");
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	return path.join(dir, "intorma-ops.json");
}
function emptyOpsState() {
	return {
		employees: [],
		attendanceEvents: [],
		attendanceAdjustments: [],
		leaveRequests: [],
		leaveBalances: [],
		workSchedules: [],
		overtimeRequests: [],
		payrollAdjustments: [],
		salaryRevisions: [],
		payrollPeriods: [],
		collectionCases: [],
		collectionActivities: [],
		incidents: [],
		incidentUpdates: [],
		issueReports: []
	};
}
function readLocalOps() {
	const file = resolveOpsFile();
	if (!fs.existsSync(file)) return emptyOpsState();
	try {
		return {
			...emptyOpsState(),
			...JSON.parse(fs.readFileSync(file, "utf8"))
		};
	} catch {
		return emptyOpsState();
	}
}
function writeLocalOps(state) {
	const file = resolveOpsFile();
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
	fs.renameSync(tmp, file);
}
async function ensureOpsSchema(sql) {
	await sql.query(`create table if not exists employees (
    id text primary key,
    employee_code text unique not null,
    full_name text not null,
    phone text not null default '',
    department text not null default '',
    position_title text not null default '',
    job_grade text not null default 'G1',
    work_location_id text not null default 'default',
    regency_code text not null default '6172',
    employment_type text not null check (employment_type in ('PKWTT', 'PKWT', 'DAILY', 'APPRENTICESHIP')),
    employment_start_date date not null,
    employment_end_date date,
    has_probation_flag boolean not null default false,
    probation_months integer not null default 0 check (probation_months >= 0 and probation_months <= 12),
    has_written_contract boolean not null default true,
    social_security_enrolled boolean not null default true,
    apprenticeship_agreement_ref text not null default '',
    apprenticeship_mentor text not null default '',
    apprenticeship_has_allowance boolean not null default false,
    apprenticeship_has_coverage boolean not null default false,
    apprenticeship_duration_months integer not null default 0,
    basic_salary bigint not null check (basic_salary >= 0),
    fixed_allowances bigint not null default 0 check (fixed_allowances >= 0),
    non_fixed_allowances bigint not null default 0 check (non_fixed_allowances >= 0),
    active boolean not null default true,
    linked_username text,
    created_by text not null default 'admin',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`alter table employees add column if not exists linked_username text`);
	await sql.query(`create unique index if not exists idx_employees_linked_username_unique
    on employees (lower(linked_username))
    where linked_username is not null and linked_username <> ''`);
	await sql.query(`create table if not exists attendance_events (
    id text primary key,
    employee_id text not null references employees(id),
    event_type text not null check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end')),
    event_at timestamptz not null,
    source text not null default 'app',
    note text not null default '',
    recorded_by text not null,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`alter table attendance_events drop constraint if exists attendance_events_event_type_check`);
	await sql.query(`alter table attendance_events add constraint attendance_events_event_type_check check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'))`);
	await sql.query(`create table if not exists attendance_adjustments (
    id text primary key,
    employee_id text not null references employees(id),
    original_event_id text references attendance_events(id),
    event_type text not null check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end')),
    adjusted_event_at timestamptz not null,
    reason text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
	await sql.query(`alter table attendance_adjustments drop constraint if exists attendance_adjustments_event_type_check`);
	await sql.query(`alter table attendance_adjustments add constraint attendance_adjustments_event_type_check check (event_type in ('clock_in', 'clock_out', 'break_start', 'break_end'))`);
	await sql.query(`create table if not exists leave_requests (
    id text primary key,
    employee_id text not null references employees(id),
    leave_type text not null check (leave_type in ('annual', 'sick', 'permit', 'unpaid')),
    start_date date not null,
    end_date date not null,
    days integer not null check (days >= 1),
    reason text not null default '',
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
	await sql.query(`alter table leave_requests add column if not exists decision_note text not null default ''`);
	await sql.query(`create table if not exists leave_balances (
    id text primary key,
    employee_id text not null references employees(id),
    year integer not null check (year >= 2000 and year <= 2100),
    entitlement_days integer not null check (entitlement_days >= 0 and entitlement_days <= 365),
    carryover_days integer not null default 0 check (carryover_days >= 0 and carryover_days <= 365),
    note text not null default '',
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, year)
  )`);
	await sql.query(`create index if not exists idx_leave_requests_emp_status_year
    on leave_requests (employee_id, status, leave_type, start_date)`);
	await sql.query(`create table if not exists employee_work_schedules (
    employee_id text primary key references employees(id),
    shift_start_time text not null check (shift_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    shift_end_time text not null check (shift_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    break_duration_minutes integer not null default 90 check (break_duration_minutes >= 0 and break_duration_minutes <= 240),
    late_tolerance_minutes integer not null default 10 check (late_tolerance_minutes >= 0 and late_tolerance_minutes <= 60),
    updated_by text not null,
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists overtime_requests (
    id text primary key,
    employee_id text not null references employees(id),
    work_date date not null,
    hours numeric(5,2) not null check (hours > 0 and hours <= 16),
    reason text not null,
    worker_consented boolean not null default false,
    status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED_AND_VERIFIED', 'REJECTED')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
	await sql.query(`create table if not exists payroll_periods (
    period_key text primary key,
    status text not null default 'DRAFT' check (
      status in (
        'DRAFT', 'CALCULATED', 'HR_REVIEW', 'FINANCE_REVIEW',
        'OWNER_APPROVED', 'LOCKED', 'PAYMENT_PROCESSING', 'PAID', 'REOPENED_WITH_APPROVAL'
      )
    ),
    snapshot_json jsonb not null default '{}'::jsonb,
    total_gross bigint not null default 0,
    total_deductions bigint not null default 0,
    total_take_home bigint not null default 0,
    total_employer_cost bigint not null default 0,
    locked_by text,
    locked_at timestamptz,
    reopen_reason text not null default '',
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists payroll_adjustments (
    id text primary key,
    employee_id text not null references employees(id),
    period_key text not null check (period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    kind text not null check (kind in (
      'bonus', 'commission', 'other_earning', 'adjustment_earning',
      'bpjs_employee', 'tax', 'loan_repayment', 'other_deduction',
      'bpjs_employer', 'other_employer_cost'
    )),
    amount bigint not null check (amount > 0),
    note text not null default '',
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, period_key, kind)
  )`);
	await sql.query(`create index if not exists idx_payroll_adjustments_period_emp
    on payroll_adjustments (period_key, employee_id)`);
	await sql.query(`create table if not exists employee_salary_revisions (
    id text primary key,
    employee_id text not null references employees(id),
    effective_date date not null,
    basic_salary bigint not null check (basic_salary > 0 and basic_salary <= 1000000000),
    fixed_allowances bigint not null default 0 check (fixed_allowances >= 0 and fixed_allowances <= 500000000),
    non_fixed_allowances bigint not null default 0 check (non_fixed_allowances >= 0 and non_fixed_allowances <= 500000000),
    reason text not null default '',
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_by text not null,
    updated_at timestamptz not null default now(),
    unique (employee_id, effective_date)
  )`);
	await sql.query(`create index if not exists idx_employee_salary_revisions_emp_date
    on employee_salary_revisions (employee_id, effective_date desc)`);
	await sql.query(`create table if not exists collection_cases (
    id text primary key,
    order_code text unique not null,
    status text not null default 'not_due' check (
      status in ('not_due', 'due_soon', 'overdue', 'promise_to_pay', 'disputed', 'collection_hold', 'settled', 'written_off')
    ),
    due_date date,
    promise_date date,
    assigned_to text not null default '',
    dispute_reason text not null default '',
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists collection_activities (
    id text primary key,
    case_id text not null references collection_cases(id),
    order_code text not null,
    channel text not null check (channel in ('wa', 'call', 'email', 'visit', 'internal')),
    outcome text not null default '',
    promise_date date,
    note text not null default '',
    actor text not null,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists system_incidents (
    id text primary key,
    title text not null,
    module text not null default 'app',
    severity text not null check (severity in ('P0', 'P1', 'P2', 'P3')),
    status text not null default 'detected' check (
      status in ('detected', 'acknowledged', 'assigned', 'investigating', 'mitigated', 'resolved', 'closed')
    ),
    correlation_id text not null default '',
    summary text not null default '',
    assigned_to text not null default '',
    root_cause text not null default '',
    mitigation text not null default '',
    reported_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists incident_updates (
    id text primary key,
    incident_id text not null references system_incidents(id),
    status text not null,
    note text not null,
    actor text not null,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists user_issue_reports (
    id text primary key,
    category text not null default 'bug',
    module text not null default 'general',
    description text not null,
    correlation_id text not null default '',
    reported_by text not null,
    incident_id text references system_incidents(id),
    created_at timestamptz not null default now()
  )`);
}
function asDateStr(val) {
	if (!val) return "";
	if (val instanceof Date) return val.toISOString().slice(0, 10);
	return String(val).slice(0, 10);
}
function asIsoStr(val) {
	if (!val) return (/* @__PURE__ */ new Date()).toISOString();
	return new Date(String(val)).toISOString();
}
/** Validasi tanggal kalender YYYY-MM-DD (menolak 2026-02-31). */
function isValidIsoDate(value) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? "").trim());
	if (!m) return false;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const dt = new Date(Date.UTC(y, mo - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
async function resolveDefaultAnnualLeaveDays() {
	const cfg = await configRepo.resolveValue("hr.annual_leave_days").catch(() => null);
	const n = Number(cfg?.value);
	return Number.isFinite(n) && n >= 0 && n <= 365 ? Math.round(n) : DEFAULT_ANNUAL_LEAVE_DAYS;
}
function mapLeaveRow(r) {
	return {
		...r,
		start_date: asDateStr(r.start_date),
		end_date: asDateStr(r.end_date),
		days: Number(r.days),
		decision_note: String(r.decision_note ?? ""),
		created_at: asIsoStr(r.created_at),
		decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
	};
}
function mapLeaveBalanceRow(r) {
	return {
		id: String(r.id),
		employee_id: String(r.employee_id),
		year: Number(r.year),
		entitlement_days: Number(r.entitlement_days),
		carryover_days: Number(r.carryover_days),
		note: String(r.note ?? ""),
		updated_by: String(r.updated_by ?? ""),
		updated_at: asIsoStr(r.updated_at)
	};
}
function mapWorkScheduleRow(r) {
	return {
		employee_id: String(r.employee_id),
		shift_start_time: String(r.shift_start_time),
		shift_end_time: String(r.shift_end_time),
		break_duration_minutes: Number(r.break_duration_minutes),
		late_tolerance_minutes: Number(r.late_tolerance_minutes),
		updated_by: String(r.updated_by ?? ""),
		updated_at: asIsoStr(r.updated_at)
	};
}
function mapPayrollAdjustmentRow(r) {
	return {
		id: String(r.id),
		employee_id: String(r.employee_id),
		period_key: String(r.period_key),
		kind: String(r.kind),
		amount: Number(r.amount),
		note: String(r.note ?? ""),
		updated_by: String(r.updated_by ?? ""),
		updated_at: asIsoStr(r.updated_at)
	};
}
function mapSalaryRevisionRow(r) {
	return {
		id: String(r.id),
		employee_id: String(r.employee_id),
		effective_date: asDateStr(r.effective_date),
		basic_salary: Number(r.basic_salary),
		fixed_allowances: Number(r.fixed_allowances),
		non_fixed_allowances: Number(r.non_fixed_allowances),
		reason: String(r.reason ?? ""),
		created_by: String(r.created_by ?? ""),
		created_at: asIsoStr(r.created_at),
		updated_by: String(r.updated_by ?? r.created_by ?? ""),
		updated_at: asIsoStr(r.updated_at ?? r.created_at)
	};
}
/** Tanggal 1 bulan berikutnya (YYYY-MM-01) dari kunci periode YYYY-MM. */
function nextPeriodStart(periodKey) {
	const [y, m] = periodKey.split("-").map((n) => Number.parseInt(n, 10));
	const nextMonth = m === 12 ? 1 : m + 1;
	return `${m === 12 ? y + 1 : y}-${String(nextMonth).padStart(2, "0")}-01`;
}
/** Terapkan jadwal khusus karyawan di atas jadwal global; data tidak valid jatuh ke jadwal global. */
function applyEmployeeScheduleOverride(globalSchedule, row) {
	if (!row) return globalSchedule;
	const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
	const ob = Number(row.break_duration_minutes);
	const ot = Number(row.late_tolerance_minutes);
	if (!hhmm.test(row.shift_start_time) || !hhmm.test(row.shift_end_time) || !Number.isFinite(ob) || ob < 0 || ob > 240 || !Number.isFinite(ot) || ot < 0 || ot > 60) return globalSchedule;
	return {
		shiftStartTime: row.shift_start_time,
		shiftEndTime: row.shift_end_time,
		breakDurationMinutes: Math.round(ob),
		lateToleranceMinutes: Math.round(ot)
	};
}
/**
* Ambil data sumber payroll yang dibatasi ke periode (bukan snapshot 100 baris
* terbaru) agar preview periode lama tidak kehilangan lembur/cuti/absensi.
*/
async function loadPayrollPeriodSources(periodKey) {
	const startDate = `${periodKey}-01`;
	const endDate = nextPeriodStart(periodKey);
	const startIso = (/* @__PURE__ */ new Date(`${startDate}T00:00:00+07:00`)).toISOString();
	const endIso = (/* @__PURE__ */ new Date(`${endDate}T00:00:00+07:00`)).toISOString();
	const sql = await getReadyPgSql();
	if (!sql) {
		const s = readLocalOps();
		const events = s.attendanceEvents.filter((ev) => wibDateOf(ev.event_at).startsWith(`${periodKey}-`));
		const eventIds = new Set(events.map((ev) => ev.id));
		return {
			attendanceEvents: events,
			attendanceAdjustments: (s.attendanceAdjustments ?? []).filter((a) => a.status === "approved" && !!a.original_event_id && eventIds.has(a.original_event_id)),
			overtimeRequests: s.overtimeRequests.filter((o) => o.work_date.startsWith(`${periodKey}-`)),
			leaveRequests: (s.leaveRequests ?? []).filter((l) => l.start_date.startsWith(`${periodKey}-`))
		};
	}
	await ensureOpsSchema(sql);
	const [evRows, adjRows, otRows, leaveRows] = await Promise.all([
		sql.query("select * from attendance_events where event_at >= $1 and event_at < $2 order by event_at asc", [startIso, endIso]),
		sql.query(`select * from attendance_adjustments
        where status = 'approved' and original_event_id in (
          select id from attendance_events where event_at >= $1 and event_at < $2
        )`, [startIso, endIso]),
		sql.query("select * from overtime_requests where work_date >= $1 and work_date < $2 order by created_at desc", [startDate, endDate]),
		sql.query("select * from leave_requests where start_date >= $1 and start_date < $2 order by created_at desc", [startDate, endDate])
	]);
	return {
		attendanceEvents: evRows.map((r) => ({
			...r,
			event_at: asIsoStr(r.event_at),
			created_at: asIsoStr(r.created_at)
		})),
		attendanceAdjustments: adjRows.map((r) => ({
			id: String(r.id),
			employee_id: String(r.employee_id),
			original_event_id: r.original_event_id ? String(r.original_event_id) : null,
			event_type: String(r.event_type),
			adjusted_event_at: asIsoStr(r.adjusted_event_at),
			reason: String(r.reason ?? ""),
			status: String(r.status),
			requested_by: String(r.requested_by ?? ""),
			approved_by: r.approved_by ? String(r.approved_by) : null,
			created_at: asIsoStr(r.created_at),
			decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
		})),
		overtimeRequests: otRows.map((r) => ({
			...r,
			work_date: asDateStr(r.work_date),
			hours: Number(r.hours),
			created_at: asIsoStr(r.created_at),
			decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
		})),
		leaveRequests: leaveRows.map(mapLeaveRow)
	};
}
var PAYROLL_ADJUSTMENT_KINDS, DEFAULT_ANNUAL_LEAVE_DAYS, opsRepo;
var init_ops_store = __esmMin((() => {
	init_phone_mask();
	init_payroll_engine();
	init_attendance_recap();
	init_store();
	init_config_store();
	PAYROLL_ADJUSTMENT_KINDS = [
		"bonus",
		"commission",
		"other_earning",
		"adjustment_earning",
		"bpjs_employee",
		"tax",
		"loan_repayment",
		"other_deduction",
		"bpjs_employer",
		"other_employer_cost"
	];
	DEFAULT_ANNUAL_LEAVE_DAYS = 12;
	opsRepo = {
		async getHrSnapshot() {
			const sql = await getReadyPgSql();
			const defaultAnnualLeaveDays = await resolveDefaultAnnualLeaveDays();
			const currentYear = Number(new Date(Date.now() + 252e5).toISOString().slice(0, 4));
			const buildSummaries = (employees, balanceRows, usedByEmp) => employees.map((emp) => {
				const row = balanceRows.find((b) => b.employee_id === emp.id && Number(b.year) === currentYear);
				const entitlementDays = row ? Number(row.entitlement_days) : defaultAnnualLeaveDays;
				const carryoverDays = row ? Number(row.carryover_days) : 0;
				const usedDays = usedByEmp.get(emp.id) ?? 0;
				return {
					employeeId: emp.id,
					year: currentYear,
					entitlementDays,
					carryoverDays,
					usedDays,
					remainingDays: Math.max(0, entitlementDays + carryoverDays - usedDays)
				};
			});
			if (!sql) {
				const s = readLocalOps();
				const usedByEmp = /* @__PURE__ */ new Map();
				for (const l of s.leaveRequests) if (l.status === "approved" && l.leave_type === "annual" && String(l.start_date).slice(0, 4) === String(currentYear)) usedByEmp.set(l.employee_id, (usedByEmp.get(l.employee_id) ?? 0) + Number(l.days));
				return {
					employees: s.employees,
					attendanceEvents: s.attendanceEvents.slice(0, 100),
					attendanceAdjustments: s.attendanceAdjustments.slice(0, 100),
					leaveRequests: s.leaveRequests.slice(0, 100).map((l) => ({
						...l,
						decision_note: l.decision_note ?? ""
					})),
					leaveBalances: buildSummaries(s.employees, s.leaveBalances ?? [], usedByEmp),
					workSchedules: (s.workSchedules ?? []).map((w) => ({ ...w })),
					overtimeRequests: s.overtimeRequests.slice(0, 100),
					payrollAdjustments: (s.payrollAdjustments ?? []).map((a) => ({ ...a })).sort((a, b) => b.period_key.localeCompare(a.period_key) || a.employee_id.localeCompare(b.employee_id) || a.kind.localeCompare(b.kind)),
					salaryRevisions: (s.salaryRevisions ?? []).map((r) => ({ ...r })).sort((a, b) => a.employee_id.localeCompare(b.employee_id) || b.effective_date.localeCompare(a.effective_date)),
					payrollPeriods: s.payrollPeriods
				};
			}
			await ensureOpsSchema(sql);
			const [emps, evs, adjs, leaves, balances, usedRows, schedules, ots, adjustments, revisions, periods] = await Promise.all([
				sql.query("select * from employees order by employee_code asc"),
				sql.query("select * from attendance_events order by event_at desc limit 100"),
				sql.query("select * from attendance_adjustments order by created_at desc limit 100"),
				sql.query("select * from leave_requests order by created_at desc limit 100"),
				sql.query("select * from leave_balances order by year desc"),
				sql.query(`select employee_id, coalesce(sum(days), 0)::int as used_days
           from leave_requests
          where status = 'approved' and leave_type = 'annual' and start_date >= $1 and start_date < $2
          group by employee_id`, [`${currentYear}-01-01`, `${currentYear + 1}-01-01`]),
				sql.query("select * from employee_work_schedules order by employee_id asc"),
				sql.query("select * from overtime_requests order by created_at desc limit 100"),
				sql.query("select * from payroll_adjustments order by period_key desc, employee_id asc, kind asc"),
				sql.query("select * from employee_salary_revisions order by employee_id asc, effective_date desc, created_at desc"),
				sql.query("select * from payroll_periods order by period_key desc limit 24")
			]);
			const mappedEmployees = emps.map((r) => ({
				...r,
				employment_start_date: asDateStr(r.employment_start_date),
				employment_end_date: r.employment_end_date ? asDateStr(r.employment_end_date) : null,
				basic_salary: Number(r.basic_salary),
				fixed_allowances: Number(r.fixed_allowances),
				non_fixed_allowances: Number(r.non_fixed_allowances),
				created_at: asIsoStr(r.created_at),
				updated_at: asIsoStr(r.updated_at)
			}));
			const usedByEmp = /* @__PURE__ */ new Map();
			for (const r of usedRows) usedByEmp.set(String(r.employee_id), Number(r.used_days ?? 0));
			return {
				employees: mappedEmployees,
				attendanceEvents: evs.map((r) => ({
					...r,
					event_at: asIsoStr(r.event_at),
					created_at: asIsoStr(r.created_at)
				})),
				attendanceAdjustments: adjs.map((r) => ({
					...r,
					adjusted_event_at: asIsoStr(r.adjusted_event_at),
					created_at: asIsoStr(r.created_at),
					decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
				})),
				leaveRequests: leaves.map(mapLeaveRow),
				leaveBalances: buildSummaries(mappedEmployees, balances.map(mapLeaveBalanceRow), usedByEmp),
				workSchedules: schedules.map(mapWorkScheduleRow),
				overtimeRequests: ots.map((r) => ({
					...r,
					work_date: asDateStr(r.work_date),
					hours: Number(r.hours),
					created_at: asIsoStr(r.created_at),
					decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
				})),
				payrollAdjustments: adjustments.map(mapPayrollAdjustmentRow),
				salaryRevisions: revisions.map(mapSalaryRevisionRow),
				payrollPeriods: periods.map((r) => ({
					...r,
					total_gross: Number(r.total_gross),
					total_deductions: Number(r.total_deductions),
					total_take_home: Number(r.total_take_home),
					total_employer_cost: Number(r.total_employer_cost),
					locked_at: r.locked_at ? asIsoStr(r.locked_at) : null,
					updated_at: asIsoStr(r.updated_at)
				}))
			};
		},
		async createEmployee(input, actor) {
			const minWage = resolveMinimumWageRule(await configRepo.listWageRules(), input.regency_code, input.employment_start_date);
			const empCheck = validateEmploymentRules({
				employmentType: input.employment_type,
				hasProbationFlag: input.has_probation_flag,
				probationMonths: input.probation_months,
				hasWrittenContract: input.has_written_contract,
				probationSalary: input.has_probation_flag ? input.basic_salary + input.fixed_allowances : void 0,
				applicableMinimumWage: minWage.rule?.amount,
				socialSecurityEnrolled: input.social_security_enrolled,
				apprenticeship: input.employment_type === "APPRENTICESHIP" ? {
					hasWrittenAgreement: Boolean(input.apprenticeship_agreement_ref.trim()),
					hasMentor: Boolean(input.apprenticeship_mentor.trim()),
					hasAllowance: input.apprenticeship_has_allowance,
					hasWorkAccidentAndDeathCoverage: input.apprenticeship_has_coverage,
					durationMonths: input.apprenticeship_duration_months
				} : void 0
			});
			if (!empCheck.ok) return {
				ok: false,
				status: 400,
				error: empCheck.error,
				code: empCheck.code
			};
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const emp = {
				...input,
				id: `emp-${crypto.randomUUID()}`,
				active: true,
				created_by: actor,
				created_at: now,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				if (s.employees.some((e) => e.employee_code === emp.employee_code)) return {
					ok: false,
					status: 409,
					error: "Kode karyawan sudah terdaftar."
				};
				s.employees.push(emp);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				try {
					await sql.query(`insert into employees (
             id, employee_code, full_name, phone, department, position_title, job_grade,
             work_location_id, regency_code, employment_type, employment_start_date, employment_end_date,
             has_probation_flag, probation_months, has_written_contract, social_security_enrolled,
             apprenticeship_agreement_ref, apprenticeship_mentor, apprenticeship_has_allowance,
             apprenticeship_has_coverage, apprenticeship_duration_months,
             basic_salary, fixed_allowances, non_fixed_allowances, active, created_by
           ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,true,$25)`, [
						emp.id,
						emp.employee_code,
						emp.full_name,
						emp.phone,
						emp.department,
						emp.position_title,
						emp.job_grade,
						emp.work_location_id,
						emp.regency_code,
						emp.employment_type,
						emp.employment_start_date,
						emp.employment_end_date,
						emp.has_probation_flag,
						emp.probation_months,
						emp.has_written_contract,
						emp.social_security_enrolled,
						emp.apprenticeship_agreement_ref,
						emp.apprenticeship_mentor,
						emp.apprenticeship_has_allowance,
						emp.apprenticeship_has_coverage,
						emp.apprenticeship_duration_months,
						emp.basic_salary,
						emp.fixed_allowances,
						emp.non_fixed_allowances,
						emp.created_by
					]);
				} catch (err) {
					return {
						ok: false,
						status: 409,
						error: err instanceof Error && /unique|duplicate/i.test(err.message) ? "Kode karyawan sudah terdaftar." : "Gagal menyimpan data karyawan."
					};
				}
			}
			await storeRepo.addAudit(actor, "EMPLOYEE_CREATED", emp.employee_code, `${emp.full_name} (${emp.employment_type})`);
			return {
				ok: true,
				employee: emp
			};
		},
		async linkEmployeeUsername(employeeId, username, actor) {
			const cleanUser = username.trim().toLowerCase();
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			let updated = null;
			if (!sql) {
				const s = readLocalOps();
				const target = s.employees.find((e) => e.id === employeeId);
				if (!target) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				if (cleanUser && s.employees.some((e) => e.id !== employeeId && (e.linked_username ?? "").trim().toLowerCase() === cleanUser)) return {
					ok: false,
					status: 409,
					error: `Akun "${cleanUser}" sudah tertaut ke karyawan lain.`
				};
				target.linked_username = cleanUser || null;
				target.updated_at = now;
				updated = target;
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				try {
					const rows = await sql.query(`update employees set linked_username = $2, updated_at = now() where id = $1 returning *`, [employeeId, cleanUser || null]);
					if (!rows.length) return {
						ok: false,
						status: 404,
						error: "Karyawan tidak ditemukan."
					};
					const r = rows[0];
					updated = {
						...r,
						employment_start_date: asDateStr(r.employment_start_date),
						employment_end_date: r.employment_end_date ? asDateStr(r.employment_end_date) : null,
						basic_salary: Number(r.basic_salary),
						fixed_allowances: Number(r.fixed_allowances),
						non_fixed_allowances: Number(r.non_fixed_allowances),
						linked_username: r.linked_username ? String(r.linked_username) : null,
						created_at: asIsoStr(r.created_at),
						updated_at: asIsoStr(r.updated_at)
					};
				} catch (err) {
					return {
						ok: false,
						status: 409,
						error: err instanceof Error && /unique|duplicate/i.test(err.message) ? `Akun "${cleanUser}" sudah tertaut ke karyawan lain.` : "Gagal menautkan akun karyawan."
					};
				}
			}
			await storeRepo.addAudit(actor, "EMPLOYEE_USER_LINKED", updated.employee_code, cleanUser ? `Ditautkan ke akun ${cleanUser}` : "Tautan akun dilepas");
			return {
				ok: true,
				employee: updated
			};
		},
		async resolveWorkSchedule(employeeId) {
			const [startCfg, endCfg, breakCfg, tolCfg] = await Promise.all([
				configRepo.resolveValue("hr.shift_start_time").catch(() => null),
				configRepo.resolveValue("hr.shift_end_time").catch(() => null),
				configRepo.resolveValue("hr.break_duration_minutes").catch(() => null),
				configRepo.resolveValue("hr.late_tolerance_minutes").catch(() => null)
			]);
			const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
			const shiftStartTime = typeof startCfg?.value === "string" && hhmm.test(startCfg.value) ? startCfg.value : "08:00";
			const shiftEndTime = typeof endCfg?.value === "string" && hhmm.test(endCfg.value) ? endCfg.value : "17:00";
			const b = Number(breakCfg?.value);
			const breakDurationMinutes = Number.isFinite(b) && b >= 0 && b <= 240 ? Math.round(b) : 90;
			const t = Number(tolCfg?.value);
			const globalSchedule = {
				shiftStartTime,
				shiftEndTime,
				breakDurationMinutes,
				lateToleranceMinutes: Number.isFinite(t) && t >= 0 && t <= 60 ? Math.round(t) : 10
			};
			if (!employeeId) return globalSchedule;
			const sql = await getReadyPgSql();
			let row = null;
			if (!sql) row = (readLocalOps().workSchedules ?? []).find((w) => w.employee_id === employeeId) ?? null;
			else {
				await ensureOpsSchema(sql);
				const rows = await sql.query("select * from employee_work_schedules where employee_id = $1 limit 1", [employeeId]);
				row = rows[0] ? mapWorkScheduleRow(rows[0]) : null;
			}
			return applyEmployeeScheduleOverride(globalSchedule, row);
		},
		async setEmployeeWorkSchedule(input) {
			const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
			const toMin = (value) => {
				const [h, m] = value.split(":").map((n) => Number.parseInt(n, 10));
				return h * 60 + m;
			};
			if (!hhmm.test(input.shiftStartTime) || !hhmm.test(input.shiftEndTime)) return {
				ok: false,
				status: 400,
				error: "Jam masuk dan pulang harus berformat HH:mm."
			};
			if (!Number.isInteger(input.breakDurationMinutes) || input.breakDurationMinutes < 0 || input.breakDurationMinutes > 240) return {
				ok: false,
				status: 400,
				error: "Durasi istirahat harus 0 sampai 240 menit."
			};
			if (!Number.isInteger(input.lateToleranceMinutes) || input.lateToleranceMinutes < 0 || input.lateToleranceMinutes > 60) return {
				ok: false,
				status: 400,
				error: "Toleransi telat harus 0 sampai 60 menit."
			};
			if (toMin(input.shiftEndTime) <= toMin(input.shiftStartTime)) return {
				ok: false,
				status: 400,
				error: "Jam pulang harus setelah jam masuk (shift lintas hari belum didukung)."
			};
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const rec = {
				employee_id: input.employeeId,
				shift_start_time: input.shiftStartTime,
				shift_end_time: input.shiftEndTime,
				break_duration_minutes: input.breakDurationMinutes,
				late_tolerance_minutes: input.lateToleranceMinutes,
				updated_by: input.actor,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			let schedule;
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				const rows = s.workSchedules ??= [];
				const idx = rows.findIndex((w) => w.employee_id === input.employeeId);
				if (idx >= 0) rows[idx] = rec;
				else rows.push(rec);
				writeLocalOps(s);
				schedule = rec;
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				schedule = mapWorkScheduleRow((await sql.query(`insert into employee_work_schedules (
           employee_id, shift_start_time, shift_end_time, break_duration_minutes, late_tolerance_minutes, updated_by
         ) values ($1,$2,$3,$4,$5,$6)
         on conflict (employee_id) do update set
           shift_start_time = excluded.shift_start_time,
           shift_end_time = excluded.shift_end_time,
           break_duration_minutes = excluded.break_duration_minutes,
           late_tolerance_minutes = excluded.late_tolerance_minutes,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning *`, [
					input.employeeId,
					input.shiftStartTime,
					input.shiftEndTime,
					input.breakDurationMinutes,
					input.lateToleranceMinutes,
					input.actor
				]))[0]);
			}
			await storeRepo.addAudit(input.actor, "EMPLOYEE_SCHEDULE_UPDATED", input.employeeId, `${input.shiftStartTime}–${input.shiftEndTime} WIB, istirahat ${input.breakDurationMinutes}m, toleransi ${input.lateToleranceMinutes}m`);
			return {
				ok: true,
				schedule
			};
		},
		async clearEmployeeWorkSchedule(input) {
			const sql = await getReadyPgSql();
			let cleared = false;
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				const rows = s.workSchedules ?? [];
				const next = rows.filter((w) => w.employee_id !== input.employeeId);
				cleared = next.length !== rows.length;
				if (cleared) {
					s.workSchedules = next;
					writeLocalOps(s);
				}
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				cleared = (await sql.query("delete from employee_work_schedules where employee_id = $1 returning employee_id", [input.employeeId])).length > 0;
			}
			if (cleared) await storeRepo.addAudit(input.actor, "EMPLOYEE_SCHEDULE_CLEARED", input.employeeId, "Kembali ke jadwal global");
			return {
				ok: true,
				cleared
			};
		},
		async getMyAttendance(actor) {
			const cleanActor = actor.trim().toLowerCase();
			const toWibDate = (iso) => new Date(new Date(iso).getTime() + 252e5).toISOString().slice(0, 10);
			const todayDateWib = toWibDate((/* @__PURE__ */ new Date()).toISOString());
			const sql = await getReadyPgSql();
			let emp;
			let events = [];
			let adjustments = [];
			if (!sql) {
				const s = readLocalOps();
				emp = s.employees.find((e) => e.active && (e.linked_username ?? "").trim().toLowerCase() === cleanActor);
				if (emp) {
					events = s.attendanceEvents.filter((ev) => ev.employee_id === emp.id).slice(0, 40);
					adjustments = s.attendanceAdjustments.filter((adj) => adj.employee_id === emp.id).slice(0, 20);
				}
			} else {
				await ensureOpsSchema(sql);
				const empRows = await sql.query(`select id, employee_code, full_name, department, position_title, employment_type
         from employees where active = true and lower(linked_username) = $1 limit 1`, [cleanActor]);
				if (empRows.length) {
					emp = empRows[0];
					const [evRows, adjRows] = await Promise.all([sql.query("select * from attendance_events where employee_id = $1 order by event_at desc limit 40", [emp.id]), sql.query("select * from attendance_adjustments where employee_id = $1 order by created_at desc limit 20", [emp.id])]);
					events = evRows.map((r) => ({
						...r,
						event_at: asIsoStr(r.event_at),
						created_at: asIsoStr(r.created_at)
					}));
					adjustments = adjRows.map((r) => ({
						...r,
						adjusted_event_at: asIsoStr(r.adjusted_event_at),
						created_at: asIsoStr(r.created_at),
						decided_at: r.decided_at ? asIsoStr(r.decided_at) : null
					}));
				}
			}
			const schedule = await this.resolveWorkSchedule(emp?.id);
			const { lateToleranceMinutes, breakDurationMinutes } = schedule;
			if (!emp) return {
				linked: false,
				employee: null,
				todayDateWib,
				todayStatus: "belum_masuk",
				lateToleranceMinutes,
				schedule,
				todaySummary: {
					actualBreakMinutes: 0,
					breakCount: 0,
					breakOverMinutes: 0,
					netWorkMinutes: 0
				},
				events: [],
				adjustments: []
			};
			const todayEvents = events.filter((ev) => toWibDate(ev.event_at) === todayDateWib);
			const latestToday = todayEvents[0];
			const todayStatus = !latestToday ? "belum_masuk" : latestToday.event_type === "clock_in" || latestToday.event_type === "break_end" ? "sudah_masuk" : latestToday.event_type === "break_start" ? "istirahat" : "sudah_pulang";
			const chron = [...todayEvents].reverse();
			let breakMs = 0;
			let breakCount = 0;
			let activeBreakStart = null;
			let firstInMs = null;
			let lastOutMs = null;
			for (const ev of chron) {
				const t = new Date(ev.event_at).getTime();
				if (ev.event_type === "clock_in" && firstInMs === null) firstInMs = t;
				if (ev.event_type === "break_start") {
					activeBreakStart = t;
					breakCount += 1;
				} else if (ev.event_type === "break_end" && activeBreakStart !== null) {
					breakMs += Math.max(0, t - activeBreakStart);
					activeBreakStart = null;
				} else if (ev.event_type === "clock_out") {
					if (activeBreakStart !== null) {
						breakMs += Math.max(0, t - activeBreakStart);
						activeBreakStart = null;
					}
					lastOutMs = t;
				}
			}
			const endRefMs = lastOutMs ?? Date.now();
			const ongoingBreakMs = activeBreakStart !== null && lastOutMs === null ? Math.max(0, endRefMs - activeBreakStart) : 0;
			const actualBreakMinutes = Math.round((breakMs + ongoingBreakMs) / 6e4);
			const breakOverMinutes = breakDurationMinutes > 0 ? Math.max(0, actualBreakMinutes - breakDurationMinutes) : 0;
			const grossWorkMinutes = firstInMs !== null ? Math.max(0, Math.round((endRefMs - firstInMs) / 6e4)) : 0;
			const netWorkMinutes = Math.max(0, grossWorkMinutes - actualBreakMinutes);
			return {
				linked: true,
				employee: {
					id: emp.id,
					employee_code: emp.employee_code,
					full_name: emp.full_name,
					department: emp.department,
					position_title: emp.position_title,
					employment_type: emp.employment_type
				},
				todayDateWib,
				todayStatus,
				lateToleranceMinutes,
				schedule,
				todaySummary: {
					actualBreakMinutes,
					breakCount,
					breakOverMinutes,
					netWorkMinutes
				},
				events,
				adjustments
			};
		},
		async selfClock(input) {
			const state = await this.getMyAttendance(input.actor);
			if (!state.linked || !state.employee) return {
				ok: false,
				status: 409,
				error: "Akun login Anda belum ditautkan ke data karyawan. Hubungi Owner di menu HR & Payroll → Karyawan."
			};
			if (input.eventType === "clock_in" && state.todayStatus !== "belum_masuk") return {
				ok: false,
				status: 409,
				error: state.todayStatus === "sudah_pulang" ? "Anda sudah absen pulang hari ini. Absen masuk hanya sekali per hari kerja." : "Anda sudah absen masuk hari ini. Lakukan absen pulang saat shift selesai."
			};
			if (input.eventType === "break_start" && state.todayStatus !== "sudah_masuk") return {
				ok: false,
				status: 409,
				error: state.todayStatus === "istirahat" ? "Anda sedang dalam waktu istirahat." : "Anda harus absen masuk terlebih dahulu sebelum memulai istirahat."
			};
			if (input.eventType === "break_end" && state.todayStatus !== "istirahat") return {
				ok: false,
				status: 409,
				error: "Anda tidak sedang dalam status istirahat."
			};
			if (input.eventType === "clock_out" && state.todayStatus !== "sudah_masuk" && state.todayStatus !== "istirahat") return {
				ok: false,
				status: 409,
				error: "Anda belum absen masuk hari ini."
			};
			return this.recordAttendance({
				employeeId: state.employee.id,
				eventType: input.eventType,
				source: "self-app",
				note: input.note,
				actor: input.actor
			});
		},
		async selfRequestAdjustment(input) {
			const state = await this.getMyAttendance(input.actor);
			if (!state.linked || !state.employee) return {
				ok: false,
				status: 409,
				error: "Akun login Anda belum ditautkan ke data karyawan. Hubungi Owner di menu HR & Payroll → Karyawan."
			};
			const result = await this.requestAttendanceAdjustment({
				employeeId: state.employee.id,
				eventType: input.eventType,
				adjustedEventAt: input.adjustedEventAt,
				reason: input.reason,
				actor: input.actor
			});
			if (!result.ok) return result;
			return {
				ok: true,
				adjustment: result.adjustment
			};
		},
		async recordAttendance(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			let eventAt = now;
			if (input.eventAt) {
				const parsed = new Date(input.eventAt);
				if (Number.isNaN(parsed.getTime())) return {
					ok: false,
					status: 400,
					error: "Waktu absensi tidak valid."
				};
				eventAt = parsed.toISOString();
			}
			const ev = {
				id: `att-${crypto.randomUUID()}`,
				employee_id: input.employeeId,
				event_type: input.eventType,
				event_at: eventAt,
				source: input.source ?? "app",
				note: sanitizeText(input.note ?? "", 200),
				recorded_by: input.actor,
				created_at: now
			};
			const schedule = await this.resolveWorkSchedule(input.employeeId);
			const parseMin = (hhmm) => {
				const [h, m] = hhmm.split(":").map((n) => Number.parseInt(n, 10));
				return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
			};
			const dt = new Date(ev.event_at);
			const wibMinutesOfDay = (dt.getUTCHours() + 7) % 24 * 60 + dt.getUTCMinutes();
			const shiftStartMin = parseMin(schedule.shiftStartTime);
			const shiftEndMin = parseMin(schedule.shiftEndTime);
			const lateMinutes = ev.event_type === "clock_in" ? Math.max(0, wibMinutesOfDay - shiftStartMin) : 0;
			const isLate = ev.event_type === "clock_in" && lateMinutes > schedule.lateToleranceMinutes;
			const earlyLeaveMinutes = ev.event_type === "clock_out" ? Math.max(0, shiftEndMin - wibMinutesOfDay) : 0;
			const isEarlyLeave = ev.event_type === "clock_out" && earlyLeaveMinutes > 0;
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				s.attendanceEvents.unshift(ev);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				await sql.query(`insert into attendance_events (id, employee_id, event_type, event_at, source, note, recorded_by)
         values ($1,$2,$3,$4,$5,$6,$7)`, [
					ev.id,
					ev.employee_id,
					ev.event_type,
					ev.event_at,
					ev.source,
					ev.note,
					ev.recorded_by
				]);
			}
			const suffix = isLate ? ` (terlambat ${lateMinutes}m > toleransi ${schedule.lateToleranceMinutes}m)` : isEarlyLeave ? ` (pulang lebih awal ${earlyLeaveMinutes}m sebelum ${schedule.shiftEndTime} WIB)` : "";
			await storeRepo.addAudit(input.actor, "ATTENDANCE_RECORDED", input.employeeId, `${ev.event_type} @ ${ev.event_at}${suffix}`);
			return {
				ok: true,
				event: ev,
				attendanceCheck: {
					...schedule,
					lateMinutes,
					isLate,
					earlyLeaveMinutes,
					isEarlyLeave
				}
			};
		},
		async requestAttendanceAdjustment(input) {
			const parsedDate = new Date(input.adjustedEventAt);
			if (Number.isNaN(parsedDate.getTime())) return {
				ok: false,
				status: 400,
				error: "Waktu koreksi absensi tidak valid."
			};
			const originalEventId = (input.originalEventId ?? "").trim() || null;
			const rec = {
				id: `adj-${crypto.randomUUID()}`,
				employee_id: input.employeeId,
				original_event_id: originalEventId,
				event_type: input.eventType,
				adjusted_event_at: parsedDate.toISOString(),
				reason: sanitizeText(input.reason, 300),
				status: "pending",
				requested_by: input.actor,
				approved_by: null,
				created_at: (/* @__PURE__ */ new Date()).toISOString(),
				decided_at: null
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				if (originalEventId && !s.attendanceEvents.some((ev) => ev.id === originalEventId && ev.employee_id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Event absensi asli tidak ditemukan."
				};
				s.attendanceAdjustments.unshift(rec);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				if (originalEventId) {
					if (!(await sql.query("select id from attendance_events where id = $1 and employee_id = $2 limit 1", [originalEventId, input.employeeId])).length) return {
						ok: false,
						status: 404,
						error: "Event absensi asli tidak ditemukan."
					};
				}
				await sql.query(`insert into attendance_adjustments (
           id, employee_id, original_event_id, event_type, adjusted_event_at, reason, status, requested_by
         ) values ($1,$2,$3,$4,$5,$6,'pending',$7)`, [
					rec.id,
					rec.employee_id,
					rec.original_event_id,
					rec.event_type,
					rec.adjusted_event_at,
					rec.reason,
					rec.requested_by
				]);
			}
			await storeRepo.addAudit(input.actor, "ATTENDANCE_ADJUSTMENT_REQUESTED", input.employeeId, rec.reason);
			return {
				ok: true,
				adjustment: rec
			};
		},
		/**
		* Putuskan pengajuan koreksi absensi (APPROVED/REJECTED).
		*
		* Koreksi yang disetujui TIDAK mengubah event asli (tabel append-only); ia
		* menambah event baru bersumber `adjustment` pada waktu yang dikoreksi agar
		* riwayat dan rekap hari itu mengikuti koreksi. Keputusan kedua atas baris
		* yang sama ditolak 409 supaya koreksi tidak tercatat ganda.
		*/
		async decideAttendanceAdjustment(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const nextStatus = input.decision === "APPROVED" ? "approved" : "rejected";
			const sql = await getReadyPgSql();
			let adjustment;
			let event = null;
			if (!sql) {
				const s = readLocalOps();
				const row = s.attendanceAdjustments.find((a) => a.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Koreksi absensi tidak ditemukan."
				};
				if (row.status !== "pending") return {
					ok: false,
					status: 409,
					error: `Koreksi absensi sudah diputuskan (${row.status}).`
				};
				row.status = nextStatus;
				row.approved_by = input.actor;
				row.decided_at = now;
				if (nextStatus === "approved") {
					event = {
						id: `att-${crypto.randomUUID()}`,
						employee_id: row.employee_id,
						event_type: row.event_type,
						event_at: row.adjusted_event_at,
						source: "adjustment",
						note: sanitizeText(`Koreksi disetujui: ${row.reason}`, 200),
						recorded_by: input.actor,
						created_at: now
					};
					s.attendanceEvents.unshift(event);
				}
				writeLocalOps(s);
				adjustment = row;
			} else {
				await ensureOpsSchema(sql);
				const outcome = await sql.transaction(async (tx) => {
					const row = (await tx.query("select * from attendance_adjustments where id = $1 for update", [input.id]))[0];
					if (!row) return {
						ok: false,
						status: 404,
						error: "Koreksi absensi tidak ditemukan."
					};
					if (String(row.status) !== "pending") return {
						ok: false,
						status: 409,
						error: `Koreksi absensi sudah diputuskan (${String(row.status)}).`
					};
					const adj = {
						id: String(row.id),
						employee_id: String(row.employee_id),
						original_event_id: row.original_event_id ? String(row.original_event_id) : null,
						event_type: String(row.event_type),
						adjusted_event_at: asIsoStr(row.adjusted_event_at),
						reason: String(row.reason ?? ""),
						status: nextStatus,
						requested_by: String(row.requested_by ?? ""),
						approved_by: input.actor,
						created_at: asIsoStr(row.created_at),
						decided_at: now
					};
					let createdEvent = null;
					if (nextStatus === "approved") {
						const newId = `att-${crypto.randomUUID()}`;
						const note = sanitizeText(`Koreksi disetujui: ${adj.reason}`, 200);
						await tx.query(`insert into attendance_events (id, employee_id, event_type, event_at, source, note, recorded_by)
             values ($1,$2,$3,$4,'adjustment',$5,$6)`, [
							newId,
							adj.employee_id,
							adj.event_type,
							adj.adjusted_event_at,
							note,
							input.actor
						]);
						createdEvent = {
							id: newId,
							employee_id: adj.employee_id,
							event_type: adj.event_type,
							event_at: adj.adjusted_event_at,
							source: "adjustment",
							note,
							recorded_by: input.actor,
							created_at: now
						};
					}
					await tx.query("update attendance_adjustments set status = $2, approved_by = $3, decided_at = $4 where id = $1", [
						input.id,
						nextStatus,
						input.actor,
						now
					]);
					return {
						ok: true,
						adjustment: adj,
						event: createdEvent
					};
				});
				if (!outcome.ok) return outcome;
				adjustment = outcome.adjustment;
				event = outcome.event;
			}
			await storeRepo.addAudit(input.actor, "ATTENDANCE_ADJUSTMENT_DECIDED", adjustment.employee_id, `${input.decision} ${adjustment.id}`);
			return {
				ok: true,
				adjustment,
				event
			};
		},
		async createOvertimeRequest(input) {
			const rec = {
				id: `ot-${crypto.randomUUID()}`,
				employee_id: input.employeeId,
				work_date: input.workDate,
				hours: input.hours,
				reason: sanitizeText(input.reason, 300),
				worker_consented: input.workerConsented,
				status: "PENDING",
				requested_by: input.actor,
				approved_by: null,
				created_at: (/* @__PURE__ */ new Date()).toISOString(),
				decided_at: null
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				s.overtimeRequests.unshift(rec);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				await sql.query(`insert into overtime_requests (id, employee_id, work_date, hours, reason, worker_consented, status, requested_by)
         values ($1,$2,$3,$4,$5,$6,'PENDING',$7)`, [
					rec.id,
					rec.employee_id,
					rec.work_date,
					rec.hours,
					rec.reason,
					rec.worker_consented,
					rec.requested_by
				]);
			}
			await storeRepo.addAudit(input.actor, "OVERTIME_REQUESTED", input.employeeId, `${rec.work_date} ${rec.hours}j`);
			return rec;
		},
		async decideOvertime(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				const row = s.overtimeRequests.find((r) => r.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Permintaan lembur tidak ditemukan."
				};
				if (input.decision === "APPROVED_AND_VERIFIED" && !row.worker_consented) return {
					ok: false,
					status: 400,
					error: "Persetujuan pekerja wajib ada sebelum lembur disetujui."
				};
				row.status = input.decision;
				row.approved_by = input.actor;
				row.decided_at = now;
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				const rows = await sql.query("select worker_consented from overtime_requests where id = $1", [input.id]);
				if (!rows[0]) return {
					ok: false,
					status: 404,
					error: "Permintaan lembur tidak ditemukan."
				};
				if (input.decision === "APPROVED_AND_VERIFIED" && !rows[0].worker_consented) return {
					ok: false,
					status: 400,
					error: "Persetujuan pekerja wajib ada sebelum lembur disetujui."
				};
				await sql.query("update overtime_requests set status = $2, approved_by = $3, decided_at = $4 where id = $1", [
					input.id,
					input.decision,
					input.actor,
					now
				]);
			}
			await storeRepo.addAudit(input.actor, "OVERTIME_DECIDED", input.id, input.decision);
			return { ok: true };
		},
		async createLeaveRequest(input) {
			if (!isValidIsoDate(input.startDate) || !isValidIsoDate(input.endDate)) return {
				ok: false,
				status: 400,
				error: "Tanggal cuti tidak valid."
			};
			if (input.endDate < input.startDate) return {
				ok: false,
				status: 400,
				error: "Tanggal selesai cuti tidak boleh sebelum tanggal mulai."
			};
			if (!Number.isInteger(input.days) || input.days < 1 || input.days > 90) return {
				ok: false,
				status: 400,
				error: "Jumlah hari cuti harus 1 sampai 90 hari."
			};
			const rec = {
				id: `lv-${crypto.randomUUID()}`,
				employee_id: input.employeeId,
				leave_type: input.leaveType,
				start_date: input.startDate,
				end_date: input.endDate,
				days: input.days,
				reason: sanitizeText(input.reason, 300),
				status: "pending",
				requested_by: input.actor,
				approved_by: null,
				created_at: (/* @__PURE__ */ new Date()).toISOString(),
				decided_at: null,
				decision_note: ""
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				s.leaveRequests.unshift(rec);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				await sql.query(`insert into leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, requested_by)
         values ($1,$2,$3,$4,$5,$6,$7,'pending',$8)`, [
					rec.id,
					rec.employee_id,
					rec.leave_type,
					rec.start_date,
					rec.end_date,
					rec.days,
					rec.reason,
					rec.requested_by
				]);
			}
			await storeRepo.addAudit(input.actor, "LEAVE_REQUESTED", input.employeeId, `${rec.leave_type} ${rec.days} hari`);
			return {
				ok: true,
				leave: rec
			};
		},
		/**
		* Atur jatah cuti tahunan khusus untuk seorang karyawan (mengalahkan nilai
		* bawaan `hr.annual_leave_days`). Satu baris per (employee_id, year).
		*/
		async upsertLeaveBalance(input) {
			const carryoverDays = input.carryoverDays ?? 0;
			if (!Number.isInteger(input.year) || input.year < 2e3 || input.year > 2100) return {
				ok: false,
				status: 400,
				error: "Tahun saldo cuti tidak valid."
			};
			if (!Number.isInteger(input.entitlementDays) || input.entitlementDays < 0 || input.entitlementDays > 365) return {
				ok: false,
				status: 400,
				error: "Jatah cuti tahunan harus 0 sampai 365 hari."
			};
			if (!Number.isInteger(carryoverDays) || carryoverDays < 0 || carryoverDays > 365) return {
				ok: false,
				status: 400,
				error: "Carryover cuti harus 0 sampai 365 hari."
			};
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const cleanNote = sanitizeText(input.note ?? "", 200);
			const sql = await getReadyPgSql();
			let balance;
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				const rows = s.leaveBalances ??= [];
				const existing = rows.find((b) => b.employee_id === input.employeeId && Number(b.year) === input.year);
				if (existing) {
					existing.entitlement_days = input.entitlementDays;
					existing.carryover_days = carryoverDays;
					existing.note = cleanNote;
					existing.updated_by = input.actor;
					existing.updated_at = now;
					balance = existing;
				} else {
					balance = {
						id: `lvb-${crypto.randomUUID()}`,
						employee_id: input.employeeId,
						year: input.year,
						entitlement_days: input.entitlementDays,
						carryover_days: carryoverDays,
						note: cleanNote,
						updated_by: input.actor,
						updated_at: now
					};
					rows.unshift(balance);
				}
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				if (!(await sql.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				balance = mapLeaveBalanceRow((await sql.query(`insert into leave_balances (id, employee_id, year, entitlement_days, carryover_days, note, updated_by)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (employee_id, year) do update set
           entitlement_days = excluded.entitlement_days,
           carryover_days = excluded.carryover_days,
           note = excluded.note,
           updated_by = excluded.updated_by,
           updated_at = now()
         returning *`, [
					`lvb-${crypto.randomUUID()}`,
					input.employeeId,
					input.year,
					input.entitlementDays,
					carryoverDays,
					cleanNote,
					input.actor
				]))[0]);
			}
			await storeRepo.addAudit(input.actor, "LEAVE_BALANCE_UPDATED", input.employeeId, `${input.year}: jatah ${input.entitlementDays} + carryover ${carryoverDays} hari`);
			return {
				ok: true,
				balance
			};
		},
		/**
		* Putuskan pengajuan cuti (APPROVED/REJECTED).
		*
		* Cuti tahunan yang disetujui tidak boleh melebihi saldo (jatah + carryover)
		* tahun tanggal mulainya; pemakaian dihitung dari cuti berstatus approved.
		* Keputusan kedua atas baris yang sama ditolak 409. Jalur SQL mengunci baris
		* cuti dan baris karyawan agar dua persetujuan bersamaan tidak melampaui saldo.
		*/
		async decideLeaveRequest(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const nextStatus = input.decision === "APPROVED" ? "approved" : "rejected";
			const cleanNote = sanitizeText(input.note ?? "", 200);
			const defaultAnnualLeaveDays = await resolveDefaultAnnualLeaveDays();
			const sql = await getReadyPgSql();
			let leave;
			if (!sql) {
				const s = readLocalOps();
				const row = s.leaveRequests.find((l) => l.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Pengajuan cuti tidak ditemukan."
				};
				if (row.status !== "pending") return {
					ok: false,
					status: 409,
					error: `Pengajuan cuti sudah diputuskan (${row.status}).`
				};
				if (input.decision === "APPROVED" && row.leave_type === "annual") {
					const year = String(row.start_date).slice(0, 4);
					const bal = (s.leaveBalances ?? []).find((b) => b.employee_id === row.employee_id && String(b.year) === year);
					const entitlement = bal ? Number(bal.entitlement_days) + Number(bal.carryover_days) : defaultAnnualLeaveDays;
					const used = s.leaveRequests.filter((l) => l.id !== row.id && l.employee_id === row.employee_id && l.status === "approved" && l.leave_type === "annual" && String(l.start_date).slice(0, 4) === year).reduce((sum, l) => sum + Number(l.days), 0);
					if (used + Number(row.days) > entitlement) return {
						ok: false,
						status: 409,
						error: `Saldo cuti tahunan tidak cukup: sisa ${Math.max(0, entitlement - used)} hari, pengajuan ${row.days} hari.`
					};
				}
				row.status = nextStatus;
				row.approved_by = input.actor;
				row.decided_at = now;
				row.decision_note = cleanNote;
				writeLocalOps(s);
				leave = row;
			} else {
				await ensureOpsSchema(sql);
				const outcome = await sql.transaction(async (tx) => {
					const row = (await tx.query("select * from leave_requests where id = $1 for update", [input.id]))[0];
					if (!row) return {
						ok: false,
						status: 404,
						error: "Pengajuan cuti tidak ditemukan."
					};
					if (String(row.status) !== "pending") return {
						ok: false,
						status: 409,
						error: `Pengajuan cuti sudah diputuskan (${String(row.status)}).`
					};
					const current = mapLeaveRow(row);
					if (input.decision === "APPROVED" && current.leave_type === "annual") {
						const year = current.start_date.slice(0, 4);
						await tx.query("select id from employees where id = $1 for update", [current.employee_id]);
						const balRows = await tx.query("select entitlement_days, carryover_days from leave_balances where employee_id = $1 and year = $2", [current.employee_id, Number(year)]);
						const entitlement = balRows[0] ? Number(balRows[0].entitlement_days) + Number(balRows[0].carryover_days) : defaultAnnualLeaveDays;
						const usedRows = await tx.query(`select coalesce(sum(days), 0)::int as used
               from leave_requests
              where employee_id = $1 and status = 'approved' and leave_type = 'annual'
                and start_date >= $2 and start_date < $3`, [
							current.employee_id,
							`${year}-01-01`,
							`${Number(year) + 1}-01-01`
						]);
						const used = Number(usedRows[0]?.used ?? 0);
						if (used + current.days > entitlement) return {
							ok: false,
							status: 409,
							error: `Saldo cuti tahunan tidak cukup: sisa ${Math.max(0, entitlement - used)} hari, pengajuan ${current.days} hari.`
						};
					}
					return {
						ok: true,
						leave: mapLeaveRow((await tx.query(`update leave_requests
              set status = $2, approved_by = $3, decided_at = $4, decision_note = $5
            where id = $1
            returning *`, [
							input.id,
							nextStatus,
							input.actor,
							now,
							cleanNote
						]))[0])
					};
				});
				if (!outcome.ok) return outcome;
				leave = outcome.leave;
			}
			await storeRepo.addAudit(input.actor, "LEAVE_DECIDED", leave.employee_id, `${input.decision} ${leave.id}${leave.decision_note ? `: ${leave.decision_note}` : ""}`);
			return {
				ok: true,
				leave
			};
		},
		async setSalaryRevision(input) {
			if (!isValidIsoDate(input.effectiveDate)) return {
				ok: false,
				status: 400,
				error: "Tanggal efektif revisi gaji tidak valid (YYYY-MM-DD)."
			};
			if (input.effectiveDate < "2000-01-01" || input.effectiveDate > "2100-12-31") return {
				ok: false,
				status: 400,
				error: "Tanggal efektif revisi gaji harus di antara 2000 dan 2100."
			};
			if (!Number.isInteger(input.basicSalary) || input.basicSalary < 1 || input.basicSalary > 1e9) return {
				ok: false,
				status: 400,
				error: "Gaji pokok revisi harus bilangan bulat 1 sampai 1.000.000.000 rupiah."
			};
			const fixedAllowances = input.fixedAllowances ?? 0;
			const nonFixedAllowances = input.nonFixedAllowances ?? 0;
			if (!Number.isInteger(fixedAllowances) || fixedAllowances < 0 || fixedAllowances > 5e8) return {
				ok: false,
				status: 400,
				error: "Tunjangan tetap revisi harus bilangan bulat 0 sampai 500.000.000 rupiah."
			};
			if (!Number.isInteger(nonFixedAllowances) || nonFixedAllowances < 0 || nonFixedAllowances > 5e8) return {
				ok: false,
				status: 400,
				error: "Tunjangan tidak tetap revisi harus bilangan bulat 0 sampai 500.000.000 rupiah."
			};
			const reason = sanitizeText(input.reason ?? "", 200);
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			let revision;
			if (!sql) {
				const s = readLocalOps();
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				const rows = s.salaryRevisions ??= [];
				const existing = rows.find((r) => r.employee_id === input.employeeId && r.effective_date === input.effectiveDate);
				if (existing) {
					existing.basic_salary = input.basicSalary;
					existing.fixed_allowances = fixedAllowances;
					existing.non_fixed_allowances = nonFixedAllowances;
					existing.reason = reason;
					existing.updated_by = input.actor;
					existing.updated_at = now;
					revision = existing;
				} else {
					revision = {
						id: `salrev-${crypto.randomUUID()}`,
						employee_id: input.employeeId,
						effective_date: input.effectiveDate,
						basic_salary: input.basicSalary,
						fixed_allowances: fixedAllowances,
						non_fixed_allowances: nonFixedAllowances,
						reason,
						created_by: input.actor,
						created_at: now,
						updated_by: input.actor,
						updated_at: now
					};
					rows.unshift(revision);
				}
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				const outcome = await sql.transaction(async (tx) => {
					if (!(await tx.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
						ok: false,
						status: 404,
						error: "Karyawan tidak ditemukan."
					};
					return {
						ok: true,
						revision: mapSalaryRevisionRow((await tx.query(`insert into employee_salary_revisions (
             id, employee_id, effective_date, basic_salary, fixed_allowances, non_fixed_allowances,
             reason, created_by, created_at, updated_by, updated_at
           ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$8,$9)
           on conflict (employee_id, effective_date) do update set
             basic_salary = excluded.basic_salary,
             fixed_allowances = excluded.fixed_allowances,
             non_fixed_allowances = excluded.non_fixed_allowances,
             reason = excluded.reason,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at
           returning *`, [
							`salrev-${crypto.randomUUID()}`,
							input.employeeId,
							input.effectiveDate,
							input.basicSalary,
							fixedAllowances,
							nonFixedAllowances,
							reason,
							input.actor,
							now
						]))[0])
					};
				});
				if (!outcome.ok) return outcome;
				revision = outcome.revision;
			}
			await storeRepo.addAudit(input.actor, "SALARY_REVISION_SET", input.employeeId, `${input.effectiveDate} gaji Rp${input.basicSalary.toLocaleString("id-ID")}${reason ? `: ${reason}` : ""}`);
			return {
				ok: true,
				revision
			};
		},
		async clearSalaryRevision(input) {
			const sql = await getReadyPgSql();
			let removed;
			if (!sql) {
				const s = readLocalOps();
				const rows = s.salaryRevisions ?? [];
				const row = rows.find((r) => r.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Revisi gaji tidak ditemukan."
				};
				s.salaryRevisions = rows.filter((r) => r.id !== input.id);
				writeLocalOps(s);
				removed = row;
			} else {
				await ensureOpsSchema(sql);
				const rows = await sql.query("delete from employee_salary_revisions where id = $1 returning *", [input.id]);
				if (!rows[0]) return {
					ok: false,
					status: 404,
					error: "Revisi gaji tidak ditemukan."
				};
				removed = mapSalaryRevisionRow(rows[0]);
			}
			await storeRepo.addAudit(input.actor, "SALARY_REVISION_DELETED", removed.employee_id, `${removed.effective_date} gaji Rp${removed.basic_salary.toLocaleString("id-ID")}`);
			return {
				ok: true,
				deleted: true,
				revision: removed
			};
		},
		async setPayrollAdjustment(input) {
			if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.periodKey)) return {
				ok: false,
				status: 400,
				error: "Periode payroll harus berformat YYYY-MM."
			};
			if (!PAYROLL_ADJUSTMENT_KINDS.includes(input.kind)) return {
				ok: false,
				status: 400,
				error: "Jenis penyesuaian payroll tidak dikenal."
			};
			if (!Number.isInteger(input.amount) || input.amount < 1 || input.amount > 5e8) return {
				ok: false,
				status: 400,
				error: "Nominal penyesuaian harus bilangan bulat 1 sampai 500.000.000 rupiah."
			};
			const note = sanitizeText(input.note ?? "", 200);
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			let adjustment;
			if (!sql) {
				const s = readLocalOps();
				const period = s.payrollPeriods.find((p) => p.period_key === input.periodKey);
				if (period) {
					const editCheck = assertPayrollEditable(period.status);
					if (!editCheck.ok) return {
						ok: false,
						status: 409,
						error: editCheck.error
					};
				}
				if (!s.employees.some((e) => e.id === input.employeeId)) return {
					ok: false,
					status: 404,
					error: "Karyawan tidak ditemukan."
				};
				const rows = s.payrollAdjustments ??= [];
				const existing = rows.find((a) => a.employee_id === input.employeeId && a.period_key === input.periodKey && a.kind === input.kind);
				if (existing) {
					existing.amount = input.amount;
					existing.note = note;
					existing.updated_by = input.actor;
					existing.updated_at = now;
					adjustment = existing;
				} else {
					adjustment = {
						id: `padj-${crypto.randomUUID()}`,
						employee_id: input.employeeId,
						period_key: input.periodKey,
						kind: input.kind,
						amount: input.amount,
						note,
						updated_by: input.actor,
						updated_at: now
					};
					rows.unshift(adjustment);
				}
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				const outcome = await sql.transaction(async (tx) => {
					const periodRows = await tx.query("select status from payroll_periods where period_key = $1 for update", [input.periodKey]);
					if (periodRows[0]) {
						const editCheck = assertPayrollEditable(String(periodRows[0].status));
						if (!editCheck.ok) return {
							ok: false,
							status: 409,
							error: editCheck.error
						};
					}
					if (!(await tx.query("select id from employees where id = $1 limit 1", [input.employeeId])).length) return {
						ok: false,
						status: 404,
						error: "Karyawan tidak ditemukan."
					};
					return {
						ok: true,
						adjustment: mapPayrollAdjustmentRow((await tx.query(`insert into payroll_adjustments (id, employee_id, period_key, kind, amount, note, updated_by)
           values ($1,$2,$3,$4,$5,$6,$7)
           on conflict (employee_id, period_key, kind) do update set
             amount = excluded.amount,
             note = excluded.note,
             updated_by = excluded.updated_by,
             updated_at = now()
           returning *`, [
							`padj-${crypto.randomUUID()}`,
							input.employeeId,
							input.periodKey,
							input.kind,
							input.amount,
							note,
							input.actor
						]))[0])
					};
				});
				if (!outcome.ok) return outcome;
				adjustment = outcome.adjustment;
			}
			await storeRepo.addAudit(input.actor, "PAYROLL_ADJUSTMENT_SET", input.employeeId, `${input.periodKey} ${input.kind} Rp${input.amount.toLocaleString("id-ID")}${note ? `: ${note}` : ""}`);
			return {
				ok: true,
				adjustment
			};
		},
		async clearPayrollAdjustment(input) {
			const sql = await getReadyPgSql();
			let removed;
			if (!sql) {
				const s = readLocalOps();
				const rows = s.payrollAdjustments ?? [];
				const row = rows.find((a) => a.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Penyesuaian payroll tidak ditemukan."
				};
				const period = s.payrollPeriods.find((p) => p.period_key === row.period_key);
				if (period) {
					const editCheck = assertPayrollEditable(period.status);
					if (!editCheck.ok) return {
						ok: false,
						status: 409,
						error: editCheck.error
					};
				}
				s.payrollAdjustments = rows.filter((a) => a.id !== input.id);
				writeLocalOps(s);
				removed = row;
			} else {
				await ensureOpsSchema(sql);
				const outcome = await sql.transaction(async (tx) => {
					const peek = await tx.query("select period_key from payroll_adjustments where id = $1", [input.id]);
					if (!peek[0]) return {
						ok: false,
						status: 404,
						error: "Penyesuaian payroll tidak ditemukan."
					};
					const periodKey = String(peek[0].period_key);
					const periodRows = await tx.query("select status from payroll_periods where period_key = $1 for update", [periodKey]);
					if (periodRows[0]) {
						const editCheck = assertPayrollEditable(String(periodRows[0].status));
						if (!editCheck.ok) return {
							ok: false,
							status: 409,
							error: editCheck.error
						};
					}
					const rows = await tx.query("select * from payroll_adjustments where id = $1 for update", [input.id]);
					if (!rows[0]) return {
						ok: false,
						status: 404,
						error: "Penyesuaian payroll tidak ditemukan."
					};
					const existing = mapPayrollAdjustmentRow(rows[0]);
					await tx.query("delete from payroll_adjustments where id = $1", [input.id]);
					return {
						ok: true,
						adjustment: existing
					};
				});
				if (!outcome.ok) return outcome;
				removed = outcome.adjustment;
			}
			await storeRepo.addAudit(input.actor, "PAYROLL_ADJUSTMENT_DELETED", removed.employee_id, `${removed.period_key} ${removed.kind} Rp${removed.amount.toLocaleString("id-ID")}`);
			return {
				ok: true,
				deleted: true,
				adjustment: removed
			};
		},
		async generatePayrollPreview(periodKey, actor) {
			const hr = await this.getHrSnapshot();
			const existingPeriod = hr.payrollPeriods.find((p) => p.period_key === periodKey);
			if (existingPeriod) {
				const editCheck = assertPayrollEditable(existingPeriod.status);
				if (!editCheck.ok) return {
					ok: false,
					status: 409,
					error: editCheck.error
				};
			}
			const periodSources = await loadPayrollPeriodSources(periodKey);
			const globalSchedule = await this.resolveWorkSchedule();
			const [wageRules, divisorCfg, microExCfg] = await Promise.all([
				configRepo.listWageRules(),
				configRepo.resolveValue("payroll.overtime_divisor").catch(() => null),
				configRepo.resolveValue("payroll.micro_small_exception_verified").catch(() => null)
			]);
			const policy = {
				...DEFAULT_SALARY_POLICY,
				overtimeDivisor: Number(divisorCfg?.value) > 0 ? Number(divisorCfg?.value) : DEFAULT_SALARY_POLICY.overtimeDivisor
			};
			const microException = microExCfg?.value === true;
			const asOfDate = `${periodKey}-28`;
			const rows = [];
			const anomalies = [];
			for (const emp of hr.employees.filter((e) => e.active)) {
				const tenureMonths = completedMonthsBetween(emp.employment_start_date, asOfDate);
				const activeRevision = hr.salaryRevisions.filter((r) => r.employee_id === emp.id && r.effective_date <= asOfDate).sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0] ?? null;
				const effectiveBasicSalary = activeRevision ? Number(activeRevision.basic_salary) : emp.basic_salary;
				const effectiveFixedAllowances = activeRevision ? Number(activeRevision.fixed_allowances) : emp.fixed_allowances;
				const effectiveNonFixedAllowances = activeRevision ? Number(activeRevision.non_fixed_allowances) : emp.non_fixed_allowances;
				const minWage = resolveMinimumWageRule(wageRules, emp.regency_code, `${periodKey}-01`);
				const wageCheck = validateMinimumWage({
					tenureMonths,
					basicSalary: effectiveBasicSalary,
					fixedAllowances: effectiveFixedAllowances,
					nonFixedAllowances: effectiveNonFixedAllowances,
					minimumRule: minWage.rule,
					grade: emp.job_grade,
					microSmallVerifiedException: microException
				});
				if (!wageCheck.ok) anomalies.push(`${emp.employee_code} (${emp.full_name}): ${wageCheck.message}`);
				if (wageCheck.verificationWarning) anomalies.push(`${emp.employee_code}: ${wageCheck.verificationWarning}`);
				const ot = calculateLegalOvertime({
					basicSalary: effectiveBasicSalary,
					fixedAllowances: effectiveFixedAllowances,
					entries: periodSources.overtimeRequests.filter((o) => o.employee_id === emp.id && o.work_date.startsWith(periodKey)).map((o) => ({
						hours: o.hours,
						status: o.status
					})),
					policy
				});
				if (ot.excludedHours > 0) anomalies.push(`${emp.employee_code}: ${ot.excludedHours} jam lembur belum disetujui (tidak dihitung).`);
				const paidLeaveDays = periodSources.leaveRequests.filter((l) => l.employee_id === emp.id && l.status === "approved" && l.leave_type !== "unpaid" && l.start_date.startsWith(periodKey)).reduce((s, l) => s + l.days, 0);
				const unpaidDays = periodSources.leaveRequests.filter((l) => l.employee_id === emp.id && l.status === "approved" && l.leave_type === "unpaid" && l.start_date.startsWith(periodKey)).reduce((s, l) => s + l.days, 0);
				const schedule = applyEmployeeScheduleOverride(globalSchedule, hr.workSchedules.find((w) => w.employee_id === emp.id) ?? null);
				const attendanceSummary = summarizeAttendancePeriod({
					periodKey,
					employeeId: emp.id,
					events: periodSources.attendanceEvents,
					approvedAdjustments: periodSources.attendanceAdjustments,
					schedule
				});
				if (attendanceSummary.lateDays > 0) anomalies.push(`${emp.employee_code}: terlambat ${attendanceSummary.lateDays} hari (total ${attendanceSummary.lateMinutes} menit).`);
				if (attendanceSummary.earlyLeaveDays > 0) anomalies.push(`${emp.employee_code}: pulang lebih awal ${attendanceSummary.earlyLeaveDays} hari (total ${attendanceSummary.earlyLeaveMinutes} menit).`);
				if (attendanceSummary.missingClockOutDays > 0) anomalies.push(`${emp.employee_code}: ${attendanceSummary.missingClockOutDays} hari belum absen pulang.`);
				const adjustmentByKind = /* @__PURE__ */ new Map();
				for (const adj of hr.payrollAdjustments) {
					if (adj.employee_id !== emp.id || adj.period_key !== periodKey) continue;
					const amount = Number(adj.amount);
					if (!Number.isFinite(amount) || amount <= 0) continue;
					adjustmentByKind.set(adj.kind, (adjustmentByKind.get(adj.kind) ?? 0) + amount);
				}
				const adjAmount = (kind) => adjustmentByKind.get(kind) ?? 0;
				const adjustmentEarnings = adjAmount("bonus") + adjAmount("commission") + adjAmount("other_earning") + adjAmount("adjustment_earning");
				const adjustmentDeductions = adjAmount("bpjs_employee") + adjAmount("tax") + adjAmount("loan_repayment") + adjAmount("other_deduction");
				const adjustmentEmployerCosts = adjAmount("bpjs_employer") + adjAmount("other_employer_cost");
				const payroll = calculatePayrollItem({
					employeeId: emp.id,
					periodKey,
					periodStatus: "CALCULATED",
					basicSalary: effectiveBasicSalary,
					fixedAllowances: effectiveFixedAllowances,
					nonFixedAllowancesEarned: effectiveNonFixedAllowances,
					overtimePay: ot.totalOvertimePay,
					approvedCommission: adjAmount("commission"),
					approvedBonus: adjAmount("bonus"),
					otherEarnings: adjAmount("other_earning"),
					approvedAdjustments: adjAmount("adjustment_earning"),
					employeeSocialSecurityShare: adjAmount("bpjs_employee"),
					incomeTaxWithholding: adjAmount("tax"),
					authorizedLoanRepayment: adjAmount("loan_repayment"),
					otherLawfulDeductions: adjAmount("other_deduction"),
					employerSocialSecurityShare: adjAmount("bpjs_employer"),
					otherEmployerCosts: adjAmount("other_employer_cost"),
					paidLeaveDays,
					unpaidAbsentDaysVerified: unpaidDays,
					policyVersion: `cfg-epoch-${configRepo.getCacheEpoch()}`
				});
				rows.push({
					employeeId: emp.id,
					employeeCode: emp.employee_code,
					fullName: emp.full_name,
					jobGrade: emp.job_grade,
					regencyCode: emp.regency_code,
					tenureMonths,
					minimumWageStatus: minWage.status,
					minimumWageCheckOk: wageCheck.ok,
					minimumWageMessage: wageCheck.message,
					verificationWarning: wageCheck.verificationWarning,
					overtimeEligibleHours: ot.eligibleHours,
					overtimeExcludedHours: ot.excludedHours,
					adjustmentEarnings,
					adjustmentDeductions,
					adjustmentEmployerCosts,
					salaryRevisionId: activeRevision?.id ?? null,
					salaryEffectiveDate: activeRevision?.effective_date ?? null,
					attendanceSummary,
					payroll
				});
			}
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const period = {
				period_key: periodKey,
				status: "CALCULATED",
				snapshot_json: {
					generatedAt: now,
					rows,
					anomalies
				},
				total_gross: rows.reduce((s, r) => s + r.payroll.grossPay, 0),
				total_deductions: rows.reduce((s, r) => s + r.payroll.employeeDeductions, 0),
				total_take_home: rows.reduce((s, r) => s + r.payroll.takeHomePay, 0),
				total_employer_cost: rows.reduce((s, r) => s + r.payroll.employerTotalCost, 0),
				locked_by: null,
				locked_at: null,
				reopen_reason: existingPeriod?.reopen_reason ?? "",
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				const idx = s.payrollPeriods.findIndex((p) => p.period_key === periodKey);
				if (idx >= 0) s.payrollPeriods[idx] = period;
				else s.payrollPeriods.unshift(period);
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				await sql.query(`insert into payroll_periods (
           period_key, status, snapshot_json, total_gross, total_deductions,
           total_take_home, total_employer_cost, reopen_reason, updated_at
         ) values ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9)
         on conflict (period_key) do update set
           status = excluded.status,
           snapshot_json = excluded.snapshot_json,
           total_gross = excluded.total_gross,
           total_deductions = excluded.total_deductions,
           total_take_home = excluded.total_take_home,
           total_employer_cost = excluded.total_employer_cost,
           updated_at = excluded.updated_at`, [
					period.period_key,
					period.status,
					JSON.stringify(period.snapshot_json),
					period.total_gross,
					period.total_deductions,
					period.total_take_home,
					period.total_employer_cost,
					period.reopen_reason,
					period.updated_at
				]);
			}
			await storeRepo.addAudit(actor, "PAYROLL_PREVIEW_GENERATED", periodKey, `${rows.length} karyawan, THP Rp${period.total_take_home.toLocaleString("id-ID")}`);
			return {
				ok: true,
				period
			};
		},
		async setPayrollPeriodStatus(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const existing = (await this.getHrSnapshot()).payrollPeriods.find((p) => p.period_key === input.periodKey);
			if (!existing) return {
				ok: false,
				status: 404,
				error: "Periode payroll belum dihitung."
			};
			if (input.targetStatus === "REOPENED_WITH_APPROVAL" && input.reason.trim().length < 5) return {
				ok: false,
				status: 400,
				error: "Alasan buka ulang periode wajib minimal 5 karakter."
			};
			const updated = {
				...existing,
				status: input.targetStatus,
				locked_by: input.targetStatus === "LOCKED" ? input.actor : existing.locked_by,
				locked_at: input.targetStatus === "LOCKED" ? now : existing.locked_at,
				reopen_reason: input.targetStatus === "REOPENED_WITH_APPROVAL" ? sanitizeText(input.reason, 300) : existing.reopen_reason,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				const idx = s.payrollPeriods.findIndex((p) => p.period_key === input.periodKey);
				if (idx >= 0) s.payrollPeriods[idx] = updated;
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				await sql.query(`update payroll_periods set status = $2, locked_by = $3, locked_at = $4, reopen_reason = $5, updated_at = $6
          where period_key = $1`, [
					updated.period_key,
					updated.status,
					updated.locked_by,
					updated.locked_at,
					updated.reopen_reason,
					updated.updated_at
				]);
			}
			await storeRepo.addAudit(input.actor, `PAYROLL_${input.targetStatus}`, input.periodKey, input.reason || "Status periode diperbarui");
			return {
				ok: true,
				period: updated
			};
		},
		async getReceivables() {
			const [orders, termsCfg, remCfg] = await Promise.all([
				storeRepo.getOrders(),
				configRepo.resolveValue("billing.payment_terms_days").catch(() => null),
				configRepo.resolveValue("billing.reminder_days_before_due").catch(() => null)
			]);
			const paymentTermsDays = Number.isFinite(Number(termsCfg?.value)) ? Number(termsCfg?.value) : 7;
			const reminderDaysBeforeDue = Number.isFinite(Number(remCfg?.value)) ? Number(remCfg?.value) : 2;
			let cases = [];
			let activities = [];
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				cases = s.collectionCases;
				activities = s.collectionActivities;
			} else {
				await ensureOpsSchema(sql);
				const [cRows, aRows] = await Promise.all([sql.query("select * from collection_cases"), sql.query("select * from collection_activities order by created_at desc limit 500")]);
				cases = cRows.map((r) => ({
					...r,
					due_date: r.due_date ? asDateStr(r.due_date) : null,
					promise_date: r.promise_date ? asDateStr(r.promise_date) : null,
					updated_at: asIsoStr(r.updated_at)
				}));
				activities = aRows.map((r) => ({
					...r,
					promise_date: r.promise_date ? asDateStr(r.promise_date) : null,
					created_at: asIsoStr(r.created_at)
				}));
			}
			const caseByOrder = new Map(cases.map((c) => [c.order_code, c]));
			const todayMs = (/* @__PURE__ */ new Date(`${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}T00:00:00Z`)).getTime();
			const items = [];
			for (const o of orders) {
				if (o.status === "batal" || o.price == null || o.price <= 0) continue;
				const balance = computePaymentBalance({
					total: o.price,
					paid: o.paid
				});
				if (balance.remainingAmount <= 0) continue;
				const existing = caseByOrder.get(o.code);
				const baseCreated = new Date(o.created_at);
				const fallbackDue = new Date(baseCreated.getTime() + paymentTermsDays * 864e5).toISOString().slice(0, 10);
				const dueDate = existing?.due_date || fallbackDue;
				const dueMs = (/* @__PURE__ */ new Date(`${dueDate}T00:00:00Z`)).getTime();
				const daysOverdue = Math.floor((todayMs - dueMs) / 864e5);
				const agingBucket = daysOverdue <= 0 ? "not_due" : daysOverdue <= 7 ? "1_7" : daysOverdue <= 30 ? "8_30" : daysOverdue <= 60 ? "31_60" : "over_60";
				const derivedStatus = existing?.status ? existing.status : daysOverdue > 0 ? "overdue" : daysOverdue >= -reminderDaysBeforeDue ? "due_soon" : "not_due";
				items.push({
					orderCode: o.code,
					customerName: o.name,
					customerWaMasked: maskPhonesInText(o.wa),
					totalAmount: balance.totalAmount,
					paidAmount: balance.dpAmount,
					remainingAmount: balance.remainingAmount,
					dueDate,
					daysOverdue: Math.max(0, daysOverdue),
					agingBucket,
					collectionStatus: derivedStatus,
					promiseDate: existing?.promise_date ?? null,
					disputeReason: existing?.dispute_reason ?? "",
					reminderPaused: derivedStatus === "disputed" || derivedStatus === "collection_hold",
					activities: activities.filter((a) => a.order_code === o.code).slice(0, 10)
				});
			}
			items.sort((a, b) => b.daysOverdue - a.daysOverdue || b.remainingAmount - a.remainingAmount);
			return {
				paymentTermsDays,
				reminderDaysBeforeDue,
				totals: {
					totalOutstanding: items.reduce((s, i) => s + i.remainingAmount, 0),
					overdueAmount: items.filter((i) => i.daysOverdue > 0).reduce((s, i) => s + i.remainingAmount, 0),
					disputedCount: items.filter((i) => i.collectionStatus === "disputed").length,
					count: items.length
				},
				items
			};
		},
		async logCollectionActivity(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			let caseId = `col-${crypto.randomUUID()}`;
			const nextStatus = input.status ?? (input.promiseDate ? "promise_to_pay" : "overdue");
			if (!sql) {
				const s = readLocalOps();
				let col = s.collectionCases.find((c) => c.order_code === input.orderCode);
				if (!col) {
					col = {
						id: caseId,
						order_code: input.orderCode,
						status: nextStatus,
						due_date: null,
						promise_date: input.promiseDate ?? null,
						assigned_to: input.actor,
						dispute_reason: sanitizeText(input.disputeReason ?? "", 300),
						updated_at: now
					};
					s.collectionCases.push(col);
				} else {
					caseId = col.id;
					col.status = input.status ?? col.status;
					if (input.promiseDate !== void 0) col.promise_date = input.promiseDate;
					if (input.disputeReason !== void 0) col.dispute_reason = sanitizeText(input.disputeReason, 300);
					col.updated_at = now;
				}
				const activity = {
					id: `cact-${crypto.randomUUID()}`,
					case_id: caseId,
					order_code: input.orderCode,
					channel: input.channel,
					outcome: sanitizeText(input.outcome, 120),
					promise_date: input.promiseDate ?? null,
					note: sanitizeText(input.note, 400),
					actor: input.actor,
					created_at: now
				};
				s.collectionActivities.unshift(activity);
				writeLocalOps(s);
				await storeRepo.addAudit(input.actor, "COLLECTION_ACTIVITY", input.orderCode, `${input.channel}: ${activity.outcome}`);
				return {
					case: col,
					activity
				};
			}
			await ensureOpsSchema(sql);
			const existing = await sql.query("select id from collection_cases where order_code = $1 limit 1", [input.orderCode]);
			if (existing[0]) {
				caseId = existing[0].id;
				await sql.query(`update collection_cases set status = $2, promise_date = coalesce($3, promise_date),
            dispute_reason = case when $4 <> '' then $4 else dispute_reason end, updated_at = $5
          where id = $1`, [
					caseId,
					nextStatus,
					input.promiseDate ?? null,
					sanitizeText(input.disputeReason ?? "", 300),
					now
				]);
			} else await sql.query(`insert into collection_cases (id, order_code, status, promise_date, assigned_to, dispute_reason, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7)`, [
				caseId,
				input.orderCode,
				nextStatus,
				input.promiseDate ?? null,
				input.actor,
				sanitizeText(input.disputeReason ?? "", 300),
				now
			]);
			const activity = {
				id: `cact-${crypto.randomUUID()}`,
				case_id: caseId,
				order_code: input.orderCode,
				channel: input.channel,
				outcome: sanitizeText(input.outcome, 120),
				promise_date: input.promiseDate ?? null,
				note: sanitizeText(input.note, 400),
				actor: input.actor,
				created_at: now
			};
			await sql.query(`insert into collection_activities (id, case_id, order_code, channel, outcome, promise_date, note, actor)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`, [
				activity.id,
				activity.case_id,
				activity.order_code,
				activity.channel,
				activity.outcome,
				activity.promise_date,
				activity.note,
				activity.actor
			]);
			await storeRepo.addAudit(input.actor, "COLLECTION_ACTIVITY", input.orderCode, `${input.channel}: ${activity.outcome}`);
			return {
				case: {
					id: caseId,
					order_code: input.orderCode,
					status: nextStatus,
					due_date: null,
					promise_date: input.promiseDate ?? null,
					assigned_to: input.actor,
					dispute_reason: sanitizeText(input.disputeReason ?? "", 300),
					updated_at: now
				},
				activity
			};
		},
		async getIncidentsSnapshot() {
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				return {
					incidents: s.incidents.slice(0, 100),
					updates: s.incidentUpdates.slice(0, 200),
					issueReports: s.issueReports.slice(0, 100)
				};
			}
			await ensureOpsSchema(sql);
			const [incRows, updRows, repRows] = await Promise.all([
				sql.query("select * from system_incidents order by updated_at desc limit 100"),
				sql.query("select * from incident_updates order by created_at desc limit 200"),
				sql.query("select * from user_issue_reports order by created_at desc limit 100")
			]);
			return {
				incidents: incRows.map((r) => ({
					...r,
					created_at: asIsoStr(r.created_at),
					updated_at: asIsoStr(r.updated_at)
				})),
				updates: updRows.map((r) => ({
					...r,
					created_at: asIsoStr(r.created_at)
				})),
				issueReports: repRows.map((r) => ({
					...r,
					created_at: asIsoStr(r.created_at)
				}))
			};
		},
		async createIssueAndIncident(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const corr = crypto.randomBytes(6).toString("hex");
			const cleanDesc = sanitizeText(input.description, 1e3);
			const incident = {
				id: `inc-${crypto.randomUUID()}`,
				title: sanitizeText(`[${input.module}] ${cleanDesc.slice(0, 80)}`, 140),
				module: sanitizeText(input.module, 60),
				severity: input.severity ?? "P2",
				status: "detected",
				correlation_id: corr,
				summary: cleanDesc,
				assigned_to: "",
				root_cause: "",
				mitigation: "",
				reported_by: input.actor,
				created_at: now,
				updated_at: now
			};
			const report = {
				id: `rep-${crypto.randomUUID()}`,
				category: sanitizeText(input.category, 60),
				module: sanitizeText(input.module, 60),
				description: cleanDesc,
				correlation_id: corr,
				reported_by: input.actor,
				incident_id: incident.id,
				created_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				s.incidents.unshift(incident);
				s.issueReports.unshift(report);
				s.incidentUpdates.unshift({
					id: `iupd-${crypto.randomUUID()}`,
					incident_id: incident.id,
					status: "detected",
					note: "Laporan masalah diterima dan disanitasi.",
					actor: input.actor,
					created_at: now
				});
				writeLocalOps(s);
			} else {
				await ensureOpsSchema(sql);
				await sql.transaction(async (tx) => {
					await tx.query(`insert into system_incidents (id, title, module, severity, status, correlation_id, summary, reported_by)
           values ($1,$2,$3,$4,'detected',$5,$6,$7)`, [
						incident.id,
						incident.title,
						incident.module,
						incident.severity,
						corr,
						cleanDesc,
						input.actor
					]);
					await tx.query(`insert into user_issue_reports (id, category, module, description, correlation_id, reported_by, incident_id)
           values ($1,$2,$3,$4,$5,$6,$7)`, [
						report.id,
						report.category,
						report.module,
						cleanDesc,
						corr,
						input.actor,
						incident.id
					]);
					await tx.query(`insert into incident_updates (id, incident_id, status, note, actor)
           values ($1,$2,'detected','Laporan masalah diterima dan disanitasi.',$3)`, [
						`iupd-${crypto.randomUUID()}`,
						incident.id,
						input.actor
					]);
				});
			}
			await storeRepo.addAudit(input.actor, "INCIDENT_REPORTED", incident.id, `${incident.severity} ${incident.module}`);
			return {
				report,
				incident
			};
		},
		async updateIncident(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const note = sanitizeText(input.note, 500);
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocalOps();
				const row = s.incidents.find((i) => i.id === input.id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Insiden tidak ditemukan."
				};
				row.status = input.status;
				if (input.assignedTo !== void 0) row.assigned_to = sanitizeText(input.assignedTo, 80);
				if (input.rootCause !== void 0) row.root_cause = sanitizeText(input.rootCause, 500);
				if (input.mitigation !== void 0) row.mitigation = sanitizeText(input.mitigation, 500);
				row.updated_at = now;
				s.incidentUpdates.unshift({
					id: `iupd-${crypto.randomUUID()}`,
					incident_id: row.id,
					status: input.status,
					note: note || `Status diubah ke ${input.status}`,
					actor: input.actor,
					created_at: now
				});
				writeLocalOps(s);
				await storeRepo.addAudit(input.actor, "INCIDENT_UPDATED", row.id, `status=${input.status}`);
				return {
					ok: true,
					incident: row
				};
			}
			await ensureOpsSchema(sql);
			const existing = await sql.query("select * from system_incidents where id = $1 limit 1", [input.id]);
			if (!existing[0]) return {
				ok: false,
				status: 404,
				error: "Insiden tidak ditemukan."
			};
			await sql.transaction(async (tx) => {
				await tx.query(`update system_incidents set status = $2,
            assigned_to = coalesce($3, assigned_to),
            root_cause = coalesce($4, root_cause),
            mitigation = coalesce($5, mitigation),
            updated_at = $6
          where id = $1`, [
					input.id,
					input.status,
					input.assignedTo !== void 0 ? sanitizeText(input.assignedTo, 80) : null,
					input.rootCause !== void 0 ? sanitizeText(input.rootCause, 500) : null,
					input.mitigation !== void 0 ? sanitizeText(input.mitigation, 500) : null,
					now
				]);
				await tx.query(`insert into incident_updates (id, incident_id, status, note, actor) values ($1,$2,$3,$4,$5)`, [
					`iupd-${crypto.randomUUID()}`,
					input.id,
					input.status,
					note || `Status diubah ke ${input.status}`,
					input.actor
				]);
			});
			await storeRepo.addAudit(input.actor, "INCIDENT_UPDATED", input.id, `status=${input.status}`);
			const row = existing[0];
			return {
				ok: true,
				incident: {
					...row,
					status: input.status,
					assigned_to: input.assignedTo !== void 0 ? sanitizeText(input.assignedTo, 80) : String(row.assigned_to ?? ""),
					root_cause: input.rootCause !== void 0 ? sanitizeText(input.rootCause, 500) : String(row.root_cause ?? ""),
					mitigation: input.mitigation !== void 0 ? sanitizeText(input.mitigation, 500) : String(row.mitigation ?? ""),
					created_at: asIsoStr(row.created_at),
					updated_at: now
				}
			};
		}
	};
}));
// server/lib/ops-ext-store.ts
/**
* Extended Ops Store (Blueprint v4 Gelombang 3):
* - Kas, pengeluaran/reimbursement, tutup kas harian, dan job costing per order
* - Aset mesin, tiket maintenance & downtime scheduling guard
* - Reservasi stok per SPK (available = physical - reserved)
* - Training program & asesmen kompetensi L0-L4
*/
var ops_ext_store_exports = /* @__PURE__ */ __exportAll({
	ensureOpsExtSchema: () => ensureOpsExtSchema,
	opsExtRepo: () => opsExtRepo,
	summarizeJobCost: () => summarizeJobCost
});
function resolveFile$1() {
	const override = (process.env.INTORMA_DATA_DIR || "").trim();
	const dir = override ? path.resolve(override) : path.resolve(process.cwd(), ".data");
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	return path.join(dir, "intorma-ops-ext.json");
}
function emptyState$1() {
	return {
		cashAccounts: [],
		cashTransactions: [],
		expenseRequests: [],
		cashClosings: [],
		jobCostEntries: [],
		assets: [],
		maintenanceTickets: [],
		stockReservations: [],
		trainingPrograms: [],
		competencies: []
	};
}
function readLocal$1() {
	const file = resolveFile$1();
	if (!fs.existsSync(file)) return emptyState$1();
	try {
		return {
			...emptyState$1(),
			...JSON.parse(fs.readFileSync(file, "utf8"))
		};
	} catch {
		return emptyState$1();
	}
}
function writeLocal$1(state) {
	const file = resolveFile$1();
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
	fs.renameSync(tmp, file);
}
async function ensureOpsExtSchema(sql) {
	await sql.query(`create table if not exists cash_accounts (
    id text primary key,
    code text unique not null,
    name text not null,
    account_type text not null check (account_type in ('cash', 'petty_cash', 'bank', 'gateway')),
    opening_balance bigint not null default 0,
    active boolean not null default true,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists cash_transactions (
    id text primary key,
    account_id text not null references cash_accounts(id),
    tx_type text not null check (tx_type in ('in', 'out')),
    category text not null,
    amount bigint not null check (amount > 0),
    order_code text not null default '',
    counterparty text not null default '',
    proof_ref text not null default '',
    note text not null default '',
    actor text not null,
    tx_date date not null default current_date,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists expense_requests (
    id text primary key,
    category text not null,
    amount bigint not null check (amount > 0),
    description text not null,
    proof_ref text not null default '',
    is_reimbursement boolean not null default false,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'paid')),
    requested_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    decided_at timestamptz
  )`);
	await sql.query(`create table if not exists cash_closings (
    id text primary key,
    account_id text not null references cash_accounts(id),
    closing_date date not null,
    expected_balance bigint not null,
    counted_balance bigint not null,
    variance bigint not null,
    variance_note text not null default '',
    closed_by text not null,
    approved_by text,
    created_at timestamptz not null default now(),
    unique (account_id, closing_date),
    constraint cash_closings_variance_note_check
      check (variance = 0 or length(btrim(variance_note)) >= 5)
  )`);
	await sql.query(`create table if not exists job_cost_entries (
    id text primary key,
    order_code text not null,
    cost_type text not null check (
      cost_type in ('material', 'ink', 'machine', 'labor', 'finishing', 'packaging', 'rework', 'overhead')
    ),
    amount bigint not null check (amount >= 0),
    confidence text not null default 'estimated' check (
      confidence in ('estimated', 'partial_actual', 'actual_complete')
    ),
    note text not null default '',
    actor text not null,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists assets (
    id text primary key,
    asset_code text unique not null,
    name text not null,
    machine_type text not null default 'printer',
    brand_model text not null default '',
    location text not null default 'Utama',
    status text not null default 'active' check (status in ('active', 'idle', 'maintenance', 'broken', 'retired')),
    hourly_rate bigint not null default 0 check (hourly_rate >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists maintenance_tickets (
    id text primary key,
    asset_id text not null references assets(id),
    priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'critical')),
    symptom text not null,
    status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
    downtime_start timestamptz,
    downtime_end timestamptz,
    cost bigint not null default 0 check (cost >= 0),
    root_cause text not null default '',
    resolution_note text not null default '',
    reported_by text not null,
    resolved_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists stock_reservations (
    id text primary key,
    order_code text not null,
    inventory_item_id text not null,
    item_name text not null,
    reserved_qty numeric(12,3) not null check (reserved_qty > 0),
    status text not null default 'reserved' check (status in ('reserved', 'consumed', 'released')),
    note text not null default '',
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists training_programs (
    id text primary key,
    code text unique not null,
    title text not null,
    department text not null default 'Umum',
    duration_hours integer not null default 4 check (duration_hours >= 1),
    target_level text not null default 'L2' check (target_level in ('L1', 'L2', 'L3', 'L4')),
    mentor text not null default '',
    active boolean not null default true,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists employee_competencies (
    id text primary key,
    employee_id text not null,
    competency_name text not null,
    machine_or_area text not null default '',
    level text not null check (level in ('L0', 'L1', 'L2', 'L3', 'L4')),
    assessed_by text not null,
    assessed_at timestamptz not null default now(),
    evidence_note text not null default '',
    expires_at date
  )`);
}
function computeBalance(account, txs) {
	let bal = account.opening_balance;
	for (const t of txs) {
		if (t.account_id !== account.id) continue;
		bal += t.tx_type === "in" ? t.amount : -t.amount;
	}
	return bal;
}
function summarizeJobCost(entries) {
	const byType = {};
	let totalCost = 0;
	for (const e of entries) {
		totalCost += e.amount;
		byType[e.cost_type] = (byType[e.cost_type] ?? 0) + e.amount;
	}
	const hasActualMaterial = entries.some((e) => e.cost_type === "material" && e.confidence !== "estimated");
	const confidence = entries.length > 0 && entries.every((e) => e.confidence === "actual_complete") ? "actual_complete" : hasActualMaterial ? "partial_actual" : "estimated";
	return {
		totalCost,
		confidence,
		byType
	};
}
var opsExtRepo;
var init_ops_ext_store = __esmMin((() => {
	init_store();
	opsExtRepo = {
		async getSnapshot() {
			const sql = await getReadyPgSql();
			let s;
			if (!sql) s = readLocal$1();
			else {
				await ensureOpsExtSchema(sql);
				const [accs, txs, exps, closings, costs, assets, tickets, resvs, progs, comps] = await Promise.all([
					sql.query("select * from cash_accounts order by code asc"),
					sql.query("select * from cash_transactions order by created_at desc limit 200"),
					sql.query("select * from expense_requests order by created_at desc limit 100"),
					sql.query("select * from cash_closings order by closing_date desc limit 60"),
					sql.query("select * from job_cost_entries order by created_at desc limit 200"),
					sql.query("select * from assets order by asset_code asc"),
					sql.query("select * from maintenance_tickets order by created_at desc limit 100"),
					sql.query("select * from stock_reservations order by created_at desc limit 200"),
					sql.query("select * from training_programs order by code asc"),
					sql.query("select * from employee_competencies order by assessed_at desc limit 200")
				]);
				const iso = (v) => new Date(String(v ?? Date.now())).toISOString();
				const d = (v) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").slice(0, 10);
				s = {
					cashAccounts: accs.map((r) => ({
						...r,
						opening_balance: Number(r.opening_balance),
						created_at: iso(r.created_at)
					})),
					cashTransactions: txs.map((r) => ({
						...r,
						amount: Number(r.amount),
						tx_date: d(r.tx_date),
						created_at: iso(r.created_at)
					})),
					expenseRequests: exps.map((r) => ({
						...r,
						amount: Number(r.amount),
						created_at: iso(r.created_at),
						decided_at: r.decided_at ? iso(r.decided_at) : null
					})),
					cashClosings: closings.map((r) => ({
						...r,
						closing_date: d(r.closing_date),
						expected_balance: Number(r.expected_balance),
						counted_balance: Number(r.counted_balance),
						variance: Number(r.variance),
						created_at: iso(r.created_at)
					})),
					jobCostEntries: costs.map((r) => ({
						...r,
						amount: Number(r.amount),
						created_at: iso(r.created_at)
					})),
					assets: assets.map((r) => ({
						...r,
						hourly_rate: Number(r.hourly_rate),
						created_at: iso(r.created_at),
						updated_at: iso(r.updated_at)
					})),
					maintenanceTickets: tickets.map((r) => ({
						...r,
						cost: Number(r.cost),
						downtime_start: r.downtime_start ? iso(r.downtime_start) : null,
						downtime_end: r.downtime_end ? iso(r.downtime_end) : null,
						created_at: iso(r.created_at),
						updated_at: iso(r.updated_at)
					})),
					stockReservations: resvs.map((r) => ({
						...r,
						reserved_qty: Number(r.reserved_qty),
						created_at: iso(r.created_at),
						updated_at: iso(r.updated_at)
					})),
					trainingPrograms: progs.map((r) => ({
						...r,
						duration_hours: Number(r.duration_hours),
						created_at: iso(r.created_at)
					})),
					competencies: comps.map((r) => ({
						...r,
						assessed_at: iso(r.assessed_at),
						expires_at: r.expires_at ? d(r.expires_at) : null
					}))
				};
			}
			const accountBalances = s.cashAccounts.map((acc) => ({
				...acc,
				currentBalance: computeBalance(acc, s.cashTransactions)
			}));
			const stockSummary = (await storeRepo.getInventoryItems()).map((item) => {
				const reserved = s.stockReservations.filter((r) => r.inventory_item_id === item.id && r.status === "reserved").reduce((sum, r) => sum + r.reserved_qty, 0);
				return {
					id: item.id,
					name: item.name,
					unit: item.unit,
					physicalQty: item.quantity,
					reservedQty: reserved,
					availableQty: Math.max(0, item.quantity - reserved)
				};
			});
			return {
				...s,
				accountBalances,
				stockSummary
			};
		},
		async createCashAccount(input, actor) {
			const rec = {
				id: `acc-${crypto.randomUUID()}`,
				code: input.code.toUpperCase(),
				name: input.name,
				account_type: input.accountType,
				opening_balance: Math.round(input.openingBalance),
				active: true,
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.cashAccounts.push(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into cash_accounts (id, code, name, account_type, opening_balance) values ($1,$2,$3,$4,$5)`, [
					rec.id,
					rec.code,
					rec.name,
					rec.account_type,
					rec.opening_balance
				]);
			}
			await storeRepo.addAudit(actor, "CASH_ACCOUNT_CREATED", rec.code, rec.name);
			return rec;
		},
		async recordCashTransaction(input) {
			const rec = {
				id: `ctx-${crypto.randomUUID()}`,
				account_id: input.accountId,
				tx_type: input.txType,
				category: input.category,
				amount: Math.round(input.amount),
				order_code: input.orderCode ?? "",
				counterparty: input.counterparty ?? "",
				proof_ref: input.proofRef ?? "",
				note: input.note ?? "",
				actor: input.actor,
				tx_date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				if (!s.cashAccounts.some((a) => a.id === input.accountId)) return {
					ok: false,
					status: 404,
					error: "Akun kas tidak ditemukan."
				};
				s.cashTransactions.unshift(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into cash_transactions (id, account_id, tx_type, category, amount, order_code, counterparty, proof_ref, note, actor, tx_date)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [
					rec.id,
					rec.account_id,
					rec.tx_type,
					rec.category,
					rec.amount,
					rec.order_code,
					rec.counterparty,
					rec.proof_ref,
					rec.note,
					rec.actor,
					rec.tx_date
				]);
			}
			await storeRepo.addAudit(input.actor, "CASH_TX_RECORDED", rec.account_id, `${rec.tx_type} Rp${rec.amount.toLocaleString("id-ID")} ${rec.category}`);
			return {
				ok: true,
				transaction: rec
			};
		},
		async closeDailyCash(input) {
			const acc = (await this.getSnapshot()).accountBalances.find((a) => a.id === input.accountId);
			if (!acc) return {
				ok: false,
				status: 404,
				error: "Akun kas tidak ditemukan."
			};
			const expected = acc.currentBalance;
			const counted = Math.round(input.countedBalance);
			const variance = counted - expected;
			if (variance !== 0 && input.varianceNote.trim().length < 5) return {
				ok: false,
				status: 400,
				error: "Selisih kas wajib dijelaskan (minimal 5 karakter)."
			};
			const rec = {
				id: `cls-${crypto.randomUUID()}`,
				account_id: input.accountId,
				closing_date: input.closingDate,
				expected_balance: expected,
				counted_balance: counted,
				variance,
				variance_note: input.varianceNote.trim(),
				closed_by: input.actor,
				approved_by: null,
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.cashClosings.unshift(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into cash_closings (id, account_id, closing_date, expected_balance, counted_balance, variance, variance_note, closed_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`, [
					rec.id,
					rec.account_id,
					rec.closing_date,
					rec.expected_balance,
					rec.counted_balance,
					rec.variance,
					rec.variance_note,
					rec.closed_by
				]);
			}
			await storeRepo.addAudit(input.actor, "CASH_CLOSED", rec.account_id, `closing=${rec.closing_date} variance=${variance}`);
			return {
				ok: true,
				closing: rec
			};
		},
		async addJobCost(input) {
			const rec = {
				id: `jce-${crypto.randomUUID()}`,
				order_code: input.orderCode,
				cost_type: input.costType,
				amount: Math.round(input.amount),
				confidence: input.confidence,
				note: input.note,
				actor: input.actor,
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.jobCostEntries.unshift(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into job_cost_entries (id, order_code, cost_type, amount, confidence, note, actor) values ($1,$2,$3,$4,$5,$6,$7)`, [
					rec.id,
					rec.order_code,
					rec.cost_type,
					rec.amount,
					rec.confidence,
					rec.note,
					rec.actor
				]);
			}
			await storeRepo.addAudit(input.actor, "JOB_COST_RECORDED", rec.order_code, `${rec.cost_type} Rp${rec.amount.toLocaleString("id-ID")}`);
			return {
				entry: rec,
				summary: summarizeJobCost((await this.getSnapshot()).jobCostEntries.filter((e) => e.order_code === rec.order_code))
			};
		},
		async createAsset(input, actor) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const rec = {
				id: `ast-${crypto.randomUUID()}`,
				asset_code: input.assetCode.toUpperCase(),
				name: input.name,
				machine_type: input.machineType,
				brand_model: input.brandModel,
				location: input.location,
				status: "active",
				hourly_rate: Math.round(input.hourlyRate),
				created_at: now,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.assets.push(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into assets (id, asset_code, name, machine_type, brand_model, location, status, hourly_rate) values ($1,$2,$3,$4,$5,$6,'active',$7)`, [
					rec.id,
					rec.asset_code,
					rec.name,
					rec.machine_type,
					rec.brand_model,
					rec.location,
					rec.hourly_rate
				]);
			}
			await storeRepo.addAudit(actor, "ASSET_CREATED", rec.asset_code, rec.name);
			return rec;
		},
		async createMaintenanceTicket(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const ticket = {
				id: `mnt-${crypto.randomUUID()}`,
				asset_id: input.assetId,
				priority: input.priority,
				symptom: input.symptom,
				status: "open",
				downtime_start: input.downtimeStart ?? now,
				downtime_end: input.downtimeEnd ?? null,
				cost: 0,
				root_cause: "",
				resolution_note: "",
				reported_by: input.actor,
				resolved_by: null,
				created_at: now,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				const asset = s.assets.find((a) => a.id === input.assetId);
				if (!asset) return {
					ok: false,
					status: 404,
					error: "Aset mesin tidak ditemukan."
				};
				asset.status = input.priority === "critical" ? "broken" : "maintenance";
				asset.updated_at = now;
				s.maintenanceTickets.unshift(ticket);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.transaction(async (tx) => {
					await tx.query(`insert into maintenance_tickets (id, asset_id, priority, symptom, status, downtime_start, downtime_end, reported_by)
           values ($1,$2,$3,$4,'open',$5,$6,$7)`, [
						ticket.id,
						ticket.asset_id,
						ticket.priority,
						ticket.symptom,
						ticket.downtime_start,
						ticket.downtime_end,
						ticket.reported_by
					]);
					await tx.query(`update assets set status = $2, updated_at = $3 where id = $1`, [
						input.assetId,
						input.priority === "critical" ? "broken" : "maintenance",
						now
					]);
				});
			}
			await storeRepo.addAudit(input.actor, "MAINTENANCE_TICKET_OPENED", input.assetId, ticket.symptom);
			return {
				ok: true,
				ticket
			};
		},
		async reserveStock(input) {
			const item = (await storeRepo.getInventoryItems()).find((i) => i.id === input.inventoryItemId);
			if (!item || !item.active) return {
				ok: false,
				status: 404,
				error: "Bahan inventaris tidak ditemukan atau diarsipkan."
			};
			const reserved = (await this.getSnapshot()).stockReservations.filter((r) => r.inventory_item_id === item.id && r.status === "reserved").reduce((sum, r) => sum + r.reserved_qty, 0);
			const available = item.quantity - reserved;
			if (input.qty > available) return {
				ok: false,
				status: 409,
				error: `Stok tersedia tidak cukup (${available} ${item.unit} tersedia dari ${item.quantity} fisik − ${reserved} direservasi).`
			};
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const rec = {
				id: `rsv-${crypto.randomUUID()}`,
				order_code: input.orderCode,
				inventory_item_id: item.id,
				item_name: item.name,
				reserved_qty: input.qty,
				status: "reserved",
				note: input.note,
				created_by: input.actor,
				created_at: now,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.stockReservations.unshift(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into stock_reservations (id, order_code, inventory_item_id, item_name, reserved_qty, status, note, created_by)
         values ($1,$2,$3,$4,$5,'reserved',$6,$7)`, [
					rec.id,
					rec.order_code,
					rec.inventory_item_id,
					rec.item_name,
					rec.reserved_qty,
					rec.note,
					rec.created_by
				]);
			}
			await storeRepo.addAudit(input.actor, "STOCK_RESERVED", input.orderCode, `${input.qty} ${item.unit} ${item.name}`);
			return {
				ok: true,
				reservation: rec
			};
		},
		async setReservationStatus(id, status, actor) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				const row = s.stockReservations.find((r) => r.id === id);
				if (!row) return {
					ok: false,
					status: 404,
					error: "Reservasi tidak ditemukan."
				};
				row.status = status;
				row.updated_at = now;
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`update stock_reservations set status = $2, updated_at = $3 where id = $1`, [
					id,
					status,
					now
				]);
			}
			await storeRepo.addAudit(actor, `STOCK_RESERVATION_${status.toUpperCase()}`, id, `status=${status}`);
			return { ok: true };
		},
		async createTrainingProgram(input, actor) {
			const rec = {
				...input,
				id: `trn-${crypto.randomUUID()}`,
				active: true,
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.trainingPrograms.push(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into training_programs (id, code, title, department, duration_hours, target_level, mentor)
         values ($1,$2,$3,$4,$5,$6,$7)`, [
					rec.id,
					rec.code,
					rec.title,
					rec.department,
					rec.duration_hours,
					rec.target_level,
					rec.mentor
				]);
			}
			await storeRepo.addAudit(actor, "TRAINING_PROGRAM_CREATED", rec.code, rec.title);
			return rec;
		},
		async recordCompetencyAssessment(input, actor) {
			const rec = {
				...input,
				id: `cmp-${crypto.randomUUID()}`,
				assessed_by: actor,
				assessed_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal$1();
				s.competencies.unshift(rec);
				writeLocal$1(s);
			} else {
				await ensureOpsExtSchema(sql);
				await sql.query(`insert into employee_competencies (id, employee_id, competency_name, machine_or_area, level, assessed_by, evidence_note, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`, [
					rec.id,
					rec.employee_id,
					rec.competency_name,
					rec.machine_or_area,
					rec.level,
					rec.assessed_by,
					rec.evidence_note,
					rec.expires_at
				]);
			}
			await storeRepo.addAudit(actor, "COMPETENCY_ASSESSED", rec.employee_id, `${rec.competency_name} -> ${rec.level}`);
			return rec;
		}
	};
}));
// src/lib/rule-engine.ts
function validateRule(rule) {
	if (!rule.id || !rule.name || rule.name.trim().length < 3) return {
		ok: false,
		error: "Nama rule minimal 3 karakter."
	};
	if (FORBIDDEN_PATTERN.test(rule.name) || FORBIDDEN_PATTERN.test(rule.trigger)) return {
		ok: false,
		error: "Rule mengandung pola skrip/SQL terlarang."
	};
	const allowedFields = ALLOWED_FIELDS_BY_DOMAIN[rule.domain];
	if (!allowedFields) return {
		ok: false,
		error: `Domain rule "${rule.domain}" tidak didukung.`
	};
	if (!Array.isArray(rule.conditions) || rule.conditions.length === 0) return {
		ok: false,
		error: "Rule wajib memiliki minimal satu kondisi."
	};
	for (const cond of rule.conditions) {
		if (cond.field.includes("__proto__") || cond.field.includes("constructor") || !allowedFields.includes(cond.field)) return {
			ok: false,
			error: `Field kondisi "${cond.field}" tidak terdaftar pada allowlist domain ${rule.domain}.`
		};
		if (!ALLOWED_OPERATORS.includes(cond.operator)) return {
			ok: false,
			error: `Operator "${cond.operator}" tidak diizinkan.`
		};
		if (typeof cond.value === "string" && FORBIDDEN_PATTERN.test(cond.value)) return {
			ok: false,
			error: "Nilai kondisi mengandung pola skrip terlarang."
		};
	}
	if (!Array.isArray(rule.actions) || rule.actions.length === 0) return {
		ok: false,
		error: "Rule wajib memiliki minimal satu aksi."
	};
	for (const action of rule.actions) {
		if (!ALLOWED_ACTIONS.includes(action.type)) return {
			ok: false,
			error: `Aksi "${String(action.type)}" tidak diizinkan. Rule otomatis tidak boleh melewati approval pembayaran/payroll/stok.`
		};
		if (action.note && FORBIDDEN_PATTERN.test(action.note)) return {
			ok: false,
			error: "Catatan aksi mengandung pola skrip terlarang."
		};
	}
	if (rule.cooldownMinutes !== void 0 && (rule.cooldownMinutes < 0 || rule.cooldownMinutes > 43200)) return {
		ok: false,
		error: "Cooldown harus antara 0 sampai 43.200 menit."
	};
	return { ok: true };
}
function detectRuleConflicts(rules) {
	const conflicts = [];
	const enabled = rules.filter((r) => r.enabled);
	for (let i = 0; i < enabled.length; i += 1) for (let j = i + 1; j < enabled.length; j += 1) {
		const a = enabled[i];
		const b = enabled[j];
		if (a.trigger !== b.trigger) continue;
		if (JSON.stringify(a.conditions) === JSON.stringify(b.conditions)) conflicts.push({
			ruleA: a.id,
			ruleB: b.id,
			trigger: a.trigger,
			message: `Rule "${a.name}" dan "${b.name}" memiliki trigger dan kondisi identik — berisiko aksi ganda.`
		});
	}
	return conflicts;
}
var ALLOWED_OPERATORS, ALLOWED_FIELDS_BY_DOMAIN, ALLOWED_ACTIONS, FORBIDDEN_PATTERN;
var init_rule_engine = __esmMin((() => {
	ALLOWED_OPERATORS = [
		"=",
		"!=",
		">",
		">=",
		"<",
		"<=",
		"in",
		"contains"
	];
	ALLOWED_FIELDS_BY_DOMAIN = {
		pricing: [
			"product.category",
			"order.qty",
			"order.area_m2",
			"order.subtotal",
			"order.express"
		],
		order: [
			"order.status",
			"order.paid",
			"order.total",
			"order.hours_to_deadline",
			"order.proof_approved",
			"customer.tier"
		],
		billing: [
			"invoice.balance_due",
			"invoice.days_overdue",
			"invoice.disputed",
			"customer.reminder_opt_in",
			"customer.tier"
		],
		inventory: [
			"material.available_qty",
			"material.min_qty",
			"material.critical"
		],
		attendance: [
			"attendance.late_minutes",
			"attendance.missing_clock_out",
			"attendance.is_holiday"
		],
		payroll: [
			"employee.tenure_months",
			"employee.grade",
			"payroll.anomaly_flag"
		],
		qc: [
			"qc.defect_count",
			"qc.status",
			"product.category"
		],
		notification: [
			"event.severity",
			"recipient.quiet_hours",
			"recipient.opt_in"
		]
	};
	ALLOWED_ACTIONS = [
		"create_collection_task",
		"queue_notification",
		"create_purchase_draft",
		"mark_attendance_late",
		"flag_hr_review",
		"flag_qc_rework",
		"assign_role",
		"hold_order_for_review"
	];
	FORBIDDEN_PATTERN = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b|drop\s+table|select\s+\*/i;
}));
// server/lib/v4-meta-store.ts
/**
* Store metadata Blueprint v4 (Migrasi 0022):
* - Multi-item order (`order_items`) & multi-SPK (`work_orders`)
* - Custom Fields Builder (`custom_field_definitions`) — nonaktif != hapus histori
* - Business Rules allowlist (`business_rules`) + deteksi konflik
*/
var v4_meta_store_exports = /* @__PURE__ */ __exportAll({
	ensureV4MetaSchema: () => ensureV4MetaSchema,
	v4MetaRepo: () => v4MetaRepo
});
function resolveFile() {
	const override = (process.env.INTORMA_DATA_DIR || "").trim();
	const dir = override ? path.resolve(override) : path.resolve(process.cwd(), ".data");
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	return path.join(dir, "intorma-v4-meta.json");
}
function emptyState() {
	return {
		orderItems: [],
		workOrders: [],
		customFields: [],
		rules: []
	};
}
function readLocal() {
	const file = resolveFile();
	if (!fs.existsSync(file)) return emptyState();
	try {
		return {
			...emptyState(),
			...JSON.parse(fs.readFileSync(file, "utf8"))
		};
	} catch {
		return emptyState();
	}
}
function writeLocal(s) {
	const file = resolveFile();
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
	fs.renameSync(tmp, file);
}
async function ensureV4MetaSchema(sql) {
	await sql.query(`create table if not exists order_items (
    id text primary key,
    order_code text not null,
    product_name text not null,
    category text not null default 'print',
    width_mm integer check (width_mm is null or width_mm > 0),
    height_mm integer check (height_mm is null or height_mm > 0),
    qty integer not null default 1 check (qty >= 1),
    material text not null default '',
    finishing text not null default '',
    unit_price bigint not null default 0 check (unit_price >= 0),
    line_total bigint not null default 0 check (line_total >= 0),
    snapshot_json jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists work_orders (
    id text primary key,
    spk_number text unique not null,
    order_code text not null,
    order_item_id text references order_items(id),
    machine_code text not null default '',
    assigned_operator text not null default '',
    route_steps_json jsonb not null default '["prepress","print","finishing","qc"]'::jsonb,
    status text not null default 'not_released' check (
      status in (
        'not_released', 'ready_to_schedule', 'scheduled', 'printing',
        'finishing', 'qc_pending', 'rework', 'qc_passed', 'ready_for_handover', 'delivered'
      )
    ),
    proof_version_ref text not null default '',
    notes text not null default '',
    due_at timestamptz,
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create table if not exists custom_field_definitions (
    id text primary key,
    entity text not null check (entity in ('order', 'customer', 'product', 'employee')),
    field_key text not null,
    label text not null,
    field_type text not null check (
      field_type in ('text', 'long_text', 'number', 'decimal', 'currency', 'date', 'boolean', 'select', 'multi_select')
    ),
    required boolean not null default false,
    options_json jsonb not null default '[]'::jsonb,
    active boolean not null default true,
    created_by text not null,
    created_at timestamptz not null default now(),
    unique (entity, field_key)
  )`);
	await sql.query(`create table if not exists business_rules (
    id text primary key,
    name text not null,
    domain text not null check (
      domain in ('pricing', 'order', 'billing', 'inventory', 'attendance', 'payroll', 'qc', 'notification')
    ),
    trigger text not null,
    priority integer not null default 10,
    enabled boolean not null default true,
    conditions_json jsonb not null,
    actions_json jsonb not null,
    cooldown_minutes integer not null default 0 check (cooldown_minutes >= 0 and cooldown_minutes <= 43200),
    created_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
}
var SCRIPT_RE, v4MetaRepo;
var init_v4_meta_store = __esmMin((() => {
	init_rule_engine();
	init_store();
	SCRIPT_RE = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b/i;
	v4MetaRepo = {
		async getSnapshot() {
			const sql = await getReadyPgSql();
			let s;
			if (!sql) s = readLocal();
			else {
				await ensureV4MetaSchema(sql);
				const [items, wos, fields, rules] = await Promise.all([
					sql.query("select * from order_items order by created_at desc limit 200"),
					sql.query("select * from work_orders order by created_at desc limit 200"),
					sql.query("select * from custom_field_definitions order by entity asc, field_key asc"),
					sql.query("select * from business_rules order by priority asc, name asc")
				]);
				const iso = (v) => new Date(String(v ?? Date.now())).toISOString();
				s = {
					orderItems: items.map((r) => ({
						...r,
						unit_price: Number(r.unit_price),
						line_total: Number(r.line_total),
						qty: Number(r.qty),
						created_at: iso(r.created_at)
					})),
					workOrders: wos.map((r) => ({
						...r,
						due_at: r.due_at ? iso(r.due_at) : null,
						created_at: iso(r.created_at),
						updated_at: iso(r.updated_at)
					})),
					customFields: fields.map((r) => ({
						...r,
						created_at: iso(r.created_at)
					})),
					rules: rules.map((r) => ({
						id: String(r.id),
						name: String(r.name),
						domain: r.domain,
						trigger: String(r.trigger),
						priority: Number(r.priority),
						enabled: Boolean(r.enabled),
						conditions: r.conditions_json,
						actions: r.actions_json,
						cooldownMinutes: Number(r.cooldown_minutes ?? 0)
					}))
				};
			}
			return {
				...s,
				ruleConflicts: detectRuleConflicts(s.rules)
			};
		},
		async createOrderItem(input, actor) {
			const rec = {
				...input,
				id: `oi-${crypto.randomUUID()}`,
				line_total: Math.round(input.unit_price * input.qty),
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal();
				s.orderItems.unshift(rec);
				writeLocal(s);
			} else {
				await ensureV4MetaSchema(sql);
				await sql.query(`insert into order_items (id, order_code, product_name, category, width_mm, height_mm, qty, material, finishing, unit_price, line_total, snapshot_json)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`, [
					rec.id,
					rec.order_code,
					rec.product_name,
					rec.category,
					rec.width_mm,
					rec.height_mm,
					rec.qty,
					rec.material,
					rec.finishing,
					rec.unit_price,
					rec.line_total,
					JSON.stringify(rec.snapshot_json)
				]);
			}
			await storeRepo.addAudit(actor, "ORDER_ITEM_CREATED", rec.order_code, `${rec.product_name} x${rec.qty}`);
			return rec;
		},
		async createWorkOrder(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const spkNumber = `SPK-${input.orderCode.replace(/^INT-/, "")}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
			const rec = {
				id: `wo-${crypto.randomUUID()}`,
				spk_number: spkNumber,
				order_code: input.orderCode,
				order_item_id: input.orderItemId ?? null,
				machine_code: input.machineCode,
				assigned_operator: input.assignedOperator ?? "",
				route_steps_json: input.routeSteps?.length ? input.routeSteps : [
					"prepress",
					"print",
					"finishing",
					"qc"
				],
				status: "not_released",
				proof_version_ref: input.proofVersionRef ?? "",
				notes: input.notes ?? "",
				due_at: null,
				created_by: input.actor,
				created_at: now,
				updated_at: now
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal();
				s.workOrders.unshift(rec);
				writeLocal(s);
			} else {
				await ensureV4MetaSchema(sql);
				await sql.query(`insert into work_orders (id, spk_number, order_code, order_item_id, machine_code, assigned_operator, route_steps_json, status, proof_version_ref, notes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,'not_released',$8,$9,$10)`, [
					rec.id,
					rec.spk_number,
					rec.order_code,
					rec.order_item_id,
					rec.machine_code,
					rec.assigned_operator,
					JSON.stringify(rec.route_steps_json),
					rec.proof_version_ref,
					rec.notes,
					rec.created_by
				]);
			}
			await storeRepo.addAudit(input.actor, "WORK_ORDER_CREATED", rec.order_code, `${rec.spk_number} (${rec.machine_code})`);
			return rec;
		},
		async createCustomField(input, actor) {
			if (SCRIPT_RE.test(input.label) || SCRIPT_RE.test(input.field_key)) return {
				ok: false,
				status: 400,
				error: "Custom field mengandung pola skrip berbahaya yang ditolak."
			};
			if (!/^[a-z][a-z0-9_]{1,48}$/.test(input.field_key)) return {
				ok: false,
				status: 400,
				error: "field_key harus huruf kecil, angka, atau underscore (contoh: lokasi_pasang)."
			};
			const rec = {
				...input,
				id: `cf-${crypto.randomUUID()}`,
				active: true,
				created_by: actor,
				created_at: (/* @__PURE__ */ new Date()).toISOString()
			};
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal();
				if (s.customFields.some((f) => f.entity === rec.entity && f.field_key === rec.field_key)) return {
					ok: false,
					status: 409,
					error: "field_key sudah terdaftar pada entity ini."
				};
				s.customFields.push(rec);
				writeLocal(s);
			} else {
				await ensureV4MetaSchema(sql);
				await sql.query(`insert into custom_field_definitions (id, entity, field_key, label, field_type, required, options_json, active, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,true,$8)`, [
					rec.id,
					rec.entity,
					rec.field_key,
					rec.label,
					rec.field_type,
					rec.required,
					JSON.stringify(rec.options_json),
					rec.created_by
				]);
			}
			await storeRepo.addAudit(actor, "CUSTOM_FIELD_CREATED", `${rec.entity}.${rec.field_key}`, rec.label);
			return {
				ok: true,
				field: rec
			};
		},
		async createRule(rule, actor) {
			const check = validateRule(rule);
			if (!check.ok) return {
				ok: false,
				status: 400,
				error: check.error
			};
			const conflicts = detectRuleConflicts([...(await this.getSnapshot()).rules, rule]);
			const sql = await getReadyPgSql();
			if (!sql) {
				const s = readLocal();
				s.rules.push(rule);
				writeLocal(s);
			} else {
				await ensureV4MetaSchema(sql);
				await sql.query(`insert into business_rules (id, name, domain, trigger, priority, enabled, conditions_json, actions_json, cooldown_minutes, created_by)
         values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10)`, [
					rule.id,
					rule.name,
					rule.domain,
					rule.trigger,
					rule.priority,
					rule.enabled,
					JSON.stringify(rule.conditions),
					JSON.stringify(rule.actions),
					rule.cooldownMinutes ?? 0,
					actor
				]);
			}
			await storeRepo.addAudit(actor, "BUSINESS_RULE_CREATED", rule.id, `${rule.domain}:${rule.trigger}`);
			return {
				ok: true,
				rule,
				conflicts
			};
		}
	};
}));
// server/store.ts
var store_exports = /* @__PURE__ */ __exportAll({
	ensureNeonSchema: () => ensureNeonSchema,
	getPgSql: () => getPgSql,
	getReadyPgSql: () => getReadyPgSql,
	safeIso: () => safeIso,
	storeRepo: () => storeRepo
});
function createPgSql(databaseUrl) {
	const pool = new Pool({
		connectionString: databaseUrl,
		max: 5,
		idleTimeoutMillis: 3e4,
		connectionTimeoutMillis: 8e3
	});
	return {
		query: (text, params = []) => pool.query(text, params).then((result) => result.rows),
		transaction: async (work) => {
			const client = await pool.connect();
			try {
				await client.query("begin");
				const result = await work({ query: (text, params = []) => client.query(text, params).then((response) => response.rows) });
				await client.query("commit");
				return result;
			} catch (error) {
				await client.query("rollback").catch(() => void 0);
				throw error;
			} finally {
				client.release();
			}
		}
	};
}
/** Menyimpan grup dan opsi layanan dari katalog (idempotent, mengikuti urutan katalog). */
async function seedOptionGroups(sql, serviceId, groups) {
	for (let gIdx = 0; gIdx < groups.length; gIdx++) {
		const grp = groups[gIdx];
		const gRows = await sql.query(`insert into service_option_groups (service_id, code, label, help, select_type, required, sort, active)
       values ($1,$2,$3,$4,$5,$6,$7,true)
       on conflict (service_id, code) do update set label = excluded.label, help = excluded.help,
         select_type = excluded.select_type, required = excluded.required, sort = excluded.sort, active = true
       returning id`, [
			serviceId,
			grp.code,
			grp.label,
			grp.help ?? null,
			grp.select_type,
			grp.required,
			gIdx + 1
		]);
		const groupId = Number(gRows[0]?.id);
		if (!groupId) continue;
		for (let oIdx = 0; oIdx < grp.options.length; oIdx++) {
			const opt = grp.options[oIdx];
			await sql.query(`insert into service_options (group_id, code, label, description, price_delta, delta_basis, is_default, sort, active, free_qty)
         values ($1,$2,$3,$4,$5,$6,$7,$8,true,$9)
         on conflict (group_id, code) do nothing`, [
				groupId,
				opt.code,
				opt.label,
				opt.description ?? null,
				opt.price_delta,
				opt.delta_basis,
				Boolean(opt.is_default),
				oIdx + 1,
				Math.max(0, Math.floor(opt.free_qty ?? 0))
			]);
		}
	}
}
/**
* Diekspor agar tes dapat membuktikan DDL apa yang benar-benar dikirim ke
* database yang sudah berisi tabel (keadaan produksi).
*/
async function ensureNeonSchema(sql, databaseUrl) {
	if (schemaReadyForUrl === databaseUrl) return;
	if (schemaInitPromise) return schemaInitPromise;
	schemaInitPromise = (async () => {
		try {
			const check = await sql.query(`select to_regclass('public.orders')::text as orders_tbl,
                to_regclass('public.admin_accounts')::text as admin_tbl`);
			const hasOrders = Boolean(check[0]?.orders_tbl);
			const hasAdmin = Boolean(check[0]?.admin_tbl);
			if (!hasOrders) {
				await sql.query(`create table if not exists services (
          id text primary key,
          name text not null,
          blurb text not null default '',
          price_from int not null default 0,
          days int not null default 3,
          sort int not null default 0,
          active boolean not null default true,
          pricing_mode text not null default 'flat',
          unit_label text not null default '',
          min_qty numeric(10,2) not null default 1,
          max_qty numeric(10,2) not null default 10000,
          category text not null default 'design',
          pricing_model text,
          min_price int not null default 0,
          round_to int not null default 0,
          min_area_m2 numeric(10,2) not null default 1,
          requires_file boolean not null default false,
          price_note text not null default ''
        )`);
				await sql.query(`create table if not exists service_option_groups (
          id serial primary key,
          service_id text not null references services(id) on delete cascade,
          code text not null,
          label text not null,
          help text,
          select_type text not null default 'single',
          required boolean not null default true,
          sort int not null default 0,
          active boolean not null default true,
          unique (service_id, code)
        )`);
				await sql.query(`create table if not exists service_options (
          id serial primary key,
          group_id int not null references service_option_groups(id) on delete cascade,
          code text not null,
          label text not null,
          description text,
          price_delta int not null default 0,
          delta_basis text not null default 'unit',
          is_default boolean not null default false,
          sort int not null default 0,
          active boolean not null default true,
          unique (group_id, code)
        )`);
				await sql.query(`create table if not exists orders (
          id serial primary key,
          code text unique not null,
          name text not null,
          wa text not null,
          service_id text references services(id),
          service_label text,
          brief text not null default '',
          ref_link text,
          file_url text,
          file_name text,
          deadline date,
          deadline_at timestamptz,
          production_tasks jsonb not null default '[]'::jsonb,
          qc jsonb not null default '{}'::jsonb,
          workflow jsonb not null default '{}'::jsonb,
          pickup jsonb not null default '{}'::jsonb,
          status text not null default 'menunggu',
          cancel_requested_at timestamptz,
          cancel_reason text not null default '',
          price int,
          subtotal int,
          discount_amount int not null default 0,
          promo_code text,
          qty numeric(10,2),
          width_cm numeric(10,2),
          height_cm numeric(10,2),
          unit_rate numeric(10,2),
          options jsonb,
          note text,
          paid boolean not null default false,
          paid_at timestamptz,
          payment_method text not null default 'transfer',
          payment_status text not null default 'unpaid',
          access_token text,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        )`);
				await sql.query(`create table if not exists payments (
          id serial primary key,
          order_id int not null references orders(id) on delete cascade,
          provider text not null default 'manual',
          method text not null default 'transfer',
          amount int not null,
          status text not null default 'pending',
          reference text,
          proof_url text,
          raw jsonb,
          created_at timestamptz not null default now(),
          paid_at timestamptz
        )`);
				await sql.query(`create table if not exists app_settings (
          key text primary key,
          value text not null default '',
          updated_at timestamptz not null default now()
        )`);
				await sql.query(`create table if not exists promo_codes (
          id serial primary key,
          code text unique not null,
          type text not null check (type in ('percent', 'fixed')),
          value numeric(10,2) not null,
          min_order int not null default 0,
          max_discount int,
          usage_limit int,
          used_count int not null default 0,
          active boolean not null default true,
          expires_at timestamptz,
          created_at timestamptz not null default now()
        )`);
				await sql.query(`create table if not exists reviews (
          id serial primary key,
          order_id int references orders(id) on delete set null,
          name text not null,
          rating int not null check (rating between 1 and 5),
          comment text not null,
          approved boolean not null default false,
          reply text not null default '',
          replied_at timestamptz,
          created_at timestamptz not null default now()
        )`);
				await sql.query(`alter table reviews add column if not exists reply text not null default ''`);
				await sql.query(`alter table reviews add column if not exists replied_at timestamptz`);
				await sql.query(`create table if not exists uploads (
          id serial primary key,
          code text not null unique,
          file_name text not null,
          mime text not null,
          size bigint not null,
          storage text not null default 'drive',
          drive_file_id text,
          drive_web_link text,
          created_at timestamptz not null default now()
        )`);
				await sql.query(`alter table uploads add column if not exists claimable_until timestamptz`);
				await sql.query(`alter table uploads add column if not exists claimed_by_order text`);
				await sql.query(`alter table uploads add column if not exists owner_wa text`);
				await sql.query(`create index if not exists uploads_owner_created_idx on uploads (owner_wa, created_at)`);
				await sql.query(`create index if not exists uploads_claimable_idx on uploads (claimable_until) where claimed_by_order is null`);
				await sql.query(`create table if not exists audit_log (
          id bigserial primary key,
          actor text not null default 'admin',
          action text not null,
          entity text not null,
          entity_id text,
          meta jsonb,
          created_at timestamptz not null default now()
        )`);
				await sql.query(`create table if not exists order_code_counters (
          day char(6) primary key,
          last_seq int not null default 0
        )`);
				await sql.query(`create table if not exists wa_outbox (
          id bigserial primary key,
          to_number text not null,
          content text not null,
          status text not null default 'pending',
          attempts int not null default 0,
          last_error text,
          idempotency_key text,
          next_attempt_at timestamptz not null default now(),
          created_at timestamptz not null default now(),
          sent_at timestamptz
        )`);
				await sql.query(`create unique index if not exists wa_outbox_idempotency_idx on wa_outbox (idempotency_key) where idempotency_key is not null`);
			}
			await sql.query(`create table if not exists rate_limit_hits (
        key text primary key,
        hits integer not null default 0,
        reset_at timestamptz not null,
        updated_at timestamptz not null default now()
      )`);
			await sql.query(`create index if not exists rate_limit_hits_reset_at_idx on rate_limit_hits (reset_at)`);
			await sql.query(`create table if not exists admin_sessions (
        jti text primary key,
        actor text not null,
        issued_at timestamptz not null default now(),
        expires_at timestamptz not null,
        revoked_at timestamptz
      )`);
			await sql.query(`create index if not exists admin_sessions_revoked_idx on admin_sessions (expires_at) where revoked_at is not null`);
			await sql.query(`create table if not exists webhook_events (
        provider text not null,
        event_key text not null,
        order_code text not null,
        order_id_used text not null default '',
        status_code text not null default '',
        transaction_status text not null default '',
        received_at timestamptz not null default now(),
        primary key (provider, event_key)
      )`);
			await sql.query(`create index if not exists webhook_events_order_idx on webhook_events (order_code, received_at desc)`);
			await sql.query(`create table if not exists customer_follow_ups (
        id text primary key,
        customer_wa text not null,
        outcome text not null check (outcome in ('terhubung', 'minat', 'tidak_terjawab', 'tidak_minat')),
        note text not null default '',
        next_follow_up_at timestamptz,
        created_by text not null default 'admin',
        created_at timestamptz not null default now()
      )`);
			await sql.query(`create index if not exists customer_follow_ups_wa_created_idx
        on customer_follow_ups (customer_wa, created_at desc)`);
			await sql.query(`create index if not exists customer_follow_ups_next_idx
        on customer_follow_ups (next_follow_up_at) where next_follow_up_at is not null`);
			await sql.query(`create table if not exists inventory_items (
        id text primary key,
        name text not null,
        category text not null check (category in ('media', 'ink', 'paper', 'finishing', 'other')),
        unit text not null,
        quantity numeric(14,3) not null default 0 check (quantity >= 0),
        minimum_quantity numeric(14,3) not null default 0 check (minimum_quantity >= 0),
        active boolean not null default true,
        updated_at timestamptz not null default now()
      )`);
			await sql.query(`create table if not exists inventory_movements (
        id text primary key,
        item_id text not null references inventory_items(id),
        item_name text not null,
        type text not null check (type in ('in', 'out')),
        quantity numeric(14,3) not null check (quantity > 0),
        previous_quantity numeric(14,3) not null,
        new_quantity numeric(14,3) not null check (new_quantity >= 0),
        note text not null,
        actor text not null default 'admin',
        order_code text,
        created_at timestamptz not null default now()
      )`);
			await sql.query(`alter table inventory_movements add column if not exists order_code text`);
			await sql.query(`create unique index if not exists inventory_items_name_ci_idx on inventory_items (lower(name))`);
			await sql.query(`create index if not exists inventory_movements_created_idx on inventory_movements (created_at desc)`);
			await sql.query(`create index if not exists inventory_movements_item_idx on inventory_movements (item_id, created_at desc)`);
			await sql.query(`create table if not exists suppliers (
        id text primary key,
        name text not null,
        contact_name text not null default '',
        wa text not null default '',
        email text not null default '',
        address text not null default '',
        lead_days int not null default 0 check (lead_days >= 0),
        materials text not null default '',
        shop_url text not null default '',
        notes text not null default '',
        active boolean not null default true,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
			await sql.query(`alter table suppliers add column if not exists materials text not null default ''`);
			await sql.query(`alter table suppliers add column if not exists shop_url text not null default ''`);
			await sql.query(`create unique index if not exists suppliers_name_ci_idx on suppliers (lower(name))`);
			await sql.query(`create table if not exists purchase_orders (
        id text primary key,
        code text unique not null,
        supplier_id text not null references suppliers(id),
        supplier_name text not null,
        status text not null default 'draft' check (status in ('draft', 'dipesan', 'diterima', 'dibatalkan')),
        expected_at date,
        note text not null default '',
        lines jsonb not null default '[]'::jsonb,
        total numeric(16,2) not null default 0,
        created_by text not null default 'admin',
        received_at timestamptz,
        received_by text,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
			await sql.query(`create index if not exists purchase_orders_status_created_idx on purchase_orders (status, created_at desc)`);
			await sql.query(`create index if not exists purchase_orders_supplier_idx on purchase_orders (supplier_id, created_at desc)`);
			await sql.query(`alter table service_options add column if not exists free_qty int not null default 0`);
			await sql.query(`alter table orders add column if not exists cancel_requested_at timestamptz`);
			await sql.query(`alter table orders add column if not exists cancel_reason text not null default ''`);
			await sql.query(`alter table orders add column if not exists production_tasks jsonb not null default '[]'::jsonb`);
			await sql.query(`alter table orders add column if not exists qc jsonb not null default '{}'::jsonb`);
			await sql.query(`alter table orders add column if not exists workflow jsonb not null default '{}'::jsonb`);
			await sql.query(`alter table orders add column if not exists pickup jsonb not null default '{}'::jsonb`);
			await sql.query(`create table if not exists push_subscriptions (
        endpoint text primary key,
        p256dh text not null,
        auth text not null,
        role text not null default 'customer',
        customer_wa text,
        user_agent text not null default '',
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
			await sql.query(`create index if not exists push_subscriptions_role_idx on push_subscriptions (role, customer_wa)`);
			await sql.query(`create table if not exists quiet_push_queue (
        id bigserial primary key,
        recipient_type text not null check (recipient_type in ('admin', 'customer')),
        recipient_ref text not null,
        title text not null,
        body text not null,
        url text not null default '/',
        tag text not null default 'in-torma',
        suppressed_count int not null default 1,
        attempts int not null default 0,
        next_attempt_at timestamptz not null,
        created_at timestamptz not null default now()
      )`);
			await sql.query(`create unique index if not exists quiet_push_queue_key_idx
           on quiet_push_queue (recipient_type, recipient_ref, tag)`);
			await sql.query(`create index if not exists quiet_push_queue_due_idx on quiet_push_queue (next_attempt_at)`);
			const svcCountRows = await sql.query("select count(*)::int as total from services");
			if (!(Number(svcCountRows[0]?.total ?? 0) > 0)) {
				const { waNumber } = getEnv();
				const defaultSettings = [
					["payment_enabled", INITIAL_PAYMENT_SETTINGS.enabled ? "1" : "0"],
					["bank_name", INITIAL_PAYMENT_SETTINGS.bankName],
					["bank_account", INITIAL_PAYMENT_SETTINGS.bankAccount],
					["bank_holder", INITIAL_PAYMENT_SETTINGS.bankHolder],
					["payment_note", INITIAL_PAYMENT_SETTINGS.note],
					["wa_number", waNumber || INITIAL_PAYMENT_SETTINGS.waNumber],
					["wa_display", INITIAL_PAYMENT_SETTINGS.waDisplay],
					["reminders_enabled", INITIAL_PAYMENT_SETTINGS.reminderEnabled ? "1" : "0"],
					["admin_digest_enabled", INITIAL_PAYMENT_SETTINGS.digestEnabled ? "1" : "0"],
					["reorder_enabled", INITIAL_PAYMENT_SETTINGS.reorderEnabled ? "1" : "0"]
				];
				for (const [k, v] of defaultSettings) await sql.query(`insert into app_settings (key, value) values ($1, $2) on conflict (key) do nothing`, [k, v]);
				await sql.query(`insert into promo_codes (code, type, value, min_order, max_discount, usage_limit, active)
           values ('REORDER10', 'percent', 10, 100000, 100000, 500, true)
           on conflict (code) do nothing`);
				for (const svc of INITIAL_SERVICES) {
					await sql.query(`insert into services (
               id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
               min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
               requires_file, price_note
             ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             on conflict (id) do nothing`, [
						svc.id,
						svc.name,
						svc.blurb,
						svc.price_from,
						svc.days,
						svc.sort,
						svc.active,
						svc.pricing_model === "area" ? "per_unit" : svc.pricing_model,
						svc.unit_label,
						svc.min_qty,
						svc.max_qty,
						svc.category,
						svc.pricing_model,
						svc.min_price,
						svc.round_to,
						svc.min_area_m2,
						svc.requires_file,
						svc.price_note
					]);
					await seedOptionGroups(sql, svc.id, svc.option_groups);
				}
			}
			if (!hasAdmin) await sql.query(`create table if not exists admin_accounts (
          id serial primary key,
          username text unique not null,
          label text not null default '',
          password_hash text not null,
          active boolean not null default true,
          role text not null default 'operator',
          token_version int not null default 0,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now(),
          last_login_at timestamptz
        )`);
			await sql.query(`create table if not exists customers (
 wa text primary key,
 name text not null default '',
 first_seen_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
 )`);
			await sql.query(`create table if not exists order_messages (
   id bigserial primary key,
   order_code text not null references orders(code) on delete cascade,
   sender text not null check (sender in ('customer', 'studio')),
   body text not null,
   read_by_customer_at timestamptz,
   read_by_studio_at timestamptz,
   created_at timestamptz not null default now()
 )`);
			await sql.query(`alter table order_messages add column if not exists sender text`);
			await sql.query(`alter table order_messages add column if not exists read_by_customer_at timestamptz`);
			await sql.query(`alter table order_messages add column if not exists read_by_studio_at timestamptz`);
			await sql.query(`do $do$
 begin
   if exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
   ) then
     execute 'update order_messages
                 set sender = case when studio then ''studio'' else ''customer'' end
               where sender is null';
   end if;
   if exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'read_at'
   ) and exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
   ) then
     execute 'update order_messages
                 set read_by_studio_at = read_at
               where read_by_studio_at is null and read_at is not null and not studio';
     execute 'update order_messages
                 set read_by_customer_at = read_at
               where read_by_customer_at is null and read_at is not null and studio';
   end if;
 end
 $do$`);
			await sql.query(`create index if not exists order_messages_order_created_idx
   on order_messages (order_code, created_at)`);
			await sql.query(`create index if not exists order_messages_studio_unread_idx
   on order_messages (order_code) where sender = 'customer' and read_by_studio_at is null`);
			await sql.query(`create index if not exists order_messages_customer_unread_idx
   on order_messages (order_code) where sender = 'studio' and read_by_customer_at is null`);
			await sql.query(`alter table order_messages add column if not exists attachment_code text`);
			await sql.query(`alter table order_messages add column if not exists attachment_name text`);
			await sql.query(`alter table order_messages add column if not exists attachment_mime text`);
			await sql.query(`alter table order_messages add column if not exists attachment_size bigint`);
			await sql.query(`create table if not exists order_proofs (
    id text primary key,
    order_code text not null references orders(code) on delete cascade,
    version int not null,
    file_link text not null,
    note text not null default '',
    status text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'revisi')),
    feedback text not null default '',
    decided_at timestamptz,
    approval_token text,
    revision_quota int not null default 3,
    locked_file_url text,
    created_at timestamptz not null default now(),
    unique (order_code, version)
  )`);
			await sql.query(`alter table order_proofs add column if not exists approval_token text`);
			await sql.query(`alter table order_proofs add column if not exists revision_quota int not null default 3`);
			await sql.query(`alter table order_proofs add column if not exists locked_file_url text`);
			await sql.query(`create unique index if not exists order_proofs_approval_token_key
    on order_proofs (approval_token) where approval_token is not null`);
			await sql.query(`alter table orders add column if not exists designer_code text not null default ''`);
			await sql.query(`alter table orders add column if not exists drive_folder_name text not null default ''`);
			await sql.query(`create index if not exists order_proofs_order_version_idx
    on order_proofs (order_code, version)`);
			await sql.query(`create index if not exists order_proofs_status_idx
    on order_proofs (status, created_at)`);
			await sql.query(`create table if not exists notifications (
    id bigserial primary key,
    recipient_type text not null check (recipient_type in ('admin', 'customer')),
    recipient_ref text not null,
    kind text not null default 'system',
    title text not null,
    body text not null default '',
    resource_type text,
    resource_id text,
    dedupe_key text,
    read_at timestamptz,
    created_at timestamptz not null default now()
  )`);
			await sql.query(`create index if not exists notifications_recipient_idx
    on notifications (recipient_type, recipient_ref, id desc)`);
			await sql.query(`create index if not exists notifications_unread_idx
    on notifications (recipient_type, recipient_ref, id) where read_at is null`);
			await sql.query(`create unique index if not exists notifications_dedupe_idx
    on notifications (dedupe_key) where dedupe_key is not null`);
			await sql.query(`create table if not exists notification_preferences (
    recipient_type text not null check (recipient_type in ('admin', 'customer')),
    recipient_ref text not null,
    in_app_enabled boolean not null default true,
    push_enabled boolean not null default true,
    quiet_hours_enabled boolean not null default false,
    quiet_start text not null default '21:00',
    quiet_end text not null default '07:00',
    timezone text not null default 'Asia/Jakarta',
    updated_at timestamptz not null default now(),
    primary key (recipient_type, recipient_ref)
  )`);
			for (const [column, ddl] of [
				["quiet_hours_enabled", "boolean not null default false"],
				["quiet_start", "text not null default '21:00'"],
				["quiet_end", "text not null default '07:00'"],
				["timezone", "text not null default 'Asia/Jakarta'"]
			]) await sql.query(`alter table notification_preferences add column if not exists ${column} ${ddl}`);
			if ((await sql.query(`insert into app_settings (key, value) values ('catalog_migration', 'flexi_mata_ayam_free4')
    on conflict (key) do nothing returning key`)).length > 0) {
				await sql.query(`update services set active = false where id in ('desain-web', 'copywriting')`);
				await sql.query(`update service_options set active = false
     where code = 'mata-ayam' and group_id in (
       select id from service_option_groups where service_id = 'spanduk-flexi' and code = 'finishing')`);
				await sql.query(`insert into service_option_groups (service_id, code, label, help, select_type, required, sort, active)
     values ('spanduk-flexi', 'mata-ayam', 'Mata ayam', '4 pcs pertama gratis di setiap pesanan. Pcs berikutnya Rp2.000/pcs.', 'count', false, 3, true)
     on conflict (service_id, code) do update set label = excluded.label, help = excluded.help,
       select_type = excluded.select_type, required = excluded.required, active = true`);
				await sql.query(`insert into service_options (group_id, code, label, price_delta, delta_basis, is_default, free_qty, sort, active)
     select id, 'pcs', 'Mata ayam', 2000, 'unit', false, 4, 1, true
     from service_option_groups where service_id = 'spanduk-flexi' and code = 'mata-ayam'
     on conflict (group_id, code) do update set price_delta = excluded.price_delta,
       free_qty = excluded.free_qty, delta_basis = excluded.delta_basis, active = true`);
			}
			if ((await sql.query(`insert into app_settings (key, value) values ('catalog_migration_kaos', 'jenis_warna_rincian_titik')
    on conflict (key) do nothing returning key`)).length > 0) {
				await sql.query(`update service_option_groups set active = false
     where service_id = 'kaos-dtf' and code in ('ukuran', 'posisi')`);
				const kaos = INITIAL_SERVICES.find((s) => s.id === "kaos-dtf");
				if (kaos) await seedOptionGroups(sql, kaos.id, kaos.option_groups);
			}
			if ((await sql.query("insert into app_settings (key, value) values ('catalog_migration_id_card', 'cr80_dua_sisi') on conflict (key) do nothing returning key")).length > 0) {
				const idCard = INITIAL_SERVICES.find((s) => s.id === "id-card");
				if (idCard) {
					await sql.query("insert into services (id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label, min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2, requires_file, price_note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) on conflict (id) do nothing", [
						idCard.id,
						idCard.name,
						idCard.blurb,
						idCard.price_from,
						idCard.days,
						idCard.sort,
						idCard.active,
						idCard.pricing_model === "area" ? "per_unit" : idCard.pricing_model,
						idCard.unit_label,
						idCard.min_qty,
						idCard.max_qty,
						idCard.category,
						idCard.pricing_model,
						idCard.min_price,
						idCard.round_to,
						idCard.min_area_m2,
						idCard.requires_file,
						idCard.price_note
					]);
					await seedOptionGroups(sql, idCard.id, idCard.option_groups);
				}
			}
			await ensureChatSchema(sql);
			await ensureWaContactsSchema(sql);
			const { ensureConfigSchema } = await Promise.resolve().then(() => (init_config_store(), config_store_exports));
			await ensureConfigSchema(sql);
			const { ensureOpsSchema } = await Promise.resolve().then(() => (init_ops_store(), ops_store_exports));
			await ensureOpsSchema(sql);
			const { ensureOpsExtSchema } = await Promise.resolve().then(() => (init_ops_ext_store(), ops_ext_store_exports));
			await ensureOpsExtSchema(sql);
			const { ensureV4MetaSchema } = await Promise.resolve().then(() => (init_v4_meta_store(), v4_meta_store_exports));
			await ensureV4MetaSchema(sql);
			schemaReadyForUrl = databaseUrl;
		} finally {
			schemaInitPromise = null;
		}
	})();
	return schemaInitPromise;
}
/**
* DDL tabel chat — sumber tunggal saat start. Konvergen dengan rangkaian
* migrasi db/migrations/0002-chat.sql + 0006-chat-attachments.sql
* (dijaga server/chat-schema-parity.test.ts).
*
* SEJARAH PENYIMPANGAN (jangan diulang): 0002 membuat `chat_messages` ber-id
* percakapan TEXT dengan kolom sender_role/sender_key, sedangkan kode sejak
* c90834a memakai `chat_conversations` (uuid) + kolom sender/sender_name.
* Pemasangan lama bisa memegang salah satu bentuk. Blok ini menyatukan
* keduanya secara aditif: kolom baru ditambah jika belum ada, `sender_role`
* dilonggarkan (boleh null) supaya insert bentuk baru tidak patah, dan FK
* `chat_messages -> conversations` bentuk lama dilepas agar id uuid
* `chat_conversations` tidak melanggar integritas. Semua idempoten.
*/
async function ensureChatSchema(sql) {
	await sql.query(`create table if not exists conversations (
    id text primary key,
    kind text not null default 'direct',
    subject text not null default '',
    order_code text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    last_message_at timestamptz,
    archived_at timestamptz
  )`);
	await sql.query("create index if not exists conversations_order_idx on conversations (order_code)");
	await sql.query("create index if not exists conversations_recent_idx on conversations (last_message_at desc nulls last)");
	await sql.query(`create table if not exists conversation_members (
    conversation_id text not null references conversations (id) on delete cascade,
    role text not null,
    member_key text not null default '',
    display_name text not null default '',
    joined_at timestamptz not null default now(),
    last_read_at timestamptz,
    primary key (conversation_id, role, member_key)
  )`);
	await sql.query("create index if not exists conversation_members_member_idx on conversation_members (role, member_key)");
	await sql.query(`create table if not exists chat_conversations (
    id uuid primary key,
    customer_wa text not null unique,
    customer_name text not null default '',
    subject text not null default '',
    status text not null default 'open' check (status in ('open', 'closed')),
    last_message_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create index if not exists chat_conversations_recent_idx
    on chat_conversations (last_message_at desc)`);
	await sql.query(`create table if not exists chat_conversation_members (
    conversation_id uuid not null references chat_conversations (id) on delete cascade,
    member_type text not null check (member_type in ('customer', 'studio')),
    member_ref text not null,
    last_read_at timestamptz not null default now(),
    joined_at timestamptz not null default now(),
    primary key (conversation_id, member_type, member_ref)
  )`);
	await sql.query(`create table if not exists chat_messages (
    id bigserial primary key,
    conversation_id uuid not null references chat_conversations (id) on delete cascade,
    sender text not null check (sender in ('customer', 'studio')),
    sender_name text not null default '',
    body text not null,
    client_message_id text,
    created_at timestamptz not null default now(),
    edited_at timestamptz,
    deleted_at timestamptz,
    sender_role text not null default '',
    sender_key text not null default '',
    attachment_code text,
    attachment_name text,
    attachment_mime text,
    attachment_size bigint
  )`);
	await sql.query(`alter table chat_messages add column if not exists sender text`);
	await sql.query(`alter table chat_messages add column if not exists sender_name text not null default ''`);
	await sql.query(`alter table chat_messages add column if not exists sender_role text not null default ''`);
	await sql.query(`alter table chat_messages add column if not exists sender_key text not null default ''`);
	await sql.query(`alter table chat_messages add column if not exists attachment_code text`);
	await sql.query(`alter table chat_messages add column if not exists attachment_name text`);
	await sql.query(`alter table chat_messages add column if not exists attachment_mime text`);
	await sql.query(`alter table chat_messages add column if not exists attachment_size bigint`);
	await sql.query(`alter table chat_messages alter column sender_role drop not null`);
	await sql.query(`do $do$
  begin
    if exists (
      select 1 from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_class r on r.oid = c.confrelid
      where c.contype = 'f'
        and t.relname = 'chat_messages'
        and r.relname = 'conversations'
    ) then
      alter table chat_messages drop constraint chat_messages_conversation_id_fkey;
    end if;
  end
  $do$`);
	await sql.query("create index if not exists chat_messages_conversation_created_idx on chat_messages (conversation_id, created_at desc, id desc)");
	await sql.query(`create unique index if not exists chat_messages_client_key
    on chat_messages (conversation_id, client_message_id)
    where client_message_id is not null`);
	await sql.query(`create index if not exists chat_messages_unread_idx
    on chat_messages (conversation_id, created_at)
    where deleted_at is null`);
}
/** Tabel kontak WhatsApp (migrasi 0029 + 0030), di luar blok ensureChatSchema. */
async function ensureWaContactsSchema(sql) {
	await sql.query(`create table if not exists wa_contacts (
    wa text primary key,
    jid text not null default '',
    display_name text not null default '',
    full_name text not null default '',
    push_name text not null default '',
    business_name text not null default '',
    archived boolean not null default false,
    last_seen_at timestamptz,
    presence_state text not null default '',
    presence_updated_at timestamptz,
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`alter table wa_contacts add column if not exists last_seen_at timestamptz`);
	await sql.query(`alter table wa_contacts add column if not exists presence_state text not null default ''`);
	await sql.query(`alter table wa_contacts add column if not exists presence_updated_at timestamptz`);
	await sql.query(`create index if not exists wa_contacts_display_name_idx
    on wa_contacts (display_name)`);
	await sql.query(`create table if not exists wa_message_meta (
    message_id text primary key,
    conversation_id text not null,
    wa_message_id text not null default '',
    starred boolean not null default false,
    pinned boolean not null default false,
    reaction text not null default '',
    receipt_status text not null default '',
    receipt_at timestamptz,
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create index if not exists wa_message_meta_conv_idx
    on wa_message_meta (conversation_id)`);
	await sql.query(`create index if not exists wa_message_meta_wa_id_idx
    on wa_message_meta (wa_message_id)
    where wa_message_id <> ''`);
	await sql.query(`create table if not exists wa_statuses (
    id text primary key,
    author_wa text not null default '',
    author_name text not null default '',
    is_own boolean not null default false,
    media_kind text not null default 'text',
    body text not null default '',
    bg_color text not null default '#111b21',
    text_color text not null default '#ffffff',
    media_url text not null default '',
    media_mime text not null default '',
    media_data text,
    viewers_json jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
  )`);
	await sql.query(`create index if not exists wa_statuses_expires_idx
    on wa_statuses (expires_at desc)`);
	await sql.query(`create table if not exists wa_chat_meta (
    conversation_id text primary key,
    archived boolean not null default false,
    muted_until timestamptz,
    pinned boolean not null default false,
    assigned_to text not null default '',
    manual_unread boolean not null default false,
    favorite boolean not null default false,
    list_label text not null default '',
    updated_at timestamptz not null default now()
  )`);
	await sql.query(`create index if not exists wa_chat_meta_archived_idx on wa_chat_meta (archived)`);
	await sql.query(`create index if not exists wa_chat_meta_favorite_idx on wa_chat_meta (favorite)`);
}
function mapWaChatMetaRow(row) {
	return {
		conversation_id: String(row.conversation_id ?? ""),
		archived: Boolean(row.archived),
		muted_until: row.muted_until ? safeIso(row.muted_until) : null,
		pinned: Boolean(row.pinned),
		assigned_to: String(row.assigned_to ?? "").trim(),
		manual_unread: Boolean(row.manual_unread),
		favorite: Boolean(row.favorite),
		list_label: String(row.list_label ?? "").trim(),
		updated_at: safeIso(row.updated_at ?? (/* @__PURE__ */ new Date()).toISOString())
	};
}
function mapWaStatusRow(row) {
	const viewers = (Array.isArray(row.viewers_json) ? row.viewers_json : []).map((v) => {
		if (!v || typeof v !== "object") return null;
		const item = v;
		const wa = normalizeWA(String(item.wa ?? ""));
		if (!wa) return null;
		return {
			wa,
			name: String(item.name ?? "").trim().slice(0, 80),
			viewed_at: safeIso(item.viewed_at ?? (/* @__PURE__ */ new Date()).toISOString())
		};
	}).filter((v) => Boolean(v));
	const rawKind = String(row.media_kind ?? "text");
	const media_kind = rawKind === "image" || rawKind === "video" || rawKind === "audio" ? rawKind : "text";
	return {
		id: String(row.id ?? ""),
		author_wa: normalizeWA(String(row.author_wa ?? "")) || String(row.author_wa ?? ""),
		author_name: String(row.author_name ?? "").trim(),
		is_own: Boolean(row.is_own),
		media_kind,
		body: String(row.body ?? ""),
		bg_color: String(row.bg_color ?? "#111b21") || "#111b21",
		text_color: String(row.text_color ?? "#ffffff") || "#ffffff",
		media_url: String(row.media_url ?? ""),
		media_mime: String(row.media_mime ?? ""),
		media_data: typeof row.media_data === "string" && row.media_data ? row.media_data : null,
		viewers,
		created_at: safeIso(row.created_at ?? (/* @__PURE__ */ new Date()).toISOString()),
		expires_at: safeIso(row.expires_at ?? new Date(Date.now() + 864e5).toISOString())
	};
}
function receiptRank(status) {
	if (status === "read") return 3;
	if (status === "delivered") return 2;
	if (status === "sent") return 1;
	return 0;
}
function mapWaMessageMetaRow(row) {
	const rs = String(row.receipt_status ?? "");
	return {
		message_id: String(row.message_id ?? ""),
		conversation_id: String(row.conversation_id ?? ""),
		wa_message_id: String(row.wa_message_id ?? ""),
		starred: Boolean(row.starred),
		pinned: Boolean(row.pinned),
		reaction: String(row.reaction ?? ""),
		receipt_status: rs === "read" || rs === "delivered" || rs === "sent" ? rs : "",
		receipt_at: row.receipt_at ? safeIso(row.receipt_at) : null,
		updated_at: safeIso(row.updated_at)
	};
}
function isGenericChatName(value) {
	const clean = String(value ?? "").trim();
	if (!clean) return true;
	if (GENERIC_CHAT_NAMES.has(clean.toLowerCase())) return true;
	if (/@(s\.whatsapp\.net|lid|g\.us|c\.us|newsletter)$/i.test(clean)) return true;
	if (/^[+\d\s\-().]+$/.test(clean)) return true;
	return false;
}
function mapWaContactRow(row) {
	return {
		wa: normalizeWA(String(row.wa ?? "")),
		jid: String(row.jid ?? ""),
		display_name: String(row.display_name ?? ""),
		full_name: String(row.full_name ?? ""),
		push_name: String(row.push_name ?? ""),
		business_name: String(row.business_name ?? ""),
		archived: Boolean(row.archived),
		last_seen_at: row.last_seen_at ? safeIso(row.last_seen_at) : null,
		presence_state: String(row.presence_state ?? ""),
		presence_updated_at: row.presence_updated_at ? safeIso(row.presence_updated_at) : null,
		updated_at: safeIso(row.updated_at)
	};
}
async function getReadyPgSql() {
	return getReadySql();
}
async function getReadySql() {
	if (sqlOverrideForTests) return sqlOverrideForTests;
	const { databaseUrl } = getEnv();
	if (!databaseUrl) return null;
	const sql = getPgSql();
	if (!sql) return null;
	await ensureNeonSchema(sql, databaseUrl).catch(() => void 0);
	return sql;
}
function getPgSql() {
	const { databaseUrl } = getEnv();
	if (!databaseUrl) return null;
	if (sharedPgSql && sharedPgSqlUrl === databaseUrl) return sharedPgSql;
	sharedPgSql = createPgSql(databaseUrl);
	sharedPgSqlUrl = databaseUrl;
	return sharedPgSql;
}
/**
* Penyimpanan JSON hanya untuk pengembangan dan uji. Di produksi,
* `DATABASE_URL` yang kosong/salah ketik tidak boleh diam-diam menyimpan ke
* `/tmp` (hilang saat instance didaur ulang) — lebih baik gagal keras.
* Lihat docs/INTORMA_TECH_AUDIT.md F-2.
*/
function assertDatabaseConfiguredOutsideProduction() {
	if (process.env.NODE_ENV !== "production") return;
	if ((process.env.DATABASE_URL || "").trim()) return;
	if (process.env.INTORMA_ALLOW_EPHEMERAL_STORE === "1") return;
	throw new Error("DATABASE_URL wajib diisi di produksi. Penyimpanan JSON lokal hanya untuk pengembangan/uji; set INTORMA_ALLOW_EPHEMERAL_STORE=1 hanya bila penyimpanan sementara memang diinginkan.");
}
function resolveStorePath() {
	assertDatabaseConfiguredOutsideProduction();
	const overrideDir = (process.env.INTORMA_DATA_DIR || "").trim();
	const preferredDir = overrideDir ? path.resolve(overrideDir) : path.resolve(process.cwd(), ".data");
	try {
		if (!fs.existsSync(preferredDir)) fs.mkdirSync(preferredDir, { recursive: true });
		return path.join(preferredDir, "intorma-store.json");
	} catch {
		return "/tmp/intorma-store.json";
	}
}
function createInitialLocalState() {
	const env = getEnv();
	return {
		services: structuredClone(INITIAL_SERVICES),
		orders: structuredClone(INITIAL_ORDERS),
		orderMessages: [],
		orderProofs: [],
		promos: structuredClone(INITIAL_PROMOS),
		reviews: structuredClone(INITIAL_REVIEWS),
		settings: {
			...structuredClone(INITIAL_PAYMENT_SETTINGS),
			waNumber: env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber
		},
		audits: [{
			id: "aud-1",
			actor: "admin",
			action: "SYSTEM_INIT",
			target: "katalog",
			detail: `${INITIAL_SERVICES.length} layanan aktif dan konfigurasi pembayaran dimuat.`,
			created_at: (/* @__PURE__ */ new Date()).toISOString()
		}],
		nextOrderId: INITIAL_ORDERS.length + 1,
		dailyCounters: {},
		uploads: [],
		payments: [],
		customers: [],
		customerFollowUps: [],
		inventoryItems: [],
		inventoryMovements: [],
		suppliers: [],
		purchaseOrders: [],
		pushSubscriptions: [],
		webhookEvents: [],
		chatConversations: [],
		chatMembers: [],
		chatMessages: [],
		waContacts: [],
		waMessageMeta: [],
		waStatuses: [],
		waChatMeta: [],
		notifications: [],
		notificationPreferences: [],
		quietPushQueue: []
	};
}
function readLocalStore() {
	const storePath = resolveStorePath();
	try {
		if (!fs.existsSync(storePath)) {
			const initial = createInitialLocalState();
			fs.writeFileSync(storePath, JSON.stringify(initial, null, 2));
			return initial;
		}
		const parsed = JSON.parse(fs.readFileSync(storePath, "utf-8"));
		const base = createInitialLocalState();
		const services = (parsed.services ?? base.services).map((s) => s.id === "kaos-dtf" && !s.option_groups.some((g) => g.select_type === "breakdown") ? {
			...s,
			option_groups: base.services.find((b) => b.id === "kaos-dtf")?.option_groups ?? s.option_groups
		} : s);
		for (const svc of base.services) if (!services.some((s) => s.id === svc.id)) services.push(structuredClone(svc));
		const orders = (parsed.orders ?? base.orders).map((order) => ({
			...order,
			production_tasks: sanitizeProductionTasks(order.production_tasks ?? [], [], Date.now()) ?? [],
			qc: normalizeQcRecord(order.qc),
			workflow: normalizeWorkflow(order.workflow, order.code)
		}));
		return {
			...base,
			...parsed,
			services,
			orders,
			uploads: parsed.uploads ?? [],
			payments: parsed.payments ?? [],
			orderMessages: parsed.orderMessages ?? [],
			orderProofs: parsed.orderProofs ?? [],
			customers: parsed.customers ?? [],
			customerFollowUps: Array.isArray(parsed.customerFollowUps) ? parsed.customerFollowUps : [],
			inventoryItems: parsed.inventoryItems ?? [],
			inventoryMovements: parsed.inventoryMovements ?? [],
			suppliers: (parsed.suppliers ?? []).map((supplier) => ({
				...supplier,
				materials: String(supplier.materials ?? ""),
				shop_url: String(supplier.shop_url ?? "")
			})),
			purchaseOrders: (parsed.purchaseOrders ?? []).map((order) => ({
				...order,
				lines: parsePurchaseOrderLines(order.lines, asPurchaseOrderStatus(order.status))
			})),
			pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
			webhookEvents: Array.isArray(parsed.webhookEvents) ? parsed.webhookEvents : [],
			chatConversations: Array.isArray(parsed.chatConversations) ? parsed.chatConversations : [],
			chatMembers: Array.isArray(parsed.chatMembers) ? parsed.chatMembers : [],
			chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
			waContacts: Array.isArray(parsed.waContacts) ? parsed.waContacts : [],
			waMessageMeta: Array.isArray(parsed.waMessageMeta) ? parsed.waMessageMeta : [],
			waStatuses: Array.isArray(parsed.waStatuses) ? parsed.waStatuses : [],
			waChatMeta: Array.isArray(parsed.waChatMeta) ? parsed.waChatMeta : [],
			notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
			notificationPreferences: Array.isArray(parsed.notificationPreferences) ? parsed.notificationPreferences : [],
			quietPushQueue: Array.isArray(parsed.quietPushQueue) ? parsed.quietPushQueue : []
		};
	} catch {
		return createInitialLocalState();
	}
}
function writeLocalStore(state) {
	const storePath = resolveStorePath();
	const dir = path.dirname(storePath);
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	const tmp = `${storePath}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
	fs.renameSync(tmp, storePath);
}
function normalizePaymentReviewStatus(raw, paid) {
	if (paid) return "approved";
	const s = String(raw || "").toLowerCase();
	if (s === "pending_review") return "pending_review";
	if (s === "approved" || s === "paid") return "approved";
	if (s === "rejected") return "rejected";
	return "none";
}
function normalizeOrderType(value) {
	const v = String(value ?? "").trim().toUpperCase();
	if (v === "OFFLINE_STORE" || v === "OFFLINE_WHATSAPP" || v === "ONLINE") return v;
	return "ONLINE";
}
function normalizeOrderFileStatus(value, fileLink) {
	const v = String(value ?? "").trim().toLowerCase();
	if (v === "belum_ada" || v === "link_dikirim" || v === "upload_web" || v === "perlu_follow_up" || v === "siap_cetak") return v;
	return fileLink.trim() ? "link_dikirim" : "belum_ada";
}
function normalizeSpecSummary(value) {
	return String(value ?? "").trim().slice(0, 2e3);
}
function normalizePriority(value) {
	return String(value ?? "").trim().toLowerCase() === "urgent" ? "urgent" : "normal";
}
function normalizeLocalOrder(o) {
	return {
		...o,
		order_type: normalizeOrderType(o.order_type),
		file_status: normalizeOrderFileStatus(o.file_status, o.file_link || ""),
		spec_summary: normalizeSpecSummary(o.spec_summary),
		priority: normalizePriority(o.priority),
		customer_notified_at: o.customer_notified_at ?? null,
		customer_notified_by: o.customer_notified_by ?? null,
		pickup: normalizePickup(o.pickup)
	};
}
function mapPgOrder(row, unitLabel = "paket") {
	const paid = Boolean(row.paid);
	const fileLink = String(row.file_url ?? row.ref_link ?? "");
	return {
		id: Number(row.id),
		code: String(row.code),
		order_type: normalizeOrderType(row.order_type),
		service_id: String(row.service_id ?? "lain"),
		service_label: String(row.service_label ?? row.service_name ?? "Layanan Studio"),
		category: row.category === "print" || row.category === "other" ? row.category : "design",
		name: String(row.name ?? ""),
		wa: String(row.wa ?? ""),
		brief: String(row.brief ?? ""),
		file_link: fileLink,
		file_name: row.file_name ? String(row.file_name) : void 0,
		file_status: normalizeOrderFileStatus(row.file_status, fileLink),
		spec_summary: normalizeSpecSummary(row.spec_summary),
		designer_code: row.designer_code ? String(row.designer_code) : "",
		drive_folder_name: row.drive_folder_name ? String(row.drive_folder_name) : "",
		priority: normalizePriority(row.priority),
		customer_notified_at: row.customer_notified_at ? String(row.customer_notified_at) : null,
		customer_notified_by: row.customer_notified_by ? String(row.customer_notified_by) : null,
		qty: row.qty != null ? Number(row.qty) : null,
		width_cm: row.width_cm != null ? Number(row.width_cm) : null,
		height_cm: row.height_cm != null ? Number(row.height_cm) : null,
		unit_label: String(row.unit_label ?? unitLabel ?? "paket"),
		unit_rate: row.unit_rate != null ? Number(row.unit_rate) : null,
		subtotal: row.subtotal != null ? Number(row.subtotal) : row.price != null ? Number(row.price) : null,
		discount_amount: Number(row.discount_amount ?? 0),
		promo_code: String(row.promo_code ?? ""),
		price: row.price != null ? Number(row.price) : null,
		paid,
		payment_status: normalizePaymentReviewStatus(row.payment_status, paid),
		payment_proof_note: row.payment_proof_note ? String(row.payment_proof_note) : void 0,
		payment_proof_at: row.payment_proof_at ? String(row.payment_proof_at) : void 0,
		status: asStatus(String(row.status ?? "menunggu")),
		cancel_requested_at: row.cancel_requested_at ? new Date(String(row.cancel_requested_at)).toISOString() : null,
		cancel_reason: String(row.cancel_reason ?? ""),
		deadline_at: row.deadline_at ? new Date(String(row.deadline_at)).toISOString() : row.deadline ? new Date(String(row.deadline)).toISOString() : null,
		production_tasks: sanitizeProductionTasks(row.production_tasks ?? [], [], Date.now()) ?? [],
		qc: normalizeQcRecord(row.qc),
		workflow: normalizeWorkflow(row.workflow, String(row.code ?? "")),
		pickup: normalizePickup(row.pickup),
		admin_note: String(row.note ?? ""),
		snapshot: row.options ?? null,
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
		updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString()
	};
}
function mapPgOrderMessage(row) {
	const attachmentCode = row.attachment_code ? String(row.attachment_code) : "";
	return {
		id: String(row.id),
		order_code: String(row.order_code),
		sender: row.sender === "studio" ? "studio" : "customer",
		body: String(row.body ?? ""),
		read_by_customer_at: isoOrNull(row.read_by_customer_at),
		read_by_studio_at: isoOrNull(row.read_by_studio_at),
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
		attachment: attachmentCode ? {
			code: attachmentCode,
			name: String(row.attachment_name ?? "lampiran"),
			mime: String(row.attachment_mime ?? "application/octet-stream"),
			size: Number(row.attachment_size ?? 0) || 0
		} : null
	};
}
function mapChatConversationRow(row) {
	return {
		id: String(row.id),
		customer_wa: String(row.customer_wa ?? ""),
		customer_name: String(row.customer_name ?? ""),
		subject: String(row.subject ?? ""),
		status: row.status === "closed" ? "closed" : "open",
		last_message_at: safeIso(row.last_message_at),
		created_at: safeIso(row.created_at),
		updated_at: safeIso(row.updated_at)
	};
}
function mapChatMessageRow(row) {
	const attachmentCode = row.attachment_code ? String(row.attachment_code) : "";
	return {
		id: String(row.id),
		conversation_id: String(row.conversation_id),
		sender: row.sender === "studio" ? "studio" : "customer",
		sender_name: String(row.sender_name ?? ""),
		body: String(row.body ?? ""),
		client_message_id: row.client_message_id ? String(row.client_message_id) : null,
		created_at: safeIso(row.created_at),
		edited_at: row.edited_at ? safeIso(row.edited_at) : null,
		deleted_at: row.deleted_at ? safeIso(row.deleted_at) : null,
		attachment: attachmentCode ? {
			code: attachmentCode,
			name: String(row.attachment_name ?? "lampiran"),
			mime: String(row.attachment_mime ?? "application/octet-stream"),
			size: Number(row.attachment_size ?? 0) || 0
		} : null
	};
}
function mapNotificationRow(row) {
	const kind = String(row.kind ?? "system");
	return {
		id: String(row.id),
		recipient_type: row.recipient_type === "customer" ? "customer" : "admin",
		recipient_ref: String(row.recipient_ref ?? ""),
		kind: kind === "chat" || kind === "order" || kind === "payment" ? kind : "system",
		title: String(row.title ?? ""),
		body: String(row.body ?? ""),
		resource_type: row.resource_type ? String(row.resource_type) : null,
		resource_id: row.resource_id ? String(row.resource_id) : null,
		dedupe_key: row.dedupe_key ? String(row.dedupe_key) : null,
		read_at: isoOrNull(row.read_at),
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString()
	};
}
function chatSenderFor(viewer) {
	return viewer.role === "admin" ? "studio" : "customer";
}
/** Pesan lampiran-saja tetap perlu potongan teks di daftar percakapan. */
function chatLastMessageLabel(body, attachment) {
	if (body) return body;
	if (attachment) return `Lampiran: ${attachment.name}`;
	return "";
}
function mapPgOrderProof(row) {
	const status = String(row.status ?? "");
	return {
		id: String(row.id),
		order_code: String(row.order_code),
		version: Number(row.version ?? 1),
		file_link: String(row.file_link ?? ""),
		note: String(row.note ?? ""),
		status: status === "disetujui" || status === "revisi" ? status : "menunggu",
		feedback: String(row.feedback ?? ""),
		approval_token: row.approval_token ? String(row.approval_token) : null,
		revision_quota: Number.isFinite(Number(row.revision_quota)) ? Math.max(0, Math.floor(Number(row.revision_quota))) : 3,
		locked_file_url: row.locked_file_url ? String(row.locked_file_url) : null,
		decided_at: isoOrNull(row.decided_at),
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString()
	};
}
function mapPgSupplier(row) {
	return {
		id: String(row.id),
		name: String(row.name),
		contact_name: String(row.contact_name ?? ""),
		wa: String(row.wa ?? ""),
		email: String(row.email ?? ""),
		address: String(row.address ?? ""),
		lead_days: Number(row.lead_days ?? 0),
		materials: String(row.materials ?? ""),
		shop_url: String(row.shop_url ?? ""),
		notes: String(row.notes ?? ""),
		active: Boolean(row.active),
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
		updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString()
	};
}
function asPurchaseOrderStatus(value) {
	return value === "dipesan" || value === "diterima" || value === "dibatalkan" ? value : "draft";
}
function parsePurchaseOrderLines(value, status) {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (!entry || typeof entry !== "object") return [];
		const line = entry;
		const itemId = String(line.item_id ?? "").trim();
		if (!itemId) return [];
		const quantity = Number(line.quantity);
		const unitCost = Number(line.unit_cost);
		const ordered = Number.isFinite(quantity) ? quantity : 0;
		const storedReceived = Number(line.received_quantity);
		const received = line.received_quantity === void 0 ? status === "diterima" ? ordered : 0 : Number.isFinite(storedReceived) ? storedReceived : 0;
		return [{
			item_id: itemId,
			item_name: String(line.item_name ?? itemId),
			unit: String(line.unit ?? "pcs"),
			quantity: ordered,
			received_quantity: Math.max(0, Math.min(ordered, Math.round(received * 1e3) / 1e3)),
			unit_cost: Number.isFinite(unitCost) ? unitCost : 0
		}];
	});
}
function mapPgPurchaseOrder(row) {
	return {
		id: String(row.id),
		code: String(row.code),
		supplier_id: String(row.supplier_id),
		supplier_name: String(row.supplier_name ?? ""),
		status: asPurchaseOrderStatus(row.status),
		expected_at: row.expected_at ? new Date(String(row.expected_at)).toISOString().slice(0, 10) : null,
		note: String(row.note ?? ""),
		lines: parsePurchaseOrderLines(row.lines, asPurchaseOrderStatus(row.status)),
		total: Number(row.total ?? 0),
		created_by: String(row.created_by ?? "admin"),
		received_at: isoOrNull(row.received_at),
		received_by: row.received_by ? String(row.received_by) : null,
		created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
		updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString()
	};
}
function makePurchaseOrderCode() {
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Jakarta",
		day: "2-digit",
		month: "2-digit",
		year: "2-digit"
	}).formatToParts(/* @__PURE__ */ new Date());
	const part = (type) => parts.find((p) => p.type === type)?.value ?? "00";
	return `PO-${`${part("year")}${part("month")}${part("day")}`}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}
function makeLocalOrderCode(store) {
	const parts = new Intl.DateTimeFormat("en-GB", {
		timeZone: "Asia/Jakarta",
		day: "2-digit",
		month: "2-digit",
		year: "2-digit"
	}).formatToParts(/* @__PURE__ */ new Date());
	const part = (type) => parts.find((p) => p.type === type)?.value ?? "00";
	const dayKey = `${part("day")}${part("month")}${part("year")}`;
	const nextSeq = (store.dailyCounters[dayKey] ?? 0) + 1;
	store.dailyCounters[dayKey] = nextSeq;
	return `INT-${dayKey}${String(nextSeq).padStart(3, "0")}`;
}
function safeIso(value) {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : value.toISOString();
	if (typeof value === "number") {
		const d = new Date(value);
		return Number.isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
	}
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!trimmed) return (/* @__PURE__ */ new Date()).toISOString();
		const candidate = /^\d{4}-\d{2}-\d{2} /.test(trimmed) ? trimmed.replace(" ", "T") : /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
		const d = new Date(candidate);
		return Number.isNaN(d.getTime()) ? (/* @__PURE__ */ new Date()).toISOString() : d.toISOString();
	}
	return (/* @__PURE__ */ new Date()).toISOString();
}
function isoOrNull(value) {
	if (!value) return null;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
	const date = new Date(String(value));
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function summarizeCustomerProfile(wa, registeredName, orders, firstSeenAt) {
	const sorted = [...orders].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
	const firstOrder = sorted[0];
	const lastOrder = sorted[sorted.length - 1];
	const orderName = lastOrder?.name?.trim();
	return {
		wa,
		name: (registeredName ?? "").trim() || orderName || "Pelanggan in.torma",
		orders: sorted.length,
		first_at: firstOrder?.created_at ?? isoOrNull(firstSeenAt),
		last_at: lastOrder?.created_at ?? null
	};
}
function mapPgCustomerFollowUp(row) {
	const outcome = String(row.outcome ?? "");
	return {
		id: String(row.id ?? ""),
		customer_wa: String(row.customer_wa ?? ""),
		outcome: isCustomerFollowUpOutcome(outcome) ? outcome : "terhubung",
		note: String(row.note ?? ""),
		next_follow_up_at: isoOrNull(row.next_follow_up_at),
		created_by: String(row.created_by ?? "admin"),
		created_at: isoOrNull(row.created_at) ?? (/* @__PURE__ */ new Date(0)).toISOString()
	};
}
async function hashScryptPassword(password) {
	const salt = crypto.randomBytes(16).toString("hex");
	return `${salt}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}
async function verifyScryptHash(password, stored) {
	if (!SCRYPT_HASH_RE.test(stored)) return false;
	const [salt, hex] = stored.split(":");
	const expected = Buffer.from(hex, "hex");
	if (expected.length !== 64) return false;
	const derived = await scryptAsync(password, salt, 64);
	return crypto.timingSafeEqual(expected, derived);
}
var scryptAsync, SCRYPT_HASH_RE, schemaReadyForUrl, schemaInitPromise, sqlOverrideForTests, GENERIC_CHAT_NAMES, sharedPgSql, sharedPgSqlUrl, storeRepo;
var init_store = __esmMin((() => {
	init_env();
	init_catalog_data();
	init_quiet_hours();
	init_messages();
	init_status();
	init_proofs();
	init_production();
	init_qc();
	init_workflow();
	init_pickup();
	init_inventory();
	init_phone_mask();
	init_rbac();
	init_customer_followup();
	init_procurement();
	scryptAsync = promisify(crypto.scrypt);
	SCRYPT_HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;
	schemaReadyForUrl = null;
	schemaInitPromise = null;
	/**
	* Koneksi SQL pengganti khusus uji (mis. PGlite/WASM) agar jalur query asli
	* `storeRepo` dapat diuji terhadap Postgres nyata, bukan hanya cadangan JSON.
	* Tidak pernah diisi di produksi.
	*/
	sqlOverrideForTests = null;
	GENERIC_CHAT_NAMES = /* @__PURE__ */ new Set([
		"pelanggan",
		"pelanggan wa",
		"tanpa nama",
		"unknown",
		"customer",
		"kontak wa"
	]);
	/**
	* Satu koneksi SQL bersama untuk modul di luar `storeRepo`.
	*
	* Kenapa perlu ada: `getReadySql()` membuat `new Pool(...)` SETIAP panggilan.
	* Modul seperti penyimpanan rate limit dipanggil pada setiap permintaan, jadi
	* memakai fungsi itu akan membocorkan koneksi sampai Postgres menolak
	* sambungan baru. Fungsi ini menyimpan satu instance per `DATABASE_URL` dan
	* mengembalikan `null` bila database belum dikonfigurasi, sehingga pemanggil
	* bisa jatuh ke perilaku cadangan (mis. MemoryStore untuk limiter).
	*/
	sharedPgSql = null;
	sharedPgSqlUrl = null;
	storeRepo = {
		async checkHealth() {
			const started = Date.now();
			const sql = sqlOverrideForTests ?? getPgSql();
			if (!sql) {
				readLocalStore();
				return {
					ok: true,
					driver: "local-json",
					latencyMs: Date.now() - started
				};
			}
			try {
				await sql.query("select 1");
				return {
					ok: true,
					driver: "postgres",
					latencyMs: Date.now() - started
				};
			} catch {
				return {
					ok: false,
					driver: "postgres",
					latencyMs: Date.now() - started
				};
			}
		},
		async needsAdminSetup() {
			const env = getEnv();
			if (env.adminPasswordEnabled && env.adminPassword) return {
				needsSetup: false,
				envPasswordConfigured: true
			};
			const sql = await getReadySql();
			if (sql) try {
				const rows = await sql.query("select count(*)::int as total from admin_accounts where active = true");
				return {
					needsSetup: Number(rows[0]?.total ?? 0) === 0,
					envPasswordConfigured: false
				};
			} catch {
				return {
					needsSetup: true,
					envPasswordConfigured: false
				};
			}
			return {
				needsSetup: !readLocalStore().adminPasswordHash,
				envPasswordConfigured: false
			};
		},
		async claimInitialAdmin(password) {
			if (!(await this.needsAdminSetup()).needsSetup) return {
				ok: false,
				actor: "admin",
				error: "Akses admin sudah dikonfigurasi."
			};
			if (password.length < 8) return {
				ok: false,
				actor: "admin",
				error: "Password minimal 8 karakter."
			};
			const passwordHash = await hashScryptPassword(password);
			const sql = await getReadySql();
			if (sql) {
				await sql.query(`
        create table if not exists admin_accounts (
          id serial primary key,
          username text unique not null,
          password_hash text not null,
          active boolean not null default true,
          last_login_at timestamptz,
          created_at timestamptz not null default now()
        )
      `);
				const existing = await sql.query("select count(*)::int as total from admin_accounts where active = true");
				if (Number(existing[0]?.total ?? 0) > 0) return {
					ok: false,
					actor: "admin",
					error: "Akun admin sudah terdaftar."
				};
				const accountId = (await sql.query(`insert into admin_accounts (username, password_hash, active, last_login_at)
         values ($1, $2, true, now())
         returning id`, ["admin", passwordHash]))[0]?.id;
				if (accountId != null) {
					await sql.query(`create table if not exists admin_account_roles (
          account_id integer not null,
          role_key text not null,
          created_at timestamptz not null default now(),
          primary key (account_id, role_key)
        )`);
					await sql.query("insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing", [accountId, "OWNER"]);
				}
				return {
					ok: true,
					actor: "admin"
				};
			}
			const store = readLocalStore();
			if (store.adminPasswordHash) return {
				ok: false,
				actor: "admin",
				error: "Akun admin sudah terdaftar."
			};
			store.adminPasswordHash = passwordHash;
			writeLocalStore(store);
			return {
				ok: true,
				actor: "admin"
			};
		},
		async verifyAdminPassword(password) {
			const env = getEnv();
			if (!password) return {
				ok: false,
				actor: "admin"
			};
			if (env.adminPasswordEnabled && env.adminPassword) {
				const a = crypto.createHash("sha256").update(password).digest();
				const b = crypto.createHash("sha256").update(env.adminPassword).digest();
				if (crypto.timingSafeEqual(a, b)) return {
					ok: true,
					actor: "admin (env)"
				};
			}
			const sql = await getReadySql();
			if (sql) try {
				const rows = await sql.query("select id, username, password_hash from admin_accounts where active = true");
				for (const row of rows) if (await verifyScryptHash(password, String(row.password_hash))) {
					await sql.query("update admin_accounts set last_login_at = now() where id = $1", [row.id]).catch(() => void 0);
					return {
						ok: true,
						actor: row.username
					};
				}
			} catch {}
			else {
				const local = readLocalStore();
				if (local.adminPasswordHash && await verifyScryptHash(password, local.adminPasswordHash)) return {
					ok: true,
					actor: "admin"
				};
			}
			return {
				ok: false,
				actor: "admin"
			};
		},
		/**
		* Ubah kata sandi admin dari dalam aplikasi. Kata sandi yang berasal dari
		* variabel ADMIN_PASSWORD tidak bisa diubah di sini karena nilainya di hosting.
		*/
		async changeAdminPassword(currentPassword, nextPassword, expectedActor) {
			const current = String(currentPassword ?? "");
			const next = String(nextPassword ?? "");
			if (!current) return {
				ok: false,
				status: 400,
				error: "Password saat ini wajib diisi."
			};
			if (next.length < 8) return {
				ok: false,
				status: 400,
				error: "Password baru minimal 8 karakter."
			};
			if (next.length > 200) return {
				ok: false,
				status: 400,
				error: "Password baru maksimal 200 karakter."
			};
			if (next === current) return {
				ok: false,
				status: 400,
				error: "Password baru harus berbeda dari password saat ini."
			};
			const expected = String(expectedActor ?? "").trim();
			if (expected && expected.endsWith("(env)")) return {
				ok: false,
				status: 409,
				error: "Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi."
			};
			const passwordHash = await hashScryptPassword(next);
			const sql = await getReadySql();
			if (sql) {
				if (expected) {
					const account = (await sql.query("select id, username, password_hash from admin_accounts where username = $1 and active = true limit 1", [expected]))[0];
					if (!account || !await verifyScryptHash(current, String(account.password_hash))) return {
						ok: false,
						status: 401,
						error: "Password saat ini tidak sesuai."
					};
					await sql.query("update admin_accounts set password_hash = $1 where id = $2", [passwordHash, account.id]);
					return { ok: true };
				}
				const verified = await this.verifyAdminPassword(current);
				if (!verified.ok) return {
					ok: false,
					status: 401,
					error: "Password saat ini tidak sesuai."
				};
				if (verified.actor.endsWith("(env)")) return {
					ok: false,
					status: 409,
					error: "Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi."
				};
				if ((await sql.query("update admin_accounts set password_hash = $1 where username = $2 and active = true returning id", [passwordHash, verified.actor])).length === 0) return {
					ok: false,
					status: 404,
					error: "Akun admin tidak ditemukan."
				};
				return { ok: true };
			}
			const verified = await this.verifyAdminPassword(current);
			if (!verified.ok || expected && verified.actor !== expected) return {
				ok: false,
				status: 401,
				error: "Password saat ini tidak sesuai."
			};
			if (verified.actor.endsWith("(env)")) return {
				ok: false,
				status: 409,
				error: "Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi."
			};
			const store = readLocalStore();
			if (!store.adminPasswordHash) return {
				ok: false,
				status: 404,
				error: "Akun admin belum dibuat."
			};
			store.adminPasswordHash = passwordHash;
			writeLocalStore(store);
			return { ok: true };
		},
		/**
		* Ambil role admin dari pemetaan DB (fail-closed).
		* Bila DB gagal atau akun tidak memiliki pemetaan role, kembalikan []
		* agar tidak pernah menaikkan hak akses menjadi OWNER secara diam-diam.
		*/
		async getAdminRoles(actor) {
			const normalizedActor = String(actor || "").trim();
			if (!normalizedActor) return [];
			if (normalizedActor.endsWith("(env)")) return ["OWNER"];
			const sql = await getReadySql();
			if (sql) try {
				return (await sql.query(`select r.role_key
             from admin_account_roles r
             join admin_accounts a on a.id = r.account_id
            where a.username = $1 and a.active = true
            order by r.role_key asc`, [normalizedActor])).map((r) => String(r.role_key));
			} catch {
				return [];
			}
			if (readLocalStore().adminPasswordHash && normalizedActor === "admin") return ["OWNER"];
			return [];
		},
		async listAdminUsersWithRoles() {
			const sql = await getReadySql();
			if (sql) try {
				const accounts = await sql.query(`select id, username, coalesce(label, '') as label, active, last_login_at
             from admin_accounts
            order by username asc`);
				if (accounts.length === 0) return [];
				let roleRows = [];
				try {
					roleRows = await sql.query("select account_id, role_key from admin_account_roles order by role_key asc");
				} catch {}
				const byId = /* @__PURE__ */ new Map();
				for (const row of roleRows) {
					const arr = byId.get(row.account_id) ?? [];
					arr.push(String(row.role_key));
					byId.set(row.account_id, arr);
				}
				return accounts.map((a) => ({
					username: String(a.username),
					label: String(a.label || ""),
					active: Boolean(a.active),
					roles: byId.get(a.id) ?? [],
					lastLoginAt: a.last_login_at ? String(a.last_login_at) : null
				}));
			} catch {}
			if (!readLocalStore().adminPasswordHash) return [];
			return [{
				username: "admin",
				label: "Admin Lokal",
				active: true,
				roles: ["OWNER"],
				lastLoginAt: null
			}];
		},
		async setAdminAccountRoles(username, roles) {
			const normalizedUsername = String(username || "").trim();
			const allowed = new Set(ROLE_KEYS);
			const nextRoles = Array.from(new Set((roles || []).map((r) => String(r).trim().toUpperCase()).filter((r) => allowed.has(r))));
			if (!normalizedUsername) return {
				ok: false,
				error: "Username wajib diisi."
			};
			if (nextRoles.length === 0) return {
				ok: false,
				error: "Minimal satu role harus dipilih."
			};
			const sql = await getReadySql();
			if (!sql) return {
				ok: false,
				error: "Pengaturan role akun hanya tersedia pada mode database."
			};
			try {
				const account = (await sql.query("select id, active from admin_accounts where username = $1 limit 1", [normalizedUsername]))[0];
				if (!account) return {
					ok: false,
					error: "Akun admin tidak ditemukan."
				};
				const ownerUsernames = (await sql.query(`select a.username
           from admin_account_roles r
           join admin_accounts a on a.id = r.account_id
          where r.role_key = 'OWNER' and a.active = true`)).map((o) => String(o.username));
				if (!nextRoles.includes("OWNER") && ownerUsernames.length === 1 && ownerUsernames[0] === normalizedUsername) return {
					ok: false,
					error: "Tidak bisa menghapus OWNER terakhir yang aktif."
				};
				await sql.query("delete from admin_account_roles where account_id = $1", [account.id]);
				for (const role of nextRoles) await sql.query("insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing", [account.id, role]);
				return { ok: true };
			} catch (err) {
				return {
					ok: false,
					error: err instanceof Error ? err.message : "Gagal menyimpan role akun."
				};
			}
		},
		async createAdminAccount(input) {
			const username = String(input?.username ?? "").trim();
			const password = String(input?.password ?? "");
			const label = String(input?.label ?? "").trim();
			const allowed = new Set(ROLE_KEYS);
			const nextRoles = Array.from(new Set((input?.roles && input.roles.length ? input.roles : ["ADMIN"]).map((r) => String(r).trim().toUpperCase()).filter((r) => allowed.has(r))));
			if (!username) return {
				ok: false,
				status: 400,
				error: "Username wajib diisi."
			};
			if (username.length > 60) return {
				ok: false,
				status: 400,
				error: "Username maksimal 60 karakter."
			};
			if (password.length < 8) return {
				ok: false,
				status: 400,
				error: "Password minimal 8 karakter."
			};
			if (password.length > 200) return {
				ok: false,
				status: 400,
				error: "Password maksimal 200 karakter."
			};
			if (nextRoles.length === 0) return {
				ok: false,
				status: 400,
				error: "Minimal satu role harus dipilih."
			};
			const sql = await getReadySql();
			if (!sql) return {
				ok: false,
				status: 409,
				error: "Pembuatan akun hanya tersedia pada mode database."
			};
			try {
				await sql.query(`create table if not exists admin_accounts (
        id serial primary key,
        username text unique not null,
        password_hash text not null,
        active boolean not null default true,
        label text not null default '',
        last_login_at timestamptz,
        created_at timestamptz not null default now()
      )`);
				await sql.query(`create table if not exists admin_account_roles (
        account_id int not null references admin_accounts(id) on delete cascade,
        role_key text not null,
        primary key (account_id, role_key)
      )`);
				if ((await sql.query("select id from admin_accounts where username = $1 limit 1", [username])).length > 0) return {
					ok: false,
					status: 409,
					error: "Username sudah dipakai."
				};
				const passwordHash = await hashScryptPassword(password);
				const accountId = (await sql.query(`insert into admin_accounts (username, password_hash, active, label)
         values ($1, $2, true, $3)
         returning id`, [
					username,
					passwordHash,
					label
				]))[0]?.id;
				if (!accountId) return {
					ok: false,
					status: 500,
					error: "Gagal membuat akun."
				};
				for (const role of nextRoles) await sql.query("insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing", [accountId, role]);
				return { ok: true };
			} catch (err) {
				return {
					ok: false,
					status: 500,
					error: err instanceof Error ? err.message : "Gagal membuat akun."
				};
			}
		},
		async getSettings() {
			const env = getEnv();
			const sql = await getReadySql();
			if (!sql) return readLocalStore().settings;
			try {
				const rows = await sql.query("select key, value from app_settings");
				const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
				return {
					enabled: map.payment_enabled !== "0",
					bankName: map.bank_name ?? INITIAL_PAYMENT_SETTINGS.bankName,
					bankAccount: map.bank_account ?? INITIAL_PAYMENT_SETTINGS.bankAccount,
					bankHolder: map.bank_holder ?? INITIAL_PAYMENT_SETTINGS.bankHolder,
					note: map.payment_note ?? INITIAL_PAYMENT_SETTINGS.note,
					waNumber: map.wa_number || env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber,
					waDisplay: map.wa_display || INITIAL_PAYMENT_SETTINGS.waDisplay,
					reminderEnabled: map.reminders_enabled === "1",
					digestEnabled: map.admin_digest_enabled !== "0",
					reorderEnabled: map.reorder_enabled !== "0"
				};
			} catch {
				return {
					...INITIAL_PAYMENT_SETTINGS,
					waNumber: env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber
				};
			}
		},
		/**
		* Ambil rahasia server; buat sekali lewat `factory` bila belum ada.
		*
		* Nilai yang dikembalikan selalu yang *tersimpan*, bukan yang baru dibuat.
		* Di Postgres dipakai `on conflict do nothing` lalu dibaca ulang supaya dua
		* instance serverless yang start bersamaan tetap sepakat pada satu nilai —
		* kalau tidak, kunci VAPID bisa berbeda antar instance dan langganan push
		* yang dibuat dengan kunci lama akan ditolak.
		*/
		async getOrCreateSecret(key, factory) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const existing = store.secrets?.[key];
				if (existing) return existing;
				const value = factory();
				store.secrets = {
					...store.secrets ?? {},
					[key]: value
				};
				writeLocalStore(store);
				return value;
			}
			const candidate = factory();
			await sql.query(`insert into app_settings (key, value, updated_at)
       values ($1, $2, now())
       on conflict (key) do nothing`, [key, candidate]);
			const rows = await sql.query("select value from app_settings where key = $1", [key]);
			return String(rows[0]?.value ?? candidate);
		},
		async updateSettings(patch) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.settings = {
					...store.settings,
					...patch
				};
				writeLocalStore(store);
				return store.settings;
			}
			const next = {
				...await this.getSettings(),
				...patch
			};
			const entries = [
				["payment_enabled", next.enabled ? "1" : "0"],
				["bank_name", next.bankName],
				["bank_account", next.bankAccount],
				["bank_holder", next.bankHolder],
				["payment_note", next.note],
				["wa_number", next.waNumber],
				["wa_display", next.waDisplay],
				["reminders_enabled", next.reminderEnabled ? "1" : "0"],
				["admin_digest_enabled", next.digestEnabled ? "1" : "0"],
				["reorder_enabled", next.reorderEnabled ? "1" : "0"]
			];
			for (const [key, value] of entries) await sql.query(`insert into app_settings (key, value, updated_at)
         values ($1, $2, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`, [key, value]);
			return next;
		},
		async getServices(includeInactive = false) {
			const sql = await getReadySql();
			if (!sql) {
				const list = readLocalStore().services;
				return (includeInactive ? list : list.filter((s) => s.active)).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
			}
			try {
				const rows = await sql.query(`select id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
                min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
                requires_file, price_note
         from services
         ${includeInactive ? "" : "where active = true"}
         order by sort asc, name asc`);
				if (!rows.length) return includeInactive ? INITIAL_SERVICES : INITIAL_SERVICES.filter((s) => s.active);
				const ids = rows.map((r) => String(r.id));
				const groups = await sql.query(`select id, service_id, code, label, help, select_type, required, sort, active
         from service_option_groups
         where ${includeInactive ? "true" : "active = true"} and service_id = any($1::text[])
         order by sort asc, id asc`, [ids]);
				const groupIds = groups.map((g) => Number(g.id));
				const options = groupIds.length ? await sql.query(`select id, group_id, code, label, description, price_delta, delta_basis, is_default, free_qty, sort, active
             from service_options
             where ${includeInactive ? "true" : "active = true"} and group_id = any($1::int[])
             order by sort asc, id asc`, [groupIds]) : [];
				const optByGroup = /* @__PURE__ */ new Map();
				for (const o of options) {
					const gid = Number(o.group_id);
					const list = optByGroup.get(gid) ?? [];
					list.push({
						code: String(o.code),
						label: String(o.label),
						description: o.description ? String(o.description) : void 0,
						price_delta: Number(o.price_delta ?? 0),
						delta_basis: o.delta_basis === "order" ? "order" : "unit",
						is_default: Boolean(o.is_default),
						free_qty: Number(o.free_qty ?? 0),
						active: o.active !== false
					});
					optByGroup.set(gid, list);
				}
				const grpByService = /* @__PURE__ */ new Map();
				for (const g of groups) {
					const sid = String(g.service_id);
					const list = grpByService.get(sid) ?? [];
					list.push({
						code: String(g.code),
						label: String(g.label),
						help: g.help ? String(g.help) : void 0,
						select_type: g.select_type === "multi" || g.select_type === "count" ? g.select_type : "single",
						required: Boolean(g.required),
						options: optByGroup.get(Number(g.id)) ?? []
					});
					grpByService.set(sid, list);
				}
				return rows.map((r) => {
					const id = String(r.id);
					const modelRaw = String(r.pricing_model || r.pricing_mode || "flat");
					const pricingModel = modelRaw === "area" || modelRaw === "per_unit" ? modelRaw : "flat";
					return {
						id,
						name: String(r.name),
						blurb: String(r.blurb ?? ""),
						category: r.category === "print" || r.category === "other" ? r.category : "design",
						pricing_model: pricingModel,
						unit_label: String(r.unit_label ?? ""),
						price_from: Number(r.price_from ?? 0),
						min_price: Number(r.min_price ?? 0),
						min_qty: Number(r.min_qty ?? 1),
						max_qty: Number(r.max_qty ?? 1e4),
						round_to: Number(r.round_to ?? 0),
						min_area_m2: Number(r.min_area_m2 ?? 1),
						requires_file: Boolean(r.requires_file),
						days: Number(r.days ?? 3),
						sort: Number(r.sort ?? 0),
						active: Boolean(r.active),
						price_note: String(r.price_note ?? ""),
						option_groups: grpByService.get(id) ?? []
					};
				});
			} catch {
				return INITIAL_SERVICES.filter((s) => includeInactive || s.active);
			}
		},
		async createService(service) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (store.services.some((s) => s.id === service.id)) throw new Error("Slug ID layanan sudah digunakan.");
				store.services.push(service);
				writeLocalStore(store);
				return service;
			}
			await sql.query(`insert into services (
         id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
         min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
         requires_file, price_note
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`, [
				service.id,
				service.name,
				service.blurb,
				service.price_from,
				service.days,
				service.sort,
				service.active,
				service.pricing_model === "area" ? "per_unit" : service.pricing_model,
				service.unit_label,
				service.min_qty,
				service.max_qty,
				service.category,
				service.pricing_model,
				service.min_price,
				service.round_to,
				service.min_area_m2,
				service.requires_file,
				service.price_note
			]);
			return service;
		},
		async updateService(id, patch) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const svc = store.services.find((s) => s.id === id);
				if (!svc) return null;
				Object.assign(svc, patch);
				writeLocalStore(store);
				return svc;
			}
			const existing = (await this.getServices(true)).find((s) => s.id === id);
			if (!existing) return null;
			const next = {
				...existing,
				...patch
			};
			await sql.query(`update services set
         name = $2, blurb = $3, price_from = $4, min_price = $5, days = $6,
         active = $7, price_note = $8, category = $9, pricing_model = $10, unit_label = $11
       where id = $1`, [
				id,
				next.name,
				next.blurb,
				next.price_from,
				next.min_price,
				next.days,
				next.active,
				next.price_note,
				next.category,
				next.pricing_model,
				next.unit_label
			]);
			return next;
		},
		async deleteService(id) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.services = store.services.filter((s) => s.id !== id);
				writeLocalStore(store);
				return;
			}
			await sql.query("update services set active = false where id = $1", [id]);
		},
		async getPromos(onlyActive = false) {
			const sql = await getReadySql();
			if (!sql) {
				const promos = readLocalStore().promos;
				return onlyActive ? promos.filter((p) => p.active) : promos;
			}
			try {
				return (await sql.query(`select id, code, type, value, min_order, max_discount, active, used_count
         from promo_codes
         ${onlyActive ? "where active = true" : ""}
         order by id desc`)).map((r) => ({
					id: String(r.id),
					code: String(r.code),
					description: `Diskon kode ${String(r.code)}`,
					type: r.type === "fixed" ? "fixed" : "percent",
					value: Number(r.value ?? 0),
					min_order: Number(r.min_order ?? 0),
					max_discount: r.max_discount != null ? Number(r.max_discount) : null,
					active: Boolean(r.active),
					used_count: Number(r.used_count ?? 0)
				}));
			} catch {
				return INITIAL_PROMOS;
			}
		},
		async findPromoByCode(code) {
			const clean = code.trim().toUpperCase();
			return (await this.getPromos(false)).find((p) => p.code.toUpperCase() === clean);
		},
		async createPromo(promo) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (store.promos.some((p) => p.code === promo.code)) throw new Error("Kode promo sudah ada.");
				const created = {
					...promo,
					id: `promo-${Date.now()}`
				};
				store.promos.unshift(created);
				writeLocalStore(store);
				return created;
			}
			const rows = await sql.query(`insert into promo_codes (code, type, value, min_order, max_discount, active, used_count)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`, [
				promo.code,
				promo.type,
				promo.value,
				promo.min_order,
				promo.max_discount,
				promo.active,
				0
			]);
			return {
				...promo,
				id: String(rows[0]?.id ?? Date.now())
			};
		},
		async updatePromoActive(id, active) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const found = store.promos.find((p) => p.id === id);
				if (!found) return null;
				found.active = active;
				writeLocalStore(store);
				return found;
			}
			await sql.query("update promo_codes set active = $2 where id = $1", [Number(id), active]);
			return (await this.getPromos(false)).find((p) => p.id === id) ?? null;
		},
		async deletePromo(id) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.promos = store.promos.filter((p) => p.id !== id);
				writeLocalStore(store);
				return;
			}
			await sql.query("delete from promo_codes where id = $1", [Number(id)]);
		},
		async getOrders(limit = 250) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().orders.map(normalizeLocalOrder);
			return (await sql.query(`select o.*, s.category, s.unit_label,
              p.reference as payment_proof_note, p.created_at as payment_proof_at
       from orders o
       left join services s on s.id = o.service_id
       left join lateral (
         select reference, created_at from payments
         where order_id = o.id and provider = 'manual'
         order by created_at desc limit 1
       ) p on true
       order by o.created_at desc
       limit $1`, [Math.max(1, Math.min(2e3, Math.floor(limit)))])).map((r) => mapPgOrder(r));
		},
		async getOrderByCode(rawCode) {
			const code = normalizeCode(rawCode);
			const sql = await getReadySql();
			if (!sql) {
				const found = readLocalStore().orders.find((o) => o.code === code);
				return found ? normalizeLocalOrder(found) : null;
			}
			const rows = await sql.query(`select o.*, s.category, s.unit_label,
              p.reference as payment_proof_note, p.created_at as payment_proof_at
       from orders o
       left join services s on s.id = o.service_id
       left join lateral (
         select reference, created_at from payments
         where order_id = o.id and provider = 'manual'
         order by created_at desc limit 1
       ) p on true
       where o.code = $1
       limit 1`, [code]);
			return rows[0] ? mapPgOrder(rows[0]) : null;
		},
		/** Ambil token tracking acak untuk satu pesanan (hanya dipanggil server untuk pemilik/admin). */
		async getOrderAccessToken(rawCode) {
			const code = normalizeCode(rawCode);
			if (!code) return null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const existing = store.orderAccessTokens?.[code];
				if (existing) return existing;
				if (!store.orders.find((o) => o.code === code)) return null;
				const generated = crypto.randomBytes(16).toString("hex");
				if (!store.orderAccessTokens) store.orderAccessTokens = {};
				store.orderAccessTokens[code] = generated;
				writeLocalStore(store);
				return generated;
			}
			const rows = await sql.query("select access_token from orders where code = $1 limit 1", [code]);
			return (rows[0]?.access_token ? String(rows[0].access_token).trim() : "") || null;
		},
		/** Cari pesanan lewat token acak non-urut untuk rute publik /track/:token. */
		async getOrderByAccessToken(rawToken) {
			const token = String(rawToken ?? "").trim().toLowerCase();
			if (!/^[0-9a-f]{24,64}$/.test(token)) return null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const tokens = store.orderAccessTokens ?? {};
				const tokenBuf = Buffer.from(token);
				let matchedCode = null;
				for (const [orderCode, stored] of Object.entries(tokens)) {
					const storedBuf = Buffer.from(String(stored).toLowerCase());
					if (storedBuf.length === tokenBuf.length && crypto.timingSafeEqual(storedBuf, tokenBuf)) {
						matchedCode = orderCode;
						break;
					}
				}
				if (!matchedCode) return null;
				const found = store.orders.find((o) => o.code === matchedCode);
				return found ? normalizeLocalOrder(found) : null;
			}
			const rows = await sql.query(`select o.*, s.category, s.unit_label
       from orders o
       left join services s on s.id = o.service_id
       where o.access_token = $1
       limit 1`, [token]);
			return rows[0] ? mapPgOrder(rows[0]) : null;
		},
		async getOrdersByWa(wa) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().orders.filter((o) => o.wa === wa).map(normalizeLocalOrder);
			const legacy = wa.startsWith("62") ? `0${wa.slice(2)}` : wa;
			return (await sql.query(`select o.*, s.category, s.unit_label
       from orders o
       left join services s on s.id = o.service_id
       where o.wa = $1 or o.wa = $2
       order by o.created_at desc
       limit 100`, [wa, legacy])).map((r) => mapPgOrder(r));
		},
		async getCustomerProfile(rawWa) {
			const wa = normalizeWA(rawWa) || String(rawWa ?? "").trim();
			if (!wa) return null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const registered = store.customers.find((c) => c.wa === wa);
				const orders = store.orders.filter((o) => o.wa === wa || normalizeWA(o.wa) === wa);
				if (!registered && !orders.length) return null;
				return summarizeCustomerProfile(wa, registered?.name, orders, registered?.first_at);
			}
			try {
				const rows = await sql.query("select wa, name, first_seen_at from customers where wa = $1 limit 1", [wa]);
				const orders = await this.getOrdersByWa(wa);
				if (!rows[0] && !orders.length) return null;
				return summarizeCustomerProfile(wa, rows[0]?.name, orders, rows[0]?.first_seen_at);
			} catch {
				return null;
			}
		},
		async upsertCustomer(input) {
			const wa = normalizeWA(String(input?.wa ?? ""));
			if (!wa) return null;
			const name = String(input?.name ?? "").trim().slice(0, 80);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (!Array.isArray(store.customers)) store.customers = [];
				const existing = store.customers.find((c) => c.wa === wa);
				if (!existing) store.customers.push({
					wa,
					name: name || "Pelanggan in.torma",
					orders: 0,
					first_at: (/* @__PURE__ */ new Date()).toISOString(),
					last_at: (/* @__PURE__ */ new Date()).toISOString()
				});
				else if (name) existing.name = name;
				writeLocalStore(store);
				return this.getCustomerProfile(wa);
			}
			try {
				await sql.query(`insert into customers (wa, name, first_seen_at, last_seen_at)
 values ($1, $2, now(), now())
 on conflict (wa) do update set
 name = case when excluded.name <> '' then excluded.name else customers.name end,
 last_seen_at = now(),
 updated_at = now()`, [wa, name]);
			} catch {
				return null;
			}
			return this.getCustomerProfile(wa);
		},
		async getCustomerFollowUps(options = {}) {
			const rawWa = String(options.customerWa ?? "").trim();
			const wa = rawWa ? normalizeWA(rawWa) : "";
			if (rawWa && !wa) return [];
			const max = Math.max(1, Math.min(1e3, Math.floor(Number(options.limit) || 500)));
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().customerFollowUps ?? []).filter((row) => {
				if (!wa) return true;
				return (normalizeWA(row.customer_wa) || String(row.customer_wa ?? "").trim()) === wa;
			}).slice().sort((a, b) => {
				const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
				return Number.isFinite(diff) && diff !== 0 ? diff : String(b.id).localeCompare(String(a.id));
			}).slice(0, max);
			try {
				return (await sql.query(`select id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at
 from customer_follow_ups
 where ($1::text is null or customer_wa = $1)
 order by created_at desc, id desc
 limit $2`, [wa || null, max])).map(mapPgCustomerFollowUp);
			} catch {
				return [];
			}
		},
		async createCustomerFollowUp(input) {
			const wa = normalizeWA(String(input?.customerWa ?? ""));
			if (!wa) throw new Error("Nomor WhatsApp pelanggan tidak valid.");
			if (!isCustomerFollowUpOutcome(input?.outcome)) throw new Error("Hasil follow-up pelanggan tidak valid.");
			const note = String(input?.note ?? "").trim().slice(0, 280);
			const nextDate = input?.nextFollowUpAt ? new Date(String(input.nextFollowUpAt)) : null;
			const nextFollowUpAt = nextDate && !Number.isNaN(nextDate.getTime()) ? nextDate.toISOString() : null;
			const createdBy = String(input?.createdBy ?? "").trim().slice(0, 80) || "admin";
			const createdAt = (/* @__PURE__ */ new Date()).toISOString();
			const record = {
				id: `cfu-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
				customer_wa: wa,
				outcome: input.outcome,
				note,
				next_follow_up_at: nextFollowUpAt,
				created_by: createdBy,
				created_at: createdAt
			};
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.customerFollowUps = [record, ...store.customerFollowUps ?? []].slice(0, 1e4);
				writeLocalStore(store);
				return record;
			}
			return mapPgCustomerFollowUp((await sql.query(`insert into customer_follow_ups
   (id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at)
 values ($1, $2, $3, $4, $5, $6, $7)
 returning id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at`, [
				record.id,
				record.customer_wa,
				record.outcome,
				record.note,
				record.next_follow_up_at,
				record.created_by,
				record.created_at
			]))[0] ?? {});
		},
		async createOrder(input) {
			const sql = await getReadySql();
			const orderType = normalizeOrderType(input.orderType);
			const fileStatus = normalizeOrderFileStatus(input.fileStatus, input.fileLink);
			const specSummary = normalizeSpecSummary(input.specSummary);
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				const code = makeLocalOrderCode(store);
				if (input.promoCode) {
					const promo = store.promos.find((p) => p.code === input.promoCode);
					if (promo) promo.used_count += 1;
				}
				const order = {
					id: store.nextOrderId++,
					code,
					order_type: normalizeOrderType(input.orderType),
					service_id: input.service.id,
					service_label: input.service.name,
					category: input.service.category,
					name: input.name,
					wa: input.wa,
					brief: input.brief,
					file_link: input.fileLink,
					file_name: input.fileName || void 0,
					file_status: normalizeOrderFileStatus(input.fileStatus, input.fileLink),
					spec_summary: normalizeSpecSummary(input.specSummary),
					qty: input.qty,
					width_cm: input.widthCm,
					height_cm: input.heightCm,
					unit_label: input.service.unit_label || (input.service.pricing_model === "area" ? "m²" : "paket"),
					unit_rate: input.unitRate,
					subtotal: input.subtotal,
					discount_amount: input.discountAmount,
					promo_code: input.promoCode,
					price: input.total,
					paid: false,
					payment_status: "none",
					status: "menunggu",
					deadline_at: input.deadlineAt,
					production_tasks: defaultProductionTasks(input.service.id, input.service.category),
					qc: emptyQcRecord("belum"),
					workflow: emptyWorkflow(code),
					admin_note: "",
					cancel_requested_at: null,
					cancel_reason: "",
					snapshot: input.snapshot,
					created_at: now,
					updated_at: now
				};
				store.orders.unshift(order);
				if (!store.orderAccessTokens) store.orderAccessTokens = {};
				store.orderAccessTokens[code] = crypto.randomBytes(16).toString("hex");
				writeLocalStore(store);
				return order;
			}
			const parts = new Intl.DateTimeFormat("en-GB", {
				timeZone: "Asia/Jakarta",
				day: "2-digit",
				month: "2-digit",
				year: "2-digit"
			}).formatToParts(/* @__PURE__ */ new Date());
			const p = (t) => parts.find((x) => x.type === t)?.value ?? "00";
			const dayKey = `${p("day")}${p("month")}${p("year")}`;
			const counterRows = await sql.query(`insert into order_code_counters (day, last_seq) values ($1, 1)
       on conflict (day) do update set last_seq = order_code_counters.last_seq + 1
       returning last_seq`, [dayKey]);
			const seq = Number(counterRows[0]?.last_seq ?? 1);
			const code = `INT-${dayKey}${String(seq).padStart(3, "0")}`;
			const accessToken = crypto.randomBytes(16).toString("hex");
			if (input.promoCode) await sql.query("update promo_codes set used_count = used_count + 1 where upper(code) = $1", [input.promoCode.toUpperCase()]);
			let rows;
			try {
				rows = await sql.query(`insert into orders (
           code, name, wa, service_id, service_label, brief, ref_link, file_url,
           deadline, deadline_at, status, price, subtotal, discount_amount, promo_code,
           qty, width_cm, height_cm, unit_rate, options, paid, payment_status, access_token,
           production_tasks, qc, workflow, order_type, file_status, spec_summary
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$7,
           $8,$9,'menunggu',$10,$11,$12,$13,
           $14,$15,$16,$17,$18,false,'unpaid',$19,$20,$21,$22,$23,$24,$25
         ) returning *`, [
					code,
					input.name,
					input.wa,
					input.service.id,
					input.service.name,
					input.brief,
					input.fileLink || null,
					input.deadlineAt ? input.deadlineAt.slice(0, 10) : null,
					input.deadlineAt,
					input.total,
					input.subtotal,
					input.discountAmount,
					input.promoCode || null,
					input.qty,
					input.widthCm,
					input.heightCm,
					input.unitRate,
					input.snapshot ? JSON.stringify(input.snapshot) : null,
					accessToken,
					JSON.stringify(defaultProductionTasks(input.service.id, input.service.category)),
					JSON.stringify(emptyQcRecord("belum")),
					JSON.stringify(emptyWorkflow(code)),
					orderType,
					fileStatus,
					specSummary
				]);
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				if (!(/(order_type|file_status|spec_summary|customer_notified)/i.test(msg) && /(column|does not exist|undefined)/i.test(msg))) throw err;
				rows = await sql.query(`insert into orders (
           code, name, wa, service_id, service_label, brief, ref_link, file_url,
           deadline, deadline_at, status, price, subtotal, discount_amount, promo_code,
           qty, width_cm, height_cm, unit_rate, options, paid, payment_status, access_token,
           production_tasks, qc, workflow
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$7,
           $8,$9,'menunggu',$10,$11,$12,$13,
           $14,$15,$16,$17,$18,false,'unpaid',$19,$20,$21,$22
         ) returning *`, [
					code,
					input.name,
					input.wa,
					input.service.id,
					input.service.name,
					input.brief,
					input.fileLink || null,
					input.deadlineAt ? input.deadlineAt.slice(0, 10) : null,
					input.deadlineAt,
					input.total,
					input.subtotal,
					input.discountAmount,
					input.promoCode || null,
					input.qty,
					input.widthCm,
					input.heightCm,
					input.unitRate,
					input.snapshot ? JSON.stringify(input.snapshot) : null,
					accessToken,
					JSON.stringify(defaultProductionTasks(input.service.id, input.service.category)),
					JSON.stringify(emptyQcRecord("belum")),
					JSON.stringify(emptyWorkflow(code))
				]);
			}
			return mapPgOrder(rows[0], input.service.unit_label);
		},
		async saveManualPaymentProof(code, note) {
			const clean = normalizeCode(code);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.orders.find((o) => o.code === clean);
				if (!order) return null;
				order.payment_status = "pending_review";
				order.payment_proof_note = note;
				order.payment_proof_at = (/* @__PURE__ */ new Date()).toISOString();
				order.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return order;
			}
			const existing = await this.getOrderByCode(clean);
			if (!existing) return null;
			await sql.query(`insert into payments (order_id, provider, method, amount, status, reference)
       values ($1, 'manual', 'transfer', $2, 'pending', $3)`, [
				existing.id,
				existing.price ?? 0,
				note
			]);
			await sql.query(`update orders set payment_status = 'pending_review', updated_at = now() where id = $1`, [existing.id]);
			return this.getOrderByCode(clean);
		},
		async saveCancelRequest(code, reason) {
			const clean = normalizeCode(code);
			const cleanReason = reason.trim().slice(0, 500);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.orders.find((o) => o.code === clean);
				if (!order) return null;
				order.cancel_requested_at = (/* @__PURE__ */ new Date()).toISOString();
				order.cancel_reason = cleanReason;
				order.updated_at = order.cancel_requested_at;
				writeLocalStore(store);
				return order;
			}
			await sql.query(`update orders set cancel_requested_at = now(), cancel_reason = $2, updated_at = now()
       where code = $1`, [clean, cleanReason]);
			return this.getOrderByCode(clean);
		},
		async resolveCancelRequest(code, action) {
			const clean = normalizeCode(code);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.orders.find((o) => o.code === clean);
				if (!order) return null;
				if (action === "approve") order.status = "batal";
				order.cancel_requested_at = null;
				order.cancel_reason = "";
				order.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return order;
			}
			await sql.query(`update orders set
         status = case when $2 = 'approve' then 'batal' else status end,
         cancel_requested_at = null,
         cancel_reason = '',
         updated_at = now()
       where code = $1`, [clean, action]);
			return this.getOrderByCode(clean);
		},
		async updateOrder(code, patch) {
			const clean = normalizeCode(code);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.orders.find((o) => o.code === clean);
				if (!order) return null;
				if (patch.status !== void 0) order.status = patch.status;
				if (typeof patch.paid === "boolean") {
					order.paid = patch.paid;
					order.payment_status = patch.paid ? "approved" : order.payment_status === "approved" ? "none" : order.payment_status;
				}
				if (patch.payment_status !== void 0) {
					order.payment_status = patch.payment_status;
					if (patch.payment_status === "approved") order.paid = true;
					if (patch.payment_status === "rejected") order.paid = false;
				}
				if (patch.price !== void 0) order.price = patch.price;
				if (patch.admin_note !== void 0) order.admin_note = patch.admin_note;
				if (patch.deadline_at !== void 0) order.deadline_at = patch.deadline_at;
				if (patch.production_tasks !== void 0) order.production_tasks = patch.production_tasks;
				if (patch.qc !== void 0) order.qc = patch.qc;
				if (patch.workflow !== void 0) order.workflow = patch.workflow;
				if (patch.order_type !== void 0) order.order_type = normalizeOrderType(patch.order_type);
				if (patch.file_status !== void 0) order.file_status = normalizeOrderFileStatus(patch.file_status, order.file_link || "");
				if (patch.spec_summary !== void 0) order.spec_summary = normalizeSpecSummary(patch.spec_summary);
				if (patch.priority !== void 0) order.priority = normalizePriority(patch.priority);
				if (patch.customer_notified_at !== void 0) order.customer_notified_at = patch.customer_notified_at;
				if (patch.customer_notified_by !== void 0) order.customer_notified_by = patch.customer_notified_by;
				if (patch.pickup !== void 0) order.pickup = normalizePickup(patch.pickup);
				order.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return order;
			}
			const order = await this.getOrderByCode(clean);
			if (!order) return null;
			const nextStatus = patch.status ?? order.status;
			let nextPaid = typeof patch.paid === "boolean" ? patch.paid : order.paid;
			let nextPayStatus = patch.payment_status ?? order.payment_status;
			if (nextPayStatus === "approved") nextPaid = true;
			if (nextPayStatus === "rejected") nextPaid = false;
			const nextPrice = patch.price !== void 0 ? patch.price : order.price;
			const nextNote = patch.admin_note !== void 0 ? patch.admin_note : order.admin_note;
			const nextDeadline = patch.deadline_at !== void 0 ? patch.deadline_at : order.deadline_at;
			const nextTasks = patch.production_tasks !== void 0 ? patch.production_tasks : order.production_tasks ?? [];
			const nextQc = patch.qc !== void 0 ? patch.qc : order.qc ?? normalizeQcRecord(null);
			const nextWorkflow = patch.workflow !== void 0 ? patch.workflow : order.workflow;
			const nextOrderType = patch.order_type !== void 0 ? normalizeOrderType(patch.order_type) : normalizeOrderType(order.order_type);
			const nextFileStatus = patch.file_status !== void 0 ? normalizeOrderFileStatus(patch.file_status, order.file_link || "") : normalizeOrderFileStatus(order.file_status, order.file_link || "");
			const nextSpecSummary = patch.spec_summary !== void 0 ? normalizeSpecSummary(patch.spec_summary) : normalizeSpecSummary(order.spec_summary);
			const nextPriority = patch.priority !== void 0 ? normalizePriority(patch.priority) : normalizePriority(order.priority);
			const nextPickup = patch.pickup !== void 0 ? normalizePickup(patch.pickup) : normalizePickup(order.pickup);
			try {
				await sql.query(`update orders set
           status = $2,
           paid = $3,
           paid_at = case when $3 and paid_at is null then now() else paid_at end,
           payment_status = $4,
           price = $5,
           note = $6,
           deadline_at = $7,
           deadline = $8,
           production_tasks = $9,
           qc = $10,
           workflow = $11,
           order_type = $12,
           file_status = $13,
           spec_summary = $14,
           customer_notified_at = $15,
           customer_notified_by = $16,
           priority = $17,
           pickup = $18,
           updated_at = now()
         where id = $1`, [
					order.id,
					nextStatus,
					nextPaid,
					nextPaid ? "paid" : nextPayStatus,
					nextPrice,
					nextNote,
					nextDeadline,
					nextDeadline ? nextDeadline.slice(0, 10) : null,
					JSON.stringify(nextTasks),
					JSON.stringify(nextQc),
					JSON.stringify(nextWorkflow),
					nextOrderType,
					nextFileStatus,
					nextSpecSummary,
					patch.customer_notified_at !== void 0 ? patch.customer_notified_at : order.customer_notified_at,
					patch.customer_notified_by !== void 0 ? patch.customer_notified_by : order.customer_notified_by,
					nextPriority,
					JSON.stringify(nextPickup)
				]);
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				if (!(/(order_type|file_status|spec_summary)/i.test(msg) && /(column|does not exist|undefined)/i.test(msg))) throw err;
				await sql.query(`update orders set
           status = $2,
           paid = $3,
           paid_at = case when $3 and paid_at is null then now() else paid_at end,
           payment_status = $4,
           price = $5,
           note = $6,
           deadline_at = $7,
           deadline = $8,
           production_tasks = $9,
           qc = $10,
           workflow = $11,
           updated_at = now()
         where id = $1`, [
					order.id,
					nextStatus,
					nextPaid,
					nextPaid ? "paid" : nextPayStatus,
					nextPrice,
					nextNote,
					nextDeadline,
					nextDeadline ? nextDeadline.slice(0, 10) : null,
					JSON.stringify(nextTasks),
					JSON.stringify(nextQc),
					JSON.stringify(nextWorkflow)
				]);
			}
			return this.getOrderByCode(clean);
		},
		async bulkUpdateOrders(codes, payload) {
			let count = 0;
			for (const raw of codes) if (await this.updateOrder(raw, {
				status: payload.status,
				paid: payload.paid,
				payment_status: payload.paid ? "approved" : void 0
			})) count += 1;
			return count;
		},
		async deleteOrder(code) {
			const clean = normalizeCode(code);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = store.orders.length;
				store.orders = store.orders.filter((o) => o.code !== clean);
				writeLocalStore(store);
				return store.orders.length < before;
			}
			return (await sql.query("delete from orders where code = $1 returning id", [clean])).length > 0;
		},
		async getReviews(onlyApproved = false) {
			const sql = await getReadySql();
			if (!sql) {
				const reviews = readLocalStore().reviews.map((review) => ({
					...review,
					reply: review.reply ?? "",
					replied_at: review.replied_at ?? null
				}));
				return onlyApproved ? reviews.filter((r) => r.approved) : reviews;
			}
			try {
				return (await sql.query(`select r.*, o.code as order_code
         from reviews r
         left join orders o on o.id = r.order_id
         ${onlyApproved ? "where r.approved = true" : ""}
         order by r.created_at desc
         limit 100`)).map((r) => ({
					id: String(r.id),
					order_code: r.order_code ? String(r.order_code) : void 0,
					name: String(r.name),
					role: "Pelanggan in.torma",
					rating: Number(r.rating ?? 5),
					comment: String(r.comment ?? ""),
					approved: Boolean(r.approved),
					reply: String(r.reply ?? ""),
					replied_at: r.replied_at ? new Date(String(r.replied_at)).toISOString() : null,
					created_at: new Date(String(r.created_at ?? Date.now())).toISOString()
				}));
			} catch {
				return INITIAL_REVIEWS;
			}
		},
		async createReview(input) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const review = {
					id: `rev-${Date.now()}`,
					order_code: input.orderCode,
					name: input.name,
					role: input.role,
					rating: input.rating,
					comment: input.comment,
					approved: input.orderCode ? false : true,
					reply: "",
					replied_at: null,
					created_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				store.reviews.unshift(review);
				writeLocalStore(store);
				return review;
			}
			let orderId = null;
			if (input.orderCode) orderId = (await this.getOrderByCode(input.orderCode))?.id ?? null;
			const rows = await sql.query(`insert into reviews (order_id, name, rating, comment, approved)
       values ($1, $2, $3, $4, $5) returning id, created_at`, [
				orderId,
				input.name,
				input.rating,
				input.comment,
				!input.orderCode
			]);
			return {
				id: String(rows[0]?.id ?? Date.now()),
				order_code: input.orderCode,
				name: input.name,
				role: input.role,
				rating: input.rating,
				comment: input.comment,
				approved: !input.orderCode,
				reply: "",
				replied_at: null,
				created_at: new Date(rows[0]?.created_at ?? Date.now()).toISOString()
			};
		},
		async moderateReview(id, approved) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const found = store.reviews.find((r) => r.id === id);
				if (!found) return null;
				found.approved = approved;
				writeLocalStore(store);
				return found;
			}
			await sql.query("update reviews set approved = $2 where id = $1", [Number(id), approved]);
			return (await this.getReviews(false)).find((r) => r.id === id) ?? null;
		},
		async replyToReview(id, reply) {
			const clean = reply.trim().slice(0, 1e3);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const found = store.reviews.find((review) => review.id === id);
				if (!found) return null;
				found.reply = clean;
				found.replied_at = clean ? (/* @__PURE__ */ new Date()).toISOString() : null;
				writeLocalStore(store);
				return {
					...found,
					reply: clean,
					replied_at: found.replied_at
				};
			}
			const numericId = Number(id);
			if (!Number.isInteger(numericId)) return null;
			if ((await sql.query(`update reviews set reply = $2,
         replied_at = case when $2 = '' then null else now() end
       where id = $1 returning id`, [numericId, clean])).length === 0) return null;
			return (await this.getReviews(false)).find((review) => review.id === id) ?? null;
		},
		/**
		* Kotak masuk gabungan: satu baris per pesanan yang punya pesan, urut aktivitas
		* terbaru. `studio` melihat semua pesanan; `customer` hanya pesanan miliknya.
		* Keanggotaan ditegakkan di dalam query, bukan di pemanggil.
		*/
		async listInboxThreads(viewer, options = {}) {
			const max = Math.max(1, Math.min(200, Math.floor(options.limit ?? 60)));
			const wa = viewer === "customer" ? normalizeWA(String(options.wa ?? "")) : "";
			if (viewer === "customer" && !wa) return [];
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const byCode = /* @__PURE__ */ new Map();
				for (const message of store.orderMessages ?? []) {
					const order = (store.orders ?? []).find((o) => o.code === message.order_code);
					if (!order) continue;
					if (viewer === "customer" && normalizeWA(order.wa) !== wa) continue;
					const unread = viewer === "studio" ? message.sender === "customer" && !message.read_by_studio_at : message.sender === "studio" && !message.read_by_customer_at;
					const prev = byCode.get(message.order_code);
					const at = new Date(message.created_at).getTime();
					if (!prev || at >= new Date(prev.last_at).getTime()) byCode.set(message.order_code, {
						order_code: message.order_code,
						customer_name: order.name,
						service_label: order.service_label || order.service_id || "",
						status: order.status,
						last_body: message.body,
						last_sender: message.sender,
						last_at: message.created_at,
						unread: (prev && at === new Date(prev.last_at).getTime() ? prev.unread : 0) + (unread ? 1 : 0)
					});
					else if (unread && prev) byCode.set(message.order_code, {
						...prev,
						unread: prev.unread + 1
					});
				}
				return [...byCode.values()].sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime()).slice(0, max);
			}
			return (await sql.query(`with last as (
         select distinct on (order_code) order_code, sender, body, created_at
         from order_messages
         order by order_code, created_at desc
       ), agg as (
         select order_code,
                count(*) filter (where sender = 'customer' and read_by_studio_at is null)::int as studio_unread,
                count(*) filter (where sender = 'studio' and read_by_customer_at is null)::int as customer_unread
         from order_messages group by order_code
       )
       select o.code as order_code, o.name as customer_name,
              coalesce(o.service_label, o.service_id, '') as service_label, o.status,
              l.sender as last_sender, l.body as last_body, l.created_at as last_at,
              case when $1 = 'studio' then a.studio_unread else a.customer_unread end as unread
       from last l
       join agg a on a.order_code = l.order_code
       join orders o on o.code = l.order_code
       where ($1 = 'studio' or o.wa = $2)
       order by l.created_at desc
       limit $3`, [
				viewer,
				wa,
				max
			])).map((row) => ({
				order_code: String(row.order_code),
				customer_name: String(row.customer_name ?? ""),
				service_label: String(row.service_label ?? ""),
				status: String(row.status ?? ""),
				last_body: String(row.last_body ?? ""),
				last_sender: row.last_sender === "studio" ? "studio" : "customer",
				last_at: new Date(String(row.last_at)).toISOString(),
				unread: Number(row.unread ?? 0)
			}));
		},
		/**
		* Satu-satunya sumber kebenaran "ada berapa pesan yang belum saya baca".
		*
		* Sebelumnya dua endpoint menghitung hal berbeda: `/api/inbox` menghitung
		* pesan pesanan (`order_messages`), sedangkan `/api/chat/unread` menghitung
		* pesan chat (`chat_messages`). Akibatnya pelanggan yang jelas punya pesan
		* belum dibaca melihat badge lonceng 0 di header.
		*
		* Keduanya kini memakai fungsi ini. Hasilnya = pesan chat belum dibaca +
		* pesan pesanan belum dibaca; keduanya memang muncul di kotak masuk, jadi
		* menjumlahkan bukan menghitung ganda.
		*/
		async getUnreadTotals(role, ref) {
			const normalizedWa = role === "customer" ? normalizeWA(ref) : "";
			const viewer = role === "admin" ? "studio" : "customer";
			const [conversations, threads] = await Promise.all([role === "customer" && !normalizedWa ? Promise.resolve([]) : this.listChatConversations({
				role,
				ref: role === "admin" ? "studio" : normalizedWa
			}).catch(() => []), (role === "admin" || normalizedWa ? this.listInboxThreads(viewer, {
				wa: normalizedWa,
				limit: 200
			}) : Promise.resolve([])).catch(() => [])]);
			const chat = conversations.reduce((sum, c) => sum + c.unread_count, 0);
			const order = threads.reduce((sum, t) => sum + t.unread, 0);
			return {
				chat,
				order,
				total: chat + order
			};
		},
		async getOrderMessages(rawCode, limit = 200) {
			const code = normalizeCode(rawCode);
			const max = Math.max(1, Math.min(500, Math.floor(limit)));
			const sql = await getReadySql();
			if (!sql) {
				const messages = (readLocalStore().orderMessages ?? []).filter((m) => m.order_code === code);
				messages.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
				return messages.slice(-max).map((m) => ({
					...m,
					attachment: m.attachment ?? null
				}));
			}
			return (await sql.query(`select * from (
         select * from order_messages
         where order_code = $1
         order by created_at desc
         limit $2
       ) recent order by created_at asc`, [code, max])).map((row) => mapPgOrderMessage(row));
		},
		async getOrderMessageUnread(rawCode) {
			const code = normalizeCode(rawCode);
			const sql = await getReadySql();
			if (!sql) {
				const messages = (readLocalStore().orderMessages ?? []).filter((m) => m.order_code === code);
				return {
					customer: messages.filter((m) => m.sender === "studio" && !m.read_by_customer_at).length,
					studio: messages.filter((m) => m.sender === "customer" && !m.read_by_studio_at).length
				};
			}
			const rows = await sql.query(`select
         count(*) filter (where sender = 'studio' and read_by_customer_at is null)::int as customer_unread,
         count(*) filter (where sender = 'customer' and read_by_studio_at is null)::int as studio_unread
       from order_messages where order_code = $1`, [code]);
			return {
				customer: Number(rows[0]?.customer_unread ?? 0),
				studio: Number(rows[0]?.studio_unread ?? 0)
			};
		},
		async getStudioUnreadMessageCounts() {
			const sql = await getReadySql();
			if (!sql) {
				const counts = {};
				for (const message of readLocalStore().orderMessages ?? []) if (message.sender === "customer" && !message.read_by_studio_at) counts[message.order_code] = (counts[message.order_code] ?? 0) + 1;
				return counts;
			}
			try {
				const rows = await sql.query(`select order_code, count(*)::int as total from order_messages
         where sender = 'customer' and read_by_studio_at is null
         group by order_code`);
				const counts = {};
				for (const row of rows) counts[String(row.order_code)] = Number(row.total ?? 0);
				return counts;
			} catch {
				return {};
			}
		},
		async createOrderMessage(input) {
			const code = normalizeCode(input.orderCode);
			const body = normalizeMessageBody(input.body).slice(0, MESSAGE_BODY_MAX);
			const attachment = input.attachment && input.attachment.code ? {
				code: String(input.attachment.code).slice(0, 64),
				name: String(input.attachment.name ?? "lampiran").slice(0, 160),
				mime: String(input.attachment.mime ?? "application/octet-stream").slice(0, 120),
				size: Math.max(0, Math.floor(Number(input.attachment.size ?? 0) || 0))
			} : null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				const message = {
					id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
					order_code: code,
					sender: input.sender,
					body,
					read_by_customer_at: input.sender === "customer" ? now : null,
					read_by_studio_at: input.sender === "studio" ? now : null,
					created_at: now,
					attachment
				};
				store.orderMessages = [...store.orderMessages ?? [], message].slice(-5e3);
				writeLocalStore(store);
				return message;
			}
			return mapPgOrderMessage((await sql.query(`insert into order_messages
         (order_code, sender, body, read_by_customer_at, read_by_studio_at,
          attachment_code, attachment_name, attachment_mime, attachment_size)
       values ($1, $2, $3,
         case when $2 = 'customer' then now() else null end,
         case when $2 = 'studio' then now() else null end,
         $4, $5, $6, $7)
       returning *`, [
				code,
				input.sender,
				body,
				attachment?.code ?? null,
				attachment?.name ?? null,
				attachment?.mime ?? null,
				attachment?.size ?? null
			]))[0] ?? {});
		},
		async markOrderMessagesRead(rawCode, reader) {
			const code = normalizeCode(rawCode);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				let updated = 0;
				for (const message of store.orderMessages ?? []) {
					if (message.order_code !== code) continue;
					if (reader === "customer" && message.sender === "studio" && !message.read_by_customer_at) {
						message.read_by_customer_at = now;
						updated += 1;
					}
					if (reader === "studio" && message.sender === "customer" && !message.read_by_studio_at) {
						message.read_by_studio_at = now;
						updated += 1;
					}
				}
				if (updated > 0) writeLocalStore(store);
				return updated;
			}
			return (await sql.query(reader === "customer" ? `update order_messages set read_by_customer_at = now()
           where order_code = $1 and sender = 'studio' and read_by_customer_at is null
           returning id` : `update order_messages set read_by_studio_at = now()
           where order_code = $1 and sender = 'customer' and read_by_studio_at is null
           returning id`, [code])).length;
		},
		async getOrderProofs(rawCode, limit = 50) {
			const code = normalizeCode(rawCode);
			const max = Math.max(1, Math.min(100, Math.floor(limit)));
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().orderProofs ?? []).filter((proof) => proof.order_code === code).sort((a, b) => Number(a.version) - Number(b.version)).slice(-max);
			return (await sql.query(`select * from (
         select * from order_proofs
         where order_code = $1
         order by version desc
         limit $2
       ) recent order by version asc`, [code, max])).map((row) => mapPgOrderProof(row));
		},
		async createOrderProof(input) {
			const code = normalizeCode(input.orderCode);
			const fileLink = normalizeProofLink(input.fileLink).slice(0, 2048);
			const note = normalizeProofNote(input.note ?? "").slice(0, 1200);
			const approvalToken = crypto.randomBytes(16).toString("hex");
			const revisionQuota = typeof input.revisionQuota === "number" && Number.isFinite(input.revisionQuota) ? Math.max(0, Math.min(20, Math.floor(input.revisionQuota))) : 3;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const version = nextProofVersion((store.orderProofs ?? []).filter((proof) => proof.order_code === code));
				const proof = {
					id: `proof-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
					order_code: code,
					version,
					file_link: fileLink,
					note,
					status: "menunggu",
					feedback: "",
					approval_token: approvalToken,
					revision_quota: revisionQuota,
					locked_file_url: null,
					decided_at: null,
					created_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				store.orderProofs = [...store.orderProofs ?? [], proof].slice(-5e3);
				writeLocalStore(store);
				return proof;
			}
			return mapPgOrderProof((await sql.query(`insert into order_proofs (id, order_code, version, file_link, note, approval_token, revision_quota)
       select $1, $2, coalesce(max(version), 0) + 1, $3, $4, $5, $6
       from order_proofs where order_code = $2
       returning *`, [
				`proof-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
				code,
				fileLink,
				note,
				approvalToken,
				revisionQuota
			]))[0] ?? {});
		},
		async getOrderProofByApprovalToken(rawToken) {
			const token = String(rawToken ?? "").trim().toLowerCase();
			if (!/^[0-9a-f]{24,64}$/.test(token)) return null;
			const sql = await getReadySql();
			if (!sql) {
				const tokenBuf = Buffer.from(token);
				for (const proof of readLocalStore().orderProofs ?? []) {
					const stored = String(proof.approval_token ?? "").toLowerCase();
					const storedBuf = Buffer.from(stored);
					if (storedBuf.length === tokenBuf.length && crypto.timingSafeEqual(storedBuf, tokenBuf)) return proof;
				}
				return null;
			}
			const rows = await sql.query("select * from order_proofs where approval_token = $1 limit 1", [token]);
			return rows[0] ? mapPgOrderProof(rows[0]) : null;
		},
		async decideOrderProof(input) {
			const code = normalizeCode(input.orderCode);
			const proofId = String(input.proofId ?? "").trim();
			if (!proofId) return null;
			const feedback = input.decision === "revisi" ? normalizeProofFeedback(input.feedback ?? "").slice(0, 1e3) : "";
			const status = input.decision === "approve" ? "disetujui" : "revisi";
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const found = (store.orderProofs ?? []).find((proof) => proof.order_code === code && proof.id === proofId && proof.status === "menunggu");
				if (!found) return null;
				found.status = status;
				found.feedback = feedback;
				found.decided_at = (/* @__PURE__ */ new Date()).toISOString();
				if (input.decision === "approve") found.locked_file_url = found.file_link;
				writeLocalStore(store);
				return found;
			}
			const rows = await sql.query(`update order_proofs
          set status = $3,
              feedback = $4,
              decided_at = now(),
              locked_file_url = case when $3 = 'disetujui' then file_link else locked_file_url end
       where order_code = $1 and id = $2 and status = 'menunggu'
       returning *`, [
				code,
				proofId,
				status,
				feedback
			]);
			return rows[0] ? mapPgOrderProof(rows[0]) : null;
		},
		async getLatestProofStatusByOrder() {
			const sql = await getReadySql();
			if (!sql) {
				const latest = /* @__PURE__ */ new Map();
				for (const proof of readLocalStore().orderProofs ?? []) {
					const current = latest.get(proof.order_code);
					if (!current || Number(proof.version) > Number(current.version)) latest.set(proof.order_code, proof);
				}
				return Object.fromEntries(Array.from(latest, ([code, proof]) => [code, proof.status]));
			}
			try {
				const rows = await sql.query(`select distinct on (order_code) order_code, status
         from order_proofs
         order by order_code, version desc`);
				const statuses = {};
				for (const row of rows) if (row.status === "disetujui" || row.status === "revisi" || row.status === "menunggu") statuses[String(row.order_code)] = row.status;
				return statuses;
			} catch {
				return {};
			}
		},
		async getInventoryItems() {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().inventoryItems.sort((a, b) => a.name.localeCompare(b.name, "id"));
			return (await sql.query(`select id, name, category, unit, quantity, minimum_quantity, active, updated_at
       from inventory_items order by active desc, lower(name) asc`)).map((row) => ({
				id: String(row.id),
				name: String(row.name),
				category: row.category,
				unit: String(row.unit),
				quantity: Number(row.quantity),
				minimum_quantity: Number(row.minimum_quantity),
				active: Boolean(row.active),
				updated_at: new Date(String(row.updated_at)).toISOString()
			}));
		},
		async getInventoryMovements(limit = 100) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().inventoryMovements.slice(0, limit);
			return (await sql.query(`select id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code, created_at
       from inventory_movements order by created_at desc limit $1`, [limit])).map((row) => ({
				id: String(row.id),
				item_id: String(row.item_id),
				item_name: String(row.item_name),
				type: row.type,
				quantity: Number(row.quantity),
				previous_quantity: Number(row.previous_quantity),
				new_quantity: Number(row.new_quantity),
				note: String(row.note ?? ""),
				actor: String(row.actor ?? "admin"),
				order_code: row.order_code ? String(row.order_code) : null,
				created_at: new Date(String(row.created_at)).toISOString()
			}));
		},
		async createInventoryItem(input) {
			const sql = await getReadySql();
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const id = crypto.randomUUID();
			if (!sql) {
				const store = readLocalStore();
				const item = {
					...input,
					id,
					quantity: 0,
					active: true,
					updated_at: now
				};
				store.inventoryItems.push(item);
				writeLocalStore(store);
				return item;
			}
			const row = (await sql.query(`insert into inventory_items (id, name, category, unit, minimum_quantity)
       values ($1,$2,$3,$4,$5)
       returning id, name, category, unit, quantity, minimum_quantity, active, updated_at`, [
				id,
				input.name,
				input.category,
				input.unit,
				input.minimum_quantity
			]))[0];
			return {
				id: String(row.id),
				name: String(row.name),
				category: row.category,
				unit: String(row.unit),
				quantity: Number(row.quantity),
				minimum_quantity: Number(row.minimum_quantity),
				active: Boolean(row.active),
				updated_at: new Date(String(row.updated_at)).toISOString()
			};
		},
		async updateInventoryItem(id, patch) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const index = store.inventoryItems.findIndex((item) => item.id === id);
				if (index < 0) return null;
				store.inventoryItems[index] = {
					...store.inventoryItems[index],
					...patch,
					updated_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				writeLocalStore(store);
				return store.inventoryItems[index];
			}
			const row = (await sql.query(`update inventory_items set name=$2, category=$3, unit=$4, minimum_quantity=$5, active=$6, updated_at=now()
       where id=$1 returning id, name, category, unit, quantity, minimum_quantity, active, updated_at`, [
				id,
				patch.name,
				patch.category,
				patch.unit,
				patch.minimum_quantity,
				patch.active
			]))[0];
			if (!row) return null;
			return {
				id: String(row.id),
				name: String(row.name),
				category: row.category,
				unit: String(row.unit),
				quantity: Number(row.quantity),
				minimum_quantity: Number(row.minimum_quantity),
				active: Boolean(row.active),
				updated_at: new Date(String(row.updated_at)).toISOString()
			};
		},
		async adjustInventoryToCount(itemId, actualQuantity, note, actor) {
			const sql = await getReadySql();
			const id = crypto.randomUUID();
			if (!sql) {
				const store = readLocalStore();
				const item = store.inventoryItems.find((candidate) => candidate.id === itemId && candidate.active);
				if (!item) return null;
				const previous = item.quantity;
				const now = (/* @__PURE__ */ new Date()).toISOString();
				item.quantity = actualQuantity;
				item.updated_at = now;
				let movement = null;
				if (actualQuantity !== previous) {
					movement = {
						id,
						item_id: item.id,
						item_name: item.name,
						type: actualQuantity > previous ? "in" : "out",
						quantity: Math.abs(actualQuantity - previous),
						previous_quantity: previous,
						new_quantity: actualQuantity,
						note: `Stock opname: ${note}`,
						actor,
						created_at: now
					};
					store.inventoryMovements.unshift(movement);
				}
				writeLocalStore(store);
				return {
					item,
					movement
				};
			}
			const row = (await sql.query(`with target as (
         select id, quantity as previous_quantity
         from inventory_items where id = $2 and active = true for update
       ), updated as (
         update inventory_items as item
         set quantity = $1, updated_at = now()
         from target
         where item.id = target.id
         returning item.id, item.name, item.category, item.unit, item.quantity,
                   item.minimum_quantity, item.active, item.updated_at, target.previous_quantity
       ), inserted as (
         insert into inventory_movements (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor)
         select $3, updated.id, updated.name,
                case when updated.quantity > updated.previous_quantity then 'in' else 'out' end,
                abs(updated.quantity - updated.previous_quantity), updated.previous_quantity,
                updated.quantity, $4, $5
         from updated where updated.quantity <> updated.previous_quantity
         returning id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, created_at
       )
       select updated.id, updated.name, updated.category, updated.unit, updated.quantity,
              updated.minimum_quantity, updated.active, updated.updated_at,
              inserted.id as movement_id, inserted.item_id as movement_item_id,
              inserted.item_name as movement_item_name, inserted.type as movement_type,
              inserted.quantity as movement_quantity, inserted.previous_quantity as movement_previous_quantity,
              inserted.new_quantity as movement_new_quantity, inserted.note as movement_note,
              inserted.actor as movement_actor, inserted.created_at as movement_created_at
       from updated left join inserted on inserted.item_id = updated.id`, [
				actualQuantity,
				itemId,
				id,
				`Stock opname: ${note}`,
				actor
			]))[0];
			if (!row) return null;
			return {
				item: {
					id: String(row.id),
					name: String(row.name),
					category: row.category,
					unit: String(row.unit),
					quantity: Number(row.quantity),
					minimum_quantity: Number(row.minimum_quantity),
					active: Boolean(row.active),
					updated_at: new Date(String(row.updated_at)).toISOString()
				},
				movement: row.movement_id ? {
					id: String(row.movement_id),
					item_id: String(row.movement_item_id),
					item_name: String(row.movement_item_name),
					type: row.movement_type,
					quantity: Number(row.movement_quantity),
					previous_quantity: Number(row.movement_previous_quantity),
					new_quantity: Number(row.movement_new_quantity),
					note: String(row.movement_note),
					actor: String(row.movement_actor),
					created_at: new Date(String(row.movement_created_at)).toISOString()
				} : null
			};
		},
		async recordInventoryMovement(itemId, type, quantity, note, actor, orderCode = null) {
			const sql = await getReadySql();
			const id = crypto.randomUUID();
			if (!sql) {
				const store = readLocalStore();
				const item = store.inventoryItems.find((candidate) => candidate.id === itemId && candidate.active);
				if (!item) return null;
				const balance = calculateInventoryBalance(item.quantity, type, quantity);
				if (!balance) return null;
				const movement = {
					id,
					item_id: item.id,
					item_name: item.name,
					type,
					quantity,
					previous_quantity: balance.previous,
					new_quantity: balance.next,
					note,
					actor,
					order_code: orderCode,
					created_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				item.quantity = balance.next;
				item.updated_at = movement.created_at;
				store.inventoryMovements.unshift(movement);
				writeLocalStore(store);
				return movement;
			}
			const delta = type === "in" ? quantity : -quantity;
			const row = (await sql.query(`with updated as (
         update inventory_items
         set quantity = quantity + $1, updated_at = now()
         where id = $2 and active = true and quantity + $1 >= 0
         returning id, name, quantity - $1 as previous_quantity, quantity as new_quantity
       )
       insert into inventory_movements (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code)
       select $3, id, name, $4, $5, previous_quantity, new_quantity, $6, $7, $8 from updated
       returning id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code, created_at`, [
				delta,
				itemId,
				id,
				type,
				quantity,
				note,
				actor,
				orderCode
			]))[0];
			if (!row) return null;
			return {
				id: String(row.id),
				item_id: String(row.item_id),
				item_name: String(row.item_name),
				type: row.type,
				quantity: Number(row.quantity),
				previous_quantity: Number(row.previous_quantity),
				new_quantity: Number(row.new_quantity),
				note: String(row.note),
				actor: String(row.actor),
				order_code: row.order_code ? String(row.order_code) : null,
				created_at: new Date(String(row.created_at)).toISOString()
			};
		},
		async getSuppliers(includeInactive = false) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().suppliers.filter((supplier) => includeInactive || supplier.active).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "id"));
			return (await sql.query(`select id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at
       from suppliers ${includeInactive ? "" : "where active = true"}
       order by active desc, lower(name) asc`)).map(mapPgSupplier);
		},
		async createSupplier(input) {
			const sql = await getReadySql();
			const id = crypto.randomUUID();
			const now = (/* @__PURE__ */ new Date()).toISOString();
			if (!sql) {
				const store = readLocalStore();
				const supplier = {
					...input,
					id,
					active: true,
					created_at: now,
					updated_at: now
				};
				store.suppliers.push(supplier);
				writeLocalStore(store);
				return supplier;
			}
			return mapPgSupplier((await sql.query(`insert into suppliers (id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       returning id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at`, [
				id,
				input.name,
				input.contact_name,
				input.wa,
				input.email,
				input.address,
				input.lead_days,
				input.materials,
				input.shop_url,
				input.notes
			]))[0]);
		},
		async updateSupplier(id, patch) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const index = store.suppliers.findIndex((supplier) => supplier.id === id);
				if (index < 0) return null;
				store.suppliers[index] = {
					...store.suppliers[index],
					...patch,
					updated_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				writeLocalStore(store);
				return store.suppliers[index];
			}
			const rows = await sql.query(`update suppliers
       set name=$2, contact_name=$3, wa=$4, email=$5, address=$6, lead_days=$7, materials=$8, shop_url=$9, notes=$10, active=$11, updated_at=now()
       where id=$1
       returning id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at`, [
				id,
				patch.name,
				patch.contact_name,
				patch.wa,
				patch.email,
				patch.address,
				patch.lead_days,
				patch.materials,
				patch.shop_url,
				patch.notes,
				patch.active
			]);
			return rows[0] ? mapPgSupplier(rows[0]) : null;
		},
		async getPurchaseOrders(limit = 100) {
			const sql = await getReadySql();
			if (!sql) return [...readLocalStore().purchaseOrders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, limit);
			return (await sql.query(`select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
              created_by, received_at, received_by, created_at, updated_at
       from purchase_orders order by created_at desc limit $1`, [limit])).map(mapPgPurchaseOrder);
		},
		async getPurchaseOrder(id) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().purchaseOrders.find((order) => order.id === id) ?? null;
			const rows = await sql.query(`select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
              created_by, received_at, received_by, created_at, updated_at
       from purchase_orders where id=$1`, [id]);
			return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
		},
		async createPurchaseOrder(input) {
			const sql = await getReadySql();
			const id = crypto.randomUUID();
			const code = makePurchaseOrderCode();
			const now = (/* @__PURE__ */ new Date()).toISOString();
			if (!sql) {
				const store = readLocalStore();
				const order = {
					id,
					code,
					supplier_id: input.supplier_id,
					supplier_name: input.supplier_name,
					status: "draft",
					expected_at: input.expected_at,
					note: input.note,
					lines: input.lines,
					total: input.total,
					created_by: input.actor,
					received_at: null,
					received_by: null,
					created_at: now,
					updated_at: now
				};
				store.purchaseOrders.unshift(order);
				writeLocalStore(store);
				return order;
			}
			return mapPgPurchaseOrder((await sql.query(`insert into purchase_orders
         (id, code, supplier_id, supplier_name, expected_at, note, lines, total, created_by)
       values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`, [
				id,
				code,
				input.supplier_id,
				input.supplier_name,
				input.expected_at,
				input.note,
				JSON.stringify(input.lines),
				input.total,
				input.actor
			]))[0]);
		},
		async updatePurchaseOrder(id, patch) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.purchaseOrders.find((entry) => entry.id === id && entry.status === "draft");
				if (!order) return null;
				Object.assign(order, {
					supplier_id: patch.supplier_id,
					supplier_name: patch.supplier_name,
					expected_at: patch.expected_at,
					note: patch.note,
					lines: patch.lines,
					total: patch.total,
					updated_at: (/* @__PURE__ */ new Date()).toISOString()
				});
				writeLocalStore(store);
				return order;
			}
			const rows = await sql.query(`update purchase_orders
       set supplier_id=$2, supplier_name=$3, expected_at=$4, note=$5, lines=$6::jsonb, total=$7, updated_at=now()
       where id=$1 and status='draft'
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`, [
				id,
				patch.supplier_id,
				patch.supplier_name,
				patch.expected_at,
				patch.note,
				JSON.stringify(patch.lines),
				patch.total
			]);
			return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
		},
		async markPurchaseOrderOrdered(id) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.purchaseOrders.find((entry) => entry.id === id && entry.status === "draft");
				if (!order) return null;
				order.status = "dipesan";
				order.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return order;
			}
			const rows = await sql.query(`update purchase_orders set status='dipesan', updated_at=now()
       where id=$1 and status='draft'
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`, [id]);
			return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
		},
		async cancelPurchaseOrder(id) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.purchaseOrders.find((entry) => entry.id === id && (entry.status === "draft" || entry.status === "dipesan"));
				if (!order) return null;
				order.status = "dibatalkan";
				order.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return order;
			}
			const rows = await sql.query(`update purchase_orders set status='dibatalkan', updated_at=now()
       where id=$1 and status in ('draft', 'dipesan')
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`, [id]);
			return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
		},
		async receivePurchaseOrder(id, actor, rawReceipts) {
			const sql = await getReadySql();
			const now = (/* @__PURE__ */ new Date()).toISOString();
			if (!sql) {
				const store = readLocalStore();
				const order = store.purchaseOrders.find((entry) => entry.id === id && (entry.status === "draft" || entry.status === "dipesan"));
				if (!order) return null;
				const parsed = normalizePurchaseOrderReceipts(order, rawReceipts);
				if (parsed.error) return null;
				const items = new Map(store.inventoryItems.filter((item) => item.active).map((item) => [item.id, item]));
				if (parsed.receipts.some((receipt) => !items.has(receipt.item_id))) return null;
				const additions = new Map(parsed.receipts.map((receipt) => [receipt.item_id, receipt.quantity]));
				const complete = order.lines.every((line) => roundQuantity((line.received_quantity ?? 0) + (additions.get(line.item_id) ?? 0)) >= line.quantity);
				const lineByItem = new Map(order.lines.map((line) => [line.item_id, line]));
				if (parsed.receipts.some((receipt) => !lineByItem.has(receipt.item_id))) return null;
				const movements = [];
				for (const receipt of parsed.receipts) {
					const item = items.get(receipt.item_id);
					const line = lineByItem.get(receipt.item_id);
					if (!item || !line) throw new Error("Bahan penerimaan PO tidak konsisten.");
					const movement = {
						id: crypto.randomUUID(),
						item_id: item.id,
						item_name: item.name,
						type: "in",
						quantity: receipt.quantity,
						previous_quantity: item.quantity,
						new_quantity: roundQuantity(item.quantity + receipt.quantity),
						note: complete ? `Penerimaan PO ${order.code}` : `Penerimaan bertahap PO ${order.code}`,
						actor,
						order_code: null,
						created_at: now
					};
					item.quantity = movement.new_quantity;
					item.updated_at = now;
					line.received_quantity = roundQuantity((line.received_quantity ?? 0) + receipt.quantity);
					movements.push(movement);
				}
				order.status = complete ? "diterima" : "dipesan";
				order.received_at = complete ? now : null;
				order.received_by = complete ? actor : null;
				order.updated_at = now;
				store.inventoryMovements.unshift(...movements);
				writeLocalStore(store);
				return order;
			}
			return sql.transaction(async (tx) => {
				const orderRows = await tx.query(`select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                created_by, received_at, received_by, created_at, updated_at
         from purchase_orders where id=$1 and status in ('draft', 'dipesan') for update`, [id]);
				if (!orderRows[0]) return null;
				const order = mapPgPurchaseOrder(orderRows[0]);
				const parsed = normalizePurchaseOrderReceipts(order, rawReceipts);
				if (parsed.error) return null;
				const itemIds = [...new Set(parsed.receipts.map((receipt) => receipt.item_id))];
				const itemRows = await tx.query(`select id, name, quantity from inventory_items
         where id = any($1::text[]) and active = true for update`, [itemIds]);
				if (itemRows.length !== itemIds.length) return null;
				const items = new Map(itemRows.map((row) => [String(row.id), {
					id: String(row.id),
					name: String(row.name),
					quantity: Number(row.quantity)
				}]));
				const additions = new Map(parsed.receipts.map((receipt) => [receipt.item_id, receipt.quantity]));
				const nextLines = order.lines.map((line) => ({
					...line,
					received_quantity: roundQuantity((line.received_quantity ?? 0) + (additions.get(line.item_id) ?? 0))
				}));
				const complete = nextLines.every((line) => remainingPurchaseOrderQuantity(line) <= 0);
				for (const receipt of parsed.receipts) {
					const item = items.get(receipt.item_id);
					if (!item) throw new Error("Bahan penerimaan PO tidak konsisten.");
					const previousQuantity = item.quantity;
					const newQuantity = roundQuantity(previousQuantity + receipt.quantity);
					await tx.query(`update inventory_items set quantity=$2, updated_at=now() where id=$1`, [item.id, newQuantity]);
					await tx.query(`insert into inventory_movements
             (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor)
           values ($1,$2,$3,'in',$4,$5,$6,$7,$8)`, [
						crypto.randomUUID(),
						item.id,
						item.name,
						receipt.quantity,
						previousQuantity,
						newQuantity,
						complete ? `Penerimaan PO ${order.code}` : `Penerimaan bertahap PO ${order.code}`,
						actor
					]);
					item.quantity = newQuantity;
				}
				const rows = await tx.query(`update purchase_orders
         set status=$2, lines=$3::jsonb, received_at=$4, received_by=$5, updated_at=now()
         where id=$1
         returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                   created_by, received_at, received_by, created_at, updated_at`, [
					id,
					complete ? "diterima" : "dipesan",
					JSON.stringify(nextLines),
					complete ? now : null,
					complete ? actor : null
				]);
				return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
			});
		},
		async addAudit(actor, action, target, detail) {
			const amanDetail = maskPhonesInText(detail);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.audits.unshift({
					id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
					actor,
					action,
					target,
					detail: amanDetail,
					created_at: (/* @__PURE__ */ new Date()).toISOString()
				});
				if (store.audits.length > 200) store.audits = store.audits.slice(0, 200);
				writeLocalStore(store);
				return;
			}
			await sql.query(`insert into audit_log (actor, action, entity, entity_id, meta)
         values ($1, $2, $3, $4, $5::jsonb)`, [
				actor,
				action,
				target,
				target,
				JSON.stringify({ detail: amanDetail })
			]).catch(() => void 0);
		},
		async getAudits(limit = 60) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().audits.slice(0, limit);
			try {
				return (await sql.query(`select id, actor, action, entity, entity_id, meta, created_at
         from audit_log order by created_at desc limit $1`, [limit])).map((r) => {
					const meta = r.meta;
					return {
						id: String(r.id),
						actor: String(r.actor ?? "admin"),
						action: String(r.action),
						target: String(r.entity_id ?? r.entity ?? ""),
						detail: meta?.detail || JSON.stringify(r.meta ?? ""),
						created_at: new Date(String(r.created_at)).toISOString()
					};
				});
			} catch {
				return [];
			}
		},
		async recordUpload(rec) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const created = {
					...rec,
					created_at: rec.created_at ?? (/* @__PURE__ */ new Date()).toISOString(),
					id: store.uploads.length + 1
				};
				store.uploads.unshift(created);
				writeLocalStore(store);
				return created;
			}
			const rows = await sql.query(`insert into uploads (code, file_name, mime, size, storage, drive_file_id, drive_web_link, owner_wa, claimable_until)
       values ($1,$2,$3,$4,'drive',$5,$6,$7,$8) returning id`, [
				rec.code,
				rec.file_name,
				rec.mime,
				rec.size,
				rec.drive_file_id,
				rec.drive_web_link,
				rec.owner_wa ?? null,
				rec.claimable_until ?? null
			]);
			return {
				...rec,
				id: Number(rows[0]?.id ?? 0)
			};
		},
		/**
		* Tandai berkas boleh dipakai pada pesanan BARU sampai `until` (ISO).
		* Dipakai untuk menutup jeda antara "pelanggan memilih berkas" dan
		* "pelanggan menekan Kirim Pesanan" — pada pesanan pertama, pesanan belum
		* ada saat berkas diunggah, jadi tidak ada baris pesanan yang bisa
		* dijadikan bukti kepemilikan.
		*/
		async markUploadClaimable(code, until) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const target = store.uploads.find((u) => u.code === code);
				if (!target) return;
				target.claimable_until = until;
				writeLocalStore(store);
				return;
			}
			await sql.query("update uploads set claimable_until = $2 where code = $1", [code, until]);
		},
		/**
		* Pakai (claim) berkas untuk sebuah pesanan. Atomik: hanya berhasil bila
		* berkas ada, belum kedaluwarsa, dan BELUM pernah diklaim. Mengembalikan
		* true bila berhasil. Pengklaiman ganda ditolak agar satu berkas tidak bisa
		* dipakai berulang untuk banyak pesanan oleh orang luar.
		*/
		async claimUpload(code, orderCode, now = /* @__PURE__ */ new Date()) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const target = store.uploads.find((u) => u.code === code);
				if (!target) return false;
				if (target.claimed_by_order) return false;
				if (!target.claimable_until) return false;
				if (new Date(target.claimable_until).getTime() < now.getTime()) return false;
				target.claimed_by_order = orderCode;
				writeLocalStore(store);
				return true;
			}
			return (await sql.query(`update uploads
          set claimed_by_order = $2
        where code = $1
          and claimed_by_order is null
          and claimable_until is not null
          and claimable_until >= $3
        returning code`, [
				code,
				orderCode,
				now.toISOString()
			])).length > 0;
		},
		/**
		* Hitung pemakaian kuota unggahan satu pemilik sejak `since` (ISO).
		* Mengembalikan jumlah berkas dan total byte. Dipakai untuk membatasi
		* penyalahgunaan Drive studio sebagai tempat penyimpanan gratis.
		*/
		async getUploadUsage(ownerWa, since) {
			const sql = await getReadySql();
			if (!sql) {
				const rows = readLocalStore().uploads.filter((u) => u.owner_wa === ownerWa && String(u.created_at ?? "") >= since);
				return {
					count: rows.length,
					bytes: rows.reduce((sum, u) => sum + Number(u.size ?? 0), 0)
				};
			}
			const rows = await sql.query(`select count(*)::int as count, coalesce(sum(size), 0)::bigint as bytes
         from uploads where owner_wa = $1 and created_at >= $2`, [ownerWa, since]);
			return {
				count: Number(rows[0]?.count ?? 0),
				bytes: Number(rows[0]?.bytes ?? 0)
			};
		},
		async getUploadByCode(code) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().uploads.find((u) => u.code === code) ?? null;
			const r = (await sql.query(`select id, code, file_name, mime, size, drive_file_id, drive_web_link,
              owner_wa, claimable_until, claimed_by_order, created_at
         from uploads where code = $1 limit 1`, [code]))[0];
			if (!r) return null;
			return {
				id: Number(r.id),
				code: String(r.code),
				file_name: String(r.file_name),
				mime: String(r.mime),
				size: Number(r.size),
				drive_file_id: r.drive_file_id ? String(r.drive_file_id) : null,
				drive_web_link: r.drive_web_link ? String(r.drive_web_link) : null,
				owner_wa: r.owner_wa ? String(r.owner_wa) : null,
				claimable_until: isoOrNull(r.claimable_until),
				claimed_by_order: r.claimed_by_order ? String(r.claimed_by_order) : null,
				created_at: isoOrNull(r.created_at)
			};
		},
		async saveMidtransCharge(orderId, charge) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				store.payments = [charge, ...store.payments.filter((p) => !(p.order_code === charge.order_code && p.provider === "midtrans" && p.status === "pending"))];
				writeLocalStore(store);
				return;
			}
			await sql.query(`update payments set status = 'failed'
       where order_id = $1 and provider = 'midtrans' and status = 'pending'`, [orderId]);
			await sql.query(`insert into payments (order_id, provider, method, amount, status, reference, raw)
       values ($1, 'midtrans', $2, $3, 'pending', $4, $5::jsonb)`, [
				orderId,
				charge.method,
				charge.amount,
				charge.order_id_used,
				JSON.stringify({
					order_id_used: charge.order_id_used,
					expires_at: charge.expires_at,
					qr_string: charge.qr_string,
					va_number: charge.va_number,
					bank: charge.bank,
					snap_token: charge.snap_token,
					redirect_url: charge.redirect_url
				})
			]);
		},
		async getPendingMidtransCharge(order) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().payments.find((p) => p.order_code === order.code && p.provider === "midtrans" && p.status === "pending") ?? null;
			const r = (await sql.query(`select method, amount, status,
              coalesce(raw->>'order_id_used', reference) as order_id_used,
              raw->>'expires_at' as expires_at,
              raw->>'qr_string' as qr_string,
              raw->>'va_number' as va_number,
              raw->>'bank' as bank,
              raw->>'snap_token' as snap_token,
              raw->>'redirect_url' as redirect_url
       from payments
       where order_id = $1 and provider = 'midtrans' and status = 'pending'
       order by created_at desc limit 1`, [order.id]))[0];
			if (!r) return null;
			return {
				order_code: order.code,
				provider: "midtrans",
				method: String(r.method),
				amount: Number(r.amount),
				status: String(r.status),
				order_id_used: String(r.order_id_used ?? ""),
				expires_at: r.expires_at ? String(r.expires_at) : null,
				qr_string: r.qr_string ? String(r.qr_string) : void 0,
				va_number: r.va_number ? String(r.va_number) : void 0,
				bank: r.bank ? String(r.bank) : void 0,
				snap_token: r.snap_token ? String(r.snap_token) : void 0,
				redirect_url: r.redirect_url ? String(r.redirect_url) : void 0
			};
		},
		async findWebhookEvent(provider, eventKey) {
			const cleanProvider = String(provider ?? "").trim();
			const cleanKey = String(eventKey ?? "").trim();
			if (!cleanProvider || !cleanKey) return null;
			const sql = await getReadySql();
			if (!sql) return readLocalStore().webhookEvents.find((row) => row.provider === cleanProvider && row.event_key === cleanKey) ?? null;
			const r = (await sql.query(`select provider, event_key, order_code, order_id_used, status_code, transaction_status, received_at
         from webhook_events
        where provider = $1 and event_key = $2
        limit 1`, [cleanProvider, cleanKey]))[0];
			if (!r) return null;
			return {
				provider: String(r.provider),
				event_key: String(r.event_key),
				order_code: String(r.order_code ?? ""),
				order_id_used: String(r.order_id_used ?? ""),
				status_code: String(r.status_code ?? ""),
				transaction_status: String(r.transaction_status ?? ""),
				received_at: new Date(String(r.received_at ?? Date.now())).toISOString()
			};
		},
		/**
		* Catat event webhook yang sudah diproses. Mengembalikan `true` bila baru
		* tercatat, `false` bila event yang sama sudah ada (replay) atau input tidak
		* lengkap. Konflik primary key diabaikan atomik di Postgres.
		*/
		async recordWebhookEvent(input) {
			const cleanProvider = String(input.provider ?? "").trim();
			const cleanKey = String(input.eventKey ?? "").trim();
			const orderCode = normalizeCode(input.orderCode ?? "");
			if (!cleanProvider || !cleanKey || !orderCode) return false;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (!Array.isArray(store.webhookEvents)) store.webhookEvents = [];
				if (store.webhookEvents.some((row) => row.provider === cleanProvider && row.event_key === cleanKey)) return false;
				store.webhookEvents.push({
					provider: cleanProvider,
					event_key: cleanKey,
					order_code: orderCode,
					order_id_used: String(input.orderIdUsed ?? ""),
					status_code: String(input.statusCode ?? ""),
					transaction_status: String(input.transactionStatus ?? ""),
					received_at: (/* @__PURE__ */ new Date()).toISOString()
				});
				writeLocalStore(store);
				return true;
			}
			return (await sql.query(`insert into webhook_events
         (provider, event_key, order_code, order_id_used, status_code, transaction_status)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (provider, event_key) do nothing
       returning event_key`, [
				cleanProvider,
				cleanKey,
				orderCode,
				String(input.orderIdUsed ?? ""),
				String(input.statusCode ?? ""),
				String(input.transactionStatus ?? "")
			])).length > 0;
		},
		async settleMidtransOrder(orderCode, orderIdUsed) {
			const clean = normalizeCode(orderCode);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const order = store.orders.find((o) => o.code === clean);
				const payment = order && store.payments.find((candidate) => candidate.order_code === clean && candidate.provider === "midtrans" && candidate.order_id_used === orderIdUsed);
				if (!order || !payment || payment.amount !== order.price || payment.status !== "pending" && payment.status !== "paid") return null;
				const newlySettled = !order.paid;
				const now = (/* @__PURE__ */ new Date()).toISOString();
				if (newlySettled) {
					order.paid = true;
					order.payment_status = "approved";
					order.updated_at = now;
				}
				payment.status = "paid";
				writeLocalStore(store);
				return {
					order,
					newlySettled
				};
			}
			const settled = await sql.transaction(async (tx) => {
				const payments = await tx.query(`update payments p set status = 'paid', paid_at = coalesce(paid_at, now())
         from orders o
         where p.order_id = o.id and o.code = $1
           and p.provider = 'midtrans' and p.status = 'pending' and p.amount = o.price
           and (p.reference = $2 or p.raw->>'order_id_used' = $2)
         returning p.order_id`, [clean, orderIdUsed]);
				if (payments.length) {
					if ((await tx.query(`update orders set paid = true, paid_at = coalesce(paid_at, now()),
             payment_status = 'approved', payment_method = 'midtrans', updated_at = now()
           where id = $1 and paid = false returning id`, [payments[0].order_id])).length) return "new";
				}
				return (await tx.query(`select o.id from orders o
         join payments p on p.order_id = o.id
         where o.code = $1 and o.paid = true and p.provider = 'midtrans' and p.status = 'paid'
           and p.amount = o.price and (p.reference = $2 or p.raw->>'order_id_used' = $2)
         limit 1`, [clean, orderIdUsed])).length ? "already" : null;
			});
			if (!settled) return null;
			const order = await this.getOrderByCode(clean);
			return order ? {
				order,
				newlySettled: settled === "new"
			} : null;
		},
		async getOrCreateChatConversation(input) {
			const wa = normalizeWA(input.customerWa);
			if (!wa) throw new Error("Nomor WhatsApp tidak valid.");
			const rawName = String(input.customerName ?? "").trim().slice(0, 80);
			const name = isGenericChatName(rawName) ? "" : rawName;
			const subject = String(input.subject ?? "").trim().slice(0, 120);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				let conversation = store.chatConversations.find((item) => item.customer_wa === wa);
				const now = (/* @__PURE__ */ new Date()).toISOString();
				if (!conversation) {
					const contactName = (store.waContacts ?? []).find((c) => c.wa === wa)?.display_name ?? "";
					conversation = {
						id: crypto.randomUUID(),
						customer_wa: wa,
						customer_name: name || contactName || rawName,
						subject,
						status: "open",
						last_message_at: now,
						created_at: now,
						updated_at: now
					};
					store.chatConversations.push(conversation);
				} else if (name && (isGenericChatName(conversation.customer_name) || conversation.customer_name !== name)) {
					conversation.customer_name = name;
					conversation.updated_at = now;
				} else if (isGenericChatName(conversation.customer_name)) {
					const contactName = (store.waContacts ?? []).find((c) => c.wa === wa)?.display_name ?? "";
					if (contactName && !isGenericChatName(contactName)) {
						conversation.customer_name = contactName;
						conversation.updated_at = now;
					}
				}
				for (const member of [{
					member_type: "customer",
					member_ref: wa
				}, {
					member_type: "studio",
					member_ref: "studio"
				}]) if (!store.chatMembers.some((row) => row.conversation_id === conversation.id && row.member_type === member.member_type && row.member_ref === member.member_ref)) store.chatMembers.push({
					conversation_id: conversation.id,
					...member,
					last_read_at: now,
					joined_at: now
				});
				writeLocalStore(store);
				return conversation;
			}
			const conversation = mapChatConversationRow((await sql.query(`insert into chat_conversations (id, customer_wa, customer_name, subject)
       values ($1, $2, $3, $4)
       on conflict (customer_wa) do update set
         customer_name = case
           when excluded.customer_name <> '' then excluded.customer_name
           else chat_conversations.customer_name
         end,
         subject = case when excluded.subject <> '' then excluded.subject else chat_conversations.subject end,
         updated_at = now()
       returning *`, [
				crypto.randomUUID(),
				wa,
				name,
				subject
			]))[0] ?? {});
			await sql.query(`insert into chat_conversation_members (conversation_id, member_type, member_ref)
       values ($1, 'customer', $2), ($1, 'studio', 'studio')
       on conflict (conversation_id, member_type, member_ref) do nothing`, [conversation.id, wa]);
			return conversation;
		},
		async upsertWaContacts(contacts) {
			const cleanItems = contacts.map((item) => {
				const wa = normalizeWA(item.wa);
				if (!wa) return null;
				const fullName = isGenericChatName(item.fullName) ? "" : String(item.fullName ?? "").trim().slice(0, 80);
				const pushName = isGenericChatName(item.pushName) ? "" : String(item.pushName ?? "").trim().slice(0, 80);
				const businessName = isGenericChatName(item.businessName) ? "" : String(item.businessName ?? "").trim().slice(0, 80);
				const displayName = (isGenericChatName(item.displayName) ? "" : String(item.displayName ?? "").trim().slice(0, 80)) || fullName || businessName || pushName || "";
				return {
					wa,
					jid: String(item.jid ?? `${wa}@s.whatsapp.net`).trim().slice(0, 120),
					displayName,
					fullName,
					pushName,
					businessName,
					archived: Boolean(item.archived)
				};
			}).filter((x) => x !== null);
			if (cleanItems.length === 0) return {
				upserted: 0,
				namesRepaired: 0
			};
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const map = new Map((store.waContacts ?? []).map((c) => [c.wa, c]));
				const now = (/* @__PURE__ */ new Date()).toISOString();
				let namesRepaired = 0;
				for (const item of cleanItems) {
					const prev = map.get(item.wa);
					const full_name = item.fullName || prev?.full_name || "";
					const push_name = item.pushName || prev?.push_name || "";
					const business_name = item.businessName || prev?.business_name || "";
					const display_name = full_name || item.displayName || business_name || push_name || prev?.display_name || "";
					map.set(item.wa, {
						wa: item.wa,
						jid: item.jid || prev?.jid || `${item.wa}@s.whatsapp.net`,
						display_name,
						full_name,
						push_name,
						business_name,
						archived: item.archived || Boolean(prev?.archived),
						updated_at: now
					});
					if (display_name) {
						const conv = store.chatConversations.find((c) => c.customer_wa === item.wa);
						if (conv && isGenericChatName(conv.customer_name)) {
							conv.customer_name = display_name;
							conv.updated_at = now;
							namesRepaired += 1;
						}
					}
				}
				store.waContacts = [...map.values()];
				writeLocalStore(store);
				return {
					upserted: cleanItems.length,
					namesRepaired
				};
			}
			let namesRepaired = 0;
			for (const item of cleanItems) {
				await sql.query(`insert into wa_contacts (wa, jid, display_name, full_name, push_name, business_name, archived, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, now())
         on conflict (wa) do update set
           jid = case when excluded.jid <> '' then excluded.jid else wa_contacts.jid end,
           full_name = case when excluded.full_name <> '' then excluded.full_name else wa_contacts.full_name end,
           push_name = case when excluded.push_name <> '' then excluded.push_name else wa_contacts.push_name end,
           business_name = case when excluded.business_name <> '' then excluded.business_name else wa_contacts.business_name end,
           display_name = case
             when excluded.full_name <> '' then excluded.full_name
             when excluded.display_name <> '' and wa_contacts.full_name = '' then excluded.display_name
             when wa_contacts.display_name <> '' then wa_contacts.display_name
             else excluded.display_name
           end,
           archived = excluded.archived or wa_contacts.archived,
           updated_at = now()`, [
					item.wa,
					item.jid,
					item.displayName,
					item.fullName,
					item.pushName,
					item.businessName,
					item.archived
				]);
				if (item.displayName) {
					const updated = await sql.query(`update chat_conversations
           set customer_name = $2, updated_at = now()
           where customer_wa = $1
             and (
               btrim(customer_name) = ''
               or lower(btrim(customer_name)) in ('pelanggan', 'pelanggan wa', 'tanpa nama', 'unknown', 'customer', 'kontak wa')
               or btrim(customer_name) ~ '^[+0-9 ()-]+$'
             )
           returning id`, [item.wa, item.displayName]);
					namesRepaired += updated.length;
				}
			}
			return {
				upserted: cleanItems.length,
				namesRepaired
			};
		},
		async getWaContact(waInput) {
			const wa = normalizeWA(waInput);
			if (!wa) return null;
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().waContacts ?? []).find((c) => c.wa === wa) ?? null;
			const rows = await sql.query("select * from wa_contacts where wa = $1 limit 1", [wa]);
			return rows[0] ? mapWaContactRow(rows[0]) : null;
		},
		async listWaContacts(search = "", limit = 500) {
			const max = Math.max(1, Math.min(1e3, Math.floor(limit)));
			const q = String(search ?? "").trim().toLowerCase();
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().waContacts ?? []).filter((c) => {
				if (!q) return true;
				return c.display_name.toLowerCase().includes(q) || c.full_name.toLowerCase().includes(q) || c.push_name.toLowerCase().includes(q) || c.wa.includes(q.replace(/\D/g, "") || q);
			}).sort((a, b) => (a.display_name || a.wa).localeCompare(b.display_name || b.wa, "id-ID")).slice(0, max);
			const pattern = `%${q}%`;
			return (await sql.query(`select * from wa_contacts
       where ($1 = '' or lower(display_name) like $2 or lower(full_name) like $2 or lower(push_name) like $2 or wa like $2)
       order by nullif(display_name, '') asc nulls last, wa asc
       limit $3`, [
				q,
				pattern,
				max
			])).map(mapWaContactRow);
		},
		async updateChatConversation(id, patch) {
			const cleanId = String(id ?? "").trim();
			if (!cleanId) return null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const conv = store.chatConversations.find((row) => row.id === cleanId);
				if (!conv) return null;
				if (patch.customerName !== void 0) {
					const nextName = String(patch.customerName).trim().slice(0, 80);
					if (nextName) conv.customer_name = nextName;
				}
				if (patch.status === "open" || patch.status === "closed") conv.status = patch.status;
				if (patch.subject !== void 0) conv.subject = String(patch.subject).trim().slice(0, 120);
				conv.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return conv;
			}
			const existing = await this.getChatConversation(cleanId);
			if (!existing) return null;
			const nextName = patch.customerName !== void 0 ? String(patch.customerName).trim().slice(0, 80) || existing.customer_name : existing.customer_name;
			const nextStatus = patch.status === "open" || patch.status === "closed" ? patch.status : existing.status;
			const nextSubject = patch.subject !== void 0 ? String(patch.subject).trim().slice(0, 120) : existing.subject;
			const rows = await sql.query(`update chat_conversations
       set customer_name = $2, status = $3, subject = $4, updated_at = now()
       where id::text = $1::text
       returning *`, [
				cleanId,
				nextName,
				nextStatus,
				nextSubject
			]);
			return rows[0] ? mapChatConversationRow(rows[0]) : null;
		},
		async getChatConversation(id) {
			const clean = String(id ?? "").trim();
			if (!clean) return null;
			const sql = await getReadySql();
			if (!sql) return readLocalStore().chatConversations.find((row) => row.id === clean) ?? null;
			const rows = await sql.query("select * from chat_conversations where id::text = $1::text", [clean]);
			return rows[0] ? mapChatConversationRow(rows[0]) : null;
		},
		async getChatUnreadCount(conversationId, viewer) {
			const memberType = viewer.role === "admin" ? "studio" : "customer";
			const sender = chatSenderFor(viewer);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const member = store.chatMembers.find((row) => row.conversation_id === conversationId && row.member_type === memberType && row.member_ref === viewer.ref);
				const conversation = store.chatConversations.find((row) => row.id === conversationId);
				const since = member?.last_read_at ?? conversation?.created_at ?? "";
				return store.chatMessages.filter((message) => message.conversation_id === conversationId && message.sender !== sender && !(message.client_message_id ?? "").startsWith("ord-") && message.created_at > since).length;
			}
			const rows = await sql.query(`select count(*)::int as total
       from chat_messages m
       where m.conversation_id::text = $1::text
         and m.sender <> $2
         and (m.client_message_id is null or m.client_message_id not like 'ord-%')
         and m.created_at > coalesce(
           (select last_read_at from chat_conversation_members
            where conversation_id::text = $1::text and member_type = $3 and member_ref = $4),
           (select created_at from chat_conversations where id::text = $1::text)
         )`, [
				conversationId,
				sender,
				memberType,
				viewer.ref
			]);
			return Number(rows[0]?.total ?? 0);
		},
		async getChatConversationSummary(id, viewer) {
			const conversation = await this.getChatConversation(id);
			if (!conversation) return null;
			const sql = await getReadySql();
			let lastMessage = "";
			let lastSender = null;
			if (!sql) {
				const messages = readLocalStore().chatMessages.filter((message) => message.conversation_id === conversation.id).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
				const last = messages[messages.length - 1];
				lastMessage = chatLastMessageLabel(last?.body ?? "", last?.attachment ?? null);
				lastSender = last?.sender ?? null;
			} else {
				const rows = await sql.query(`select body, sender, attachment_code, attachment_name from chat_messages
         where conversation_id::text = $1::text order by created_at desc, id desc limit 1`, [conversation.id]);
				lastMessage = chatLastMessageLabel(String(rows[0]?.body ?? ""), rows[0]?.attachment_code ? {
					code: String(rows[0].attachment_code),
					name: String(rows[0].attachment_name ?? "lampiran"),
					mime: "",
					size: 0
				} : null);
				lastSender = rows[0]?.sender === "studio" ? "studio" : rows[0] ? "customer" : null;
			}
			return {
				...conversation,
				unread_count: await this.getChatUnreadCount(conversation.id, viewer),
				last_message: lastMessage,
				last_sender: lastSender
			};
		},
		async listChatConversations(viewer, limit = 100) {
			const max = Math.max(1, Math.min(200, Math.floor(limit)));
			const memberType = viewer.role === "admin" ? "studio" : "customer";
			const sender = chatSenderFor(viewer);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const chatMetaMap = new Map((store.waChatMeta ?? []).map((m) => [m.conversation_id, m]));
				return store.chatConversations.filter((conversation) => viewer.role === "admin" || conversation.customer_wa === viewer.ref).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)).slice(0, max).map((conversation) => {
					const messages = store.chatMessages.filter((message) => message.conversation_id === conversation.id).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
					const last = messages[messages.length - 1];
					const since = store.chatMembers.find((row) => row.conversation_id === conversation.id && row.member_type === memberType && row.member_ref === viewer.ref)?.last_read_at ?? conversation.created_at;
					const meta = viewer.role === "admin" ? chatMetaMap.get(conversation.id) : void 0;
					return {
						...conversation,
						unread_count: messages.filter((message) => message.sender !== sender && !(message.client_message_id ?? "").startsWith("ord-") && message.created_at > since).length,
						last_message: chatLastMessageLabel(last?.body ?? "", last?.attachment ?? null),
						last_sender: last?.sender ?? null,
						...meta ? {
							archived: meta.archived,
							muted_until: meta.muted_until,
							pinned: meta.pinned,
							assigned_to: meta.assigned_to,
							manual_unread: meta.manual_unread,
							favorite: meta.favorite,
							list_label: meta.list_label
						} : {}
					};
				});
			}
			const rows = await sql.query(`select c.*,
         coalesce((
           select count(*) from chat_messages m
           where m.conversation_id::text = c.id::text
             and m.sender <> $1
             and (m.client_message_id is null or m.client_message_id not like 'ord-%')
             and m.created_at > coalesce((
               select mem.last_read_at from chat_conversation_members mem
               where mem.conversation_id = c.id and mem.member_type = $2 and mem.member_ref = $3
             ), c.created_at)
         ), 0)::int as unread_count,
         coalesce(lm.body, '') as last_message,
         coalesce(lm.attachment_code, '') as last_attachment_code,
         coalesce(lm.attachment_name, '') as last_attachment_name,
         lm.sender as last_sender
       from chat_conversations c
       left join lateral (
         select body, sender, attachment_code, attachment_name from chat_messages
         where conversation_id::text = c.id::text order by created_at desc, id desc limit 1
       ) lm on true
       where ($4 = '' or c.customer_wa = $4)
       order by c.last_message_at desc
       limit $5`, [
				sender,
				memberType,
				viewer.ref,
				viewer.role === "customer" ? viewer.ref : "",
				max
			]);
			let chatMetaMap = /* @__PURE__ */ new Map();
			if (viewer.role === "admin" && rows.length > 0) try {
				const metaRows = await sql.query("select * from wa_chat_meta");
				chatMetaMap = new Map(metaRows.map((m) => {
					const parsed = mapWaChatMetaRow(m);
					return [parsed.conversation_id, parsed];
				}));
			} catch {}
			return rows.map((row) => {
				const convId = String(row.id ?? "");
				const meta = viewer.role === "admin" ? chatMetaMap.get(convId) : void 0;
				return {
					...mapChatConversationRow(row),
					unread_count: Number(row.unread_count ?? 0),
					last_message: chatLastMessageLabel(String(row.last_message ?? ""), String(row.last_attachment_code ?? "") ? {
						code: String(row.last_attachment_code),
						name: String(row.last_attachment_name ?? "lampiran"),
						mime: "",
						size: 0
					} : null),
					last_sender: row.last_sender === "studio" ? "studio" : row.last_sender ? "customer" : null,
					...meta ? {
						archived: meta.archived,
						muted_until: meta.muted_until,
						pinned: meta.pinned,
						assigned_to: meta.assigned_to,
						manual_unread: meta.manual_unread,
						favorite: meta.favorite,
						list_label: meta.list_label
					} : {}
				};
			});
		},
		async updateWaPresence(waInput, presenceState, lastSeenAt = null) {
			const wa = normalizeWA(waInput);
			if (!wa) return;
			const state = String(presenceState ?? "").trim().slice(0, 32);
			const seenIso = lastSeenAt ? safeIso(lastSeenAt) : (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const list = store.waContacts ?? [];
				const existing = list.find((c) => c.wa === wa);
				const now = (/* @__PURE__ */ new Date()).toISOString();
				if (existing) {
					existing.presence_state = state;
					existing.presence_updated_at = now;
					if (lastSeenAt || state === "available" || state === "composing" || state === "recording") existing.last_seen_at = seenIso;
					existing.updated_at = now;
				} else list.push({
					wa,
					jid: `${wa}@s.whatsapp.net`,
					display_name: "",
					full_name: "",
					push_name: "",
					business_name: "",
					archived: false,
					last_seen_at: seenIso,
					presence_state: state,
					presence_updated_at: now,
					updated_at: now
				});
				store.waContacts = list;
				writeLocalStore(store);
				return;
			}
			await sql.query(`insert into wa_contacts (wa, jid, presence_state, presence_updated_at, last_seen_at, updated_at)
       values ($1, $2, $3, now(), $4::timestamptz, now())
       on conflict (wa) do update set
         presence_state = excluded.presence_state,
         presence_updated_at = now(),
         last_seen_at = case
           when $4::timestamptz is not null then greatest(coalesce(wa_contacts.last_seen_at, $4::timestamptz), $4::timestamptz)
           else wa_contacts.last_seen_at
         end,
         updated_at = now()`, [
				wa,
				`${wa}@s.whatsapp.net`,
				state,
				lastSeenAt || (state === "available" || state === "composing" || state === "recording" ? seenIso : null)
			]);
		},
		async getPeerLastReadAt(conversationId, viewer) {
			const peerType = viewer.role === "admin" ? "customer" : "studio";
			const sql = await getReadySql();
			if (!sql) return readLocalStore().chatMembers.find((m) => m.conversation_id === conversationId && m.member_type === peerType)?.last_read_at ?? null;
			const rows = await sql.query(`select last_read_at from chat_conversation_members
       where conversation_id::text = $1::text and member_type = $2
       order by last_read_at desc limit 1`, [conversationId, peerType]);
			return rows[0]?.last_read_at ? safeIso(rows[0].last_read_at) : null;
		},
		async getMessageMetaMap(conversationId) {
			const sql = await getReadySql();
			if (!sql) {
				const list = (readLocalStore().waMessageMeta ?? []).filter((m) => m.conversation_id === conversationId);
				return new Map(list.map((m) => [m.message_id, m]));
			}
			const rows = await sql.query(`select * from wa_message_meta where conversation_id = $1`, [conversationId]);
			return new Map(rows.map((r) => {
				const m = mapWaMessageMetaRow(r);
				return [m.message_id, m];
			}));
		},
		async upsertMessageMeta(patch) {
			const messageId = String(patch.messageId ?? "").trim();
			const conversationId = String(patch.conversationId ?? "").trim();
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const list = store.waMessageMeta ?? [];
				let row = list.find((m) => m.message_id === messageId);
				const now = (/* @__PURE__ */ new Date()).toISOString();
				if (!row) {
					row = {
						message_id: messageId,
						conversation_id: conversationId,
						wa_message_id: patch.waMessageId ?? "",
						starred: Boolean(patch.starred),
						pinned: Boolean(patch.pinned),
						reaction: patch.reaction ?? "",
						receipt_status: patch.receiptStatus ?? "",
						receipt_at: patch.receiptAt ?? null,
						updated_at: now
					};
					list.push(row);
				} else {
					if (patch.waMessageId !== void 0) row.wa_message_id = patch.waMessageId;
					if (patch.starred !== void 0) row.starred = patch.starred;
					if (patch.pinned !== void 0) row.pinned = patch.pinned;
					if (patch.reaction !== void 0) row.reaction = patch.reaction;
					if (patch.receiptStatus !== void 0 && receiptRank(patch.receiptStatus) >= receiptRank(row.receipt_status)) {
						row.receipt_status = patch.receiptStatus;
						row.receipt_at = patch.receiptAt ?? now;
					}
					row.updated_at = now;
				}
				store.waMessageMeta = list;
				writeLocalStore(store);
				return row;
			}
			const existingRows = await sql.query("select * from wa_message_meta where message_id = $1 limit 1", [messageId]);
			const prev = existingRows[0] ? mapWaMessageMetaRow(existingRows[0]) : null;
			const nextWaId = patch.waMessageId !== void 0 ? patch.waMessageId : prev?.wa_message_id ?? "";
			const nextStarred = patch.starred !== void 0 ? patch.starred : prev?.starred ?? false;
			const nextPinned = patch.pinned !== void 0 ? patch.pinned : prev?.pinned ?? false;
			const nextReaction = patch.reaction !== void 0 ? patch.reaction : prev?.reaction ?? "";
			const nextStatus = patch.receiptStatus !== void 0 && receiptRank(patch.receiptStatus) >= receiptRank(prev?.receipt_status ?? "") ? patch.receiptStatus : prev?.receipt_status ?? "";
			const nextReceiptAt = patch.receiptStatus !== void 0 && receiptRank(patch.receiptStatus) >= receiptRank(prev?.receipt_status ?? "") ? patch.receiptAt ?? (/* @__PURE__ */ new Date()).toISOString() : prev?.receipt_at ?? null;
			return mapWaMessageMetaRow((await sql.query(`insert into wa_message_meta
         (message_id, conversation_id, wa_message_id, starred, pinned, reaction, receipt_status, receipt_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, now())
       on conflict (message_id) do update set
         wa_message_id = excluded.wa_message_id,
         starred = excluded.starred,
         pinned = excluded.pinned,
         reaction = excluded.reaction,
         receipt_status = excluded.receipt_status,
         receipt_at = excluded.receipt_at,
         updated_at = now()
       returning *`, [
				messageId,
				conversationId,
				nextWaId,
				nextStarred,
				nextPinned,
				nextReaction,
				nextStatus,
				nextReceiptAt
			]))[0] ?? {});
		},
		async applyWaReceipt(waInput, waMessageIds, status, timestampIso) {
			const wa = normalizeWA(waInput);
			const ts = timestampIso ? safeIso(timestampIso) : (/* @__PURE__ */ new Date()).toISOString();
			const clientIds = waMessageIds.map((id) => `wa-${String(id ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 72)}`).filter((id) => id.length >= 4);
			const sql = await getReadySql();
			let updated = 0;
			if (!sql) {
				const store = readLocalStore();
				const conv = wa ? store.chatConversations.find((c) => c.customer_wa === wa) : void 0;
				for (const m of store.chatMessages) {
					if (!clientIds.includes(m.client_message_id ?? "") && !(conv && m.conversation_id === conv.id && status === "read" && m.sender === "studio" && m.created_at <= ts)) continue;
					const metaList = store.waMessageMeta ?? [];
					let meta = metaList.find((x) => x.message_id === m.id);
					if (!meta) {
						meta = {
							message_id: m.id,
							conversation_id: m.conversation_id,
							wa_message_id: (m.client_message_id ?? "").replace(/^wa-/, ""),
							starred: false,
							pinned: false,
							reaction: "",
							receipt_status: status,
							receipt_at: ts,
							updated_at: ts
						};
						metaList.push(meta);
						store.waMessageMeta = metaList;
						updated += 1;
					} else if (receiptRank(status) >= receiptRank(meta.receipt_status)) {
						meta.receipt_status = status;
						meta.receipt_at = ts;
						meta.updated_at = ts;
						updated += 1;
					}
				}
				if (status === "read" && conv) {
					const mem = store.chatMembers.find((row) => row.conversation_id === conv.id && row.member_type === "customer" && row.member_ref === wa);
					if (mem && ts > mem.last_read_at) mem.last_read_at = ts;
				}
				writeLocalStore(store);
				if (wa && status === "read") await this.updateWaPresence(wa, "", ts);
				return updated;
			}
			if (clientIds.length > 0) {
				const rows = await sql.query(`select id, conversation_id, client_message_id from chat_messages
         where client_message_id = any($1::text[])`, [clientIds]);
				for (const r of rows) {
					await this.upsertMessageMeta({
						messageId: String(r.id),
						conversationId: String(r.conversation_id),
						waMessageId: String(r.client_message_id ?? "").replace(/^wa-/, ""),
						receiptStatus: status,
						receiptAt: ts
					});
					updated += 1;
				}
			}
			if (status === "read" && wa) {
				await sql.query(`update chat_conversation_members m
         set last_read_at = greatest(m.last_read_at, $2::timestamptz)
         from chat_conversations c
         where m.conversation_id = c.id
           and c.customer_wa = $1
           and m.member_type = 'customer'`, [wa, ts]);
				await this.updateWaPresence(wa, "", ts);
			}
			return updated;
		},
		async upsertWaStatus(input) {
			const id = String(input.id ?? "").trim().slice(0, 120);
			const createdAt = input.createdAt ? safeIso(input.createdAt) : (/* @__PURE__ */ new Date()).toISOString();
			const expiresAt = input.expiresAt ? safeIso(input.expiresAt) : new Date(new Date(createdAt).getTime() + 864e5).toISOString();
			const record = {
				id,
				author_wa: normalizeWA(input.authorWa) || String(input.authorWa ?? "").trim(),
				author_name: String(input.authorName ?? "").trim().slice(0, 80),
				is_own: Boolean(input.isOwn),
				media_kind: input.mediaKind,
				body: String(input.body ?? "").slice(0, 2e3),
				bg_color: /^#[0-9a-fA-F]{6}$/.test(input.bgColor ?? "") ? input.bgColor : "#111b21",
				text_color: /^#[0-9a-fA-F]{6}$/.test(input.textColor ?? "") ? input.textColor : "#ffffff",
				media_url: String(input.mediaUrl ?? "").slice(0, 500),
				media_mime: String(input.mediaMime ?? "").slice(0, 120),
				media_data: input.mediaData ?? null,
				viewers: [],
				created_at: createdAt,
				expires_at: expiresAt
			};
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const list = Array.isArray(store.waStatuses) ? [...store.waStatuses] : [];
				const idx = list.findIndex((s) => s.id === id);
				if (idx >= 0) {
					record.viewers = list[idx].viewers ?? [];
					list[idx] = record;
				} else list.unshift(record);
				store.waStatuses = list.slice(0, 200);
				writeLocalStore(store);
				return record;
			}
			return mapWaStatusRow((await sql.query(`insert into wa_statuses
         (id, author_wa, author_name, is_own, media_kind, body, bg_color, text_color, media_url, media_mime, media_data, created_at, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, $13::timestamptz)
       on conflict (id) do update set
         author_name = case when excluded.author_name <> '' then excluded.author_name else wa_statuses.author_name end,
         body = excluded.body,
         bg_color = excluded.bg_color,
         text_color = excluded.text_color,
         media_url = case when excluded.media_url <> '' then excluded.media_url else wa_statuses.media_url end,
         media_mime = case when excluded.media_mime <> '' then excluded.media_mime else wa_statuses.media_mime end,
         media_data = coalesce(excluded.media_data, wa_statuses.media_data)
       returning *`, [
				record.id,
				record.author_wa,
				record.author_name,
				record.is_own,
				record.media_kind,
				record.body,
				record.bg_color,
				record.text_color,
				record.media_url,
				record.media_mime,
				record.media_data,
				record.created_at,
				record.expires_at
			]))[0] ?? {});
		},
		async listWaStatuses() {
			const nowIso = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().waStatuses ?? []).filter((s) => s.expires_at > nowIso).sort((a, b) => a.created_at < b.created_at ? 1 : -1);
			return (await sql.query(`select * from wa_statuses
       where expires_at > now()
       order by created_at desc
       limit 200`)).map(mapWaStatusRow);
		},
		async getWaStatus(id) {
			const cleanId = String(id ?? "").trim();
			if (!cleanId) return null;
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().waStatuses ?? []).find((s) => s.id === cleanId) ?? null;
			const rows = await sql.query("select * from wa_statuses where id = $1 limit 1", [cleanId]);
			return rows[0] ? mapWaStatusRow(rows[0]) : null;
		},
		async deleteWaStatus(id) {
			const cleanId = String(id ?? "").trim();
			if (!cleanId) return false;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = (store.waStatuses ?? []).length;
				store.waStatuses = (store.waStatuses ?? []).filter((s) => s.id !== cleanId);
				writeLocalStore(store);
				return store.waStatuses.length < before;
			}
			return (await sql.query("delete from wa_statuses where id = $1 returning id", [cleanId])).length > 0;
		},
		async recordWaStatusView(statusId, viewer) {
			const cleanId = String(statusId ?? "").trim();
			const wa = normalizeWA(viewer.wa);
			if (!cleanId || !wa) return false;
			const viewedAt = viewer.viewedAt ? safeIso(viewer.viewedAt) : (/* @__PURE__ */ new Date()).toISOString();
			const name = String(viewer.name ?? "").trim().slice(0, 80);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const target = (store.waStatuses ?? []).find((s) => s.id === cleanId);
				if (!target) return false;
				const viewers = Array.isArray(target.viewers) ? [...target.viewers] : [];
				const existing = viewers.find((v) => v.wa === wa);
				if (existing) {
					if (name && !existing.name) existing.name = name;
					existing.viewed_at = viewedAt;
				} else viewers.push({
					wa,
					name,
					viewed_at: viewedAt
				});
				target.viewers = viewers;
				writeLocalStore(store);
				return true;
			}
			const current = await this.getWaStatus(cleanId);
			if (!current) return false;
			const viewers = [...current.viewers];
			const existing = viewers.find((v) => v.wa === wa);
			if (existing) {
				if (name && !existing.name) existing.name = name;
				existing.viewed_at = viewedAt;
			} else viewers.push({
				wa,
				name,
				viewed_at: viewedAt
			});
			await sql.query("update wa_statuses set viewers_json = $2::jsonb where id = $1", [cleanId, JSON.stringify(viewers)]);
			return true;
		},
		async editChatMessage(conversationId, messageId, body) {
			const cleanBody = normalizeMessageBody(body).slice(0, MESSAGE_BODY_MAX);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const msg = store.chatMessages.find((m) => m.id === messageId && m.conversation_id === conversationId);
				if (!msg || msg.deleted_at) return null;
				msg.body = cleanBody;
				msg.edited_at = (/* @__PURE__ */ new Date()).toISOString();
				writeLocalStore(store);
				return msg;
			}
			const rows = await sql.query(`update chat_messages
       set body = $3, edited_at = now()
       where conversation_id::text = $1::text and id::text = $2::text and deleted_at is null
       returning *`, [
				conversationId,
				messageId,
				cleanBody
			]);
			return rows[0] ? mapChatMessageRow(rows[0]) : null;
		},
		async deleteChatMessage(conversationId, messageId) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const msg = store.chatMessages.find((m) => m.id === messageId && m.conversation_id === conversationId);
				if (!msg) return null;
				msg.deleted_at = (/* @__PURE__ */ new Date()).toISOString();
				msg.body = "";
				msg.attachment = null;
				writeLocalStore(store);
				return msg;
			}
			const rows = await sql.query(`update chat_messages
       set deleted_at = now(), body = '', attachment_code = null, attachment_name = null, attachment_mime = null, attachment_size = null
       where conversation_id::text = $1::text and id::text = $2::text
       returning *`, [conversationId, messageId]);
			return rows[0] ? mapChatMessageRow(rows[0]) : null;
		},
		async getChatMessageById(conversationId, messageId) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().chatMessages.find((m) => m.id === messageId && m.conversation_id === conversationId) ?? null;
			const rows = await sql.query(`select * from chat_messages where conversation_id::text = $1::text and id::text = $2::text limit 1`, [conversationId, messageId]);
			return rows[0] ? mapChatMessageRow(rows[0]) : null;
		},
		async backfillChatMessageAttachment(conversationId, clientMessageId, attachment) {
			if (!clientMessageId || !attachment?.code) return false;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const target = store.chatMessages.find((m) => m.conversation_id === conversationId && m.client_message_id === clientMessageId && !m.attachment);
				if (!target) return false;
				target.attachment = attachment;
				writeLocalStore(store);
				return true;
			}
			return (await sql.query(`update chat_messages
       set attachment_code = $3, attachment_name = $4, attachment_mime = $5, attachment_size = $6
       where conversation_id::text = $1::text
         and client_message_id = $2
         and attachment_code is null
       returning id`, [
				conversationId,
				clientMessageId,
				attachment.code.slice(0, 64),
				attachment.name.slice(0, 160),
				attachment.mime.slice(0, 120),
				Math.max(0, Math.floor(Number(attachment.size) || 0))
			])).length > 0;
		},
		async listChatMessages(conversationId, viewer, options = {}) {
			const conversation = await this.getChatConversationSummary(conversationId, viewer);
			if (!conversation) return null;
			const max = Math.max(1, Math.min(60, Math.floor(options.limit ?? 30)));
			const before = String(options.beforeId ?? "").trim();
			const metaMap = await this.getMessageMetaMap(conversationId).catch(() => /* @__PURE__ */ new Map());
			const enrichMsg = (m) => {
				const meta = metaMap.get(m.id);
				if (!meta) return m;
				return {
					...m,
					starred: meta.starred,
					pinned: meta.pinned,
					reaction: meta.reaction || void 0,
					receipt_status: meta.receipt_status || void 0,
					receipt_at: meta.receipt_at
				};
			};
			const peerLastReadAt = await this.getPeerLastReadAt(conversationId, viewer).catch(() => null);
			const enrichedConversation = {
				...conversation,
				peer_last_read_at: peerLastReadAt
			};
			const sql = await getReadySql();
			if (!sql) {
				const ordered = readLocalStore().chatMessages.filter((message) => message.conversation_id === conversationId).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
				const endIndex = before ? ordered.findIndex((message) => message.id === before) : ordered.length;
				const cutoff = endIndex < 0 ? ordered.length : endIndex;
				const start = Math.max(0, cutoff - max);
				const messages = ordered.slice(start, cutoff).map(enrichMsg);
				return {
					conversation: enrichedConversation,
					messages,
					next_cursor: start > 0 ? messages[0]?.id ?? null : null,
					has_more: start > 0
				};
			}
			const beforeNumeric = /^\d+$/.test(before) ? before : null;
			const rows = await sql.query(`select * from chat_messages
       where conversation_id::text = $1::text and ($2::bigint is null or id < $2::bigint)
       order by created_at desc, id desc limit $3`, [
				conversationId,
				beforeNumeric,
				max + 1
			]);
			const hasMore = rows.length > max;
			const messages = rows.slice(0, max).reverse().map((row) => enrichMsg(mapChatMessageRow(row)));
			return {
				conversation: enrichedConversation,
				messages,
				next_cursor: hasMore ? messages[0]?.id ?? null : null,
				has_more: hasMore
			};
		},
		async createChatMessage(input) {
			const body = normalizeMessageBody(input.body).slice(0, MESSAGE_BODY_MAX);
			const clientMessageId = String(input.clientMessageId ?? "").trim().slice(0, 80) || null;
			const requestedCreatedAt = input.createdAt ? safeIso(input.createdAt) : null;
			const attachment = input.attachment && input.attachment.code ? {
				code: String(input.attachment.code).slice(0, 64),
				name: String(input.attachment.name ?? "lampiran").slice(0, 160),
				mime: String(input.attachment.mime ?? "application/octet-stream").slice(0, 120),
				size: Math.max(0, Math.floor(Number(input.attachment.size ?? 0) || 0))
			} : null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (clientMessageId) {
					const existing = store.chatMessages.find((message) => message.conversation_id === input.conversationId && message.client_message_id === clientMessageId);
					if (existing) return {
						message: existing,
						created: false
					};
				}
				const now = requestedCreatedAt || (/* @__PURE__ */ new Date()).toISOString();
				const message = {
					id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
					conversation_id: input.conversationId,
					sender: input.sender,
					sender_name: String(input.senderName ?? "").trim().slice(0, 80),
					body,
					client_message_id: clientMessageId,
					created_at: now,
					attachment
				};
				store.chatMessages = [...store.chatMessages, message].slice(-2e4);
				const conversation = store.chatConversations.find((row) => row.id === input.conversationId);
				if (conversation && (!requestedCreatedAt || now >= conversation.last_message_at)) {
					conversation.last_message_at = now;
					conversation.updated_at = (/* @__PURE__ */ new Date()).toISOString();
				}
				writeLocalStore(store);
				return {
					message,
					created: true
				};
			}
			return sql.transaction(async (tx) => {
				const rows = requestedCreatedAt ? await tx.query(`insert into chat_messages
               (conversation_id, sender, sender_name, body, client_message_id,
                attachment_code, attachment_name, attachment_mime, attachment_size, created_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz)
             on conflict (conversation_id, client_message_id)
               where client_message_id is not null do nothing
             returning *`, [
					input.conversationId,
					input.sender,
					String(input.senderName ?? "").trim().slice(0, 80),
					body,
					clientMessageId,
					attachment?.code ?? null,
					attachment?.name ?? null,
					attachment?.mime ?? null,
					attachment?.size ?? null,
					requestedCreatedAt
				]) : await tx.query(`insert into chat_messages
               (conversation_id, sender, sender_name, body, client_message_id,
                attachment_code, attachment_name, attachment_mime, attachment_size)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             on conflict (conversation_id, client_message_id)
               where client_message_id is not null do nothing
             returning *`, [
					input.conversationId,
					input.sender,
					String(input.senderName ?? "").trim().slice(0, 80),
					body,
					clientMessageId,
					attachment?.code ?? null,
					attachment?.name ?? null,
					attachment?.mime ?? null,
					attachment?.size ?? null
				]);
				if (!rows[0]) return {
					message: mapChatMessageRow((await tx.query(`select * from chat_messages
           where conversation_id::text = $1::text and client_message_id = $2 limit 1`, [input.conversationId, clientMessageId]))[0] ?? {}),
					created: false
				};
				if (requestedCreatedAt) await tx.query(`update chat_conversations
           set last_message_at = greatest(last_message_at, $2::timestamptz), updated_at = now()
           where id::text = $1::text`, [input.conversationId, requestedCreatedAt]);
				else await tx.query(`update chat_conversations
           set last_message_at = now(), updated_at = now()
           where id::text = $1::text`, [input.conversationId]);
				return {
					message: mapChatMessageRow(rows[0]),
					created: true
				};
			});
		},
		async markCustomerOrderMessagesRead(customerWa, viewer) {
			const wa = normalizeWA(customerWa);
			if (!wa) return 0;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const orderCodes = new Set((store.orders ?? []).filter((o) => normalizeWA(o.wa) === wa).map((o) => o.code));
				if (orderCodes.size === 0) return 0;
				const now = (/* @__PURE__ */ new Date()).toISOString();
				let updated = 0;
				for (const m of store.orderMessages ?? []) {
					if (!orderCodes.has(m.order_code)) continue;
					if (viewer === "studio" && m.sender === "customer" && !m.read_by_studio_at) {
						m.read_by_studio_at = now;
						updated += 1;
					}
					if (viewer === "customer" && m.sender === "studio" && !m.read_by_customer_at) {
						m.read_by_customer_at = now;
						updated += 1;
					}
				}
				if (updated > 0) writeLocalStore(store);
				return updated;
			}
			const col = viewer === "studio" ? "read_by_studio_at" : "read_by_customer_at";
			const targetSender = viewer === "studio" ? "customer" : "studio";
			return (await sql.query(`update order_messages m
       set ${col} = now()
       from orders o
       where m.order_code = o.code
         and o.wa = $1
         and m.sender = $2
         and m.${col} is null
       returning m.id`, [wa, targetSender])).length;
		},
		/**
		* Sinkronisasi idempoten dari `order_messages` ke percakapan terpadu
		* (`chat_conversations` / `chat_messages`) agar riwayat pesanan dan WhatsApp
		* tampil bersama di `/pesan` dan `/admin/pesan`. Baris cermin memakai
		* `client_message_id = 'ord-<id>'` sehingga tidak pernah dihitung ganda di badge.
		*/
		async syncOrderMessagesToChat(scope = {}) {
			const filterWa = scope.wa ? normalizeWA(scope.wa) : "";
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const ordersByCode = new Map((store.orders ?? []).map((o) => [o.code, o]));
				let inserted = 0;
				for (const m of store.orderMessages ?? []) {
					const order = ordersByCode.get(m.order_code);
					if (!order) continue;
					const wa = normalizeWA(order.wa);
					if (!wa || filterWa && wa !== filterWa) continue;
					const clientId = `ord-${String(m.id).slice(0, 70)}`;
					let conv = store.chatConversations.find((c) => c.customer_wa === wa);
					if (!conv) {
						const ts = safeIso(m.created_at);
						conv = {
							id: crypto.randomUUID(),
							customer_wa: wa,
							customer_name: String(order.name ?? "Pelanggan").trim().slice(0, 80) || "Pelanggan",
							subject: order.code,
							status: "open",
							last_message_at: ts,
							created_at: ts,
							updated_at: ts
						};
						store.chatConversations.push(conv);
						for (const member of [{
							member_type: "customer",
							member_ref: wa
						}, {
							member_type: "studio",
							member_ref: "studio"
						}]) store.chatMembers.push({
							conversation_id: conv.id,
							...member,
							last_read_at: (/* @__PURE__ */ new Date(0)).toISOString(),
							joined_at: ts
						});
					}
					if (store.chatMessages.some((cm) => cm.conversation_id === conv.id && cm.client_message_id === clientId)) continue;
					const ts = safeIso(m.created_at);
					store.chatMessages.push({
						id: `msg-ord-${m.id}`,
						conversation_id: conv.id,
						sender: m.sender === "studio" ? "studio" : "customer",
						sender_name: m.sender === "studio" ? "Studio in.torma" : String(order.name ?? "Pelanggan").trim().slice(0, 80) || "Pelanggan",
						body: String(m.body ?? ""),
						client_message_id: clientId,
						created_at: ts,
						attachment: m.attachment ?? null
					});
					if (ts > conv.last_message_at) {
						conv.last_message_at = ts;
						conv.updated_at = ts;
					}
					inserted += 1;
				}
				if (inserted > 0) writeLocalStore(store);
				return inserted;
			}
			const rows = await sql.query(`select m.id, m.order_code, m.sender, m.body, m.created_at,
              m.attachment_code, m.attachment_name, m.attachment_mime, m.attachment_size,
              o.wa, o.name as customer_name
       from order_messages m
       join orders o on o.code = m.order_code
       where ($1 = '' or o.wa = $1)
       order by m.created_at asc, m.id asc
       limit 200`, [filterWa]);
			let inserted = 0;
			const convByWa = /* @__PURE__ */ new Map();
			for (const row of rows) {
				const wa = normalizeWA(String(row.wa ?? ""));
				if (!wa) continue;
				const existingConv = convByWa.get(wa);
				const conv = existingConv ?? await this.getOrCreateChatConversation({
					customerWa: wa,
					customerName: String(row.customer_name ?? "Pelanggan"),
					subject: String(row.order_code ?? "")
				});
				if (!existingConv) convByWa.set(wa, conv);
				const clientId = `ord-${String(row.id).slice(0, 70)}`;
				const sender = row.sender === "studio" ? "studio" : "customer";
				const senderName = sender === "studio" ? "Studio in.torma" : String(row.customer_name ?? "Pelanggan").trim().slice(0, 80) || "Pelanggan";
				const createdIso = safeIso(row.created_at);
				if ((await sql.query(`insert into chat_messages
           (conversation_id, sender, sender_name, body, client_message_id,
            attachment_code, attachment_name, attachment_mime, attachment_size, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz)
         on conflict (conversation_id, client_message_id)
           where client_message_id is not null do nothing
         returning id`, [
					conv.id,
					sender,
					senderName,
					String(row.body ?? ""),
					clientId,
					row.attachment_code ? String(row.attachment_code) : null,
					row.attachment_name ? String(row.attachment_name) : null,
					row.attachment_mime ? String(row.attachment_mime) : null,
					row.attachment_size != null ? Number(row.attachment_size) || 0 : null,
					createdIso
				])).length > 0) {
					inserted += 1;
					await sql.query(`update chat_conversations
           set last_message_at = greatest(last_message_at, $2::timestamptz),
               updated_at = greatest(updated_at, $2::timestamptz)
           where id = $1`, [conv.id, createdIso]);
				}
			}
			return inserted;
		},
		async markChatConversationRead(conversationId, viewer) {
			const memberType = viewer.role === "admin" ? "studio" : "customer";
			const before = await this.getChatUnreadCount(conversationId, viewer);
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				const member = store.chatMembers.find((row) => row.conversation_id === conversationId && row.member_type === memberType && row.member_ref === viewer.ref);
				if (member) member.last_read_at = now;
				else store.chatMembers.push({
					conversation_id: conversationId,
					member_type: memberType,
					member_ref: viewer.ref,
					last_read_at: now,
					joined_at: now
				});
				if (viewer.role === "admin") {
					const metaRow = (store.waChatMeta ?? []).find((m) => m.conversation_id === conversationId);
					if (metaRow) metaRow.manual_unread = false;
				}
				writeLocalStore(store);
				return before;
			}
			await sql.query(`insert into chat_conversation_members
         (conversation_id, member_type, member_ref, last_read_at)
       values ($1, $2, $3, now())
       on conflict (conversation_id, member_type, member_ref)
       do update set last_read_at = now()`, [
				conversationId,
				memberType,
				viewer.ref
			]);
			if (viewer.role === "admin") try {
				await sql.query(`update wa_chat_meta set manual_unread = false, updated_at = now()
           where conversation_id = $1 and manual_unread = true`, [conversationId]);
			} catch {}
			return before;
		},
		async upsertWaChatMeta(conversationId, patch) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const list = Array.isArray(store.waChatMeta) ? [...store.waChatMeta] : [];
				let row = list.find((m) => m.conversation_id === conversationId);
				if (!row) {
					row = {
						conversation_id: conversationId,
						archived: false,
						muted_until: null,
						pinned: false,
						assigned_to: "",
						manual_unread: false,
						favorite: false,
						list_label: "",
						updated_at: now
					};
					list.push(row);
				}
				if (patch.archived !== void 0) row.archived = Boolean(patch.archived);
				if (patch.mutedUntil !== void 0) row.muted_until = patch.mutedUntil;
				if (patch.pinned !== void 0) row.pinned = Boolean(patch.pinned);
				if (patch.assignedTo !== void 0) row.assigned_to = String(patch.assignedTo).trim().slice(0, 60);
				if (patch.manualUnread !== void 0) row.manual_unread = Boolean(patch.manualUnread);
				if (patch.favorite !== void 0) row.favorite = Boolean(patch.favorite);
				if (patch.listLabel !== void 0) row.list_label = String(patch.listLabel).trim().slice(0, 40);
				row.updated_at = now;
				store.waChatMeta = list;
				writeLocalStore(store);
				return row;
			}
			const existingRows = await sql.query("select * from wa_chat_meta where conversation_id = $1 limit 1", [conversationId]);
			const prev = existingRows[0] ? mapWaChatMetaRow(existingRows[0]) : null;
			const nextArchived = patch.archived !== void 0 ? Boolean(patch.archived) : prev?.archived ?? false;
			const nextMuted = patch.mutedUntil !== void 0 ? patch.mutedUntil : prev?.muted_until ?? null;
			const nextPinned = patch.pinned !== void 0 ? Boolean(patch.pinned) : prev?.pinned ?? false;
			const nextAssigned = patch.assignedTo !== void 0 ? String(patch.assignedTo).trim().slice(0, 60) : prev?.assigned_to ?? "";
			const nextManualUnread = patch.manualUnread !== void 0 ? Boolean(patch.manualUnread) : prev?.manual_unread ?? false;
			const nextFavorite = patch.favorite !== void 0 ? Boolean(patch.favorite) : prev?.favorite ?? false;
			const nextListLabel = patch.listLabel !== void 0 ? String(patch.listLabel).trim().slice(0, 40) : prev?.list_label ?? "";
			return mapWaChatMetaRow((await sql.query(`insert into wa_chat_meta
         (conversation_id, archived, muted_until, pinned, assigned_to, manual_unread, favorite, list_label, updated_at)
       values ($1, $2, $3::timestamptz, $4, $5, $6, $7, $8, now())
       on conflict (conversation_id) do update set
         archived = excluded.archived,
         muted_until = excluded.muted_until,
         pinned = excluded.pinned,
         assigned_to = excluded.assigned_to,
         manual_unread = excluded.manual_unread,
         favorite = excluded.favorite,
         list_label = excluded.list_label,
         updated_at = now()
       returning *`, [
				conversationId,
				nextArchived,
				nextMuted,
				nextPinned,
				nextAssigned,
				nextManualUnread,
				nextFavorite,
				nextListLabel
			]))[0] ?? {});
		},
		async clearChatMessages(conversationId) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = store.chatMessages.length;
				store.chatMessages = store.chatMessages.filter((m) => m.conversation_id !== conversationId);
				store.waMessageMeta = (store.waMessageMeta ?? []).filter((m) => m.conversation_id !== conversationId);
				writeLocalStore(store);
				return before - store.chatMessages.length;
			}
			const deleted = await sql.query("delete from chat_messages where conversation_id::text = $1::text returning id", [conversationId]);
			await sql.query("delete from wa_message_meta where conversation_id = $1", [conversationId]);
			return deleted.length;
		},
		async deleteChatConversation(conversationId) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = store.chatConversations.length;
				store.chatConversations = store.chatConversations.filter((c) => c.id !== conversationId);
				store.chatMessages = store.chatMessages.filter((m) => m.conversation_id !== conversationId);
				store.chatMembers = store.chatMembers.filter((m) => m.conversation_id !== conversationId);
				store.waMessageMeta = (store.waMessageMeta ?? []).filter((m) => m.conversation_id !== conversationId);
				store.waChatMeta = (store.waChatMeta ?? []).filter((m) => m.conversation_id !== conversationId);
				writeLocalStore(store);
				return store.chatConversations.length < before;
			}
			await sql.query("delete from wa_message_meta where conversation_id = $1", [conversationId]);
			await sql.query("delete from wa_chat_meta where conversation_id = $1", [conversationId]);
			return (await sql.query("delete from chat_conversations where id::text = $1::text returning id", [conversationId])).length > 0;
		},
		async createNotification(input) {
			const recipientRef = input.recipientType === "customer" ? normalizeWA(input.recipientRef) : input.recipientRef;
			const title = String(input.title ?? "").trim().slice(0, 160);
			const body = String(input.body ?? "").trim().slice(0, 500);
			const dedupeKey = String(input.dedupeKey ?? "").trim().slice(0, 200) || null;
			if (!recipientRef || !title) throw new Error("Notifikasi membutuhkan penerima dan judul.");
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				if (dedupeKey) {
					const existing = store.notifications.find((row) => row.dedupe_key === dedupeKey);
					if (existing) return {
						notification: existing,
						created: false
					};
				}
				const notification = {
					id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
					recipient_type: input.recipientType,
					recipient_ref: recipientRef,
					kind: input.kind,
					title,
					body,
					resource_type: input.resourceType ?? null,
					resource_id: input.resourceId ?? null,
					dedupe_key: dedupeKey,
					read_at: null,
					created_at: (/* @__PURE__ */ new Date()).toISOString()
				};
				store.notifications = [notification, ...store.notifications].slice(0, 2e4);
				writeLocalStore(store);
				return {
					notification,
					created: true
				};
			}
			const rows = await sql.query(`insert into notifications
         (recipient_type, recipient_ref, kind, title, body, resource_type, resource_id, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (dedupe_key) where dedupe_key is not null do nothing
       returning *`, [
				input.recipientType,
				recipientRef,
				input.kind,
				title,
				body,
				input.resourceType ?? null,
				input.resourceId ?? null,
				dedupeKey
			]);
			if (rows[0]) return {
				notification: mapNotificationRow(rows[0]),
				created: true
			};
			return {
				notification: mapNotificationRow((await sql.query("select * from notifications where dedupe_key = $1 limit 1", [dedupeKey]))[0] ?? {}),
				created: false
			};
		},
		async listNotifications(recipientType, recipientRef, options = {}) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const max = Math.max(1, Math.min(50, Math.floor(options.limit ?? 20)));
			const before = String(options.beforeId ?? "").trim();
			const sql = await getReadySql();
			if (!sql) {
				const ordered = readLocalStore().notifications.filter((row) => row.recipient_type === recipientType && row.recipient_ref === ref).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
				const start = before ? (() => {
					const index = ordered.findIndex((row) => row.id === before);
					return index < 0 ? ordered.length : index + 1;
				})() : 0;
				const items = ordered.slice(start, start + max);
				return {
					items,
					next_cursor: start + max < ordered.length ? items[items.length - 1]?.id ?? null : null,
					has_more: start + max < ordered.length,
					unread: ordered.filter((row) => !row.read_at).length
				};
			}
			const beforeNumeric = /^\d+$/.test(before) ? before : null;
			const rows = await sql.query(`select * from notifications
       where recipient_type = $1 and recipient_ref = $2
         and ($3::bigint is null or id < $3::bigint)
       order by id desc limit $4`, [
				recipientType,
				ref,
				beforeNumeric,
				max + 1
			]);
			const unreadRows = await sql.query(`select count(*)::int as total from notifications
       where recipient_type = $1 and recipient_ref = $2 and read_at is null`, [recipientType, ref]);
			const hasMore = rows.length > max;
			const items = rows.slice(0, max).map((row) => mapNotificationRow(row));
			return {
				items,
				next_cursor: hasMore ? items[items.length - 1]?.id ?? null : null,
				has_more: hasMore,
				unread: Number(unreadRows[0]?.total ?? 0)
			};
		},
		async getUnreadNotificationCount(recipientType, recipientRef) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const sql = await getReadySql();
			if (!sql) return readLocalStore().notifications.filter((row) => row.recipient_type === recipientType && row.recipient_ref === ref && !row.read_at).length;
			const rows = await sql.query(`select count(*)::int as total from notifications
       where recipient_type = $1 and recipient_ref = $2 and read_at is null`, [recipientType, ref]);
			return Number(rows[0]?.total ?? 0);
		},
		async markNotificationRead(id, recipientType, recipientRef) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const found = store.notifications.find((row) => row.id === id && row.recipient_type === recipientType && row.recipient_ref === ref);
				if (!found) return false;
				if (!found.read_at) {
					found.read_at = (/* @__PURE__ */ new Date()).toISOString();
					writeLocalStore(store);
				}
				return true;
			}
			return (await sql.query(`update notifications set read_at = coalesce(read_at, now())
       where id = $1 and recipient_type = $2 and recipient_ref = $3
       returning id`, [
				id,
				recipientType,
				ref
			])).length > 0;
		},
		async markAllNotificationsRead(recipientType, recipientRef) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				let updated = 0;
				for (const row of store.notifications) if (row.recipient_type === recipientType && row.recipient_ref === ref && !row.read_at) {
					row.read_at = now;
					updated += 1;
				}
				if (updated > 0) writeLocalStore(store);
				return updated;
			}
			return (await sql.query(`update notifications set read_at = now()
       where recipient_type = $1 and recipient_ref = $2 and read_at is null
       returning id`, [recipientType, ref])).length;
		},
		async markChatNotificationsRead(conversationId, recipientType, recipientRef) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const now = (/* @__PURE__ */ new Date()).toISOString();
				let updated = 0;
				for (const row of store.notifications) if (row.recipient_type === recipientType && row.recipient_ref === ref && row.resource_type === "chat" && row.resource_id === conversationId && !row.read_at) {
					row.read_at = now;
					updated += 1;
				}
				if (updated > 0) writeLocalStore(store);
				return updated;
			}
			return (await sql.query(`update notifications set read_at = now()
       where recipient_type = $1 and recipient_ref = $2
         and resource_type = 'chat' and resource_id = $3 and read_at is null
       returning id`, [
				recipientType,
				ref,
				conversationId
			])).length;
		},
		async getNotificationPreferences(recipientType, recipientRef) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const defaults = {
				in_app_enabled: true,
				push_enabled: true,
				quiet_hours_enabled: false,
				quiet_start: "21:00",
				quiet_end: "07:00",
				timezone: "Asia/Jakarta"
			};
			const sql = await getReadySql();
			if (!sql) {
				const found = readLocalStore().notificationPreferences.find((row) => row.recipient_type === recipientType && row.recipient_ref === ref);
				return {
					in_app_enabled: found?.in_app_enabled ?? defaults.in_app_enabled,
					push_enabled: found?.push_enabled ?? defaults.push_enabled,
					quiet_hours_enabled: found?.quiet_hours_enabled ?? defaults.quiet_hours_enabled,
					quiet_start: found?.quiet_start ?? defaults.quiet_start,
					quiet_end: found?.quiet_end ?? defaults.quiet_end,
					timezone: found?.timezone ?? defaults.timezone
				};
			}
			const row = (await sql.query(`select in_app_enabled, push_enabled,
              quiet_hours_enabled, quiet_start, quiet_end, timezone
       from notification_preferences
       where recipient_type = $1 and recipient_ref = $2`, [recipientType, ref]))[0];
			return {
				in_app_enabled: row?.in_app_enabled ?? defaults.in_app_enabled,
				push_enabled: row?.push_enabled ?? defaults.push_enabled,
				quiet_hours_enabled: row?.quiet_hours_enabled ?? defaults.quiet_hours_enabled,
				quiet_start: String(row?.quiet_start ?? defaults.quiet_start),
				quiet_end: String(row?.quiet_end ?? defaults.quiet_end),
				timezone: String(row?.timezone ?? defaults.timezone)
			};
		},
		async saveNotificationPreferences(recipientType, recipientRef, preferences) {
			const ref = recipientType === "customer" ? normalizeWA(recipientRef) : recipientRef;
			const previous = await this.getNotificationPreferences(recipientType, recipientRef);
			const next = {
				in_app_enabled: Boolean(preferences.in_app_enabled),
				push_enabled: Boolean(preferences.push_enabled),
				quiet_hours_enabled: Boolean(preferences.quiet_hours_enabled),
				quiet_start: parseClock(preferences.quiet_start) ? preferences.quiet_start : previous.quiet_start,
				quiet_end: parseClock(preferences.quiet_end) ? preferences.quiet_end : previous.quiet_end,
				timezone: isValidTimezone(preferences.timezone) ? preferences.timezone : previous.timezone
			};
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const existing = store.notificationPreferences.find((row) => row.recipient_type === recipientType && row.recipient_ref === ref);
				if (existing) Object.assign(existing, next, { updated_at: (/* @__PURE__ */ new Date()).toISOString() });
				else store.notificationPreferences.push({
					recipient_type: recipientType,
					recipient_ref: ref,
					...next,
					updated_at: (/* @__PURE__ */ new Date()).toISOString()
				});
				writeLocalStore(store);
				return next;
			}
			await sql.query(`insert into notification_preferences
         (recipient_type, recipient_ref, in_app_enabled, push_enabled,
          quiet_hours_enabled, quiet_start, quiet_end, timezone, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (recipient_type, recipient_ref) do update set
         in_app_enabled = excluded.in_app_enabled,
         push_enabled = excluded.push_enabled,
         quiet_hours_enabled = excluded.quiet_hours_enabled,
         quiet_start = excluded.quiet_start,
         quiet_end = excluded.quiet_end,
         timezone = excluded.timezone,
         updated_at = now()`, [
				recipientType,
				ref,
				next.in_app_enabled,
				next.push_enabled,
				next.quiet_hours_enabled,
				next.quiet_start,
				next.quiet_end,
				next.timezone
			]);
			return next;
		},
		async savePushSubscription(input) {
			const now = (/* @__PURE__ */ new Date()).toISOString();
			const customerWa = input.role === "customer" ? normalizeWA(input.customerWa ?? "") || null : null;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const existing = store.pushSubscriptions.find((s) => s.endpoint === input.endpoint);
				const record = {
					endpoint: input.endpoint,
					p256dh: input.p256dh,
					auth: input.auth,
					role: input.role,
					customer_wa: customerWa,
					user_agent: String(input.userAgent ?? "").slice(0, 300),
					created_at: existing?.created_at ?? now,
					updated_at: now
				};
				store.pushSubscriptions = [record, ...store.pushSubscriptions.filter((s) => s.endpoint !== input.endpoint)].slice(0, 2e3);
				writeLocalStore(store);
				return record;
			}
			await sql.query(`insert into push_subscriptions (endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, now(), now())
       on conflict (endpoint) do update set
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         role = excluded.role,
         customer_wa = excluded.customer_wa,
         user_agent = excluded.user_agent,
         updated_at = now()`, [
				input.endpoint,
				input.p256dh,
				input.auth,
				input.role,
				customerWa,
				String(input.userAgent ?? "").slice(0, 300)
			]);
			return {
				endpoint: input.endpoint,
				p256dh: input.p256dh,
				auth: input.auth,
				role: input.role,
				customer_wa: customerWa,
				user_agent: String(input.userAgent ?? "").slice(0, 300),
				created_at: now,
				updated_at: now
			};
		},
		async getPushSubscriptions(role, customerWa) {
			const cleanWa = role === "customer" ? normalizeWA(customerWa ?? "") : "";
			if (role === "customer" && !cleanWa) return [];
			const sql = await getReadySql();
			if (!sql) return readLocalStore().pushSubscriptions.filter((s) => s.role === role && (role === "admin" || s.customer_wa === cleanWa));
			return (await sql.query(role === "customer" ? `select endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at
           from push_subscriptions where role = $1 and customer_wa = $2
           order by updated_at desc limit 2000` : `select endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at
           from push_subscriptions where role = $1 order by updated_at desc limit 2000`, role === "customer" ? [role, cleanWa] : [role])).map((row) => ({
				endpoint: String(row.endpoint),
				p256dh: String(row.p256dh),
				auth: String(row.auth),
				role: row.role === "admin" ? "admin" : "customer",
				customer_wa: row.customer_wa ? String(row.customer_wa) : null,
				user_agent: String(row.user_agent ?? ""),
				created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
				updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString()
			}));
		},
		async deletePushSubscription(endpoint, role, customerWa) {
			const cleanEndpoint = String(endpoint ?? "").trim();
			if (!cleanEndpoint) return 0;
			const cleanWa = role === "customer" ? normalizeWA(customerWa ?? "") : "";
			if (role === "customer" && !cleanWa) return 0;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = store.pushSubscriptions.length;
				store.pushSubscriptions = store.pushSubscriptions.filter((s) => {
					if (s.endpoint !== cleanEndpoint) return true;
					if (role && s.role !== role) return true;
					if (role === "customer" && s.customer_wa !== cleanWa) return true;
					return false;
				});
				const removed = before - store.pushSubscriptions.length;
				if (removed > 0) writeLocalStore(store);
				return removed;
			}
			const clauses = ["endpoint = $1"];
			const params = [cleanEndpoint];
			if (role) {
				params.push(role);
				clauses.push(`role = $${params.length}`);
			}
			if (role === "customer") {
				params.push(cleanWa);
				clauses.push(`customer_wa = $${params.length}`);
			}
			return (await sql.query(`delete from push_subscriptions where ${clauses.join(" and ")} returning endpoint`, params)).length;
		},
		async countPushSubscriptions(role) {
			const sql = await getReadySql();
			if (!sql) return readLocalStore().pushSubscriptions.filter((s) => s.role === role).length;
			const rows = await sql.query(`select count(*)::int as total from push_subscriptions where role = $1`, [role]);
			return Number(rows[0]?.total ?? 0);
		},
		async enqueueWaOutbox(to, content, idempotencyKey, ok, err) {
			const sql = await getReadySql();
			if (!sql) return;
			await sql.query(`insert into wa_outbox (to_number, content, status, attempts, last_error, idempotency_key, sent_at)
         values ($1, $2, $3, 1, $4, $5, $6)
         on conflict (idempotency_key) where idempotency_key is not null do nothing`, [
				to,
				content.slice(0, 4e3),
				ok ? "sent" : "pending",
				err ? err.slice(0, 500) : null,
				idempotencyKey,
				ok ? (/* @__PURE__ */ new Date()).toISOString() : null
			]).catch(() => void 0);
		},
		async enqueueQuietPush(record) {
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const queue = store.quietPushQueue ?? [];
				const previous = queue.find((r) => r.recipient_type === record.recipient_type && r.recipient_ref === record.recipient_ref && r.tag === record.tag);
				store.quietPushQueue = [...queue.filter((r) => !(r.recipient_type === record.recipient_type && r.recipient_ref === record.recipient_ref && r.tag === record.tag)), {
					...record,
					suppressed_count: (previous?.suppressed_count ?? 0) + record.suppressed_count
				}].slice(-500);
				writeLocalStore(store);
				return;
			}
			await sql.query(`insert into quiet_push_queue
           (recipient_type, recipient_ref, title, body, url, tag, suppressed_count, next_attempt_at)
         values ($1, $2, $3, $4, $5, $6, 1, $7)
         on conflict (recipient_type, recipient_ref, tag) do update set
           title = excluded.title,
           body = excluded.body,
           url = excluded.url,
           suppressed_count = quiet_push_queue.suppressed_count + 1,
           next_attempt_at = excluded.next_attempt_at`, [
				record.recipient_type,
				record.recipient_ref,
				record.title.slice(0, 120),
				record.body.slice(0, 500),
				record.url.slice(0, 300),
				record.tag,
				record.next_attempt_at
			]).catch(() => void 0);
		},
		/**
		* Tunda entri yang sudah ada tanpa mengubah isi atau `suppressed_count`.
		* Dipakai saat jam tenang ternyata belum berakhir.
		*/
		async deferQuietPush(entries, nextAttemptAt) {
			if (entries.length === 0) return 0;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				let changed = 0;
				store.quietPushQueue = (store.quietPushQueue ?? []).map((r) => {
					if (!entries.some((e) => e.recipient_type === r.recipient_type && e.recipient_ref === r.recipient_ref && e.tag === r.tag)) return r;
					changed += 1;
					return {
						...r,
						next_attempt_at: nextAttemptAt
					};
				});
				if (changed > 0) writeLocalStore(store);
				return changed;
			}
			let changed = 0;
			for (const entry of entries) {
				const rows = await sql.query(`update quiet_push_queue
            set next_attempt_at = $4
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning id`, [
					entry.recipient_type,
					entry.recipient_ref,
					entry.tag,
					nextAttemptAt
				]);
				changed += rows.length;
			}
			return changed;
		},
		async listDueQuietPush(now, limit = 50) {
			const sql = await getReadySql();
			if (!sql) return (readLocalStore().quietPushQueue ?? []).filter((r) => new Date(r.next_attempt_at).getTime() <= now.getTime()).sort((a, b) => a.next_attempt_at.localeCompare(b.next_attempt_at)).slice(0, limit);
			return (await sql.query(`select recipient_type, recipient_ref, title, body, url, tag, suppressed_count, next_attempt_at
         from quiet_push_queue
        where next_attempt_at <= $1
        order by next_attempt_at asc
        limit $2`, [now.toISOString(), limit])).map((row) => ({
				recipient_type: row.recipient_type === "admin" ? "admin" : "customer",
				recipient_ref: String(row.recipient_ref),
				title: String(row.title),
				body: String(row.body),
				url: String(row.url),
				tag: String(row.tag),
				suppressed_count: Number(row.suppressed_count ?? 1),
				attempts: Number(row.attempts ?? 0),
				next_attempt_at: new Date(String(row.next_attempt_at)).toISOString()
			}));
		},
		/**
		* Catat percobaan kirim yang gagal. Entri tetap disimpan supaya bisa dicoba
		* lagi, tetapi `attempts` dinaikkan agar antrean tidak berputar tanpa akhir
		* ketika endpoint-nya memang mati permanen (`drainQuietQueue` membuangnya
		* setelah beberapa percobaan).
		*/
		async markQuietPushFailed(entries, retryAt) {
			if (entries.length === 0) return 0;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				let changed = 0;
				store.quietPushQueue = (store.quietPushQueue ?? []).map((r) => {
					if (!entries.some((e) => e.recipient_type === r.recipient_type && e.recipient_ref === r.recipient_ref && e.tag === r.tag)) return r;
					changed += 1;
					return {
						...r,
						attempts: (r.attempts ?? 0) + 1,
						next_attempt_at: retryAt
					};
				});
				if (changed > 0) writeLocalStore(store);
				return changed;
			}
			let changed = 0;
			for (const entry of entries) {
				const rows = await sql.query(`update quiet_push_queue
            set attempts = attempts + 1, next_attempt_at = $4
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning id`, [
					entry.recipient_type,
					entry.recipient_ref,
					entry.tag,
					retryAt
				]);
				changed += rows.length;
			}
			return changed;
		},
		async deleteQuietPush(entries) {
			if (entries.length === 0) return 0;
			const sql = await getReadySql();
			if (!sql) {
				const store = readLocalStore();
				const before = (store.quietPushQueue ?? []).length;
				store.quietPushQueue = (store.quietPushQueue ?? []).filter((r) => !entries.some((e) => e.recipient_type === r.recipient_type && e.recipient_ref === r.recipient_ref && e.tag === r.tag));
				const removed = before - store.quietPushQueue.length;
				if (removed > 0) writeLocalStore(store);
				return removed;
			}
			let removed = 0;
			for (const entry of entries) {
				const rows = await sql.query(`delete from quiet_push_queue
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning tag`, [
					entry.recipient_type,
					entry.recipient_ref,
					entry.tag
				]);
				removed += rows.length;
			}
			return removed;
		}
	};
}));
// server/lib/vapid.ts
/**
* Kunci VAPID untuk Web Push.
*
* Urutan sumber, dari yang paling otoritatif:
* 1. Variabel lingkungan (`VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`) — bila pemilik
*    produk ingin memegang kendali penuh atau memutar ulang kunci.
* 2. Rahasia yang tersimpan di database (`app_settings.vapid_keys`).
* 3. Dibuat baru dan disimpan — hanya sekali, lalu dipakai selamanya.
*
* Langkah 2–3 ada supaya Web Push bisa hidup tanpa menyetel env di Vercel.
* Kunci harus **stabil**: langganan push yang dibuat browser terikat pada kunci
* publik saat pendaftaran, jadi kunci yang berubah-ubah akan membuat semua
* langganan lama gagal (403 dari layanan push).
*
* Kunci privat tidak pernah keluar dari server.
*/
init_env();
init_store();
var SECRET_KEY = "vapid_keys";
var cached = null;
var inflight = null;
function generatePair() {
	const ecdh = crypto.createECDH("prime256v1");
	ecdh.generateKeys();
	return {
		publicKey: ecdh.getPublicKey("base64url"),
		privateKey: ecdh.getPrivateKey("base64url")
	};
}
function isValidPair(value) {
	if (!value || typeof value !== "object") return false;
	const pair = value;
	return typeof pair.publicKey === "string" && pair.publicKey.length >= 40 && typeof pair.privateKey === "string" && pair.privateKey.length >= 20;
}
/** Subjek VAPID wajib `mailto:` atau URL http(s). */
function subjectFor(siteUrl) {
	const configured = (process.env.VAPID_SUBJECT || "").trim();
	if (configured) return configured;
	try {
		return `mailto:admin@${new URL(siteUrl).hostname}`;
	} catch {
		return "mailto:admin@localhost";
	}
}
async function load() {
	const env = getEnv();
	const subject = subjectFor(env.siteUrl);
	if (env.vapidConfigured) return {
		publicKey: env.vapidPublicKey,
		privateKey: env.vapidPrivateKey,
		subject,
		source: "env"
	};
	try {
		const raw = await storeRepo.getOrCreateSecret(SECRET_KEY, () => JSON.stringify(generatePair()));
		const parsed = JSON.parse(raw);
		if (!isValidPair(parsed)) {
			logger.warn("push", {
				msg: "stored vapid keys invalid",
				fields: { key: SECRET_KEY }
			});
			return null;
		}
		return {
			publicKey: parsed.publicKey,
			privateKey: parsed.privateKey,
			subject,
			source: "database"
		};
	} catch (err) {
		logger.warn("push", {
			msg: "vapid key provisioning failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return null;
	}
}
/**
* Kunci VAPID yang aktif, atau `null` bila tidak bisa disiapkan.
* Hasil di-cache per proses; pemanggilan bersamaan berbagi satu promise.
*/
async function resolveVapidKeys() {
	if (cached) return cached;
	if (!inflight) inflight = load().then((keys) => {
		if (keys) cached = keys;
		return keys;
	}).finally(() => {
		inflight = null;
	});
	return inflight;
}
// server/gateways/push.ts
/**
* Web Push (VAPID) — notifikasi yang tetap masuk saat tab/aplikasi ditutup.
* Kunci privat hanya hidup di server; browser hanya menerima kunci publik.
*/
var configuration = null;
async function ensureConfiguration() {
	if (configuration) return configuration;
	const keys = await resolveVapidKeys();
	if (!keys) {
		configuration = {
			ok: false,
			error: "Kunci VAPID belum bisa disiapkan di server."
		};
		return configuration;
	}
	try {
		webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
		configuration = {
			ok: true,
			keys
		};
	} catch (err) {
		const message = err instanceof Error ? err.message : "Konfigurasi VAPID tidak valid.";
		logger.warn("push", {
			msg: "vapid configuration failed",
			fields: { error: message.slice(0, 200) }
		});
		configuration = {
			ok: false,
			error: message
		};
	}
	return configuration;
}
async function isPushConfigured() {
	return (await ensureConfiguration()).ok;
}
/** Kunci publik + status, dipakai endpoint status agar tidak memanggil dua kali. */
async function getPushConfigState() {
	const config = await ensureConfiguration();
	return {
		configured: config.ok,
		publicKey: config.ok ? config.keys?.publicKey ?? "" : "",
		error: config.error
	};
}
function subscriptionFor(record) {
	return {
		endpoint: record.endpoint,
		keys: {
			p256dh: record.p256dh,
			auth: record.auth
		}
	};
}
function payloadFor(payload) {
	const url = payload.url?.startsWith("/") ? payload.url : "/";
	return JSON.stringify({
		title: payload.title.slice(0, 120),
		body: payload.body.slice(0, 500),
		url,
		tag: payload.tag?.slice(0, 80) || "in-torma",
		icon: payload.icon || "/pwa-192x192.png",
		badge: payload.badge || "/pwa-192x192.png",
		requireInteraction: Boolean(payload.requireInteraction),
		timestamp: Date.now(),
		data: {
			...payload.data,
			url
		}
	});
}
/** Kirim ke banyak langganan; endpoint yang mati (404/410) otomatis dibuang oleh pemanggil. */
async function deliverPush(records, payload) {
	const config = await ensureConfiguration();
	if (!config.ok) return {
		configured: false,
		sent: 0,
		removed: 0,
		failed: 0,
		error: config.error
	};
	if (records.length === 0) return {
		configured: true,
		sent: 0,
		removed: 0,
		failed: 0
	};
	const body = payloadFor(payload);
	const dead = [];
	let sent = 0;
	let failed = 0;
	let lastError = "";
	await Promise.all(records.map(async (record) => {
		try {
			await webpush.sendNotification(subscriptionFor(record), body, {
				TTL: 43200,
				urgency: "high"
			});
			sent += 1;
		} catch (err) {
			const statusCode = Number(err.statusCode ?? 0);
			if (statusCode === 404 || statusCode === 410) {
				dead.push(record.endpoint);
				return;
			}
			failed += 1;
			lastError = err instanceof Error ? err.message : "Gagal mengirim notifikasi.";
			logger.warn("push", {
				msg: "push delivery failed",
				fields: {
					statusCode,
					error: lastError.slice(0, 200)
				}
			});
		}
	}));
	return {
		configured: true,
		sent,
		removed: dead.length,
		failed,
		deadEndpoints: dead,
		error: failed > 0 ? lastError.slice(0, 300) : void 0
	};
}
// src/lib/capacity.ts
/** Status yang masih memakan kapasitas produksi. */
var ACTIVE_STATUSES = [
	"menunggu",
	"dikerjakan",
	"revisi"
];
var DAY_MS = 864e5;
function startOfDay(date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
function parseDate(value) {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}
function round(value, digits = 2) {
	const factor = 10 ** digits;
	return Math.round(value * factor) / factor;
}
/**
* Ringkas beban studio dari daftar pesanan.
*
* Definisi metrik dibuat saling lepas:
* - overdue  : tenggat sudah lewat
* - dueToday : tenggat hari ini tetapi belum lewat
* - dueSoon  : tenggat besok sampai 3 hari ke depan
* Backlog memakai kapasitas harian yang direncanakan; laju penyelesaian
* nyata ditampilkan terpisah agar selisih rencana vs realisasi terlihat.
*/
function studioCapacity(orders, options = {}) {
	const now = options.now ?? /* @__PURE__ */ new Date();
	const dailyCapacity = Math.max(1, options.dailyCapacity ?? 6);
	const lookbackDays = Math.max(1, options.lookbackDays ?? 14);
	const tomorrowStart = startOfDay(now).getTime() + DAY_MS;
	const soonEnd = tomorrowStart + 3 * DAY_MS;
	const historyStart = now.getTime() - lookbackDays * DAY_MS;
	let active = 0;
	let overdue = 0;
	let dueToday = 0;
	let dueSoon = 0;
	let completedRecent = 0;
	for (const order of orders) if (ACTIVE_STATUSES.includes(order.status)) {
		active += 1;
		const deadline = parseDate(order.deadline_at);
		if (deadline) {
			const time = deadline.getTime();
			if (time < now.getTime()) overdue += 1;
			else if (time < tomorrowStart) dueToday += 1;
			else if (time < soonEnd) dueSoon += 1;
		}
	} else if (order.status === "selesai") {
		const finished = parseDate(order.updated_at ?? order.created_at);
		if (finished && finished.getTime() >= historyStart) completedRecent += 1;
	}
	const throughputPerDay = round(completedRecent / lookbackDays, 2);
	const loadPercent = Math.min(999, Math.round(active / dailyCapacity * 100));
	const tone = loadPercent < 60 ? "tenang" : loadPercent <= 100 ? "seimbang" : "padat";
	const belowPlan = completedRecent > 0 && throughputPerDay < dailyCapacity * .6;
	return {
		active,
		overdue,
		dueToday,
		dueSoon,
		completedRecent,
		throughputPerDay,
		backlogDays: round(active / dailyCapacity, 1),
		loadPercent,
		tone,
		belowPlan,
		updatedAt: now.toISOString()
	};
}
var MAX_COUNT_PIECES = 1e4;
/** Opsi tarif untuk grup select_type 'count' (opsi aktif pertama). */
function countGroupOption(group) {
	return group.options.find((o) => o.active !== false);
}
/** Jumlah pcs gratis per pesanan untuk grup 'count'. */
function countGroupFree(option) {
	return Math.max(0, Math.floor(Number(option?.free_qty ?? 0)));
}
/**
* Membaca rincian grup 'breakdown' (mis. jumlah pcs per ukuran). Nilai tersimpan sebagai
* "kode:jumlah" (mis. "m:3"). Jika belum pernah diisi (undefined), dipakai opsi default dengan 1 pcs.
* Daftar kosong berarti semua jumlah 0 dan dikembalikan sebagai peta kosong.
* Mengembalikan peta kode → jumlah, atau pesan error.
*/
function parseBreakdown(group, values) {
	const active = group.options.filter((o) => o.active !== false);
	if (values === void 0) {
		const def = active.find((o) => o.is_default) ?? active[0];
		return def ? { [def.code]: 1 } : `Isi ${group.label.toLowerCase()} terlebih dahulu.`;
	}
	const counts = {};
	for (const entry of values) {
		const [code, raw] = entry.split(":");
		if (!active.some((o) => o.code === code) || code in counts) return `Pilihan ${group.label.toLowerCase()} tidak valid.`;
		if (!/^\d+$/.test(raw ?? "") || Number(raw) > 1e4) return `Jumlah per pilihan ${group.label.toLowerCase()} harus bilangan bulat 0–${MAX_COUNT_PIECES}.`;
		counts[code] = Number(raw);
	}
	return counts;
}
function countDetail(free, count, chargeable, price) {
	if (chargeable === 0) return `Gratis, ${free} pcs pertama`;
	if (free === 0) return `${count} pcs × ${rupiah(price)}`;
	return `${free} pcs pertama gratis · ${chargeable} pcs × ${rupiah(price)}`;
}
function toNumber(value) {
	if (value === null || value === void 0 || value === "") return NaN;
	return Number(String(value).replace(/[^\d.,]/g, "").replace(",", "."));
}
function round2(value) {
	return Math.round(value * 100) / 100;
}
function normalizeSelection(selected) {
	const out = {};
	if (!selected) return out;
	for (const [key, value] of Object.entries(selected)) out[key] = Array.from(new Set((Array.isArray(value) ? value : value ? [value] : []).filter((v) => typeof v === "string" && v.length > 0)));
	return out;
}
function emptyQuote(unit, error) {
	return {
		price: null,
		subtotal: null,
		qty: null,
		unitRate: null,
		area: null,
		unit,
		lines: [],
		options: [],
		snapshot: null,
		error
	};
}
function optionDeltaDetail(option, mode, unit) {
	if (option.delta_basis === "order" || mode === "flat") return option.price_delta === 0 ? "Termasuk" : `+${rupiah(option.price_delta)} sekali`;
	const suffix = mode === "area" ? "/m²" : `/${unit}`;
	return option.price_delta === 0 ? "Termasuk" : `+${rupiah(option.price_delta)}${suffix}`;
}
function calculateQuote(service, input = {}) {
	const mode = service.pricing_model ?? "flat";
	const unit = service.unit_label || (mode === "area" ? "m²" : "unit");
	const rate = Number(service.price_from ?? 0);
	const groups = service.option_groups ?? [];
	const selected = normalizeSelection(input.selected);
	let multiplier = 1;
	let qty = null;
	let area = null;
	let width = null;
	let height = null;
	const breakdownGroup = groups.find((g) => g.select_type === "breakdown");
	let breakdownCounts = null;
	if (breakdownGroup) {
		const parsed = parseBreakdown(breakdownGroup, selected[breakdownGroup.code]);
		if (typeof parsed === "string") return emptyQuote(unit, parsed);
		breakdownCounts = parsed;
	}
	if (mode === "area") {
		width = toNumber(input.widthCm);
		height = toNumber(input.heightCm);
		if (!Number.isFinite(width) || width <= 0) return emptyQuote(unit, "Isi lebar dalam cm (contoh: 300).");
		if (!Number.isFinite(height) || height <= 0) return emptyQuote(unit, "Isi tinggi dalam cm (contoh: 100).");
		if (width > 2e3 || height > 2e3) return emptyQuote(unit, "Ukuran maksimal 2000 cm (20 meter) per sisi.");
		const minArea = Math.max(.01, Number(service.min_area_m2 ?? 1));
		area = round2(width * height / 1e4);
		multiplier = Math.max(minArea, area);
		qty = round2(multiplier);
	} else if (mode === "per_unit") {
		qty = breakdownCounts ? Object.values(breakdownCounts).reduce((sum, n) => sum + n, 0) : toNumber(input.qty);
		const minQty = Number(service.min_qty ?? 1);
		const maxQty = Number(service.max_qty ?? 1e4);
		if (!Number.isFinite(qty) || qty <= 0) return emptyQuote(unit, breakdownCounts ? "Isi rincian minimal 1 pcs." : `Isi jumlah dalam ${unit}.`);
		if (qty < minQty) return emptyQuote(unit, `Minimal ${formatQty(minQty)} ${unit}.`);
		if (qty > maxQty) return emptyQuote(unit, `Maksimal ${formatQty(maxQty)} ${unit}.`);
		multiplier = qty;
	}
	if (rate <= 0) return emptyQuote(unit, "Harga layanan menyesuaikan brief. Kirim detail kebutuhan agar admin mengonfirmasi harga.");
	const baseAmount = Math.round(rate * multiplier);
	const lines = [];
	const options = [];
	if (mode === "area") lines.push({
		label: service.name,
		detail: `${formatQty(multiplier)} m² × ${rupiah(rate)}`,
		amount: baseAmount
	});
	else if (mode === "per_unit") lines.push({
		label: service.name,
		detail: `${formatQty(multiplier)} ${unit} × ${rupiah(rate)}`,
		amount: baseAmount
	});
	else lines.push({
		label: service.name,
		detail: "Harga paket dasar",
		amount: baseAmount
	});
	let optionsSum = 0;
	for (const group of groups) {
		if (group.select_type === "breakdown") {
			const counts = breakdownCounts ?? {};
			for (const opt of group.options) {
				const count = opt.active === false ? 0 : counts[opt.code] ?? 0;
				if (count <= 0) continue;
				const amount = Math.round(count * opt.price_delta);
				optionsSum += amount;
				options.push({
					group: group.code,
					group_label: group.label,
					code: opt.code,
					label: `${opt.label} (${count} pcs)`,
					amount
				});
				if (amount > 0) lines.push({
					label: `${group.label}: ${opt.label}`,
					detail: `${count} pcs × +${rupiah(opt.price_delta)}/pcs`,
					amount
				});
			}
			continue;
		}
		if (group.select_type === "count") {
			const opt = countGroupOption(group);
			if (!opt) continue;
			const free = countGroupFree(opt);
			const raw = selected[group.code]?.[0] ?? String(free);
			const count = Number(raw);
			if (!/^\d+$/.test(raw) || count > 1e4) return emptyQuote(unit, `Jumlah ${group.label.toLowerCase()} harus bilangan bulat 0–${MAX_COUNT_PIECES}.`);
			const chargeable = Math.max(0, count - free);
			const amount = Math.round(chargeable * opt.price_delta);
			optionsSum += amount;
			if (count > 0) {
				options.push({
					group: group.code,
					group_label: group.label,
					code: opt.code,
					label: `${count} pcs`,
					amount
				});
				lines.push({
					label: `${group.label}: ${count} pcs`,
					detail: countDetail(free, count, chargeable, opt.price_delta),
					amount
				});
			}
			continue;
		}
		const chosen = selected[group.code]?.length ? selected[group.code] : group.options.filter((o) => o.is_default).map((o) => o.code);
		if (group.select_type === "single" && chosen.length > 1) return emptyQuote(unit, `Pilih satu opsi untuk ${group.label}.`);
		if (group.required && chosen.length === 0) return emptyQuote(unit, `Pilih ${group.label.toLowerCase()} terlebih dahulu.`);
		for (const code of chosen) {
			const opt = group.options.find((o) => o.code === code && o.active !== false);
			if (!opt) continue;
			const amount = opt.delta_basis === "order" || mode === "flat" ? Math.round(opt.price_delta) : Math.round(opt.price_delta * multiplier);
			optionsSum += amount;
			options.push({
				group: group.code,
				group_label: group.label,
				code: opt.code,
				label: opt.label,
				amount
			});
			if (amount > 0) lines.push({
				label: `${group.label}: ${opt.label}`,
				detail: optionDeltaDetail(opt, mode, unit),
				amount
			});
		}
	}
	const rawSubtotal = baseAmount + optionsSum;
	let total = rawSubtotal;
	let minAdjustment = 0;
	const minPrice = Number(service.min_price ?? 0);
	if (minPrice > 0 && total < minPrice) {
		minAdjustment = minPrice - total;
		total = minPrice;
		lines.push({
			label: "Penyesuaian minimum order",
			detail: `Minimum ${rupiah(minPrice)}`,
			amount: minAdjustment
		});
	}
	let roundingAdjustment = 0;
	const roundTo = Number(service.round_to ?? 0);
	if (roundTo > 0) {
		const rounded = Math.ceil((total - 1e-6) / roundTo) * roundTo;
		roundingAdjustment = rounded - total;
		if (roundingAdjustment > 0) {
			lines.push({
				label: `Pembulatan ke ${rupiah(roundTo)}`,
				amount: roundingAdjustment
			});
			total = rounded;
		}
	}
	const measure = [];
	if (mode === "area" && width != null && height != null) measure.push(`Ukuran: ${formatQty(width)} × ${formatQty(height)} cm (${formatQty(area ?? 0)} m², tagih ${formatQty(multiplier)} m²)`);
	else if (mode === "per_unit" && qty != null) measure.push(`Jumlah: ${formatQty(qty)} ${unit}`);
	for (const group of groups) {
		const chosen = options.filter((o) => o.group === group.code);
		if (chosen.length) measure.push(`${group.label}: ${chosen.map((o) => o.label).join(", ")}`);
	}
	const snapshot = {
		version: 1,
		mode,
		summary: measure.join("\n"),
		qty,
		unit,
		width_cm: width,
		height_cm: height,
		area_m2: area,
		rate,
		base_amount: baseAmount,
		lines,
		options,
		subtotal: rawSubtotal,
		min_adjustment: minAdjustment,
		rounding_adjustment: roundingAdjustment,
		total
	};
	return {
		price: total,
		subtotal: rawSubtotal,
		qty,
		unitRate: rate,
		area,
		unit,
		lines,
		options,
		snapshot
	};
}
/** Membaca angka minimum yang disebut di catatan harga, mis. "Minimum cetak 100 lembar". */
function parsePriceNoteMinimum(note) {
	const text = String(note ?? "");
	const match = /minim(?:al|um)\s*(?:cetak\s*)?(\d[\d.,]*)\s*(lembar|pcs|buah|unit|eksemplar|m²|meter)/i.exec(text);
	if (!match) return null;
	const qty = Number(match[1].replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));
	if (!Number.isFinite(qty) || qty <= 0) return null;
	return {
		qty,
		unit: match[2].toLowerCase()
	};
}
/**
* Audit konfigurasi harga per layanan. Dipakai admin sebelum mengubah katalog:
* menangkap aturan minimum yang tidak ditegakkan mesin harga, opsi kosong, dan
* angka yang saling bertentangan. Tidak mengubah data apa pun.
*/
function auditServicePricing(services) {
	const warnings = [];
	for (const service of services) {
		const mode = service.pricing_model ?? "flat";
		const unit = service.unit_label || (mode === "area" ? "m²" : "unit");
		const rate = Number(service.price_from ?? 0);
		const minQty = Number(service.min_qty ?? 1);
		const maxQty = Number(service.max_qty ?? 1e4);
		const minPrice = Number(service.min_price ?? 0);
		const roundTo = Number(service.round_to ?? 0);
		const minArea = Number(service.min_area_m2 ?? 1);
		const add = (level, code, message) => {
			warnings.push({
				service_id: service.id,
				service_name: service.name,
				level,
				code,
				message
			});
		};
		if (mode === "per_unit") {
			if (!Number.isFinite(minQty) || minQty < 1) add("error", "min_qty_invalid", `Minimum jumlah harus minimal 1 ${unit} (sekarang ${minQty}).`);
			if (!Number.isFinite(maxQty) || maxQty < 1 || maxQty < minQty) add("error", "max_qty_invalid", `Maksimum jumlah (${maxQty}) lebih kecil dari minimum (${minQty}).`);
		}
		if (mode === "area") {
			if (!Number.isFinite(minArea) || minArea < .01) add("error", "min_area_invalid", "Luas minimum harus lebih besar dari 0 m².");
			if (rate <= 0) add("error", "rate_missing", "Model harga area tanpa tarif per m² akan selalu ditolak kalkulator.");
		}
		if (minPrice > 0 && rate > 0) {
			const lowestBillable = mode === "area" ? rate * Math.max(minArea, .01) : rate;
			if (minPrice < lowestBillable) add("warn", "min_price_below_rate", `Harga minimum ${rupiah(minPrice)} lebih kecil dari tagihan terendah ${rupiah(lowestBillable)}, jadi minimum order tidak pernah berlaku.`);
		}
		if (roundTo > 0 && roundTo % 100 !== 0) add("warn", "round_to_odd", `Pembulatan ${rupiah(roundTo)} bukan kelipatan Rp100.`);
		const seenCodes = /* @__PURE__ */ new Set();
		for (const group of service.option_groups ?? []) {
			if (group.options.filter((option) => option.active !== false).length === 0) add("error", "group_empty", `Grup opsi "${group.label}" tidak punya opsi aktif.`);
			for (const option of group.options) {
				if (seenCodes.has(`${group.code}:${option.code}`)) add("error", "option_duplicate", `Kode opsi "${option.code}" dipakai lebih dari sekali di grup "${group.label}".`);
				seenCodes.add(`${group.code}:${option.code}`);
			}
			if (group.select_type === "count") {
				const pricingOption = countGroupOption(group);
				if (pricingOption && pricingOption.price_delta <= 0 && countGroupFree(pricingOption) === 0) add("warn", "count_rate_zero", `Grup jumlah "${group.label}" tidak menambah biaya apa pun.`);
			}
		}
		const note = parsePriceNoteMinimum(service.price_note);
		if (note && mode === "per_unit" && note.qty !== minQty) add("warn", "min_qty_note_mismatch", `Catatan harga menyebut minimum ${formatQty(note.qty)} ${note.unit}, tetapi minimum order di mesin harga ${formatQty(minQty)} ${unit}.`);
	}
	return warnings;
}
function summarizePricingAudit(warnings, checked) {
	return {
		warnings: [...warnings],
		checked,
		errors: warnings.filter((warning) => warning.level === "error").length
	};
}
function calculatePromoDiscount(promo, subtotal) {
	if (!promo) return {
		discount: 0,
		error: "Kode promo tidak ditemukan."
	};
	if (!promo.active) return {
		discount: 0,
		error: "Kode promo sudah tidak aktif."
	};
	const base = Number(subtotal ?? 0);
	if (base <= 0) return {
		discount: 0,
		error: "Isi spesifikasi pesanan terlebih dahulu."
	};
	if (promo.min_order > 0 && base < promo.min_order) return {
		discount: 0,
		error: `Minimum order untuk kode ini ${rupiah(promo.min_order)}.`
	};
	let discount = 0;
	if (promo.type === "percent") {
		discount = Math.round(base * Math.max(0, promo.value) / 100);
		if (promo.max_discount != null && promo.max_discount > 0) discount = Math.min(discount, Math.round(promo.max_discount));
	} else discount = Math.round(Math.max(0, promo.value));
	return { discount: Math.max(0, Math.min(discount, base)) };
}
// server/lib/rate-limit-store.ts
/**
* Penyimpanan hitungan rate limit yang BERSAMA lintas instance.
*
* MASALAH: seluruh limiter di `server/lib/rate-limit.ts` memakai MemoryStore
* bawaan `express-rate-limit`. Di Vercel satu permintaan bisa dilayani instance
* mana pun, dan instance daur ulang kapan saja. Hitungan percobaan login hidup
* hanya di satu instance, jadi penyerang cukup mengulang sampai jatuh ke
* instance lain dan batas 20 percobaan / 15 menit praktis tidak pernah
* tercapai. Ini sudah tercatat sebagai cacat di
* docs/architecture/current-state.md — berkas ini yang memperbaikinya.
*
* DESAIN:
* - Satu tabel `rate_limit_hits` (migrasi 0007) melayani semua preset, karena
*   `key` sudah memuat prefiks limiter (`rl:auth:<ip>`). Satu round-trip per
*   permintaan, bukan satu tabel per limiter.
* - `increment` dikerjakan dalam SATU pernyataan SQL (`insert ... on conflict
*   do update`) sehingga dua permintaan bersamaan tidak bisa saling menimpa
*   hitungan (lost update).
* - Baris kedaluwarsa dibersihkan sesekali di dalam `increment` (1 dari 50
*   permintaan), bukan oleh cron — cron butuh `CRON_SECRET` yang belum diisi
*   pemilik, jadi ketergantungan itu sengaja dihindari.
* - Kalau `DATABASE_URL` kosong atau query gagal, store ini MELAPOR gagal dan
*   limiter jatuh kembali ke MemoryStore. Rate limiting tidak boleh membuat
*   endpoint gagal total hanya karena database bermasalah.
*/
init_store();
/** 1 dari sekian permintaan melakukan pembersihan baris kedaluwarsa. */
var CLEANUP_EVERY = 50;
/**
* DDL tabel hitungan, disamakan dengan `db/migrations/0007-rate-limit-store.sql`.
* Diekspor supaya tes bisa menjalankannya dan membandingkan bentuknya dengan
* migrasi — bukan menyalin ulang di dalam tes.
*/
var RATE_LIMIT_DDL = [`create table if not exists rate_limit_hits (
    key text primary key,
    hits integer not null default 0,
    reset_at timestamptz not null,
    updated_at timestamptz not null default now()
  )`, `create index if not exists rate_limit_hits_reset_at_idx on rate_limit_hits (reset_at)`];
/**
* Apakah galat ini berarti "tabelnya belum ada" (kode Postgres 42P01)?
*
* `ensureNeonSchema()` membuat `rate_limit_hits` DI DALAM `if (!hasOrders)`,
* jadi database yang sudah punya tabel `orders` — yaitu seluruh instalasi
* produksi — tidak pernah mendapat tabel ini. Migrasi 0007 ada, tetapi tidak
* dijalankan otomatis oleh aplikasi.
*/
function isMissingTableError(err) {
	const e = err;
	if (!e) return false;
	if (e.code === "42P01") return true;
	return typeof e.message === "string" && /relation "?[\w.]+"? does not exist/i.test(e.message);
}
/**
* Store bersama yang MEMBUAT TABELNYA SENDIRI bila belum ada.
*
* Tipe kembaliannya `Store` (bukan `Store | null`): pemanggil selalu mendapat
* store yang berfungsi, karena `MemoryStore` tersedia tanpa database. Versi
* lama mengembalikan `Store | null` dan memaksa setiap pemanggil memeriksa
* null — sumber galat tipe di `wa.ts` saat fungsi ini pertama ditulis.
*/
function createResilientSharedStore(sql) {
	const base = createSharedStore(sql);
	if (!sql || !base) return new MemoryStore();
	let siap = null;
	const pastikanTabel = () => {
		if (!siap) siap = (async () => {
			for (const ddl of RATE_LIMIT_DDL) await sql.query(ddl);
			return true;
		})().catch(logger.swallow(false, { msg: "gagal menyiapkan tabel rate_limit_hits" }));
		return siap;
	};
	let cadangan = null;
	const storeCadangan = () => {
		if (!cadangan) {
			logger.error("rate limit: jatuh ke MemoryStore, hitungan TIDAK dibagi lintas instance", {});
			cadangan = new MemoryStore();
		}
		return cadangan;
	};
	return {
		localKeys: false,
		async increment(key) {
			if (!await pastikanTabel()) return storeCadangan().increment(key);
			try {
				return await base.increment(key);
			} catch (err) {
				if (isMissingTableError(err)) {
					siap = null;
					logger.error("rate limit: tabel hilang saat increment", { err: String(err) });
					return storeCadangan().increment(key);
				}
				throw err;
			}
		},
		async decrement(key) {
			if (!await pastikanTabel()) return storeCadangan().decrement(key);
			try {
				await base.decrement(key);
			} catch {}
		},
		async resetKey(key) {
			if (!await pastikanTabel()) return storeCadangan().resetKey?.(key);
			await base.resetKey?.(key);
		},
		async resetAll() {
			if (!await pastikanTabel()) return storeCadangan().resetAll?.();
			await base.resetAll?.();
		}
	};
}
var INCREMENT_SQL = `insert into rate_limit_hits (key, hits, reset_at, updated_at)
         values ($1, 1, now() + make_interval(secs => $2), now())
         on conflict (key) do update set
           hits = case
             when rate_limit_hits.reset_at <= now() then 1
             else rate_limit_hits.hits + 1
           end,
           reset_at = case
             when rate_limit_hits.reset_at <= now()
               then now() + make_interval(secs => $2)
             else rate_limit_hits.reset_at
           end,
           updated_at = now()
         returning hits, reset_at`;
var DECREMENT_SQL = `update rate_limit_hits
            set hits = greatest(hits - 1, 0), updated_at = now()
          where key = $1 and reset_at > now()`;
var RESET_KEY_SQL = "delete from rate_limit_hits where key = $1";
var RESET_ALL_SQL = "delete from rate_limit_hits";
var CLEANUP_SQL = "delete from rate_limit_hits where reset_at < now()";
/**
* Bersihkan baris yang jendelanya sudah lewat. Sengaja TIDAK di-await oleh
* pemanggil: pembersihan tidak boleh memperlambat permintaan pengguna, dan
* kegagalannya tidak boleh menggagalkan penghitungan.
*/
async function cleanupExpired(sql) {
	try {
		await sql.query(CLEANUP_SQL);
	} catch {}
}
/**
* Bangun store bersama di atas koneksi tertentu.
*
* Koneksi diterima sebagai argumen (bukan dibaca sendiri dari `getPgSql()`)
* supaya tes bisa membuktikan cabang ini benar-benar dipakai — tanpa itu,
* mutasi "selalu pakai MemoryStore" tidak menggigit apa pun.
*/
function createSharedStore(sql) {
	if (!sql) return null;
	let counter = 0;
	return {
		localKeys: false,
		async increment(key) {
			counter += 1;
			if (counter % CLEANUP_EVERY === 0) cleanupExpired(sql);
			const row = (await sql.query(INCREMENT_SQL, [key, windowSeconds]))[0];
			return {
				totalHits: Number(row?.hits ?? 1),
				resetTime: row?.reset_at ? new Date(row.reset_at) : void 0
			};
		},
		async decrement(key) {
			await sql.query(DECREMENT_SQL, [key]);
		},
		async resetKey(key) {
			await sql.query(RESET_KEY_SQL, [key]);
		},
		async resetAll() {
			await sql.query(RESET_ALL_SQL);
		}
	};
}
/**
* Panjang jendela dalam DETIK.
*
* Sengaja bernama jelas: nilainya dulu tertukar dengan milidetik sehingga
* `increment` membagi lagi dengan 1000 dan jendelanya menjadi 0 detik — batas
* brute-force tidak pernah tercapai. Nilai ini diisi `withSharedStore()` dari
* `options.windowMs` sebelum `increment` pertama.
*/
var windowSeconds = 60;
/**
* Bungkus satu preset limiter: pakai store bersama bila database tersedia,
* MemoryStore bila tidak. Selalu mengembalikan middleware yang berfungsi.
*
* `resolveSql` bisa diganti oleh tes supaya cabang "database tersedia" dapat
* dibuktikan tanpa server Postgres sungguhan. Tanpa itu, mutasi yang membuat
* fungsi ini selalu memilih MemoryStore TIDAK MENGGIGIT tes mana pun.
*/
/**
* Middleware limiter yang tahan tabel hilang. Inilah yang dipakai semua preset
* di `rate-limit.ts`; bentuk kembaliannya harus middleware (`rateLimit(...)`),
* bukan `Store`, karena itulah yang diterima `app.get/post(...)`.
*/
function rateLimitWithResilientStore(options, resolveSql = getPgSql) {
	const windowMs = Number(options?.windowMs ?? 6e4);
	windowSeconds = Math.max(1, Math.round(windowMs / 1e3));
	return rateLimit({
		...options,
		store: createResilientSharedStore(resolveSql())
	});
}
// server/lib/rate-limit.ts
/**
* Rate limiter presets — digunakan di route handler untuk mitigasi
* brute-force, spam, dan abuse. Dipakai dari beberapa file routes/*.
*
* - `authLimiter`     — untuk login/admin setup/customer auth: ketat.
* - `writeLimiter`    — untuk endpoint customer yang menulis record: sedang.
* - `webhookLimiter`  — untuk webhook Midtrans/WA: longgar agar tidak drop event.
* - `orderLookupLimiter` — untuk pembacaan pesanan berbasis kode: hanya
*   kegagalan (401/404) yang dihitung supaya percobaan menebak kode berurutan
*   berhenti, sementara pelanggan sah yang polling tidak ikut terblokir.
* - `customerLookupLimiter` — untuk pencarian pesanan dari nomor WA: ketat
*   agar nomor pelanggan tidak dapat dienumerasi.
*
* SEMUA preset memakai `withSharedStore()` (lihat rate-limit-store.ts), bukan
* MemoryStore bawaan. Alasannya: di Vercel satu permintaan bisa dilayani
* instance mana pun dan instance daur ulang kapan saja, jadi hitungan yang
* hanya hidup di memori satu instance membuat batas brute-force praktis tidak
* pernah tercapai — penyerang cukup mengulang sampai jatuh ke instance lain.
* Bila database tidak tersedia, `withSharedStore()` otomatis jatuh kembali ke
* MemoryStore sehingga limiter tetap berfungsi (hanya tidak bersama).
*/
function authLimiter() {
	return rateLimitWithResilientStore({
		windowMs: 9e5,
		limit: 20,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: {
			ok: false,
			error: "Terlalu banyak percobaan. Coba lagi beberapa menit."
		}
	});
}
function writeLimiter() {
	return rateLimitWithResilientStore({
		windowMs: 6e5,
		limit: 60,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: {
			ok: false,
			error: "Permohonan terlalu sering. Harap tunggu sebentar."
		}
	});
}
/**
* Pembacaan pesanan berdasarkan kode. Kode pesanan berurutan (INT-DDMMYY001)
* mudah ditebak, jadi hanya request yang gagal (kode salah/kode tanpa bukti
* kepemilikan) yang dihitung. Setelah 20 kegagalan per 10 menit, IP diblokir
* sementara — cukup untuk memutus enumerasi tanpa mengganggu pelanggan sah
* yang memuat ulang pesanannya sendiri.
*/
function orderLookupLimiter() {
	return rateLimitWithResilientStore({
		windowMs: 6e5,
		limit: 20,
		skipSuccessfulRequests: true,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: {
			ok: false,
			error: "Terlalu banyak percobaan membuka pesanan. Tunggu beberapa menit lalu coba lagi."
		}
	});
}
/** Pencarian pesanan dari nomor WA — batasi agar nomor pelanggan tidak bisa dienumerasi. */
function customerLookupLimiter() {
	return rateLimitWithResilientStore({
		windowMs: 6e5,
		limit: 12,
		skipSuccessfulRequests: true,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: {
			ok: false,
			error: "Terlalu banyak pencarian. Coba lagi beberapa menit lagi."
		}
	});
}
function webhookLimiter() {
	return rateLimitWithResilientStore({
		windowMs: 6e4,
		limit: 240,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: {
			ok: false,
			error: "Rate limit exceeded"
		}
	});
}
// server/routes/public.ts
init_env();
init_store();
init_config_store();
/** Metadata artefak yang sedang berjalan; konstanta diisi plugin Vite. */
function buildMeta() {
	return {
		bundler: "vite",
		version: "1.0.0",
		commit: "13689212",
		builtAt: "2026-12-30T07:50:17.098Z",
		mode: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
		node: process.version,
		uptimeSec: Math.round(process.uptime())
	};
}
function mountPublicRoutes(app) {
	app.get("/api", (_req, res) => {
		res.json({
			ok: true,
			name: "in.torma api",
			status: "ready"
		});
	});
	app.get("/api/health", async (_req, res) => {
		const env = getEnv();
		const db = await storeRepo.checkHealth();
		res.status(db.ok ? 200 : 503).json({
			ok: db.ok,
			db: db.driver,
			latencyMs: db.latencyMs,
			gateways: {
				midtrans: env.midtrans.enabled,
				midtransEnv: env.midtrans.environment,
				wa: env.waConfigured,
				waProvider: env.waProvider,
				drive: env.driveEnabled
			},
			build: buildMeta(),
			time: (/* @__PURE__ */ new Date()).toISOString()
		});
	});
	app.get("/api/bootstrap", async (_req, res) => {
		const env = getEnv();
		const [activeServices, settings, approvedReviews, orders, dpMinCfg, slaWarnCfg, slaCritCfg, revQuotaCfg, quietStartCfg, quietEndCfg] = await Promise.all([
			storeRepo.getServices(false),
			storeRepo.getSettings(),
			storeRepo.getReviews(true),
			storeRepo.getOrders(),
			configRepo.resolveValue("billing.dp_min_percent").catch(() => null),
			configRepo.resolveValue("order.sla_warning_hours").catch(() => null),
			configRepo.resolveValue("order.sla_critical_hours").catch(() => null),
			configRepo.resolveValue("design.default_revision_quota").catch(() => null),
			configRepo.resolveValue("notifications.quiet_hours_start").catch(() => null),
			configRepo.resolveValue("notifications.quiet_hours_end").catch(() => null)
		]);
		const numOr = (val, fallback) => {
			const n = Number(val);
			return Number.isFinite(n) ? n : fallback;
		};
		const strOr = (val, fallback) => typeof val === "string" && val.trim() ? val.trim() : fallback;
		const publicActivity = orders.filter((o) => o.status !== "batal").slice(0, 6).map((o) => ({
			id: o.id,
			service: o.service_label,
			status: o.status,
			created_at: o.created_at
		}));
		res.json({
			services: activeServices,
			settings,
			reviews: approvedReviews,
			activity: publicActivity,
			policies: {
				dpMinPercent: numOr(dpMinCfg?.value, 50),
				slaWarningHours: numOr(slaWarnCfg?.value, 48),
				slaCriticalHours: numOr(slaCritCfg?.value, 12),
				defaultRevisionQuota: numOr(revQuotaCfg?.value, 2),
				quietHoursStart: strOr(quietStartCfg?.value, "22:00"),
				quietHoursEnd: strOr(quietEndCfg?.value, "07:00")
			},
			gateways: {
				midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch,
				midtransEnvironment: env.midtrans.environment,
				driveEnabled: env.driveEnabled,
				waProvider: env.waProvider,
				waConfigured: env.waConfigured,
				siteUrl: env.siteUrl,
				vapidPublicKey: (await getPushConfigState()).publicKey
			}
		});
	});
	app.get("/api/studio/capacity", async (_req, res) => {
		try {
			const env = getEnv();
			const [orders, capacityCfg] = await Promise.all([storeRepo.getOrders(), configRepo.resolveValue("production.daily_capacity").catch(() => null)]);
			const cfgDaily = Number(capacityCfg?.value);
			const dailyCapacity = capacityCfg && capacityCfg.source !== "system_default" && Number.isFinite(cfgDaily) && cfgDaily >= 1 ? Math.round(cfgDaily) : env.studioDailyCapacity;
			const capacity = studioCapacity(orders, {
				now: /* @__PURE__ */ new Date(),
				dailyCapacity
			});
			res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=240");
			res.json({
				capacity,
				dailyCapacity
			});
		} catch (error) {
			logger.warn("studio-capacity", {
				msg: "gagal menghitung kapasitas",
				fields: { error: error instanceof Error ? error.message.slice(0, 160) : "unknown" }
			});
			res.status(500).json({ error: "Kapasitas studio belum bisa dihitung." });
		}
	});
	app.post("/api/promo/validate", writeLimiter(), async (req, res) => {
		const { code, subtotal } = req.body ?? {};
		const normalized = String(code ?? "").trim().toUpperCase();
		if (!normalized) return res.status(400).json({
			valid: false,
			error: "Masukkan kode promo."
		});
		const promo = await storeRepo.findPromoByCode(normalized);
		const result = calculatePromoDiscount(promo, Number(subtotal ?? 0));
		if (result.error) return res.status(400).json({
			valid: false,
			error: result.error
		});
		res.json({
			valid: true,
			promo: {
				code: promo.code,
				description: promo.description,
				type: promo.type,
				value: promo.value
			},
			discount: result.discount
		});
	});
}
// server/gateways/whatsapp.ts
init_env();
var PLACEHOLDER_NAMES = /* @__PURE__ */ new Set([
	"pelanggan",
	"pelanggan wa",
	"tanpa nama",
	"unknown",
	"customer",
	"kontak wa"
]);
/**
* Deteksi nama placeholder atau nomor mentah sehingga sinkronisasi WA tidak
* pernah menimpa nama asli dengan label generik seperti "Pelanggan WA".
*/
function isPlaceholderCustomerName(value) {
	const clean = String(value ?? "").trim();
	if (!clean) return true;
	if (PLACEHOLDER_NAMES.has(clean.toLowerCase())) return true;
	if (/@(s\.whatsapp\.net|lid|g\.us|c\.us|newsletter)$/i.test(clean)) return true;
	if (/^[+\d\s\-().]+$/.test(clean)) return true;
	return false;
}
function cleanWaDisplayName(value) {
	const clean = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
	return isPlaceholderCustomerName(clean) ? "" : clean;
}
function toWaJid(raw) {
	const clean = String(raw ?? "").trim();
	if (clean.includes("@")) return clean;
	const wa = normalizeWA(clean);
	return wa ? `${wa}@s.whatsapp.net` : "";
}
function parseWaPeerNumber(raw) {
	const value = String(raw ?? "").trim();
	if (!value) return "";
	const lower = value.toLowerCase();
	if (lower.endsWith("@g.us") || lower.endsWith("@newsletter") || lower === "status@broadcast") return "";
	const withoutDomain = value.split("@")[0] ?? value;
	return normalizeWA(withoutDomain.split(":")[0] ?? withoutDomain);
}
/** Token HMAC same-origin untuk proxy foto profil WA (`<img src="/api/chat/wa/avatar/:wa?t=...">`). */
function waAvatarAccessToken(wa) {
	const env = getEnv();
	const clean = normalizeWA(wa);
	return crypto.createHmac("sha256", env.uploadSecret).update(`wa-avatar.${clean}`).digest("hex").slice(0, 32);
}
function verifyWaAvatarAccessToken(wa, token) {
	const clean = normalizeWA(wa);
	const given = String(token ?? "").trim();
	if (!clean || !given) return false;
	const expected = waAvatarAccessToken(clean);
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
/** Token HMAC same-origin untuk proxy media WA (`/api/chat/wa/media/:wa/:msgId?t=...`). */
function waMediaAccessToken(wa, waMessageId) {
	const env = getEnv();
	const cleanWa = normalizeWA(wa);
	const cleanId = String(waMessageId ?? "").trim();
	return crypto.createHmac("sha256", env.uploadSecret).update(`wa-media.${cleanWa}.${cleanId}`).digest("hex").slice(0, 32);
}
function verifyWaMediaAccessToken(wa, waMessageId, token) {
	const cleanWa = normalizeWA(wa);
	const cleanId = String(waMessageId ?? "").trim();
	const given = String(token ?? "").trim();
	if (!cleanWa || !cleanId || !given) return false;
	const expected = waMediaAccessToken(cleanWa, cleanId);
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
/** Token HMAC same-origin untuk proxy media Snap/Status WA (`status@broadcast`). */
function waStatusMediaAccessToken(waMessageId) {
	const env = getEnv();
	const cleanId = String(waMessageId ?? "").trim();
	return crypto.createHmac("sha256", env.uploadSecret).update(`wa-status-media.${cleanId}`).digest("hex").slice(0, 32);
}
function verifyWaStatusMediaAccessToken(waMessageId, token) {
	const cleanId = String(waMessageId ?? "").trim();
	const given = String(token ?? "").trim();
	if (!cleanId || !given) return false;
	const expected = waStatusMediaAccessToken(cleanId);
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function mimeFromWaMediaType(mediaType, filename) {
	const name = String(filename ?? "").toLowerCase();
	if (name.endsWith(".png")) return "image/png";
	if (name.endsWith(".webp")) return "image/webp";
	if (name.endsWith(".gif")) return "image/gif";
	if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
	if (name.endsWith(".mp4")) return "video/mp4";
	if (name.endsWith(".webm")) return "video/webm";
	if (name.endsWith(".mov")) return "video/quicktime";
	if (name.endsWith(".ogg") || name.endsWith(".opus")) return "audio/ogg";
	if (name.endsWith(".mp3")) return "audio/mpeg";
	if (name.endsWith(".m4a")) return "audio/mp4";
	if (name.endsWith(".pdf")) return "application/pdf";
	const m = String(mediaType ?? "").trim().toLowerCase();
	if (m === "image") return "image/jpeg";
	if (m === "sticker") return "image/webp";
	if (m === "video") return "video/mp4";
	if (m === "audio" || m === "ptt") return "audio/ogg";
	if (m === "document") return "application/octet-stream";
	return "application/octet-stream";
}
function defaultFilenameForWaMedia(mediaType, existing) {
	const clean = String(existing ?? "").trim().slice(0, 140);
	if (clean) return clean;
	const m = String(mediaType ?? "").trim().toLowerCase();
	if (m === "image") return "gambar-wa.jpg";
	if (m === "sticker") return "stiker-wa.webp";
	if (m === "video") return "video-wa.mp4";
	if (m === "audio" || m === "ptt") return "suara-wa.ogg";
	if (m === "document") return "dokumen-wa";
	return "media-wa";
}
var FONNTE_BASE = "https://api.fonnte.com";
var META_GRAPH_BASE = "https://graph.facebook.com";
var MAX_LENGTH = 4e3;
async function sendWhatsAppMessage(to, message) {
	const env = getEnv();
	const recipient = normalizeWA(to);
	if (!recipient || !message.trim()) return {
		ok: false,
		provider: env.waProvider,
		configured: env.waConfigured,
		status: 0,
		error: "Nomor tujuan atau pesan kosong."
	};
	if (!env.waConfigured) return {
		ok: false,
		provider: env.waProvider,
		configured: false,
		status: 0,
		error: "Gateway WhatsApp belum dikonfigurasi."
	};
	if (env.waProvider === "fonnte") try {
		const response = await fetch(`${FONNTE_BASE}/send`, {
			method: "POST",
			headers: {
				Authorization: env.fonnteToken,
				"content-type": "application/x-www-form-urlencoded"
			},
			body: new URLSearchParams({
				target: recipient,
				message: message.slice(0, MAX_LENGTH),
				countryCode: "0",
				connectOnly: "false"
			}),
			signal: AbortSignal.timeout(15e3)
		});
		const data = await response.json().catch(() => null);
		const ok = response.ok && data?.status === true;
		return {
			ok,
			provider: "fonnte",
			configured: true,
			status: response.status,
			error: ok ? void 0 : data?.reason || data?.detail || `HTTP ${response.status}`
		};
	} catch (err) {
		return {
			ok: false,
			provider: "fonnte",
			configured: true,
			status: 0,
			error: err instanceof Error ? err.message : "Gagal menghubungi Fonnte."
		};
	}
	if (env.waProvider === "cloud") try {
		const response = await fetch(`${META_GRAPH_BASE}/${env.metaWaVersion}/${env.metaWaPhoneId}/messages`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${env.metaWaToken}`,
				"content-type": "application/json"
			},
			body: JSON.stringify({
				messaging_product: "whatsapp",
				to: recipient,
				type: "text",
				text: {
					body: message.slice(0, MAX_LENGTH),
					preview_url: false
				}
			}),
			signal: AbortSignal.timeout(15e3)
		});
		const data = await response.json().catch(() => null);
		return {
			ok: response.ok,
			provider: "cloud",
			configured: true,
			status: response.status,
			error: response.ok ? void 0 : data?.error?.message || `HTTP ${response.status}`
		};
	} catch (err) {
		return {
			ok: false,
			provider: "cloud",
			configured: true,
			status: 0,
			error: err instanceof Error ? err.message : "Gagal menghubungi Meta Cloud API."
		};
	}
	if (env.waProvider === "gowa") try {
		const headers = { "content-type": "application/json" };
		if (env.gowaUsername && env.gowaPassword) headers.Authorization = "Basic " + Buffer.from(env.gowaUsername + ":" + env.gowaPassword).toString("base64");
		if (env.gowaDeviceId) headers["X-Device-Id"] = env.gowaDeviceId;
		const response = await fetch(env.gowaBaseUrl + "/send/message", {
			method: "POST",
			headers,
			body: JSON.stringify({
				phone: recipient,
				message: message.slice(0, MAX_LENGTH)
			}),
			signal: AbortSignal.timeout(15e3)
		});
		const data = await response.json().catch(() => null);
		const ok = response.ok && (data?.code === "SUCCESS" || data?.code === "success" || response.status === 200);
		const messageId = typeof data?.results?.message_id === "string" && data.results.message_id.trim() ? data.results.message_id.trim() : void 0;
		return {
			ok,
			provider: "gowa",
			configured: true,
			status: response.status,
			messageId,
			error: ok ? void 0 : data?.message || `HTTP ${response.status}`
		};
	} catch (err) {
		return {
			ok: false,
			provider: "gowa",
			configured: true,
			status: 0,
			error: err instanceof Error ? err.message : "Gagal menghubungi GoWA."
		};
	}
	try {
		const response = await fetch(`${env.openwaBaseUrl}/api/sessions/${encodeURIComponent(env.openwaSession)}/messages/send-text`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-api-key": env.openwaApiKey
			},
			body: JSON.stringify({
				chatId: `${recipient}@c.us`,
				text: message.slice(0, MAX_LENGTH)
			}),
			signal: AbortSignal.timeout(12e3)
		});
		return {
			ok: response.ok,
			provider: "openwa",
			configured: true,
			status: response.status,
			error: response.ok ? void 0 : `OpenWA HTTP ${response.status}`
		};
	} catch (err) {
		return {
			ok: false,
			provider: "openwa",
			configured: true,
			status: 0,
			error: err instanceof Error ? err.message : "OpenWA tidak terjangkau."
		};
	}
}
async function lookupWhatsAppStatus() {
	const env = getEnv();
	const startedAt = Date.now();
	if (!env.waConfigured) return {
		configured: false,
		provider: env.waProvider,
		reachable: false,
		sessionStatus: null,
		device: null,
		latencyMs: 0,
		error: env.waProvider === "fonnte" ? "FONNTE_TOKEN belum diisi." : env.waProvider === "cloud" ? "META_WA_TOKEN atau META_WA_PHONE_ID belum diisi." : env.waProvider === "gowa" ? "GOWA_BASE_URL, GOWA_USERNAME, atau GOWA_PASSWORD belum diisi." : "OPENWA_BASE_URL atau OPENWA_API_KEY belum diisi."
	};
	if (env.waProvider === "fonnte") try {
		const response = await fetch(`${FONNTE_BASE}/device`, {
			method: "POST",
			headers: { Authorization: env.fonnteToken },
			signal: AbortSignal.timeout(5e3)
		});
		const device = await response.json().catch(() => null);
		const connected = device?.device_status === "connect";
		return {
			configured: true,
			provider: "fonnte",
			reachable: response.ok,
			sessionStatus: connected ? "ready" : device?.device_status ?? null,
			device: device?.device ?? "fonnte",
			quota: device?.quota,
			latencyMs: Date.now() - startedAt,
			error: response.ok && device?.status ? void 0 : device?.reason || void 0
		};
	} catch (err) {
		return {
			configured: true,
			provider: "fonnte",
			reachable: false,
			sessionStatus: null,
			device: "fonnte",
			latencyMs: Date.now() - startedAt,
			error: err instanceof Error ? err.message : "Fonnte tidak terjangkau."
		};
	}
	if (env.waProvider === "cloud") try {
		const response = await fetch(`${META_GRAPH_BASE}/${env.metaWaVersion}/${env.metaWaPhoneId}?fields=verified_name`, {
			headers: { Authorization: `Bearer ${env.metaWaToken}` },
			signal: AbortSignal.timeout(5e3)
		});
		const data = await response.json().catch(() => null);
		return {
			configured: true,
			provider: "cloud",
			reachable: response.ok,
			sessionStatus: response.ok ? "ready" : null,
			device: data?.verified_name ?? env.metaWaPhoneId,
			latencyMs: Date.now() - startedAt,
			error: response.ok ? void 0 : data?.error?.message || `HTTP ${response.status}`
		};
	} catch (err) {
		return {
			configured: true,
			provider: "cloud",
			reachable: false,
			sessionStatus: null,
			device: env.metaWaPhoneId,
			latencyMs: Date.now() - startedAt,
			error: err instanceof Error ? err.message : "Meta Cloud tidak terjangkau."
		};
	}
	if (env.waProvider === "gowa") try {
		const headers = buildGowaHeaders(env);
		const deviceId = encodeURIComponent(env.gowaDeviceId || env.adminWaNumber);
		const v10 = await fetch(`${env.gowaBaseUrl}/devices/${deviceId}/status`, {
			headers,
			signal: AbortSignal.timeout(6e3)
		}).catch(() => null);
		if (v10?.ok) {
			const r = (await v10.json().catch(() => null))?.results;
			const ready = Boolean(r?.is_logged_in && r?.is_connected);
			return {
				configured: true,
				provider: "gowa",
				reachable: true,
				sessionStatus: ready ? "ready" : r?.is_logged_in ? "connecting" : "needs_qr",
				device: r?.jid || r?.device_id || env.gowaDeviceId || env.adminWaNumber,
				latencyMs: Date.now() - startedAt,
				error: ready ? void 0 : "Server GoWA aktif, menunggu tautan perangkat WhatsApp."
			};
		}
		const response = await fetch(`${env.gowaBaseUrl}/app/devices`, {
			headers,
			signal: AbortSignal.timeout(6e3)
		});
		if (response.ok) {
			const payload = await response.json().catch(() => null);
			const devices = Array.isArray(payload?.results) ? payload.results : [];
			const matched = devices.find((d) => [
				d.device,
				d.jid,
				d.name
			].some((val) => String(val ?? "").includes(env.gowaDeviceId || env.adminWaNumber))) ?? devices[0];
			return {
				configured: true,
				provider: "gowa",
				reachable: true,
				sessionStatus: matched ? "ready" : "needs_qr",
				device: matched?.device || matched?.jid || env.gowaDeviceId || env.adminWaNumber,
				latencyMs: Date.now() - startedAt,
				error: matched ? void 0 : "Server GoWA aktif, tetapi nomor belum login QR."
			};
		}
		const fallback = await fetch(`${env.gowaBaseUrl}/health`, {
			headers,
			signal: AbortSignal.timeout(5e3)
		});
		return {
			configured: true,
			provider: "gowa",
			reachable: fallback.ok,
			sessionStatus: fallback.ok ? "needs_qr" : null,
			device: env.gowaDeviceId || env.adminWaNumber,
			latencyMs: Date.now() - startedAt,
			error: fallback.ok ? "Server GoWA aktif, cek tautan perangkat." : `HTTP ${response.status}`
		};
	} catch (err) {
		return {
			configured: true,
			provider: "gowa",
			reachable: false,
			sessionStatus: null,
			device: env.gowaDeviceId || env.adminWaNumber,
			latencyMs: Date.now() - startedAt,
			error: err instanceof Error ? err.message : "GoWA tidak terjangkau."
		};
	}
	try {
		const response = await fetch(`${env.openwaBaseUrl}/api/sessions?name=${encodeURIComponent(env.openwaSession)}`, {
			headers: { "x-api-key": env.openwaApiKey },
			signal: AbortSignal.timeout(5e3)
		});
		const list = await response.json().catch(() => []);
		const match = Array.isArray(list) ? list.find((row) => row.name === env.openwaSession || row.id === env.openwaSession) : void 0;
		return {
			configured: true,
			provider: "openwa",
			reachable: response.ok,
			sessionStatus: match?.status ?? null,
			device: env.openwaSession,
			latencyMs: Date.now() - startedAt,
			error: response.ok ? void 0 : `OpenWA HTTP ${response.status}`
		};
	} catch (err) {
		return {
			configured: true,
			provider: "openwa",
			reachable: false,
			sessionStatus: null,
			device: env.openwaSession,
			latencyMs: Date.now() - startedAt,
			error: err instanceof Error ? err.message : "OpenWA tidak terjangkau."
		};
	}
}
function verifyWebhookSecret(given, expected) {
	if (!given || !expected) return false;
	const a = crypto.createHash("sha256").update(given).digest();
	const b = crypto.createHash("sha256").update(expected).digest();
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function verifyMetaSignature(rawBody, signatureHeader) {
	const env = getEnv();
	if (!env.metaWaAppSecret || !signatureHeader) return false;
	const expected = `sha256=${crypto.createHmac("sha256", env.metaWaAppSecret).update(rawBody).digest("hex")}`;
	const a = Buffer.from(signatureHeader);
	const b = Buffer.from(expected);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function buildGowaHeaders(env) {
	const headers = {};
	if (env.gowaUsername && env.gowaPassword) headers.Authorization = "Basic " + Buffer.from(`${env.gowaUsername}:${env.gowaPassword}`).toString("base64");
	if (env.gowaDeviceId) headers["X-Device-Id"] = env.gowaDeviceId;
	return headers;
}
function isGowaConfigured(env) {
	return Boolean(env.waProvider === "gowa" && env.gowaBaseUrl && env.gowaUsername && env.gowaPassword);
}
function extractGowaMessageText(item) {
	const raw = String(item.content ?? "").trim();
	if (raw) return raw;
	const media = String(item.media_type ?? "").trim().toLowerCase();
	const filename = String(item.filename ?? "").trim().slice(0, 80);
	if (!media) return "";
	if (media === "image") return filename ? `[Gambar WhatsApp: ${filename}]` : "[Gambar WhatsApp]";
	if (media === "video") return filename ? `[Video WhatsApp: ${filename}]` : "[Video WhatsApp]";
	if (media === "audio" || media === "ptt") return "[Pesan suara WhatsApp]";
	if (media === "document") return filename ? `[Dokumen WhatsApp: ${filename}]` : "[Dokumen WhatsApp]";
	if (media === "sticker") return "[Stiker WhatsApp]";
	if (media === "location") return "[Lokasi WhatsApp]";
	if (media === "contact" || media === "vcard") return "[Kontak WhatsApp]";
	if (media === "call") return "[Panggilan WhatsApp]";
	return `[Media WhatsApp: ${media}]`;
}
function parseGowaContactsResponse(payload) {
	const data = payload;
	const rows = Array.isArray(data?.results?.data) ? data.results.data : [];
	const byWa = /* @__PURE__ */ new Map();
	for (const r of rows) {
		const jid = String(r.jid ?? "").trim();
		const wa = parseWaPeerNumber(jid);
		if (!wa) continue;
		const fullName = cleanWaDisplayName(r.full_name);
		const firstName = cleanWaDisplayName(r.first_name);
		const pushName = cleanWaDisplayName(r.push_name);
		const businessName = cleanWaDisplayName(r.business_name);
		const fallbackName = cleanWaDisplayName(r.name);
		const displayName = fullName || firstName || businessName || pushName || fallbackName || "";
		const existing = byWa.get(wa);
		if (!existing) byWa.set(wa, {
			wa,
			jid,
			displayName,
			fullName,
			firstName,
			pushName,
			businessName
		});
		else byWa.set(wa, {
			wa,
			jid: existing.jid || jid,
			fullName: existing.fullName || fullName,
			firstName: existing.firstName || firstName,
			pushName: existing.pushName || pushName,
			businessName: existing.businessName || businessName,
			displayName: existing.displayName || displayName
		});
	}
	return [...byWa.values()];
}
function parseGowaMessagesResponse(payload) {
	const data = payload;
	const rows = Array.isArray(data?.results?.data) ? data.results.data : [];
	const messages = [];
	for (const r of rows) {
		const id = String(r.id ?? "").trim();
		if (!id) continue;
		const content = extractGowaMessageText(r);
		if (!content) continue;
		let repliedToId = null;
		if (typeof r.context_metadata === "string" && r.context_metadata.trim()) try {
			const ctx = JSON.parse(r.context_metadata);
			if (typeof ctx.replied_to_id === "string" && ctx.replied_to_id.trim()) repliedToId = ctx.replied_to_id.trim();
		} catch {}
		const reactions = Array.isArray(r.reactions) ? r.reactions.map((item) => ({
			emoji: String(item.emoji ?? "").trim(),
			senderJid: String(item.sender_jid ?? item.sender ?? "").trim()
		})).filter((item) => Boolean(item.emoji)) : [];
		messages.push({
			id,
			chatJid: String(r.chat_jid ?? "").trim(),
			senderJid: String(r.sender_jid ?? "").trim(),
			senderDisplayName: cleanWaDisplayName(r.sender_display_name),
			content,
			timestamp: String(r.timestamp ?? "").trim(),
			isFromMe: Boolean(r.is_from_me),
			mediaType: r.media_type ? String(r.media_type) : null,
			filename: r.filename ? String(r.filename) : null,
			fileLength: typeof r.file_length === "number" ? r.file_length : null,
			repliedToId,
			reactions
		});
	}
	return {
		messages,
		total: typeof data?.results?.pagination?.total === "number" ? data.results.pagination.total : messages.length
	};
}
/**
* Ambil daftar percakapan terbaru dari GoWA v10 (/chats?limit=...).
*/
async function fetchGowaChats(limit = 50) {
	const env = getEnv();
	if (!isGowaConfigured(env)) return {
		ok: false,
		chats: [],
		total: 0,
		error: "GoWA belum dikonfigurasi."
	};
	const safeLimit = Math.max(1, Math.min(200, Math.floor(limit || 50)));
	try {
		const response = await fetch(`${env.gowaBaseUrl}/chats?limit=${safeLimit}`, {
			method: "GET",
			headers: buildGowaHeaders(env),
			signal: AbortSignal.timeout(1e4)
		});
		if (!response.ok) return {
			ok: false,
			chats: [],
			total: 0,
			error: `GoWA HTTP ${response.status}`
		};
		const data = await response.json().catch(() => null);
		const rows = Array.isArray(data?.results?.data) ? data.results.data : [];
		const chats = [];
		for (const r of rows) {
			const jid = String(r.jid ?? "").trim();
			const wa = parseWaPeerNumber(jid);
			if (!wa) continue;
			chats.push({
				jid,
				wa,
				name: cleanWaDisplayName(r.name),
				lastMessageTime: String(r.last_message_time ?? ""),
				archived: Boolean(r.archived),
				unreadCount: typeof r.unread_count === "number" ? r.unread_count : void 0
			});
		}
		return {
			ok: true,
			chats,
			total: typeof data?.results?.pagination?.total === "number" ? data.results.pagination.total : chats.length
		};
	} catch (err) {
		return {
			ok: false,
			chats: [],
			total: 0,
			error: err instanceof Error ? err.message : "Gagal mengambil daftar chat GoWA."
		};
	}
}
/**
* Ambil seluruh kontak WhatsApp tersinkron dari GoWA v10
* (/user/my/contacts/detailed, fallback ke /user/my/contacts).
*/
async function fetchGowaContactsDetailed(limit = 500) {
	const env = getEnv();
	if (!isGowaConfigured(env)) return {
		ok: false,
		contacts: [],
		error: "GoWA belum dikonfigurasi."
	};
	const safeLimit = Math.max(1, Math.min(1e3, Math.floor(limit || 500)));
	const headers = buildGowaHeaders(env);
	try {
		let response = await fetch(`${env.gowaBaseUrl}/user/my/contacts/detailed?limit=${safeLimit}&offset=0`, {
			method: "GET",
			headers,
			signal: AbortSignal.timeout(12e3)
		});
		if (response.status === 404) response = await fetch(`${env.gowaBaseUrl}/user/my/contacts?limit=${safeLimit}&offset=0`, {
			method: "GET",
			headers,
			signal: AbortSignal.timeout(12e3)
		});
		if (!response.ok) return {
			ok: false,
			contacts: [],
			error: `GoWA HTTP ${response.status}`
		};
		return {
			ok: true,
			contacts: parseGowaContactsResponse(await response.json().catch(() => null))
		};
	} catch (err) {
		return {
			ok: false,
			contacts: [],
			error: err instanceof Error ? err.message : "Gagal mengambil kontak GoWA."
		};
	}
}
/**
* Ambil nama & status pengguna dari GoWA (/user/info?phone=...).
*/
async function fetchGowaUserInfo(phone) {
	const env = getEnv();
	const jid = toWaJid(phone);
	if (!isGowaConfigured(env) || !jid) return {
		ok: false,
		name: "",
		verifiedName: "",
		status: ""
	};
	try {
		const response = await fetch(`${env.gowaBaseUrl}/user/info?phone=${encodeURIComponent(jid)}`, {
			method: "GET",
			headers: buildGowaHeaders(env),
			signal: AbortSignal.timeout(6e3)
		});
		if (!response.ok) return {
			ok: false,
			name: "",
			verifiedName: "",
			status: "",
			error: `HTTP ${response.status}`
		};
		const item = (await response.json().catch(() => null))?.results?.data?.[0];
		const verifiedName = cleanWaDisplayName(item?.verified_name);
		return {
			ok: true,
			name: cleanWaDisplayName(item?.name) || verifiedName,
			verifiedName,
			status: String(item?.status ?? "").trim().slice(0, 200)
		};
	} catch (err) {
		return {
			ok: false,
			name: "",
			verifiedName: "",
			status: "",
			error: err instanceof Error ? err.message : "Gagal mengambil info pengguna WA."
		};
	}
}
/**
* Ambil riwayat pesan untuk satu chat dari GoWA (/chat/{jid}/messages).
*/
async function fetchGowaChatMessages(phoneOrJid, limit = 50, offset = 0) {
	const env = getEnv();
	const jid = toWaJid(phoneOrJid);
	if (!isGowaConfigured(env) || !jid) return {
		ok: false,
		chatName: "",
		messages: [],
		total: 0,
		error: "GoWA belum siap."
	};
	const safeLimit = Math.max(1, Math.min(100, Math.floor(limit || 50)));
	const safeOffset = Math.max(0, Math.floor(offset || 0));
	try {
		const response = await fetch(`${env.gowaBaseUrl}/chat/${encodeURIComponent(jid)}/messages?limit=${safeLimit}&offset=${safeOffset}`, {
			method: "GET",
			headers: buildGowaHeaders(env),
			signal: AbortSignal.timeout(1e4)
		});
		if (!response.ok) return {
			ok: false,
			chatName: "",
			messages: [],
			total: 0,
			error: `GoWA HTTP ${response.status}`
		};
		const payload = await response.json().catch(() => null);
		const parsed = parseGowaMessagesResponse(payload);
		return {
			ok: true,
			chatName: cleanWaDisplayName(payload?.results?.chat_info?.name),
			messages: parsed.messages,
			total: parsed.total
		};
	} catch (err) {
		return {
			ok: false,
			chatName: "",
			messages: [],
			total: 0,
			error: err instanceof Error ? err.message : "Gagal mengambil pesan GoWA."
		};
	}
}
/**
* Ambil byte foto profil WA lewat server agar CSP `img-src 'self'` tetap ketat
* dan kredensial GoWA tidak pernah bocor ke browser.
*/
async function fetchGowaAvatarImage(phone, full = false) {
	const env = getEnv();
	const jid = toWaJid(phone);
	if (!isGowaConfigured(env) || !jid) return {
		ok: false,
		status: 404
	};
	const tryPreviewValues = full ? [false, true] : [true];
	try {
		let avatarUrl = "";
		let lastStatus = 404;
		for (const isPreview of tryPreviewValues) {
			const metaRes = await fetch(`${env.gowaBaseUrl}/user/avatar?phone=${encodeURIComponent(jid)}&is_preview=${isPreview ? "true" : "false"}`, {
				method: "GET",
				headers: buildGowaHeaders(env),
				signal: AbortSignal.timeout(full ? 8e3 : 6e3)
			});
			lastStatus = metaRes.status;
			if (!metaRes.ok) continue;
			const meta = await metaRes.json().catch(() => null);
			const url = String(meta?.results?.url ?? "").trim();
			if (url && /^https:\/\/[a-z0-9.-]*whatsapp\.net\//i.test(url)) {
				avatarUrl = url;
				break;
			}
		}
		if (!avatarUrl) return {
			ok: false,
			status: lastStatus === 403 ? 403 : 404
		};
		const imgRes = await fetch(avatarUrl, { signal: AbortSignal.timeout(full ? 8e3 : 6e3) });
		if (!imgRes.ok) return {
			ok: false,
			status: imgRes.status
		};
		const contentType = imgRes.headers.get("content-type") || "image/jpeg";
		if (!contentType.startsWith("image/")) return {
			ok: false,
			status: 415
		};
		const body = Buffer.from(await imgRes.arrayBuffer());
		const maxBytes = full ? 5242880 : 2097152;
		if (body.length === 0 || body.length > maxBytes) return {
			ok: false,
			status: 413
		};
		return {
			ok: true,
			contentType,
			body,
			status: 200
		};
	} catch {
		return {
			ok: false,
			status: 502
		};
	}
}
async function markGowaChatRead(phoneOrJid, read = true) {
	const env = getEnv();
	const jid = toWaJid(phoneOrJid);
	if (!isGowaConfigured(env) || !jid) return false;
	try {
		return (await fetch(`${env.gowaBaseUrl}/chat/${encodeURIComponent(jid)}/read`, {
			method: "POST",
			headers: {
				...buildGowaHeaders(env),
				"content-type": "application/json"
			},
			body: JSON.stringify({ read }),
			signal: AbortSignal.timeout(5e3)
		})).ok;
	} catch {
		return false;
	}
}
async function archiveGowaChat(phoneOrJid, archived) {
	const jid = toWaJid(phoneOrJid);
	if (!jid) return false;
	return (await gowaPostJson(`/chat/${encodeURIComponent(jid)}/archive`, { archived }, 6e3)).ok;
}
async function muteGowaChat(phoneOrJid, muted) {
	const jid = toWaJid(phoneOrJid);
	if (!jid) return false;
	return (await gowaPostJson(`/chat/${encodeURIComponent(jid)}/mute`, { muted }, 6e3)).ok;
}
async function pinGowaChat(phoneOrJid, pinned) {
	const jid = toWaJid(phoneOrJid);
	if (!jid) return false;
	return (await gowaPostJson(`/chat/${encodeURIComponent(jid)}/pin`, { pinned }, 6e3)).ok;
}
async function reactGowaMessage(messageId, phoneOrJid, emoji) {
	const env = getEnv();
	const jid = toWaJid(phoneOrJid);
	const cleanId = String(messageId ?? "").trim();
	if (!isGowaConfigured(env) || !jid || !cleanId) return {
		ok: false,
		error: "GoWA belum siap atau ID pesan tidak valid."
	};
	try {
		const res = await fetch(`${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/reaction`, {
			method: "POST",
			headers: {
				...buildGowaHeaders(env),
				"content-type": "application/json"
			},
			body: JSON.stringify({
				phone: jid,
				emoji: String(emoji ?? "").slice(0, 8)
			}),
			signal: AbortSignal.timeout(8e3)
		});
		if (!res.ok) return {
			ok: false,
			error: `GoWA HTTP ${res.status}`
		};
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Gagal mengirim reaksi WA."
		};
	}
}
function normalizeWaReceiptType(raw) {
	const val = String(raw ?? "").trim().toLowerCase();
	if (val === "read" || val === "read-self" || val === "played" || val === "played-self") return "read";
	if (val === "delivered" || val === "delivery") return "delivered";
	if (val === "server" || val === "sent" || val === "sender") return "sent";
	return "";
}
async function gowaPostJson(pathSuffix, payload, timeoutMs = 8e3) {
	const env = getEnv();
	if (!isGowaConfigured(env)) return {
		ok: false,
		error: "GoWA belum aktif."
	};
	try {
		const res = await fetch(`${env.gowaBaseUrl}${pathSuffix}`, {
			method: "POST",
			headers: {
				...buildGowaHeaders(env),
				"content-type": "application/json"
			},
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (!res.ok) return {
			ok: false,
			error: `GoWA HTTP ${res.status}`
		};
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Gagal menghubungi GoWA."
		};
	}
}
async function editGowaMessage(messageId, phoneOrJid, message) {
	const jid = toWaJid(phoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau nomor tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/update`, {
		phone: jid,
		message: message.slice(0, MAX_LENGTH)
	});
}
async function revokeGowaMessage(messageId, phoneOrJid) {
	const jid = toWaJid(phoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau nomor tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/revoke`, { phone: jid });
}
async function deleteGowaMessageForMe(messageId, phoneOrJid) {
	const jid = toWaJid(phoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau nomor tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/delete`, { phone: jid });
}
async function starGowaMessage(messageId, phoneOrJid, starred) {
	const jid = toWaJid(phoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau nomor tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/${starred ? "star" : "unstar"}`, { phone: jid });
}
async function pinGowaMessage(messageId, phoneOrJid, pinned) {
	const jid = toWaJid(phoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau nomor tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/${pinned ? "pin" : "unpin"}`, pinned ? {
		phone: jid,
		duration: 604800
	} : { phone: jid });
}
async function forwardGowaMessage(messageId, targetPhoneOrJid) {
	const jid = toWaJid(targetPhoneOrJid);
	const id = String(messageId ?? "").trim();
	if (!jid || !id) return {
		ok: false,
		error: "ID pesan atau tujuan tidak valid."
	};
	return gowaPostJson(`/message/${encodeURIComponent(id)}/forward`, { phone: jid });
}
async function subscribeGowaPresence(phoneOrJid) {
	const jid = toWaJid(phoneOrJid);
	if (!jid) return false;
	return (await gowaPostJson("/user/presence/subscribe", { phone: jid }, 4e3)).ok;
}
async function sendGowaChatPresence(phoneOrJid, action) {
	const jid = toWaJid(phoneOrJid);
	if (!jid) return false;
	return (await gowaPostJson("/send/chat-presence", {
		phone: jid,
		action
	}, 4e3)).ok;
}
/**
* Unduh & dekripsi media pesan WhatsApp dari GoWA v10 (`GET /message/:id/download?phone=...`).
* Mendukung respons JSON `{ results: { file_url, file_path, media_type, filename } }`
* maupun stream biner langsung. Hanya mengambil URL dari origin `GOWA_BASE_URL` (anti-SSRF).
*/
async function fetchGowaMessageMedia(phoneOrJid, waMessageId) {
	const env = getEnv();
	const jid = phoneOrJid.trim().toLowerCase() === "status@broadcast" ? "status@broadcast" : toWaJid(phoneOrJid);
	const cleanId = String(waMessageId ?? "").trim();
	if (!isGowaConfigured(env) || !jid || !cleanId) return {
		ok: false,
		status: 404
	};
	try {
		const res = await fetch(`${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/download?phone=${encodeURIComponent(jid)}`, {
			method: "GET",
			headers: buildGowaHeaders(env),
			signal: AbortSignal.timeout(15e3)
		});
		if (!res.ok) return {
			ok: false,
			status: res.status
		};
		const ct = res.headers.get("content-type") || "";
		if (!ct.includes("application/json")) {
			const buf = Buffer.from(await res.arrayBuffer());
			if (buf.length === 0 || buf.length > 20971520) return {
				ok: false,
				status: 413
			};
			return {
				ok: true,
				contentType: ct || "application/octet-stream",
				body: buf,
				status: 200
			};
		}
		const r = (await res.json().catch(() => null))?.results;
		if (!r) return {
			ok: false,
			status: 404
		};
		const gowaOrigin = new URL(env.gowaBaseUrl).origin;
		let targetUrl = "";
		if (r.file_url) try {
			const parsed = new URL(r.file_url);
			if (parsed.origin === gowaOrigin) targetUrl = parsed.toString();
		} catch {
			targetUrl = "";
		}
		if (!targetUrl && r.file_path) {
			const rel = String(r.file_path).replace(/^\/+/, "");
			if (rel && !rel.includes("..")) targetUrl = `${env.gowaBaseUrl}/${rel}`;
		}
		if (!targetUrl) return {
			ok: false,
			status: 404
		};
		const fileRes = await fetch(targetUrl, {
			method: "GET",
			headers: buildGowaHeaders(env),
			signal: AbortSignal.timeout(2e4)
		});
		if (!fileRes.ok) return {
			ok: false,
			status: fileRes.status
		};
		const buf = Buffer.from(await fileRes.arrayBuffer());
		if (buf.length === 0 || buf.length > 20971520) return {
			ok: false,
			status: 413
		};
		const rawFileCt = fileRes.headers.get("content-type") || "";
		return {
			ok: true,
			contentType: rawFileCt && !rawFileCt.includes("octet-stream") ? rawFileCt : mimeFromWaMediaType(r.media_type, r.filename),
			filename: defaultFilenameForWaMedia(r.media_type, r.filename),
			body: buf,
			status: 200
		};
	} catch {
		return {
			ok: false,
			status: 502
		};
	}
}
async function sendGowaMediaBuffer(input) {
	const env = getEnv();
	const jid = input.to.trim().toLowerCase() === "status@broadcast" ? "status@broadcast" : toWaJid(input.to);
	if (!isGowaConfigured(env) || !jid) return {
		ok: false,
		error: "GoWA belum aktif atau nomor tidak valid."
	};
	const endpoint = input.kind === "image" ? "/send/image" : input.kind === "video" ? "/send/video" : input.kind === "audio" ? "/send/audio" : input.kind === "sticker" ? "/send/sticker" : "/send/file";
	const fieldName = input.kind === "image" ? "image" : input.kind === "video" ? "video" : input.kind === "audio" ? "audio" : input.kind === "sticker" ? "sticker" : "file";
	const form = new FormData();
	form.append("phone", jid);
	if (input.caption && input.kind !== "audio" && input.kind !== "sticker") form.append("caption", input.caption.slice(0, 1e3));
	if (input.kind === "audio" && input.ptt) form.append("ptt", "true");
	if (input.replyMessageId) form.append("reply_message_id", input.replyMessageId);
	const blob = new Blob([new Uint8Array(input.buffer)], { type: input.mime || "application/octet-stream" });
	form.append(fieldName, blob, input.filename || "media");
	try {
		const res = await fetch(`${env.gowaBaseUrl}${endpoint}`, {
			method: "POST",
			headers: buildGowaHeaders(env),
			body: form,
			signal: AbortSignal.timeout(25e3)
		});
		const data = await res.json().catch(() => null);
		const ok = res.ok && (!data?.code || data.code.toUpperCase() === "SUCCESS");
		return {
			ok,
			messageId: typeof data?.results?.message_id === "string" ? data.results.message_id.trim() : void 0,
			error: ok ? void 0 : data?.message || `GoWA HTTP ${res.status}`
		};
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Gagal mengirim media ke GoWA."
		};
	}
}
async function gowaPostSendJson(pathSuffix, payload) {
	const env = getEnv();
	if (!isGowaConfigured(env)) return {
		ok: false,
		error: "GoWA belum aktif."
	};
	try {
		const res = await fetch(`${env.gowaBaseUrl}${pathSuffix}`, {
			method: "POST",
			headers: {
				...buildGowaHeaders(env),
				"content-type": "application/json"
			},
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(12e3)
		});
		const data = await res.json().catch(() => null);
		const ok = res.ok && (!data?.code || data.code.toUpperCase() === "SUCCESS");
		return {
			ok,
			messageId: typeof data?.results?.message_id === "string" ? data.results.message_id.trim() : void 0,
			error: ok ? void 0 : data?.message || `GoWA HTTP ${res.status}`
		};
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Gagal menghubungi GoWA."
		};
	}
}
async function sendGowaContact(to, contactName, contactPhone) {
	const jid = toWaJid(to);
	const cleanPhone = normalizeWA(contactPhone);
	if (!jid || !cleanPhone || !contactName.trim()) return {
		ok: false,
		error: "Data kontak tidak lengkap."
	};
	return gowaPostSendJson("/send/contact", {
		phone: jid,
		contact_name: contactName.trim().slice(0, 80),
		contact_phone: cleanPhone
	});
}
async function sendGowaPoll(to, question, options, maxAnswer = 1) {
	const jid = toWaJid(to);
	const cleanOptions = options.map((o) => o.trim().slice(0, 100)).filter(Boolean).slice(0, 12);
	if (!jid || !question.trim() || cleanOptions.length < 2) return {
		ok: false,
		error: "Pertanyaan & minimal 2 opsi wajib diisi."
	};
	return gowaPostSendJson("/send/poll", {
		phone: jid,
		question: question.trim().slice(0, 255),
		options: cleanOptions,
		max_answer: Math.max(1, Math.min(cleanOptions.length, Math.floor(maxAnswer || 1)))
	});
}
async function sendGowaLocation(to, latitude, longitude, name = "", address = "") {
	const jid = toWaJid(to);
	if (!jid || !latitude.trim() || !longitude.trim()) return {
		ok: false,
		error: "Koordinat lokasi tidak valid."
	};
	return gowaPostSendJson("/send/location", {
		phone: jid,
		latitude: latitude.trim(),
		longitude: longitude.trim(),
		name: name.trim().slice(0, 120),
		address: address.trim().slice(0, 240)
	});
}
/** Kirim Snap / Status teks WhatsApp ke `status@broadcast` via GoWA. */
async function sendGowaTextStatus(input) {
	const message = input.text.trim().slice(0, 700);
	if (!message) return {
		ok: false,
		error: "Isi status tidak boleh kosong."
	};
	return gowaPostSendJson("/send/message", {
		phone: "status@broadcast",
		message,
		background_color: /^#[0-9a-fA-F]{6}$/.test(input.backgroundColor ?? "") ? input.backgroundColor : "#111b21",
		text_color: /^#[0-9a-fA-F]{6}$/.test(input.textColor ?? "") ? input.textColor : "#ffffff",
		font: typeof input.font === "number" ? input.font : 1
	});
}
/** Hapus / tarik kembali Snap / Status WhatsApp milik sendiri via GoWA. */
async function revokeGowaStatus(messageId) {
	const cleanId = String(messageId ?? "").trim();
	if (!cleanId) return {
		ok: false,
		error: "ID status kosong."
	};
	const env = getEnv();
	if (!isGowaConfigured(env)) return {
		ok: false,
		error: "GoWA belum aktif."
	};
	try {
		const res = await fetch(`${env.gowaBaseUrl}/message/${encodeURIComponent(cleanId)}/revoke`, {
			method: "POST",
			headers: {
				...buildGowaHeaders(env),
				"content-type": "application/json"
			},
			body: JSON.stringify({ phone: "status@broadcast" }),
			signal: AbortSignal.timeout(1e4)
		});
		const data = await res.json().catch(() => null);
		const ok = res.ok && (!data?.code || data.code.toUpperCase() === "SUCCESS");
		return {
			ok,
			error: ok ? void 0 : data?.message || `GoWA HTTP ${res.status}`
		};
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Gagal menghapus status di GoWA."
		};
	}
}
/**
* Verifikasi HMAC-SHA256 webhook GoWA (X-Hub-Signature-256).
*/
function verifyGowaWebhookSignature(rawBody, signatureHeader) {
	const env = getEnv();
	if (!env.waWebhookSecret || !signatureHeader) return false;
	const clean = signatureHeader.trim();
	const expectedHex = crypto.createHmac("sha256", env.waWebhookSecret).update(rawBody).digest("hex");
	const expectedWithPrefix = `sha256=${expectedHex}`;
	const candidate = clean.startsWith("sha256=") ? expectedWithPrefix : expectedHex;
	const a = Buffer.from(clean);
	const b = Buffer.from(candidate);
	return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// src/lib/quiet-hours-window.ts
init_quiet_hours();
/** Bagian tanggal/jam pada zona tertentu. */
function partsInZone(now, timeZone) {
	try {
		const parts = new Intl.DateTimeFormat("en-GB", {
			timeZone,
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			hour12: false
		}).formatToParts(now);
		const pick = (type) => Number(parts.find((p) => p.type === type)?.value ?? "0");
		return {
			year: pick("year"),
			month: pick("month"),
			day: pick("day"),
			hour: pick("hour") % 24,
			minute: pick("minute")
		};
	} catch {
		return {
			year: now.getUTCFullYear(),
			month: now.getUTCMonth() + 1,
			day: now.getUTCDate(),
			hour: now.getUTCHours(),
			minute: now.getUTCMinutes()
		};
	}
}
/** Selisih offset zona terhadap UTC pada saat tertentu, dalam menit. */
function zoneOffsetMinutes(now, timeZone) {
	const p = partsInZone(now, timeZone);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
	const utc = Math.floor(now.getTime() / 6e4) * 6e4;
	return Math.round((asUtc - utc) / 6e4);
}
/**
* Waktu (UTC) ketika jam tenang penerima berakhir, bila `now` sedang di dalamnya.
*
* Mengembalikan `null` bila jam tenang mati, konfigurasinya tidak valid, atau
* `now` sudah di luar rentang. Jam mulai sama dengan jam selesai berarti tidak
* ada jam tenang (konsisten dengan `isWithinQuietHours`).
*/
function quietHoursEnd(now, prefs, isInside) {
	if (!prefs.quiet_hours_enabled) return null;
	const end = parseClock(prefs.quiet_end);
	if (!end) return null;
	if (!isInside(now, prefs)) return null;
	const timeZone = isValidTimezone(prefs.timezone) ? prefs.timezone.trim() : DEFAULT_TIMEZONE;
	const p = partsInZone(now, timeZone);
	const dayOffset = p.hour * 60 + p.minute < end.hour * 60 + end.minute ? 0 : 1;
	const naiveUtc = Date.UTC(p.year, p.month - 1, p.day + dayOffset, end.hour, end.minute);
	const offsetAtTarget = zoneOffsetMinutes(new Date(naiveUtc), timeZone);
	let result = naiveUtc - offsetAtTarget * 6e4;
	const secondOffset = zoneOffsetMinutes(new Date(result), timeZone);
	if (secondOffset !== offsetAtTarget) result = naiveUtc - secondOffset * 6e4;
	return new Date(result);
}
// server/gateways/notifications.ts
/**
* Jembatan event pesanan -> Web Push. Semua kegagalan notifikasi ditelan
* agar alur utama pesanan/pembayaran tidak pernah ikut gagal.
*/
init_store();
init_quiet_hours();
var EMPTY$1 = {
	configured: false,
	sent: 0,
	failed: 0
};
/**
* Kunci entri antrean ketika penerima sedang jam tenang.
*
* Mengembalikan `true` bila notifikasi tercatat untuk dikirim ulang. Tanpa ini
* notifikasi yang jatuh di jam tenang hilang selamanya — penerima tidak pernah
* tahu, karena tidak ada yang memberitahunya setelah jam tenang berakhir.
*/
async function queueForLater(recipientType, ref, payload) {
	try {
		const prefs = await storeRepo.getNotificationPreferences(recipientType, ref);
		const end = quietHoursEnd(/* @__PURE__ */ new Date(), prefs, isWithinQuietHours);
		if (!end) return false;
		await storeRepo.enqueueQuietPush({
			recipient_type: recipientType,
			recipient_ref: ref,
			title: payload.title,
			body: payload.body,
			url: payload.url ?? "/",
			tag: payload.tag?.slice(0, 80) || "in-torma",
			suppressed_count: 1,
			next_attempt_at: end.toISOString()
		});
		return true;
	} catch (err) {
		logger.warn("push", {
			msg: "queue quiet push failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return false;
	}
}
/**
* Apakah penerima sedang dalam jam tenang. Notifikasi uji sengaja **tidak**
* memakai ini: pengguna menekan tombolnya sendiri, jadi menahannya hanya
* membingungkan ("kenapa tombol uji tidak mengirim apa pun?").
*/
async function inQuietHours(recipientType, ref) {
	try {
		const prefs = await storeRepo.getNotificationPreferences(recipientType, ref);
		return isWithinQuietHours(/* @__PURE__ */ new Date(), prefs);
	} catch (err) {
		logger.warn("push", {
			msg: "read quiet hours failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return false;
	}
}
async function sendTo(records, payload) {
	try {
		const result = await deliverPush(records, payload);
		if (result.deadEndpoints?.length) await Promise.all(result.deadEndpoints.map((endpoint) => storeRepo.deletePushSubscription(endpoint).catch(() => 0)));
		return {
			configured: result.configured,
			sent: result.sent,
			failed: result.failed
		};
	} catch (err) {
		logger.warn("push", {
			msg: "notification send failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return {
			...EMPTY$1,
			configured: await isPushConfigured()
		};
	}
}
/** Kabari seluruh perangkat studio (admin) yang sudah mengaktifkan notifikasi. */
async function notifyAdmins(payload) {
	if (!await isPushConfigured()) return EMPTY$1;
	if (await inQuietHours("admin", "studio")) return {
		configured: true,
		sent: 0,
		failed: 0,
		quiet: true,
		queued: await queueForLater("admin", "studio", payload)
	};
	try {
		const records = await storeRepo.getPushSubscriptions("admin");
		if (records.length === 0) return {
			configured: true,
			sent: 0,
			failed: 0
		};
		return await sendTo(records, payload);
	} catch (err) {
		logger.warn("push", {
			msg: "load admin subscriptions failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return EMPTY$1;
	}
}
/** Kabari pelanggan tertentu, hanya ke perangkat yang terhubung dengan nomor WA-nya. */
async function notifyCustomer(wa, payload) {
	if (!await isPushConfigured()) return EMPTY$1;
	if (await inQuietHours("customer", wa)) return {
		configured: true,
		sent: 0,
		failed: 0,
		quiet: true,
		queued: await queueForLater("customer", wa, payload)
	};
	try {
		const records = await storeRepo.getPushSubscriptions("customer", wa);
		if (records.length === 0) return {
			configured: true,
			sent: 0,
			failed: 0
		};
		return await sendTo(records, payload);
	} catch (err) {
		logger.warn("push", {
			msg: "load customer subscriptions failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return EMPTY$1;
	}
}
function normalizeCancelReason(value) {
	return String(value ?? "").trim().slice(0, 500);
}
/** Alasan harus cukup jelas agar admin bisa menindaklanjuti tanpa bolak-balik chat. */
function cancelReasonError(reason) {
	if (reason.length < 8) return `Ceritakan alasan pembatalan minimal 8 karakter.`;
	return null;
}
/** Null berarti permintaan boleh diajukan; string berisi alasan penolakan. */
function cancelRequestBlocker(order) {
	if (order.status === "selesai") return "Pesanan yang sudah selesai tidak dapat dibatalkan.";
	if (order.status === "batal") return "Pesanan ini sudah dibatalkan.";
	if (order.cancel_requested_at) return "Permintaan pembatalan sedang menunggu tinjauan admin.";
	return null;
}
var WA_SHAPE_RE = /^\+?[\d\s().-]{6,}$/;
/**
* Membaca input bebas dari pelanggan: kode pesanan, nomor WA, atau nama.
* Dipakai klien maupun server supaya pelacakan konsisten.
*/
function parseCustomerQuery(raw) {
	const text = String(raw ?? "").trim();
	const code = normalizeCode(text);
	const wa = normalizeWA(text);
	let kind = "none";
	if (text) {
		if (/^INT-?/.test(code)) kind = "code";
		else if (WA_SHAPE_RE.test(text) && wa) kind = "wa";
		else if (isValidCode(code)) kind = "code";
		else kind = "nama";
	}
	return {
		kind,
		code,
		wa,
		text
	};
}
function digitsOf(value) {
	return String(value ?? "").replace(/\D/g, "");
}
/** Nomor pembanding (ternormalisasi 62xxxx) untuk mencocokkan pemilik pesanan. */
function phoneOf(value) {
	return normalizeWA(value) || digitsOf(value);
}
/**
* Bukti kepemilikan pesanan: nomor WA yang diberikan harus sama persis
* dengan nomor pemesan. Nama atau potongan nomor tidak pernah cukup.
*/
function isOrderOwnedBy(order, wa) {
	const claimed = phoneOf(wa);
	return claimed.length >= 8 && phoneOf(order.wa) === claimed;
}
function orderTime(order) {
	const time = new Date(order.created_at).getTime();
	return Number.isFinite(time) ? time : 0;
}
/** Identitas pelanggan ringkas dari daftar pesanan + nama yang sudah tersimpan. */
function buildCustomerProfile(orders, overrides) {
	const sorted = [...orders].sort((a, b) => orderTime(a) - orderTime(b));
	const first = sorted[0] ?? null;
	const last = sorted[sorted.length - 1] ?? null;
	const wa = phoneOf(overrides?.wa ?? "") || (last ? phoneOf(last.wa) : "");
	const name = (overrides?.name ?? "").trim() || (last?.name ?? "").trim() || "Pelanggan in.torma";
	if (!wa && !orders.length) return null;
	return {
		wa,
		name,
		orders: orders.length,
		first_at: first?.created_at ?? null,
		last_at: last?.created_at ?? null
	};
}
function toCustomerOrderMatch(order) {
	return {
		code: order.code,
		service_label: order.service_label,
		status: order.status,
		customer_name: order.name,
		price: order.price,
		paid: order.paid,
		created_at: order.created_at
	};
}
function toCustomerPortalOrder(order) {
	return {
		id: order.id,
		code: order.code,
		service_id: order.service_id,
		service_label: order.service_label,
		category: order.category,
		name: order.name,
		wa: order.wa,
		brief: order.brief,
		file_link: order.file_link,
		file_name: order.file_name,
		qty: order.qty,
		width_cm: order.width_cm,
		height_cm: order.height_cm,
		unit_label: order.unit_label,
		unit_rate: order.unit_rate,
		subtotal: order.subtotal,
		discount_amount: order.discount_amount,
		promo_code: order.promo_code,
		price: order.price,
		paid: order.paid,
		payment_status: order.payment_status,
		payment_proof_note: order.payment_proof_note,
		payment_proof_at: order.payment_proof_at,
		status: order.status,
		deadline_at: order.deadline_at,
		admin_note: order.admin_note,
		cancel_requested_at: order.cancel_requested_at,
		cancel_reason: order.cancel_reason,
		snapshot: order.snapshot,
		created_at: order.created_at,
		updated_at: order.updated_at
	};
}
// src/lib/tracking-timeline.ts
var STAGE_DEFS = [
	{
		key: "payment",
		label: "Menunggu Pembayaran"
	},
	{
		key: "file_check",
		label: "Verifikasi File"
	},
	{
		key: "design",
		label: "Desain"
	},
	{
		key: "acc",
		label: "Menunggu ACC"
	},
	{
		key: "printing",
		label: "Cetak"
	},
	{
		key: "qc",
		label: "QC"
	},
	{
		key: "ready",
		label: "Siap Ambil"
	},
	{
		key: "done",
		label: "Selesai"
	}
];
function isPaid(order) {
	const ps = String(order.payment_status ?? "");
	return Boolean(order.paid) || ps === "approved" || ps === "paid";
}
function buildTrackingTimeline(order, latestProofStatus) {
	if (order.status === "batal") return STAGE_DEFS.map((def, idx) => ({
		key: def.key,
		label: def.label,
		state: idx === 0 ? "cancelled" : "pending",
		detail: idx === 0 ? "Pesanan telah dibatalkan." : "Tidak dilanjutkan."
	}));
	const paid = isPaid(order);
	const designStage = order.workflow?.design_stage ?? "brief";
	const qcStatus = order.qc?.status ?? "belum";
	const handed = order.pickup?.handed ?? 0;
	const totalQty = order.qty && order.qty > 0 ? order.qty : 1;
	let activeIndex = 0;
	if (order.status === "selesai") activeIndex = 8;
	else if (handed >= totalQty && totalQty > 0 && qcStatus === "lolos") activeIndex = 7;
	else if (qcStatus === "lolos" || qcStatus === "tidak_wajib" && order.status === "dikerjakan" && designStage === "siap") activeIndex = qcStatus === "lolos" ? 6 : 4;
	else if (qcStatus === "rework") activeIndex = 5;
	else if (order.status === "dikerjakan") activeIndex = designStage === "siap" ? 4 : 2;
	else if (order.status === "revisi" || latestProofStatus === "revisi") activeIndex = 3;
	else if (latestProofStatus === "menunggu" || designStage === "verifikasi") activeIndex = 3;
	else if (!paid) activeIndex = 0;
	else if (designStage === "desain") activeIndex = 2;
	else if (designStage === "siap" || designStage === "tidak_wajib") activeIndex = 4;
	else if (order.file_status === "siap_cetak") activeIndex = 2;
	else activeIndex = 1;
	const details = {
		payment: paid ? "Pembayaran terverifikasi." : order.payment_status === "pending_review" ? "Bukti bayar sedang diperiksa kasir." : "Menunggu pelunasan pesanan.",
		file_check: order.file_status === "siap_cetak" ? "File dinyatakan siap cetak." : "Tim mengecek resolusi, ukuran, dan kelengkapan file.",
		design: designStage === "tidak_wajib" ? "Langsung cetak tanpa tahap desain." : designStage === "siap" ? "Desain final telah dikunci." : "Tim studio menyiapkan layout cetak.",
		acc: latestProofStatus === "disetujui" ? "Proof desain disetujui." : latestProofStatus === "revisi" ? "Sedang memproses revisi dari catatan pelanggan." : latestProofStatus === "menunggu" ? "Menunggu persetujuan proof dari pelanggan." : designStage === "verifikasi" ? "Verifikasi akhir sebelum produksi." : "Menunggu preview desain.",
		printing: order.status === "dikerjakan" ? "Pesanan sedang diproses mesin produksi." : activeIndex > 4 ? "Proses cetak selesai." : "Masuk antrean produksi.",
		qc: qcStatus === "lolos" ? "Lulus pemeriksaan kualitas." : qcStatus === "rework" ? "Perlu perbaikan ulang sebelum siap ambil." : qcStatus === "tidak_wajib" ? "QC tidak diwajibkan untuk pesanan ini." : "Menunggu pemeriksaan kualitas.",
		ready: handed > 0 && handed < totalQty ? `Sebagian diambil (${handed}/${totalQty}).` : activeIndex === 6 ? "Pesanan siap diambil / dikirim." : activeIndex > 6 ? "Sudah diserahkan." : "Belum siap diambil.",
		done: order.status === "selesai" ? "Pesanan telah selesai. Terima kasih!" : "Menunggu penyelesaian serah terima."
	};
	return STAGE_DEFS.map((def, idx) => {
		let state;
		if (idx < activeIndex) state = "done";
		else if (idx === activeIndex) state = "active";
		else state = "pending";
		return {
			key: def.key,
			label: def.label,
			state,
			detail: details[def.key]
		};
	});
}
// server/lib/admin-sessions.ts
init_store();
/** Berapa lama cache boleh dianggap segar sebelum membaca database lagi. */
var REVOKED_CACHE_TTL_MS = 1e4;
var cache = {
	jtis: /* @__PURE__ */ new Set(),
	loadedAt: 0
};
/** Jangan menyentuh database lebih dari sekali per TTL, walau request padat. */
var refreshInFlight = null;
/**
* Muat ulang daftar `jti` yang dicabut dari database.
*
* Tidak pernah melempar: bila database bermasalah, daftar lama tetap dipakai
* (fail-open pada cache, bukan mengunci semua admin keluar dari konsol).
*/
async function refreshRevokedFromDatabase(force = false) {
	if (!force && Date.now() - cache.loadedAt < REVOKED_CACHE_TTL_MS) return;
	if (refreshInFlight) return refreshInFlight;
	const sql = getPgSql();
	if (!sql) return;
	refreshInFlight = (async () => {
		try {
			const rows = await sql.query(`select jti from admin_sessions where revoked_at is not null and expires_at > now()`);
			cache = {
				jtis: new Set(rows.map((row) => String(row.jti))),
				loadedAt: Date.now()
			};
		} catch {
			cache = {
				...cache,
				loadedAt: Date.now()
			};
		} finally {
			refreshInFlight = null;
		}
	})();
	return refreshInFlight;
}
/**
* Apakah token dengan `jti` ini sudah dicabut? Sinkron, memakai cache.
* Pemanggil sebaiknya memicu `refreshRevokedFromDatabase()` lebih dulu bila
* permintaan datang setelah TTL lewat.
*/
function isTokenRevoked(jti) {
	return cache.jtis.has(jti);
}
/** Catat sesi baru agar bisa dilihat dan dicabut. Tidak fatal bila gagal. */
async function recordAdminSession(jti, actor, expiresAt) {
	const sql = getPgSql();
	if (!sql) return;
	try {
		await sql.query(`insert into admin_sessions (jti, actor, expires_at)
       values ($1, $2, to_timestamp($3 / 1000.0))
       on conflict (jti) do nothing`, [
			jti,
			actor,
			expiresAt
		]);
	} catch {}
}
/**
* Cabut satu sesi. Mengembalikan `true` bila tercatat.
*
* Cache diperbarui LEBIH DULU, jadi token langsung ditolak di proses ini walau
* penulisan database lambat atau gagal.
*/
async function revokeAdminSession(jti) {
	cache.jtis.add(jti);
	const sql = getPgSql();
	if (!sql) return true;
	try {
		await sql.query(`update admin_sessions set revoked_at = now() where jti = $1 and revoked_at is null`, [jti]);
		return true;
	} catch {
		return false;
	}
}
// server/lib/responses.ts
function badRequest(res, error, extra) {
	return res.status(400).json({
		error,
		...extra
	});
}
function unauthorized(res, error = "Tidak terautentikasi.") {
	return res.status(401).json({
		ok: false,
		error
	});
}
function forbidden(res, error = "Akses ditolak.") {
	return res.status(403).json({
		ok: false,
		error
	});
}
function notFound(res, error = "Sumber tidak ditemukan.") {
	return res.status(404).json({
		ok: false,
		error
	});
}
// server/lib/customer-session.ts
/**
* Sesi pelanggan bertanda tangan (HMAC-SHA256).
*
* LATAR BELAKANG (audit F-3 / R-05):
* Selama ini identitas pelanggan adalah header `x-customer-wa` yang dikirim
* klien tanpa bukti apa pun. Artinya siapa pun yang tahu nomor WhatsApp
* seseorang dapat membuka pesanan orang itu. Token ini membuat identitas
* tersebut dapat DIBUKTIKAN oleh server, kedaluwarsa, dan dicabut.
*
* MIGRASI BERTAHAP (penting):
* Header `x-customer-wa` BELUM dicabut. Parameter `allowLegacyHeader` default
* `true` supaya SPA yang sudah beredar tetap jalan. Jalur sesi diperiksa lebih
* dulu, jadi begitu klien mengirim token, token itu yang berlaku — header
* tidak bisa menimpanya. Setelah klien diperbarui, default dapat diubah
* menjadi `false` di satu tempat.
*
* Token TIDAK memuat data pribadi: yang ditandatangani adalah hash nomor,
* bukan nomor itu sendiri.
*/
init_env();
/** Umur sesi pelanggan. Cukup panjang untuk satu kunjungan, cukup pendek untuk dicabut. */
var CUSTOMER_SESSION_TTL_MS = 432e5;
var CUSTOMER_SESSION_COOKIE = "intorma_customer";
/** Hash nomor: yang ditandatangani token, bukan nomornya. */
function subjectOf(wa) {
	return crypto.createHash("sha256").update(`wa:${phoneOf(wa)}`).digest("hex").slice(0, 32);
}
function sign(payload) {
	const env = getEnv();
	return crypto.createHmac("sha256", env.uploadSecret).update(payload).digest("base64url");
}
function timingSafeEqualStr$1(a, b) {
	const ab = Buffer.from(a);
	const bb = Buffer.from(b);
	if (ab.length !== bb.length) return false;
	return crypto.timingSafeEqual(ab, bb);
}
/**
* Terbitkan sesi untuk nomor yang SUDAH dipastikan memiliki pesanan.
* Pemanggil wajib memeriksa kepemilikan lebih dulu: fungsi ini tidak
* memverifikasi apa pun tentang pelanggan.
*/
function issueCustomerSession(wa) {
	const phone = phoneOf(wa);
	if (phone.length < 8) throw new Error("Nomor WhatsApp tidak valid untuk sesi pelanggan.");
	const exp = Date.now() + CUSTOMER_SESSION_TTL_MS;
	const payload = `${subjectOf(phone)}.${exp}`;
	return {
		token: `${payload}.${sign(payload)}`,
		expiresAt: exp
	};
}
/** Verifikasi token tanpa menyentuh database. */
function verifyCustomerSession(token, now = Date.now()) {
	const parts = String(token ?? "").trim().split(".");
	if (parts.length !== 3) return {
		ok: false,
		wa: ""
	};
	const [subject, expStr, sig] = parts;
	const exp = Number(expStr);
	if (!subject || !Number.isFinite(exp) || exp < now) return {
		ok: false,
		wa: ""
	};
	if (!timingSafeEqualStr$1(sig, sign(`${subject}.${expStr}`))) return {
		ok: false,
		wa: ""
	};
	return {
		ok: true,
		wa: subject
	};
}
/** Cocokkan klaim nomor klien dengan subjek token. */
function sessionMatchesWa(session, wa) {
	if (!session.ok) return false;
	const phone = phoneOf(wa);
	if (phone.length < 8) return false;
	return timingSafeEqualStr$1(subjectOf(phone), session.wa);
}
/**
* Tentukan identitas pelanggan dari request.
*
* `allowLegacyHeader` sengaja default `true` selama migrasi. Setelah SPA
* mengirim token, ubah default menjadi `false` agar header tidak lagi diterima.
*/
function resolveCustomerCaller(req, options = {}) {
	const allowLegacy = options.allowLegacyHeader ?? true;
	const candidate = extractSessionToken(req);
	if (candidate) {
		const session = verifyCustomerSession(candidate);
		if (session.ok) {
			const claimed = normalizeWA(String(req.get("x-customer-wa") ?? ""));
			if (claimed && sessionMatchesWa(session, claimed)) return {
				wa: claimed,
				via: "session"
			};
			return {
				wa: "",
				via: "none"
			};
		}
		return {
			wa: "",
			via: "none"
		};
	}
	if (!allowLegacy) return {
		wa: "",
		via: "none"
	};
	const legacy = normalizeWA(String(req.get("x-customer-wa") ?? ""));
	return legacy ? {
		wa: legacy,
		via: "legacy"
	} : {
		wa: "",
		via: "none"
	};
}
function extractSessionToken(req) {
	const header = String(req.get("x-customer-session") ?? "").trim();
	if (header) return header;
	const auth = req.headers.authorization;
	if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
	const cookie = req.headers.cookie;
	if (cookie) for (const part of cookie.split(";")) {
		const [name, ...rest] = part.trim().split("=");
		if (name === "intorma_customer") return decodeURIComponent(rest.join("="));
	}
	return "";
}
/** Atribut kuki sesi: HttpOnly agar tidak bisa dicuri JavaScript. */
function customerSessionCookie(token) {
	const maxAge = Math.floor(CUSTOMER_SESSION_TTL_MS / 1e3);
	const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
	return `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
// server/lib/middleware.ts
/**
* Express middleware bersama: admin auth check, customer ownership check,
* request body shape validation.
*/
init_env();
init_rbac();
function timingSafeEqualStr(a, b) {
	const ab = Buffer.from(a);
	const bb = Buffer.from(b);
	if (ab.length !== bb.length) return false;
	return crypto.timingSafeEqual(ab, bb);
}
/**
* Masa berlaku token admin.
*
* Sengaja diekspor: nilai ini juga dipakai untuk mencatat sesi, dan tes
* memeriksa agar umur sesi yang tercatat sama dengan umur token.
*/
var ADMIN_TOKEN_TTL_MS = 6048e5;
/**
* Buat token admin. Format: `actorB64.exp.jti.sig`.
*
* `jti` adalah penanda unik sesi yang IKUT ditandatangani, sehingga logout
* dapat mencabut satu token tertentu tanpa memengaruhi token lain. Token lama
* berformat `actorB64.exp.nonce.sig` tetap diterima (lihat verifyAdminHeader).
*/
function signAdminTokenWithJti(actor) {
	const env = getEnv();
	const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
	const jti = crypto.randomBytes(12).toString("hex");
	const payload = `${Buffer.from(actor).toString("base64url")}.${expiresAt}.${jti}`;
	return {
		token: `${payload}.${crypto.createHmac("sha256", env.adminSecret).update(payload).digest("hex")}`,
		jti,
		expiresAt
	};
}
function verifyAdminHeader(req) {
	const auth = req.headers.authorization;
	if (!auth?.startsWith("Bearer ")) return {
		ok: false,
		actor: "admin"
	};
	const parts = auth.slice(7).trim().split(".");
	if (parts.length !== 4) return {
		ok: false,
		actor: "admin"
	};
	const [actorB64, expStr, jti, sig] = parts;
	const expiresAt = Number(expStr);
	if (!actorB64 || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return {
		ok: false,
		actor: "admin"
	};
	const env = getEnv();
	const payload = `${actorB64}.${expStr}.${jti}`;
	if (!timingSafeEqualStr(sig, crypto.createHmac("sha256", env.adminSecret).update(payload).digest("hex"))) return {
		ok: false,
		actor: "admin"
	};
	if (jti && isTokenRevoked(jti)) return {
		ok: false,
		actor: "admin"
	};
	let actor = "admin";
	try {
		actor = Buffer.from(actorB64, "base64url").toString("utf8") || "admin";
	} catch {
		actor = "admin";
	}
	return {
		ok: true,
		actor,
		jti
	};
}
/**
* Resolusi role untuk request admin (fail-closed).
*
* Prioritas:
* 1. req.adminRoles (sudah dimuat middleware)
* 2. pemetaan role di store (DB / mode lokal single-admin)
* 3. bila tidak ditemukan atau DB gagal -> [] (tidak pernah eskalasi ke OWNER)
*/
async function resolveAdminRoles(req) {
	const actor = req.adminActor;
	const explicit = req.adminRoles;
	if (Array.isArray(explicit)) {
		const roles = explicit.map(normalizeRole).filter((r) => Boolean(r));
		if (roles.length > 0) {
			req.adminRoles = roles;
			return roles;
		}
	}
	if (!actor) return [];
	try {
		const { storeRepo } = await Promise.resolve().then(() => (init_store(), store_exports));
		const resolved = (await storeRepo.getAdminRoles(actor)).map(normalizeRole).filter((r) => Boolean(r));
		req.adminRoles = resolved;
		return resolved;
	} catch {
		return [];
	}
}
/** Helper inline untuk handler yang membutuhkan salah satu dari beberapa izin. */
async function checkAdminAnyPermission(req, res, permissions) {
	await refreshRevokedFromDatabase();
	const auth = verifyAdminHeader(req);
	if (!auth.ok) {
		unauthorized(res, "Token admin tidak valid atau kedaluwarsa.");
		return null;
	}
	req.adminActor = auth.actor;
	req.adminJti = auth.jti;
	const roles = await resolveAdminRoles(req);
	if (!permissions.some((permission) => rolesHavePermission(roles, permission))) {
		forbidden(res, "Akses ditolak: role Anda tidak memiliki izin untuk tindakan ini.");
		return null;
	}
	return {
		...auth,
		roles
	};
}
/** Helper inline untuk handler yang belum memakai middleware chain. */
async function checkAdminPermission(req, res, permission) {
	return checkAdminAnyPermission(req, res, [permission]);
}
// server/lib/request-schemas.ts
init_rbac();
var quoteValue = z.union([z.number().finite(), z.string().trim().max(32)]);
var selectionValue = z.union([z.string().max(120), z.array(z.string().max(120)).max(500)]);
var createOrderRequestSchema = z.object({
	serviceId: z.string().trim().min(1, "Layanan tidak ditemukan atau sedang nonaktif.").max(100),
	name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(160),
	wa: z.string().trim().min(5, "Nomor WhatsApp tidak valid (contoh: 081234567890).").max(40),
	brief: z.string().trim().max(1e4, "Brief pesanan terlalu panjang."),
	fileLink: z.string().trim().max(2048, "Tautan file terlalu panjang.").optional().default(""),
	fileName: z.string().trim().max(200, "Nama file terlalu panjang.").optional().default(""),
	promoCode: z.string().trim().max(80, "Kode promo tidak valid.").optional().default(""),
	deadlineAt: z.union([z.string().trim().max(80), z.null()]).optional(),
	qty: quoteValue.optional(),
	widthCm: quoteValue.optional(),
	heightCm: quoteValue.optional(),
	selected: z.record(z.string(), selectionValue).optional(),
	designAck: z.boolean().optional()
}).superRefine((value, ctx) => {
	if (value.fileLink) {
		if (!/^\/api\/upload\/[A-Za-z0-9_-]{4,40}(\?[^\s]*)?$/.test(value.fileLink)) try {
			const url = new URL(value.fileLink);
			if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
		} catch {
			ctx.addIssue({
				code: "custom",
				path: ["fileLink"],
				message: "Tautan file harus URL http(s) yang valid atau tautan unggahan studio."
			});
		}
	}
	if (typeof value.deadlineAt === "string") {
		const timestamp = Date.parse(value.deadlineAt);
		if (!Number.isFinite(timestamp)) ctx.addIssue({
			code: "custom",
			path: ["deadlineAt"],
			message: "Jadwal target selesai tidak valid."
		});
		else if (timestamp < Date.now() - 6e4) ctx.addIssue({
			code: "custom",
			path: ["deadlineAt"],
			message: "Jadwal target selesai sudah lewat."
		});
	}
	if (value.selected && Object.keys(value.selected).length > 50) ctx.addIssue({
		code: "custom",
		path: ["selected"],
		message: "Terlalu banyak pilihan spesifikasi."
	});
});
var paymentChargeRequestSchema = z.object({
	code: z.string().trim().min(1, "Kode pesanan tidak valid.").max(32),
	method: z.enum([
		"qris",
		"bca_va",
		"bni_va",
		"bri_va",
		"permata_va"
	]).optional().default("qris"),
	forceNew: z.boolean().optional()
});
var providerScalar = z.union([z.string(), z.number().finite()]).transform(String);
var midtransWebhookRequestSchema = z.object({
	order_id: z.string().trim().min(1).max(64),
	status_code: providerScalar.pipe(z.string().regex(/^\d{3}$/, "Kode status Midtrans tidak valid.")),
	gross_amount: providerScalar.pipe(z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Nominal Midtrans tidak valid.")),
	signature_key: z.string().regex(/^[0-9a-f]{128}$/i, "Signature Midtrans tidak valid.")
}).passthrough();
var driveUploadInitRequestSchema = z.object({
	fileName: z.string().trim().min(1, "Nama file wajib diisi.").max(200, "Nama file terlalu panjang (maks 200 karakter)."),
	mimeType: z.string().trim().max(150).optional().default("application/octet-stream"),
	fileSize: z.coerce.number("Ukuran file tidak valid.").finite("Ukuran file tidak valid.").int("Ukuran file tidak valid.").positive("Ukuran file tidak valid.").max(0xc800000, "Ukuran file terlalu besar (maks 200 MB).")
});
var driveUploadFinalizeRequestSchema = z.object({ driveFileId: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/, "ID file Google Drive tidak valid.") });
var roleKeySchema = z.enum(ROLE_KEYS);
var adminUserRolesRequestSchema = z.object({ roles: z.array(z.string().trim().transform((value) => value.toUpperCase()).pipe(roleKeySchema)).min(1, "Minimal satu role harus dipilih.").max(ROLE_KEYS.length) });
var adminCreateUserRequestSchema = z.object({
	username: z.string().trim().min(1, "Username wajib diisi.").max(60, "Username maksimal 60 karakter.").regex(/^[A-Za-z0-9._@-]+$/, "Username hanya boleh berisi huruf, angka, titik, garis bawah, @, atau strip."),
	password: z.string().min(8, "Password minimal 8 karakter.").max(200, "Password maksimal 200 karakter."),
	label: z.string().trim().max(80, "Label maksimal 80 karakter.").optional().default(""),
	roles: z.array(z.string().trim().transform((value) => value.toUpperCase()).pipe(roleKeySchema)).min(1, "Minimal satu role harus dipilih.").max(ROLE_KEYS.length).optional()
});
var adminChangePasswordRequestSchema = z.object({
	current: z.string().min(1, "Password saat ini wajib diisi.").max(200),
	next: z.string().min(8, "Password baru minimal 8 karakter.").max(200, "Password baru maksimal 200 karakter.")
});
var optionalPriceSchema = z.union([
	z.null(),
	z.literal(""),
	z.number().finite("Nominal harga tidak valid.").min(0, "Harga tidak boleh negatif.").max(1e9, "Nominal harga terlalu besar."),
	z.string().trim().refine((value) => value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 1e9, "Nominal harga tidak valid.").transform((value) => Number(value))
]);
var adminOrderPatchRequestSchema = z.object({
	status: z.enum([
		"menunggu",
		"dikerjakan",
		"revisi",
		"selesai",
		"batal"
	]).optional(),
	forceStatus: z.boolean().optional(),
	paid: z.boolean().optional(),
	payment_status: z.enum([
		"none",
		"pending_review",
		"approved",
		"rejected",
		"paid"
	]).optional(),
	price: optionalPriceSchema.optional(),
	admin_note: z.string().max(4e3, "Catatan admin terlalu panjang.").optional(),
	deadline_at: z.union([z.string().trim().max(80), z.null()]).optional(),
	production_tasks: z.unknown().optional(),
	qc: z.unknown().optional(),
	workflow: z.unknown().optional(),
	order_type: z.enum([
		"ONLINE",
		"OFFLINE_STORE",
		"OFFLINE_WHATSAPP"
	]).optional(),
	file_status: z.enum([
		"belum_ada",
		"link_dikirim",
		"upload_web",
		"perlu_follow_up",
		"siap_cetak"
	]).optional(),
	spec_summary: z.string().max(2e3, "Ringkasan spesifikasi terlalu panjang.").optional(),
	priority: z.enum(["normal", "urgent"]).optional(),
	customer_notified: z.boolean().optional()
}).strict();
var adminFieldPatchRequestSchema = z.object({ field: z.record(z.string(), z.unknown()) });
// server/gateways/drive.ts
init_env();
var cachedToken = null;
/**
* Token sesi upload.
*
* Token ini SENGAJA membawa identitas pemohon yang sudah diverifikasi
* (`caller`, di bawah tanda tangan HMAC). Tanpa itu, token yang bocor bisa
* dipakai siapa pun untuk mengunggah ke folder Drive studio dalam jendela
* 2 jam. Dengan tanda tangan ini, identitas tidak bisa diubah tanpa memecah
* `uploadSecret`.
*/
function createUploadToken(sessionId, caller = "customer", ownerWa = "") {
	const env = getEnv();
	const payload = `${sessionId}.${Date.now() + 72e5}.${crypto.randomBytes(8).toString("hex")}.${caller}.${ownerWa.replace(/[^0-9]/g, "").slice(0, 20)}`;
	return `${payload}.${crypto.createHmac("sha256", env.uploadSecret).update(payload).digest("hex")}`;
}
function verifyUploadToken(token) {
	if (!token) return null;
	const parts = token.split(".");
	if (parts.length !== 6) return null;
	const [sessionId, expStr, nonce, callerRaw, ownerRaw, sig] = parts;
	const expiresAt = Number(expStr);
	if (!sessionId || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
	if (callerRaw !== "admin" && callerRaw !== "customer") return null;
	if (ownerRaw && !/^\d{6,20}$/.test(ownerRaw)) return null;
	const env = getEnv();
	const payload = `${sessionId}.${expStr}.${nonce}.${callerRaw}.${ownerRaw}`;
	const expected = crypto.createHmac("sha256", env.uploadSecret).update(payload).digest("hex");
	const a = Buffer.from(sig);
	const b = Buffer.from(expected);
	if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
	return {
		sessionId,
		caller: callerRaw,
		ownerWa: ownerRaw
	};
}
/**
* Tautan bertanda tangan untuk membaca satu file upload.
*
* Kenapa perlu: kode upload dibuat dari `u` + 6 karakter sesi + timestamp
* base36 — cukup mudah ditebak dan pernah dibagikan di URL halaman pesanan.
* Kode itu tidak boleh menjadi satu-satunya kunci akses ke bukti pembayaran
* pelanggan. Tautan yang dibagikan memakai `kode?t=<tanda tangan>`; tanpa
* tanda tangan yang sah, hanya admin dan pemilik pesanan yang boleh membaca.
*/
function uploadFileAccessToken(code) {
	const env = getEnv();
	return crypto.createHmac("sha256", env.uploadSecret).update(`file.${code}`).digest("hex").slice(0, 32);
}
function verifyFileAccessToken(code, token) {
	const given = String(token ?? "").trim();
	if (!code || !given) return false;
	const expected = uploadFileAccessToken(code);
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
}
function parseServiceAccountCredentials(raw) {
	const trimmed = raw.trim();
	const jsonText = trimmed.startsWith("{") ? trimmed : Buffer.from(trimmed, "base64").toString("utf8");
	const parsed = JSON.parse(jsonText);
	if (!parsed.client_email || !parsed.private_key) throw new Error("Format JSON service account Google Drive tidak lengkap.");
	return {
		client_email: parsed.client_email,
		private_key: parsed.private_key.replace(/\\n/g, "\n")
	};
}
async function getDriveAccessToken() {
	if (cachedToken && Date.now() < cachedToken.expiresAt - 6e4) return cachedToken.value;
	const env = getEnv();
	const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
	const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
	const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
	const saRaw = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GDRIVE_SERVICE_ACCOUNT || "").trim();
	if (env.driveAuthMode === "oauth" && clientId && clientSecret && refreshToken) {
		const response = await fetch("https://oauth2.googleapis.com/token", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				client_id: clientId,
				client_secret: clientSecret,
				refresh_token: refreshToken,
				grant_type: "refresh_token"
			}),
			signal: AbortSignal.timeout(15e3)
		});
		if (!response.ok) throw new Error(`Gagal refresh token Google OAuth (HTTP ${response.status})`);
		const data = await response.json();
		cachedToken = {
			value: data.access_token,
			expiresAt: Date.now() + (data.expires_in || 3600) * 1e3
		};
		return data.access_token;
	}
	if (!saRaw) throw new Error("Kredensial Google Drive belum dikonfigurasi.");
	const creds = parseServiceAccountCredentials(saRaw);
	const now = Math.floor(Date.now() / 1e3);
	const encode = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
	const unsigned = `${encode({
		alg: "RS256",
		typ: "JWT"
	})}.${encode({
		iss: creds.client_email,
		scope: "https://www.googleapis.com/auth/drive.file",
		aud: "https://oauth2.googleapis.com/token",
		exp: now + 3600,
		iat: now
	})}`;
	const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), crypto.createPrivateKey(creds.private_key)).toString("base64url");
	const response = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: `${unsigned}.${sig}`
		}),
		signal: AbortSignal.timeout(15e3)
	});
	if (!response.ok) throw new Error(`Gagal autentikasi service account Google (HTTP ${response.status})`);
	const data = await response.json();
	cachedToken = {
		value: data.access_token,
		expiresAt: Date.now() + (data.expires_in || 3600) * 1e3
	};
	return data.access_token;
}
async function initDriveResumableUpload(input) {
	const env = getEnv();
	if (!env.driveEnabled || !env.driveFolderId) throw new Error("Google Drive belum dikonfigurasi.");
	const token = await getDriveAccessToken();
	const mime = input.mime || "application/octet-stream";
	const headers = {
		authorization: `Bearer ${token}`,
		"content-type": "application/json; charset=UTF-8",
		"x-upload-content-type": mime,
		"x-upload-content-length": String(input.size)
	};
	if (input.origin) headers.origin = input.origin;
	const response = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink&supportsAllDrives=true", {
		method: "POST",
		headers,
		body: JSON.stringify({
			name: input.name,
			mimeType: mime,
			parents: [env.driveFolderId]
		}),
		signal: AbortSignal.timeout(2e4)
	});
	if (!response.ok) throw new Error(`Google Drive menolak sesi upload (HTTP ${response.status})`);
	const uploadUrl = response.headers.get("location");
	if (!uploadUrl) throw new Error("Google Drive tidak mengembalikan URL sesi upload.");
	return {
		uploadUrl,
		name: input.name
	};
}
async function getDriveFileMeta(fileId) {
	const token = await getDriveAccessToken();
	const fields = [
		"id",
		"name",
		"mimeType",
		"size",
		"webViewLink",
		"parents",
		"createdTime",
		"modifiedTime",
		"owners",
		"md5Checksum",
		"version"
	].join(",");
	const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=${fields}&supportsAllDrives=true`, {
		headers: { authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(2e4)
	});
	if (!response.ok) throw new Error(`Gagal membaca metadata Drive (HTTP ${response.status})`);
	const data = await response.json();
	if (!data.id) throw new Error("ID file Google Drive tidak ditemukan.");
	return {
		id: data.id,
		name: data.name ?? data.id,
		mimeType: data.mimeType ?? "application/octet-stream",
		size: Number(data.size ?? 0),
		webViewLink: data.webViewLink ?? null,
		parents: data.parents,
		createdTime: data.createdTime,
		modifiedTime: data.modifiedTime,
		owners: data.owners,
		md5Checksum: data.md5Checksum,
		version: data.version
	};
}
/**
* Extract a Google Drive file ID from various URL forms:
*  - https://drive.google.com/file/d/<ID>/view?usp=sharing
*  - https://drive.google.com/open?id=<ID>
*  - https://drive.google.com/uc?id=<ID>&export=download
*  - https://drive.google.com/uc?export=download&id=<ID>
*  - https://drive.google.com/drive/folders/<FOLDER_ID>  -> folder, not file
*  - direct ID (<ID>)
* Returns null when no ID could be identified.
*/
function extractDriveFileId(input) {
	const trimmed = (input || "").trim();
	if (!trimmed) return null;
	if (/^[A-Za-z0-9_-]{10,200}$/.test(trimmed)) return trimmed;
	let url = null;
	try {
		url = new URL(trimmed);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	if (host !== "drive.google.com" && host !== "docs.google.com" && host !== "www.drive.google.com" && host !== "www.docs.google.com") return null;
	const pathMatch = url.pathname.match(/\/(?:file|document|presentation|spreadsheets|forms)\/d\/([A-Za-z0-9_-]{10,200})/);
	if (pathMatch) return pathMatch[1];
	const queryId = url.searchParams.get("id");
	if (queryId && /^[A-Za-z0-9_-]{10,200}$/.test(queryId)) return queryId;
	if (url.pathname.match(/^\/uc$/) && queryId) return queryId;
	return null;
}
async function streamDriveFile(fileId, range) {
	const headers = { authorization: `Bearer ${await getDriveAccessToken()}` };
	if (range) headers.range = range;
	const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`, {
		headers,
		signal: AbortSignal.timeout(12e4)
	});
	if (!response.ok && response.status !== 206) throw new Error(`Gagal mengambil file dari Google Drive (HTTP ${response.status})`);
	return response;
}
// server/routes/orders.ts
init_env();
init_store();
init_config_store();
init_gateway_config();
init_proofs();
init_messages();
/** Pola kode upload (lihat routes/drive.ts: `u` + sesi + timestamp base36). */
var ATTACHMENT_CODE_PATTERN$1 = /^[A-Za-z0-9_-]{2,64}$/;
/**
* Tambahkan URL bertanda tangan pada metadata lampiran pesan pesanan.
*
* Kode upload bukan rahasia; unduhan harus lewat `?t=<HMAC>` yang hanya
* diberikan kepada pembaca percakapan yang berhak.
*/
function withOrderAttachmentUrl(message) {
	if (!message.attachment) return message;
	return {
		...message,
		attachment: {
			...message.attachment,
			url: `/api/upload/${message.attachment.code}?t=${uploadFileAccessToken(message.attachment.code)}`
		}
	};
}
function mountOrderRoutes(app) {
	app.post("/api/orders", writeLimiter(), async (req, res) => {
		const parsedBody = createOrderRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Data pesanan tidak valid." });
		const body = parsedBody.data;
		const service = (await storeRepo.getServices(false)).find((s) => s.id === body.serviceId && s.active);
		if (!service) return res.status(400).json({ error: "Layanan tidak ditemukan atau sedang nonaktif." });
		const name = body.name;
		const wa = normalizeWA(body.wa);
		const brief = body.brief;
		const fileLink = body.fileLink;
		const fileName = body.fileName;
		const promoInput = body.promoCode.toUpperCase();
		const deadlineAt = body.deadlineAt || null;
		if (!wa) return res.status(400).json({ error: "Nomor WhatsApp tidak valid (contoh: 081234567890)." });
		if (service.category === "design" && !body.designAck) return res.status(400).json({ error: "Centang persetujuan spesifikasi paket desain sebelum mengirim." });
		if (service.requires_file && !fileLink && !fileName && brief.length < 10) return res.status(400).json({ error: "Layanan cetak memerlukan link file siap cetak atau catatan spesifikasi di brief." });
		let subtotal = null;
		let total = null;
		let discountAmount = 0;
		let appliedPromo = "";
		let snapshot = null;
		let qty = null;
		let widthCm = null;
		let heightCm = null;
		let unitRate = null;
		if (service.price_from > 0) {
			const quote = calculateQuote(service, {
				qty: body.qty,
				widthCm: body.widthCm,
				heightCm: body.heightCm,
				selected: body.selected
			});
			if (quote.error || quote.price == null) return res.status(400).json({ error: quote.error || "Spesifikasi belum lengkap." });
			subtotal = quote.price;
			total = quote.price;
			snapshot = quote.snapshot;
			qty = quote.qty;
			widthCm = quote.snapshot?.width_cm ?? null;
			heightCm = quote.snapshot?.height_cm ?? null;
			unitRate = quote.unitRate;
			if (promoInput) {
				const promo = await storeRepo.findPromoByCode(promoInput);
				const promoRes = calculatePromoDiscount(promo, subtotal);
				if (!promoRes.error && promo) {
					discountAmount = promoRes.discount;
					total = Math.max(0, subtotal - discountAmount);
					appliedPromo = promo.code;
				}
			}
		}
		const newOrder = await storeRepo.createOrder({
			service,
			name,
			wa,
			brief,
			fileLink,
			fileName: fileName || void 0,
			qty,
			widthCm,
			heightCm,
			unitRate,
			subtotal,
			discountAmount,
			promoCode: appliedPromo,
			total,
			deadlineAt,
			snapshot
		});
		await storeRepo.upsertCustomer({
			wa: newOrder.wa,
			name: newOrder.name
		}).catch(logger.swallow(null, {
			msg: "upsert customer failed (create order)",
			fields: { orderCode: newOrder.code }
		}));
		if (fileLink) {
			const uploadCode = /\/api\/upload\/([A-Za-z0-9_-]{4,40})/.exec(String(fileLink))?.[1];
			if (uploadCode) await storeRepo.claimUpload(uploadCode, newOrder.code).catch(logger.swallow(false, {
				msg: "claim upload failed",
				fields: {
					orderCode: newOrder.code,
					uploadCode
				}
			}));
		}
		await storeRepo.addAudit("pelanggan", "ORDER_CREATED", newOrder.code, `${name} memesan ${service.name}`);
		const env = getEnv();
		if (env.waConfigured) {
			const trackUrl = `${env.siteUrl}/lacak/${newOrder.code}`;
			const customerMsg = formatStudioWhatsAppOrderCreated({
				code: newOrder.code,
				name: newOrder.name,
				service: newOrder.service_label,
				total: newOrder.price,
				deadlineAt: newOrder.deadline_at,
				trackUrl
			});
			const waCust = await sendWhatsAppMessage(newOrder.wa, customerMsg);
			await storeRepo.enqueueWaOutbox(newOrder.wa, customerMsg, `order-${newOrder.code}`, waCust.ok, waCust.error);
			if (env.adminWaNumber && env.adminWaNumber !== newOrder.wa) {
				const adminMsg = `Pesanan baru ${newOrder.code}\n${newOrder.name} (${newOrder.wa})\n${newOrder.service_label}`;
				const waAdm = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
				await storeRepo.enqueueWaOutbox(env.adminWaNumber, adminMsg, `admin-${newOrder.code}`, waAdm.ok, waAdm.error);
			}
		}
		await notifyAdmins({
			title: `Pesanan baru ${newOrder.code}`,
			body: `${newOrder.name} • ${newOrder.service_label} • ${rupiah(newOrder.price)}`,
			url: "/admin/pesanan",
			tag: `order-${newOrder.code}`,
			data: {
				kind: "order-created",
				orderCode: newOrder.code
			}
		});
		const trackingToken = await storeRepo.getOrderAccessToken(newOrder.code).catch(() => null);
		const trackingUrl = trackingToken ? `/track/${trackingToken}` : void 0;
		res.status(201).json({
			order: newOrder,
			trackingToken: trackingToken ?? void 0,
			trackingUrl
		});
	});
	app.get("/api/track/:token", orderLookupLimiter(), async (req, res) => {
		const token = String(req.params.token ?? "").trim().toLowerCase();
		if (!/^[0-9a-f]{24,64}$/.test(token)) return res.status(400).json({ error: "Token tracking tidak valid." });
		const order = await storeRepo.getOrderByAccessToken(token);
		if (!order) return res.status(404).json({ error: "Tautan tracking tidak ditemukan atau sudah tidak berlaku." });
		const [latest] = await storeRepo.getOrderProofs(order.code, 1);
		const pickupTotal = order.qty && order.qty > 0 ? order.qty : 1;
		const timeline = buildTrackingTimeline(order, latest?.status ?? null);
		res.set("Cache-Control", "no-store");
		res.json({
			order: {
				code: order.code,
				service_label: order.service_label,
				category: order.category,
				customer_name: order.name,
				status: order.status,
				paid: order.paid,
				payment_status: order.payment_status,
				qty: order.qty,
				width_cm: order.width_cm,
				height_cm: order.height_cm,
				unit_label: order.unit_label,
				deadline_at: order.deadline_at,
				design_stage: order.workflow.design_stage,
				qc_status: order.qc.status,
				proof_status: latest?.status ?? null,
				pickup_handed: order.pickup?.handed ?? 0,
				pickup_total: pickupTotal,
				production_tasks: (order.production_tasks ?? []).map((t) => ({
					label: t.label,
					done: t.done
				})),
				created_at: order.created_at,
				updated_at: order.updated_at
			},
			timeline
		});
	});
	app.get("/api/orders/:code", orderLookupLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Format kode pesanan tidak valid (contoh: INT-011226001)." });
		const isAdmin = verifyAdminHeader(req).ok;
		const claimedWa = resolveCustomerCaller(req).wa;
		if (!isAdmin && !normalizeWA(claimedWa)) return res.status(401).json({
			error: "Masukkan nomor WhatsApp yang dipakai saat memesan untuk membuka pesanan ini.",
			needsWa: true
		});
		const order = await storeRepo.getOrderByCode(code);
		if (!order || !isAdmin && !isOrderOwnedBy(order, claimedWa)) return res.status(404).json({ error: "Pesanan tidak ditemukan. Pastikan kode dan nomor WhatsApp sesuai." });
		const [related, settings] = await Promise.all([storeRepo.getOrdersByWa(order.wa), storeRepo.getSettings()]);
		const history = related.some((o) => o.code === order.code) ? related : [order, ...related];
		const customer = await storeRepo.upsertCustomer({
			wa: order.wa,
			name: order.name
		}).catch(logger.swallow(null, {
			msg: "get customer profile failed",
			fields: { orderCode: order.code }
		})) ?? buildCustomerProfile(history, {
			wa: order.wa,
			name: order.name
		});
		const env = getEnv();
		res.set("Cache-Control", "no-store");
		res.json({
			order,
			settings,
			customer,
			midtransEnabled: env.midtrans.enabled && !env.midtrans.mismatch
		});
	});
	app.get("/api/orders/:code/messages", orderLookupLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const isAdmin = verifyAdminHeader(req).ok;
		const claimedWa = resolveCustomerCaller(req).wa;
		if (!isAdmin && !normalizeWA(claimedWa)) return res.status(401).json({
			error: "Masukkan nomor WhatsApp pemesan untuk membuka percakapan.",
			needsWa: true
		});
		const existing = await storeRepo.getOrderByCode(code);
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		const [messages, unread] = await Promise.all([storeRepo.getOrderMessages(code), storeRepo.getOrderMessageUnread(code)]);
		res.set("Cache-Control", "no-store");
		res.json({
			messages: messages.map(withOrderAttachmentUrl),
			unread
		});
	});
	app.post("/api/orders/:code/messages", writeLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const isAdmin = verifyAdminHeader(req).ok;
		const claimedWa = resolveCustomerCaller(req).wa;
		const existing = await storeRepo.getOrderByCode(code);
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		const body = normalizeMessageBody(req.body?.body);
		const attachmentCode = String(req.body?.attachmentCode ?? "").trim();
		if (attachmentCode && !ATTACHMENT_CODE_PATTERN$1.test(attachmentCode)) return res.status(400).json({ error: "Kode lampiran tidak valid." });
		const bodyError = attachmentCode ? body.length > 2e3 ? `Pesan maksimal ${MESSAGE_BODY_MAX.toLocaleString("id-ID")} karakter.` : null : messageBodyError(body);
		if (bodyError) return res.status(400).json({ error: bodyError });
		let attachment = null;
		if (attachmentCode) {
			const upload = await storeRepo.getUploadByCode(attachmentCode);
			if (!upload) return res.status(404).json({ error: "Berkas lampiran tidak ditemukan." });
			if (!isAdmin && normalizeWA(String(upload.owner_wa ?? "")) !== normalizeWA(String(claimedWa ?? ""))) return res.status(403).json({ error: "Lampiran hanya boleh berkas milik nomor WhatsApp Anda." });
			attachment = {
				code: upload.code,
				name: upload.file_name,
				mime: upload.mime,
				size: upload.size
			};
		}
		const sender = isAdmin ? "studio" : "customer";
		const message = await storeRepo.createOrderMessage({
			orderCode: code,
			sender,
			body,
			attachment
		});
		if (!message.body && !message.attachment) return res.status(400).json({ error: "Pesan tidak boleh kosong." });
		await storeRepo.syncOrderMessagesToChat({ wa: existing.wa }).catch(logger.swallow(0, {
			msg: "syncOrderMessagesToChat failed (post order message)",
			fields: { code }
		}));
		const messageText = message.body || (message.attachment ? `Lampiran: ${message.attachment.name}` : "");
		await storeRepo.addAudit(isAdmin ? "admin" : "pelanggan", isAdmin ? "MESSAGE_STUDIO" : "MESSAGE_CUSTOMER", code, messageSnippet(messageText, 140));
		const env = getEnv();
		if (env.waConfigured) {
			const snippet = messageSnippet(messageText, 260);
			if (sender === "customer" && env.adminWaNumber && env.adminWaNumber !== existing.wa) {
				const adminMsg = `Pesan baru untuk ${code}\n${existing.name} (+${existing.wa})\n"${snippet}"\n\nBalas di panel admin: ${env.siteUrl}/admin/pesanan`;
				const wa = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
				await storeRepo.enqueueWaOutbox(env.adminWaNumber, adminMsg, `msg-admin-${code}-${message.id}`, wa.ok, wa.error);
			}
			if (sender === "studio") {
				const customerMsg = `Halo ${existing.name}, ada pesan baru dari studio untuk pesanan ${code}:\n\n"${snippet}"\n\nLihat & balas: ${env.siteUrl}/lacak/${code}`;
				const wa = await sendWhatsAppMessage(existing.wa, customerMsg);
				await storeRepo.enqueueWaOutbox(existing.wa, customerMsg, `msg-customer-${code}-${message.id}`, wa.ok, wa.error);
			}
		}
		if (sender === "customer") await notifyAdmins({
			title: `Pesan baru dari ${existing.name}`,
			body: `${code} • "${messageSnippet(messageText, 140)}"`,
			url: "/admin/pesanan",
			tag: `chat-${code}`,
			data: {
				kind: "customer-message",
				orderCode: code
			}
		});
		else await notifyCustomer(existing.wa, {
			title: `Studio membalas pesanan ${code}`,
			body: messageSnippet(messageText, 160),
			url: `/lacak/${code}`,
			tag: `chat-${code}`,
			data: {
				kind: "studio-message",
				orderCode: code
			}
		});
		res.status(201).json({ message: withOrderAttachmentUrl(message) });
	});
	app.patch("/api/orders/:code/messages/read", writeLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const isAdmin = verifyAdminHeader(req).ok;
		const claimedWa = resolveCustomerCaller(req).wa;
		const existing = await storeRepo.getOrderByCode(code);
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		const updated = await storeRepo.markOrderMessagesRead(code, isAdmin ? "studio" : "customer");
		res.json({
			ok: true,
			updated
		});
	});
	app.get("/api/orders/:code/proofs", orderLookupLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const isAdmin = verifyAdminHeader(req).ok;
		const claimedWa = resolveCustomerCaller(req).wa;
		if (!isAdmin && !normalizeWA(claimedWa)) return res.status(401).json({
			error: "Masukkan nomor WhatsApp pemesan untuk membuka proof desain.",
			needsWa: true
		});
		const existing = await storeRepo.getOrderByCode(code);
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		const proofs = await storeRepo.getOrderProofs(code);
		res.set("Cache-Control", "no-store");
		res.json({
			proofs,
			latest: latestProof(proofs)
		});
	});
	app.post("/api/orders/:code/proofs", writeLimiter(), async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["design:final_check", "order:review"]);
		if (!auth) return;
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const fileLink = normalizeProofLink(req.body?.fileLink);
		const linkError = proofLinkError(fileLink);
		if (linkError) return res.status(400).json({ error: linkError });
		const note = normalizeProofNote(req.body?.note);
		const noteError = proofNoteError(note);
		if (noteError) return res.status(400).json({ error: noteError });
		const configuredQuota = await configRepo.resolveValue("design.default_revision_quota").then((r) => Number(r.value)).catch(() => 3);
		const defaultQuota = Number.isFinite(configuredQuota) && configuredQuota >= 0 ? Math.min(20, Math.floor(configuredQuota)) : 3;
		const rawQuota = req.body?.revisionQuota;
		const revisionQuota = rawQuota !== void 0 && rawQuota !== null && rawQuota !== "" ? Math.max(0, Math.min(20, Math.floor(Number(rawQuota)))) : defaultQuota;
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (existing.status === "selesai" || existing.status === "batal") return res.status(409).json({ error: "Pesanan sudah selesai atau dibatalkan, proof baru tidak diperlukan." });
		const proofs = await storeRepo.getOrderProofs(code);
		if (latestProof(proofs)?.status === "menunggu") return res.status(409).json({ error: "Versi proof terakhir masih menunggu keputusan pelanggan." });
		const proof = await storeRepo.createOrderProof({
			orderCode: code,
			fileLink,
			note,
			revisionQuota: Number.isFinite(revisionQuota) ? revisionQuota : 3
		});
		const approvalUrl = proof.approval_token ? `/acc/${proof.approval_token}` : void 0;
		await storeRepo.addAudit(auth.actor, "PROOF_PUBLISHED", code, `Proof v${proof.version} dikirim: ${fileLink}`);
		const env = getEnv();
		if (env.waConfigured) {
			const waMsg = formatProofPublishedWhatsApp({
				code,
				name: existing.name,
				version: proof.version,
				link: proof.file_link,
				note: proof.note,
				siteUrl: env.siteUrl
			});
			const wa = await sendWhatsAppMessage(existing.wa, waMsg);
			await storeRepo.enqueueWaOutbox(existing.wa, waMsg, `proof-published-${code}-${proof.version}`, wa.ok, wa.error);
		}
		await notifyCustomer(existing.wa, {
			title: `Proof desain v${proof.version} siap`,
			body: `Pesanan ${code}: tinjau dan setujui desain sebelum produksi.`,
			url: approvalUrl || `/lacak/${code}`,
			tag: `proof-${code}`,
			data: {
				kind: "proof-published",
				orderCode: code,
				proofId: proof.id
			}
		});
		res.status(201).json({
			proof,
			proofs: [...proofs, proof],
			approvalUrl
		});
	});
	app.get("/api/acc/:token", orderLookupLimiter(), async (req, res) => {
		const token = String(req.params.token ?? "").trim().toLowerCase();
		if (!/^[0-9a-f]{24,64}$/.test(token)) return res.status(400).json({ error: "Token ACC tidak valid." });
		const proof = await storeRepo.getOrderProofByApprovalToken(token);
		if (!proof) return res.status(404).json({ error: "Tautan ACC tidak ditemukan atau sudah tidak berlaku." });
		const [order, allProofs] = await Promise.all([storeRepo.getOrderByCode(proof.order_code), storeRepo.getOrderProofs(proof.order_code)]);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const revisionQuota = proof.revision_quota ?? 3;
		const revisionUsed = allProofs.filter((p) => p.status === "revisi").length;
		res.set("Cache-Control", "no-store");
		res.json({ approval: {
			order_code: order.code,
			service_label: order.service_label,
			customer_name: order.name,
			version: proof.version,
			mockup_url: proof.file_link,
			studio_note: proof.note,
			status: proof.status,
			customer_note: proof.feedback,
			locked_file_url: proof.locked_file_url ?? null,
			approved_at: proof.decided_at ?? null,
			created_at: proof.created_at,
			revision_quota: revisionQuota,
			revision_used: revisionUsed,
			revision_remaining: Math.max(0, revisionQuota - revisionUsed)
		} });
	});
	app.post("/api/acc/:token/decision", writeLimiter(), async (req, res) => {
		const token = String(req.params.token ?? "").trim().toLowerCase();
		if (!/^[0-9a-f]{24,64}$/.test(token)) return res.status(400).json({ error: "Token ACC tidak valid." });
		const target = await storeRepo.getOrderProofByApprovalToken(token);
		if (!target) return res.status(404).json({ error: "Tautan ACC tidak ditemukan atau sudah tidak berlaku." });
		const existing = await storeRepo.getOrderByCode(target.order_code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (existing.status === "batal") return res.status(409).json({ error: "Pesanan ini sudah dibatalkan." });
		if (target.status !== "menunggu") return res.status(409).json({ error: "Proof ini sudah diputuskan dan terkunci." });
		const decision = String(req.body?.decision ?? "");
		if (decision !== "approve" && decision !== "revisi") return res.status(400).json({ error: "Pilih setuju cetak atau ajukan revisi." });
		const feedback = normalizeProofFeedback(req.body?.feedback);
		const allProofs = await storeRepo.getOrderProofs(target.order_code);
		const revisionQuota = target.revision_quota ?? 3;
		const revisionUsed = allProofs.filter((p) => p.status === "revisi").length;
		if (decision === "revisi") {
			const feedbackError = proofFeedbackError(feedback);
			if (feedbackError) return res.status(400).json({ error: feedbackError });
			if (revisionUsed >= revisionQuota) return res.status(409).json({ error: `Kuota revisi (${revisionQuota}x) sudah habis. Hubungi studio untuk tambahan revisi.` });
		}
		const proof = await storeRepo.decideOrderProof({
			orderCode: target.order_code,
			proofId: target.id,
			decision,
			feedback: decision === "revisi" ? feedback : ""
		});
		if (!proof) return res.status(409).json({ error: "Proof sudah diputuskan. Muat ulang halaman." });
		if (decision === "approve" && existing.workflow.design_stage !== "tidak_wajib") {
			const nowIso = (/* @__PURE__ */ new Date()).toISOString();
			await storeRepo.updateOrder(target.order_code, { workflow: {
				...existing.workflow,
				design_stage: "siap",
				verified_at: nowIso,
				verified_by: "pelanggan (ACC)",
				history: [...existing.workflow.history ?? [], {
					at: nowIso,
					actor: "pelanggan (ACC)",
					from: existing.workflow.design_stage,
					to: "siap",
					note: `Proof v${proof.version} disetujui via gerbang ACC`
				}].slice(-40),
				updated_at: nowIso
			} });
		}
		await storeRepo.addAudit("pelanggan (ACC)", decision === "approve" ? "PROOF_APPROVED_TOKEN" : "PROOF_REVISION_TOKEN", target.order_code, decision === "approve" ? `Proof v${proof.version} disetujui & file dikunci` : `Proof v${proof.version} revisi (${revisionUsed + 1}/${revisionQuota}): ${feedback.slice(0, 240)}`);
		const nextRevisionUsed = decision === "revisi" ? revisionUsed + 1 : revisionUsed;
		res.json({ approval: {
			order_code: existing.code,
			service_label: existing.service_label,
			customer_name: existing.name,
			version: proof.version,
			mockup_url: proof.file_link,
			studio_note: proof.note,
			status: proof.status,
			customer_note: proof.feedback,
			locked_file_url: proof.locked_file_url ?? null,
			approved_at: proof.decided_at ?? null,
			created_at: proof.created_at,
			revision_quota: revisionQuota,
			revision_used: nextRevisionUsed,
			revision_remaining: Math.max(0, revisionQuota - nextRevisionUsed)
		} });
	});
	app.post("/api/orders/:code/proofs/:proofId/decision", writeLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		if (verifyAdminHeader(req).ok) return res.status(403).json({ error: "Keputusan proof hanya dapat dilakukan oleh pelanggan pemesan." });
		const claimedWa = resolveCustomerCaller(req).wa;
		const existing = await storeRepo.getOrderByCode(code);
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, claimedWa));
		if (!existing || !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		if (existing.status === "batal") return res.status(409).json({ error: "Pesanan ini sudah dibatalkan." });
		const decision = String(req.body?.decision ?? "");
		if (decision !== "approve" && decision !== "revisi") return res.status(400).json({ error: "Pilih setujui atau minta revisi." });
		const feedback = normalizeProofFeedback(req.body?.feedback);
		if (decision === "revisi") {
			const feedbackError = proofFeedbackError(feedback);
			if (feedbackError) return res.status(400).json({ error: feedbackError });
		}
		const target = (await storeRepo.getOrderProofs(code)).find((proof) => proof.id === String(req.params.proofId ?? ""));
		if (!target) return res.status(404).json({ error: "Proof desain tidak ditemukan." });
		if (target.status !== "menunggu") return res.status(409).json({ error: "Proof ini sudah diputuskan. Tunggu versi proof berikutnya dari studio." });
		const proof = await storeRepo.decideOrderProof({
			orderCode: code,
			proofId: target.id,
			decision,
			feedback: decision === "revisi" ? feedback : ""
		});
		if (!proof) return res.status(409).json({ error: "Proof sudah diputuskan. Muat ulang halaman untuk melihat status terbaru." });
		await storeRepo.addAudit("pelanggan", decision === "approve" ? "PROOF_APPROVED" : "PROOF_REVISION", code, decision === "approve" ? `Proof v${proof.version} disetujui` : `Proof v${proof.version}: ${feedback.slice(0, 300)}`);
		const env = getEnv();
		if (env.waConfigured && env.adminWaNumber) {
			const waMsg = formatProofDecisionWhatsApp({
				code,
				name: existing.name,
				version: proof.version,
				decision,
				feedback,
				siteUrl: env.siteUrl
			});
			const wa = await sendWhatsAppMessage(env.adminWaNumber, waMsg);
			await storeRepo.enqueueWaOutbox(env.adminWaNumber, waMsg, `proof-decision-${code}-${proof.version}-${decision}`, wa.ok, wa.error);
		}
		await notifyAdmins({
			title: decision === "approve" ? `Proof v${proof.version} disetujui` : `Revisi diminta untuk ${code}`,
			body: decision === "approve" ? `${existing.name} menyetujui proof. Pesanan siap lanjut produksi.` : `${existing.name}: "${feedback.slice(0, 140)}"`,
			url: "/admin/pesanan",
			tag: `proof-decision-${code}`,
			data: {
				kind: "proof-decision",
				orderCode: code,
				decision
			}
		});
		res.json({
			proof,
			latest: proof
		});
	});
	app.post("/api/orders/:code/payment-proof", writeLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const note = String(req.body?.note ?? "").trim().slice(0, 500);
		if (note.length < 4) return res.status(400).json({ error: "Tulis nama pengirim atau nomor referensi transfer." });
		const existing = await storeRepo.getOrderByCode(code);
		const isAdmin = verifyAdminHeader(req).ok;
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, resolveCustomerCaller(req).wa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		if (existing.paid) return res.status(409).json({ error: "Pesanan ini sudah lunas." });
		if (existing.payment_status === "pending_review") return res.status(409).json({ error: "Bukti pembayaran pesanan ini sedang menunggu pemeriksaan admin." });
		const order = await storeRepo.saveManualPaymentProof(code, note);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(isAdmin ? "admin" : "pelanggan", "PAYMENT_PROOF_SUBMITTED", code, note);
		if (!isAdmin) await notifyAdmins({
			title: `Bukti bayar masuk ${code}`,
			body: `${order.name} mengirim bukti transfer. Cek dan verifikasi pembayaran.`,
			url: "/admin/pembayaran",
			tag: `payment-${code}`,
			data: {
				kind: "payment-proof",
				orderCode: code
			}
		});
		res.json({ order });
	});
	app.post("/api/orders/:code/cancel-request", writeLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.params.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const reason = normalizeCancelReason(req.body?.reason);
		const reasonError = cancelReasonError(reason);
		if (reasonError) return res.status(400).json({ error: reasonError });
		const existing = await storeRepo.getOrderByCode(code);
		const isAdmin = verifyAdminHeader(req).ok;
		const isOwner = Boolean(existing && isOrderOwnedBy(existing, resolveCustomerCaller(req).wa));
		if (!existing || !isAdmin && !isOwner) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		const blocker = cancelRequestBlocker(existing);
		if (blocker) return res.status(409).json({ error: blocker });
		const order = await storeRepo.saveCancelRequest(code, reason);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(isAdmin ? "admin" : "pelanggan", "CANCEL_REQUESTED", code, reason);
		if (!isAdmin) await notifyAdmins({
			title: `Permintaan batal ${code}`,
			body: `${order.name}: "${reason.slice(0, 140)}"`,
			url: "/admin/pesanan",
			tag: `cancel-${code}`,
			data: {
				kind: "cancel-request",
				orderCode: code
			}
		});
		const env = getEnv();
		if (env.waConfigured && env.adminWaNumber) {
			const adminMsg = `Permintaan pembatalan ${code}\n${order.name} (+${order.wa})\n${order.service_label}\nAlasan: ${reason}\n\nTinjau di panel admin: ${env.siteUrl}/admin/pesanan`;
			const wa = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
			await storeRepo.enqueueWaOutbox(env.adminWaNumber, adminMsg, `cancel-${code}-${Date.now()}`, wa.ok, wa.error);
		}
		res.json({ order });
	});
}
// src/lib/midtrans-diag.ts
/**
* Helper diagnosa kode error Midtrans Core API menjadi saran perbaikan bahasa Indonesia.
*/
function diagnoseMidtransError(statusCode, message) {
	const code = String(statusCode ?? "").trim();
	const msg = String(message ?? "").toLowerCase();
	if (code === "401" || msg.includes("access denied") || msg.includes("unauthorized")) return "Periksa kecocokan MIDTRANS_SERVER_KEY dengan MIDTRANS_IS_PRODUCTION (Production vs Sandbox).";
	if (code === "402" || msg.includes("payment channel is not activated")) return "Channel pembayaran (QRIS/VA) belum diaktifkan di Dashboard Midtrans.";
	if (code === "406" || msg.includes("duplicate")) return "Order ID duplikat di Midtrans; coba buat ulang tagihan baru.";
	if (code === "400" && msg.includes("phone")) return "Format nomor telepon pelanggan tidak valid.";
	if (code === "500" || code === "503") return "Layanan Midtrans sedang mengalami gangguan sementara; coba lagi sebentar.";
	return "";
}
// server/gateways/midtrans.ts
init_env();
init_gateway_config();
var MidtransApiError = class extends Error {
	constructor(message, statusCode = "", channelNotActivated = false) {
		super(message);
		this.name = "MidtransApiError";
		this.statusCode = statusCode;
		this.channelNotActivated = channelNotActivated;
	}
};
var EXPIRY_MINUTES = 60;
/** Parse waktu kedaluwarsa Midtrans ("yyyy-MM-dd HH:mm:ss" WIB) dengan aman. */
function parseMidtransExpiry(raw, nowMs = Date.now()) {
	if (raw) {
		const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
		const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
		const parsed = Date.parse(hasZone ? normalized : `${normalized}+07:00`);
		if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
	}
	return new Date(nowMs + EXPIRY_MINUTES * 6e4).toISOString();
}
function midtransBaseUrl() {
	return getEnv().midtrans.environment === "production" ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
}
function midtransSnapUrl() {
	return getEnv().midtrans.environment === "production" ? "https://app.midtrans.com/snap/v1/transactions" : "https://app.sandbox.midtrans.com/snap/v1/transactions";
}
function isSafeMidtransRedirectUrl(raw) {
	if (!raw) return false;
	try {
		const parsed = new URL(raw);
		return parsed.protocol === "https:" && (parsed.hostname === "app.midtrans.com" || parsed.hostname === "app.sandbox.midtrans.com");
	} catch {
		return false;
	}
}
function isChannelNotActivatedError(statusCode, message) {
	const code = String(statusCode ?? "").trim();
	const msg = String(message ?? "").toLowerCase();
	return code === "402" || msg.includes("payment channel is not activated") || msg.includes("merchant doesn't have access for this payment type") || msg.includes("merchant does not have access for this payment type");
}
async function createMidtransSnapFallback(order, method, attempt, fallbackOrderId) {
	const safeName = (order.name || "Pelanggan").trim().slice(0, 50) || "Pelanggan";
	const safePhone = normalizeWA(order.wa || "");
	const snapOrderId = makeUniqueMidtransOrderId(order.code, method, order.price, attempt + 1);
	const res = await fetch(midtransSnapUrl(), {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json",
			authorization: midtransAuthHeader()
		},
		body: JSON.stringify({
			transaction_details: {
				order_id: snapOrderId,
				gross_amount: Math.round(order.price)
			},
			customer_details: {
				first_name: safeName,
				...safePhone ? { phone: safePhone } : {}
			},
			expiry: {
				duration: EXPIRY_MINUTES,
				unit: "minute"
			}
		}),
		signal: AbortSignal.timeout(2e4)
	}).catch(() => null);
	if (!res?.ok) return null;
	const data = await res.json().catch(() => null);
	if (!data?.token || !isSafeMidtransRedirectUrl(data.redirect_url)) return null;
	return {
		method,
		transactionId: data.token,
		orderIdUsed: snapOrderId || fallbackOrderId,
		status: "pending",
		expiresAt: new Date(Date.now() + EXPIRY_MINUTES * 6e4).toISOString(),
		snapToken: data.token,
		redirectUrl: data.redirect_url,
		viaSnap: true
	};
}
function midtransAuthHeader() {
	const env = getEnv();
	return `Basic ${Buffer.from(`${env.midtransServerKey}:`).toString("base64")}`;
}
function makeUniqueMidtransOrderId(code, method, price, attempt = 1) {
	return `${code}-P${crypto.createHash("sha256").update(`${code}|${method}|${Math.round(price)}|${attempt}`).digest("hex").slice(0, 8).toUpperCase()}`;
}
async function qrDataUrlFromString(qrString) {
	return QRCode.toDataURL(qrString, {
		margin: 1,
		width: 512,
		errorCorrectionLevel: "M",
		color: {
			dark: "#09090b",
			light: "#ffffff"
		}
	});
}
async function fetchQrActionDataUrl(actions) {
	const action = actions?.find((item) => item.name === "generate-qr-code-v2") ?? actions?.find((item) => item.name === "generate-qr-code");
	if (!action?.url) return void 0;
	const qrRes = await fetch(action.url, {
		headers: { authorization: midtransAuthHeader() },
		signal: AbortSignal.timeout(12e3)
	}).catch(() => null);
	if (!qrRes?.ok) return void 0;
	const buf = Buffer.from(await qrRes.arrayBuffer());
	return `data:${qrRes.headers.get("content-type") ?? "image/png"};base64,${buf.toString("base64")}`;
}
async function tryCoreApiGopayQr(order, attempt) {
	const gopayOrderId = makeUniqueMidtransOrderId(order.code, "qris", order.price, attempt + 100);
	const safeName = (order.name || "Pelanggan").trim().slice(0, 50) || "Pelanggan";
	const safePhone = normalizeWA(order.wa || "");
	const res = await fetch(`${midtransBaseUrl()}/v2/charge`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json",
			authorization: midtransAuthHeader(),
			"Idempotency-Key": gopayOrderId
		},
		body: JSON.stringify({
			payment_type: "gopay",
			transaction_details: {
				order_id: gopayOrderId,
				gross_amount: Math.round(order.price)
			},
			customer_details: {
				first_name: safeName,
				...safePhone ? { phone: safePhone } : {}
			},
			custom_expiry: {
				expiry_duration: EXPIRY_MINUTES,
				unit: "minute"
			}
		}),
		signal: AbortSignal.timeout(2e4)
	}).catch(() => null);
	if (!res?.ok) return null;
	const data = await res.json().catch(() => null);
	if (!data?.transaction_id || !data.transaction_status) return null;
	const qrString = data.qr_string;
	const qrDataUrl = qrString ? await qrDataUrlFromString(qrString) : await fetchQrActionDataUrl(data.actions);
	if (!qrDataUrl) return null;
	return {
		method: "qris",
		transactionId: data.transaction_id,
		orderIdUsed: data.order_id ?? gopayOrderId,
		status: data.transaction_status,
		expiresAt: parseMidtransExpiry(data.expiry_time),
		qrString,
		qrDataUrl,
		viaSnap: false
	};
}
async function createMidtransCharge(order, method, attempt = 1) {
	const env = getEnv();
	if (!env.midtrans.enabled) throw new Error("MIDTRANS_SERVER_KEY belum dikonfigurasi.");
	if (env.midtrans.mismatch) throw new Error(`Konfigurasi Midtrans tidak cocok (${env.midtrans.keyEnvironment} vs ${env.midtrans.environment}).`);
	const meta = GATEWAY_PAYMENT_METHODS.find((m) => m.id === method);
	if (!meta) throw new Error("Metode pembayaran gateway tidak dikenal.");
	const orderIdUsed = makeUniqueMidtransOrderId(order.code, method, order.price, attempt);
	const safeName = (order.name || "Pelanggan").trim().slice(0, 50) || "Pelanggan";
	const safePhone = normalizeWA(order.wa || "");
	const body = {
		payment_type: meta.kind === "qris" ? "qris" : "bank_transfer",
		transaction_details: {
			order_id: orderIdUsed,
			gross_amount: Math.round(order.price)
		},
		customer_details: {
			first_name: safeName,
			...safePhone ? { phone: safePhone } : {}
		},
		custom_expiry: {
			expiry_duration: EXPIRY_MINUTES,
			unit: "minute"
		}
	};
	if (meta.kind === "qris") body.qris = { acquirer: (process.env.MIDTRANS_QRIS_ACQUIRER || "gopay").trim() || "gopay" };
	else body.bank_transfer = { bank: method.replace("_va", "") };
	const response = await fetch(`${midtransBaseUrl()}/v2/charge`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json",
			authorization: midtransAuthHeader(),
			"Idempotency-Key": orderIdUsed
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(2e4)
	});
	const data = await response.json().catch(() => null);
	if (!response.ok || !data?.transaction_id || !data.transaction_status) {
		const detail = data?.status_message || data?.status_code || `HTTP ${response.status}`;
		const notActivated = isChannelNotActivatedError(data?.status_code, detail);
		if (notActivated) {
			if (method === "qris") {
				const gopayQr = await tryCoreApiGopayQr(order, attempt);
				if (gopayQr) return gopayQr;
			}
			const snap = await createMidtransSnapFallback(order, method, attempt, orderIdUsed);
			if (snap) return snap;
		}
		const hint = diagnoseMidtransError(data?.status_code, detail);
		throw new MidtransApiError(`Midtrans menolak permintaan: ${detail}${hint ? ` (${hint})` : ""}`, String(data?.status_code ?? response.status), notActivated);
	}
	const qrString = data.qr_string;
	let qrDataUrl = qrString ? await qrDataUrlFromString(qrString) : void 0;
	if (!qrDataUrl && method === "qris") qrDataUrl = await fetchQrActionDataUrl(data.actions);
	const va = data.va_numbers?.[0];
	const expiresAt = parseMidtransExpiry(data.expiry_time);
	return {
		method,
		transactionId: data.transaction_id,
		orderIdUsed: data.order_id ?? orderIdUsed,
		status: data.transaction_status,
		expiresAt,
		qrString,
		qrDataUrl,
		vaNumber: va?.va_number ?? data.permata_va_number,
		bank: meta.bank ?? va?.bank?.toUpperCase()
	};
}
async function getMidtransStatus(orderIdUsed) {
	if (!getEnv().midtrans.enabled) return null;
	const response = await fetch(`${midtransBaseUrl()}/v2/${encodeURIComponent(orderIdUsed)}/status`, {
		method: "GET",
		headers: {
			accept: "application/json",
			authorization: midtransAuthHeader()
		},
		signal: AbortSignal.timeout(15e3)
	});
	if (!response.ok) return null;
	const data = await response.json().catch(() => null);
	if (!data?.transaction_status || !data.gross_amount) return null;
	return {
		transactionStatus: data.transaction_status,
		fraudStatus: data.fraud_status,
		grossAmount: data.gross_amount,
		transactionId: data.transaction_id,
		paymentType: data.payment_type
	};
}
function verifyMidtransSignature(orderId, statusCode, grossAmount, given) {
	if (!/^[0-9a-f]{128}$/i.test(given)) return false;
	const env = getEnv();
	const actual = Buffer.from(given, "hex");
	return [env.midtransSignatureKey, env.midtransServerKey].filter(Boolean).some((key) => {
		const expectedHex = crypto.createHash("sha512").update(`${orderId}${statusCode}${grossAmount}${key}`).digest("hex");
		const expected = Buffer.from(expectedHex, "hex");
		return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
	});
}
function isMidtransSettled(status, fraudStatus) {
	if (status === "settlement") return true;
	if (status === "capture") return !fraudStatus || fraudStatus === "accept";
	return false;
}
function isMidtransFailed(status) {
	return status === "deny" || status === "cancel" || status === "expire" || status === "failure";
}
// src/lib/idempotency.ts
function buatKunci(k) {
	return `${k.provider}:${k.orderCode}:${k.transactionId}`.toLowerCase();
}
/**
* Kunci dedupe untuk satu notifikasi webhook Midtrans.
*
* Hanya memakai tiga field yang dicakup tanda tangan Midtrans (`order_id`,
* `status_code`, `gross_amount`); field lain di payload bebas dipalsukan tanpa
* membatalkan tanda tangan. Notifikasi baru untuk status berbeda (mis. pending
* `201` lalu settlement `200`) harus tetap diproses, jadi status dan nominal
* ikut masuk kunci.
*/
function kunciEventMidtrans(input) {
	const orderCode = String(input.orderCode ?? "").trim();
	const orderId = String(input.orderId ?? "").trim();
	const statusCode = String(input.statusCode ?? "").trim();
	const grossAmount = String(input.grossAmount ?? "").trim();
	if (!orderCode || !orderId || !statusCode || !grossAmount) return "";
	return buatKunci({
		provider: "midtrans",
		orderCode,
		transactionId: `${orderId}|${statusCode}|${grossAmount}`
	});
}
// server/routes/payment.ts
init_env();
init_store();
init_gateway_config();
function mountPaymentRoutes(app) {
	app.post("/api/payment/charge", writeLimiter(), async (req, res) => {
		if (!getEnv().midtrans.enabled) return res.status(503).json({ error: "Payment gateway Midtrans belum diaktifkan." });
		const parsedBody = paymentChargeRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Permintaan pembayaran tidak valid." });
		const code = normalizeCode(parsedBody.data.code);
		if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
		const method = parsedBody.data.method;
		const forceNew = Boolean(parsedBody.data.forceNew);
		const order = await storeRepo.getOrderByCode(code);
		const isAdmin = verifyAdminHeader(req).ok;
		if (!order || !isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa)) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
		if (order.paid) return res.status(400).json({ error: "Pesanan ini sudah lunas." });
		if (!order.price || order.price < 1e3) return res.status(400).json({ error: "Nominal pesanan belum ditetapkan admin." });
		try {
			const pending = await storeRepo.getPendingMidtransCharge(order);
			const reusable = !forceNew && pending && pending.method === method && pending.amount === order.price && pending.expires_at && Date.parse(pending.expires_at) > Date.now() + 6e4 && (pending.redirect_url || (method === "qris" ? pending.qr_string : pending.va_number));
			if (pending && reusable) return res.json({
				method,
				transactionId: pending.snap_token || pending.order_id_used,
				orderIdUsed: pending.order_id_used,
				status: "pending",
				expiresAt: pending.expires_at,
				qrString: pending.qr_string,
				qrDataUrl: pending.qr_string ? await qrDataUrlFromString(pending.qr_string) : void 0,
				vaNumber: pending.va_number,
				bank: pending.bank,
				snapToken: pending.snap_token,
				redirectUrl: pending.redirect_url,
				viaSnap: Boolean(pending.redirect_url)
			});
			const charge = await createMidtransCharge({
				code: order.code,
				price: order.price,
				name: order.name,
				wa: order.wa
			}, method, Date.now());
			await storeRepo.saveMidtransCharge(order.id, {
				order_code: order.code,
				provider: "midtrans",
				method: charge.method,
				amount: order.price,
				status: "pending",
				order_id_used: charge.orderIdUsed,
				expires_at: charge.expiresAt,
				qr_string: charge.qrString,
				va_number: charge.vaNumber,
				bank: charge.bank,
				snap_token: charge.snapToken,
				redirect_url: charge.redirectUrl
			});
			await storeRepo.addAudit("pelanggan", charge.viaSnap ? "MIDTRANS_SNAP_CREATED" : "MIDTRANS_CHARGE_CREATED", order.code, `${charge.method} · ${charge.orderIdUsed}`);
			res.json(charge);
		} catch (err) {
			const httpStatus = err instanceof MidtransApiError && err.channelNotActivated ? 422 : 502;
			res.status(httpStatus).json({
				error: err instanceof Error ? err.message : "Gagal membuat tagihan Midtrans.",
				...err instanceof MidtransApiError && err.channelNotActivated ? { code: "MIDTRANS_CHANNEL_NOT_ACTIVATED" } : {}
			});
		}
	});
	app.get("/api/payment/status", orderLookupLimiter(), async (req, res) => {
		const code = normalizeCode(String(req.query.code ?? ""));
		if (!isValidCode(code)) return res.status(400).json({
			ok: false,
			error: "Kode pesanan tidak valid."
		});
		const order = await storeRepo.getOrderByCode(code);
		const isAdmin = verifyAdminHeader(req).ok;
		if (!order || !isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa)) return res.status(404).json({
			ok: false,
			error: "Pesanan tidak ditemukan atau akses tidak sesuai."
		});
		res.set("Cache-Control", "no-store");
		if (order.paid) return res.json({
			ok: true,
			paid: true,
			status: order.status
		});
		const pending = await storeRepo.getPendingMidtransCharge(order);
		if (!pending?.order_id_used) return res.json({
			ok: true,
			paid: false,
			pending: false,
			status: order.status
		});
		const status = await getMidtransStatus(pending.order_id_used).catch(logger.swallow(null, {
			msg: "midtrans status check failed (reusable charge)",
			fields: { txId: pending.order_id_used }
		}));
		const amountMatches = Boolean(status && matchesMidtransInvoice({
			receivedOrderId: pending.order_id_used,
			expectedOrderId: pending.order_id_used,
			notificationAmount: pending.amount,
			transactionAmount: status.grossAmount,
			invoiceAmount: pending.amount,
			orderAmount: order.price
		}));
		if (status && amountMatches && isMidtransSettled(status.transactionStatus, status.fraudStatus)) {
			const settlement = await storeRepo.settleMidtransOrder(order.code, pending.order_id_used);
			if (!settlement) return res.status(409).json({
				ok: false,
				error: "Invoice tidak lagi cocok dengan pesanan."
			});
			if (settlement.newlySettled) {
				await storeRepo.addAudit("midtrans", "PAYMENT_SETTLED", order.code, pending.order_id_used);
				await notifyCustomer(settlement.order.wa, {
					title: `Pembayaran ${order.code} lunas`,
					body: "Pembayaran terverifikasi. Pesanan siap dilanjutkan ke produksi.",
					url: `/lacak/${order.code}`,
					tag: `paid-${order.code}`,
					data: {
						kind: "payment-settled",
						orderCode: order.code
					}
				});
			}
			return res.json({
				ok: true,
				paid: true,
				status: settlement.order.status
			});
		}
		const transactionStatus = status?.transactionStatus ?? "pending";
		const expired = Boolean(isMidtransFailed(transactionStatus) || pending.expires_at && Date.parse(pending.expires_at) <= Date.now());
		const pendingCharge = {
			method: pending.method,
			transactionId: pending.order_id_used,
			orderIdUsed: pending.order_id_used,
			status: transactionStatus,
			expiresAt: pending.expires_at,
			qrString: pending.qr_string,
			qrDataUrl: pending.qr_string ? await qrDataUrlFromString(pending.qr_string) : void 0,
			vaNumber: pending.va_number,
			bank: pending.bank,
			snapToken: pending.snap_token,
			redirectUrl: pending.redirect_url,
			viaSnap: Boolean(pending.redirect_url)
		};
		res.json({
			ok: true,
			paid: false,
			pending: !expired,
			expired,
			status: order.status,
			transactionStatus,
			charge: pendingCharge,
			method: pending.method,
			expiresAt: pending.expires_at
		});
	});
	app.post("/api/payment/webhook", webhookLimiter(), async (req, res) => {
		if (!getEnv().midtrans.enabled) return res.status(503).json({ ok: false });
		const parsedBody = midtransWebhookRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({
			ok: false,
			error: parsedBody.error.issues[0]?.message ?? "Payload tidak valid."
		});
		const { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: signature } = parsedBody.data;
		if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signature)) return res.status(403).json({
			ok: false,
			error: "Signature tidak cocok."
		});
		if (!/^INT-\d{9,12}(?:-P[A-Z0-9-]+)?$/i.test(orderId)) return res.status(400).json({
			ok: false,
			error: "ID transaksi tidak valid."
		});
		const orderCode = orderCodeFromMidtransId(orderId);
		if (!isValidCode(orderCode)) return res.status(400).json({
			ok: false,
			error: "Referensi transaksi tidak valid."
		});
		const eventKey = kunciEventMidtrans({
			orderCode,
			orderId,
			statusCode,
			grossAmount
		});
		if (!eventKey) return res.status(400).json({
			ok: false,
			error: "Referensi transaksi tidak valid."
		});
		try {
			const seen = await storeRepo.findWebhookEvent("midtrans", eventKey);
			if (seen) return res.json({
				ok: true,
				code: orderCode,
				transactionStatus: seen.transaction_status || "unknown",
				deduped: true
			});
		} catch (err) {
			logger.warn("midtrans webhook dedupe lookup failed", {
				orderCode,
				error: err instanceof Error ? err.message.slice(0, 200) : "unknown"
			});
		}
		const fresh = await getMidtransStatus(orderId).catch(logger.swallow(null, {
			msg: "midtrans status check failed (webhook)",
			fields: { txId: orderId }
		}));
		if (!fresh) return res.status(503).json({
			ok: false,
			error: "Status transaksi belum dapat diverifikasi."
		});
		const txStatus = fresh.transactionStatus;
		const order = await storeRepo.getOrderByCode(orderCode);
		const pending = order ? await storeRepo.getPendingMidtransCharge(order) : null;
		const expectedAmount = Number(grossAmount);
		const freshAmount = Number(fresh.grossAmount);
		const invoiceMatches = Boolean(order && pending && matchesMidtransInvoice({
			receivedOrderId: orderId,
			expectedOrderId: pending.order_id_used,
			notificationAmount: expectedAmount,
			transactionAmount: freshAmount,
			invoiceAmount: pending.amount,
			orderAmount: order.price
		}));
		let shouldRecordEvent = true;
		if (isMidtransSettled(txStatus, fresh.fraudStatus) && invoiceMatches) {
			const settlement = await storeRepo.settleMidtransOrder(orderCode, orderId);
			if (!settlement) shouldRecordEvent = false;
			else if (settlement.newlySettled) {
				await storeRepo.addAudit("midtrans", "WEBHOOK_SETTLED", orderCode, orderId);
				await notifyCustomer(settlement.order.wa, {
					title: `Pembayaran ${orderCode} lunas`,
					body: "Pembayaran terverifikasi. Pesanan siap dilanjutkan ke produksi.",
					url: `/lacak/${orderCode}`,
					tag: `paid-${orderCode}`,
					data: {
						kind: "payment-settled",
						orderCode
					}
				});
			}
		} else if (isMidtransSettled(txStatus, fresh.fraudStatus) && !invoiceMatches) {
			shouldRecordEvent = false;
			logger.warn("midtrans webhook settled but invoice mismatch", {
				orderCode,
				txId: orderId,
				expectedAmount,
				freshAmount,
				pendingAmount: pending?.amount ?? null,
				orderAmount: order?.price ?? null
			});
		} else if (txStatus === "capture" || txStatus === "authorize") shouldRecordEvent = false;
		if (shouldRecordEvent) try {
			await storeRepo.recordWebhookEvent({
				provider: "midtrans",
				eventKey,
				orderCode,
				orderIdUsed: orderId,
				statusCode: String(statusCode),
				transactionStatus: txStatus
			});
		} catch (err) {
			logger.warn("midtrans webhook dedupe record failed", {
				orderCode,
				error: err instanceof Error ? err.message.slice(0, 200) : "unknown"
			});
		}
		res.json({
			ok: true,
			code: orderCode,
			transactionStatus: txStatus
		});
	});
}
// server/lib/validate.ts
/**
* Validasi input terpusat untuk endpoint API.
* Tujuan: mengurangi repetisi `String(x ?? '').trim()` dan panjang minimum
* yang tersebar di banyak route handler.
*/
function str(value, fallback = "") {
	return typeof value === "string" ? value : fallback;
}
function trim(value, fallback = "") {
	return str(value, fallback).trim();
}
function trimUpper(value) {
	return trim(value).toUpperCase();
}
/** Pastikan body minimal sebuah object (bukan null/array/string). */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
// server/routes/quote.ts
init_store();
/** Terima hanya skalar dari body; object/array diabaikan alih-alih dikonversi diam-diam. */
function scalarInput(value) {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string") return value;
	return null;
}
function mountQuoteRoutes(app) {
	app.post("/api/quote", writeLimiter(), async (req, res) => {
		const body = isPlainObject(req.body) ? req.body : {};
		const serviceId = trim(body.serviceId);
		if (!serviceId) return badRequest(res, "serviceId wajib diisi.");
		const includeInactive = verifyAdminHeader(req).ok && body.includeInactive === true;
		const service = (await storeRepo.getServices(includeInactive)).find((candidate) => candidate.id === serviceId);
		if (!service) return notFound(res, "Layanan tidak ditemukan atau sedang nonaktif.");
		if (!(Number(service.price_from) > 0)) return res.status(422).json({
			error: "Harga layanan ini ditetapkan setelah brief masuk. Hubungi studio untuk penawaran.",
			priceOnRequest: true
		});
		const quote = calculateQuote(service, {
			qty: scalarInput(body.qty),
			widthCm: scalarInput(body.widthCm),
			heightCm: scalarInput(body.heightCm),
			selected: isPlainObject(body.selected) ? body.selected : null
		});
		if (quote.error || quote.price == null || !quote.snapshot) return badRequest(res, quote.error || "Spesifikasi belum lengkap.");
		let discount = 0;
		let promoCode = null;
		let promoError = null;
		const promoInput = trimUpper(body.promoCode);
		if (promoInput) {
			const promo = await storeRepo.findPromoByCode(promoInput);
			const result = calculatePromoDiscount(promo, quote.price);
			if (result.error || !promo) promoError = result.error || "Kode promo tidak ditemukan.";
			else {
				discount = result.discount;
				promoCode = promo.code;
			}
		}
		const payload = {
			serviceId: service.id,
			serviceName: service.name,
			price: quote.price,
			subtotal: quote.price,
			discount,
			total: Math.max(0, quote.price - discount),
			promoCode,
			promoError,
			qty: quote.qty,
			area: quote.area,
			unit: quote.unit,
			unitRate: quote.unitRate,
			lines: quote.lines,
			options: quote.options,
			snapshot: quote.snapshot
		};
		res.set("Cache-Control", "no-store");
		res.json({ quote: payload });
	});
}
// server/routes/drive.ts
/**
* Google Drive direct upload route handlers:
* - GET  /api/upload/session — buat token sesi upload (HMAC)
* - POST /api/drive/init-upload — inisiasi upload resumable di Drive
* - POST /api/drive/finalize-upload — verifikasi & simpan metadata file
* - GET  /api/upload/:code — proxy stream file dari Drive (preview/unduh)
*
* KEAMANAN (lihat server/routes/upload-auth.test.ts):
* - Sesi upload HANYA diberikan kepada admin atau pelanggan yang benar-benar
*   punya pesanan. Dulu endpoint ini anonim, sehingga siapa pun bisa memakai
*   folder Drive studio (service account) sebagai tempat menitipkan file.
* - File hanya disajikan bila pemanggil adalah admin, pelanggan pemilik
*   pesanan terkait, atau memegang tautan bertanda tangan (`t=`). Kode upload
*   sengaja TIDAK dianggap rahasia: dibuat dari bagian sesi + timestamp.
*/
init_env();
init_store();
init_gateway_config();
/** Jendela di mana berkas unggahan pelanggan boleh dipakai pada pesanan baru. */
var UPLOAD_CLAIM_WINDOW_MS = 36e5;
/** Batas total byte per nomor per jam. */
var UPLOAD_BYTES_PER_HOUR = 314572800;
/**
* Siapa yang boleh membuat sesi upload?
* - admin (bearer sah), atau
* - **nomor WA yang valid** (pelanggan lama atau baru).
*
* Riwayat keputusan:
*  - v1: anonim. Siapa pun bisa menitipkan file ke Drive studio. (lubang)
*  - v2: hanya pelanggan yang sudah punya pesanan. Menutup lubang, tetapi
*    membuat PELANGGAN BARU tidak bisa mengunggah berkas saat memesan
*    pertama kali — regresi nyata, karena berkas cetak dipilih sebelum kirim.
*  - v3 (sekarang): nomor valid boleh unggah. Risiko ditahan dengan dua cara:
*    (a) berkas pelanggan ditandai "bisa diklaim" hanya selama jendela
*        singkat dan hanya bisa dipakai pada pesanan BARU (lihat
*        `markUploadClaimable`), dan
*    (b) berkas yang tidak pernah diklaim tidak bisa dibaca orang lain —
*        `GET /api/upload/:code` tetap menolak akses tanpa tautan bertanda
*        tangan, admin, atau pesanan pemiliknya.
*    Batas kuota per nomor belum ada; lihat catatan "belum terbukti".
*/
function resolveUploadCallerWa(req) {
	return normalizeWA(resolveCustomerCaller(req).wa) || null;
}
async function resolveUploadCaller(req) {
	if (verifyAdminHeader(req).ok) return "admin";
	return resolveUploadCallerWa(req) ? "customer" : null;
}
function mountDriveRoutes(app) {
	app.get("/api/upload/session", async (req, res) => {
		const caller = await resolveUploadCaller(req);
		if (!caller) return res.status(403).json({
			error: "Nomor WhatsApp wajib diisi sebelum mengunggah berkas.",
			hint: "Isi nomor WhatsApp pada formulir, lalu unggah berkas."
		});
		if (!getEnv().driveEnabled) return res.status(503).json({
			error: "Google Drive belum aktif di server.",
			drive: false
		});
		const token = createUploadToken(crypto.randomBytes(8).toString("hex"), caller, resolveUploadCallerWa(req) ?? "");
		res.setHeader("Cache-Control", "private, no-store");
		res.json({
			token,
			drive: true
		});
	});
	app.post("/api/drive/init-upload", async (req, res) => {
		const env = getEnv();
		if (!env.driveEnabled) return res.status(503).json({
			error: "Google Drive belum dikonfigurasi.",
			drive: false
		});
		const tokenData = verifyUploadToken(req.headers["x-upload-token"]);
		if (!tokenData) return res.status(401).json({ error: "Token sesi upload kedaluwarsa." });
		const parsedBody = driveUploadInitRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Nama atau ukuran file tidak valid (maks 200 MB)." });
		const { fileName, mimeType, fileSize } = parsedBody.data;
		if (tokenData.caller === "customer") {
			const owner = tokenData.ownerWa || "tanpa-nomor";
			const since = (/* @__PURE__ */ new Date(Date.now() - 36e5)).toISOString();
			const usage = await storeRepo.getUploadUsage(owner, since).catch(() => ({
				count: 0,
				bytes: 0
			}));
			if (usage.count >= 10 || usage.bytes + fileSize > 314572800) return res.status(429).json({
				error: "Batas unggahan per jam tercapai. Coba lagi nanti atau hubungi studio lewat WhatsApp.",
				quota: {
					maxFiles: 10,
					maxBytes: UPLOAD_BYTES_PER_HOUR,
					used: usage
				}
			});
		}
		try {
			const origin = trustedUploadOrigin(req.headers.origin, env.siteUrl, env.isProduction);
			const session = await initDriveResumableUpload({
				name: fileName,
				mime: mimeType,
				size: Math.floor(fileSize),
				origin
			});
			res.json({
				uploadUrl: session.uploadUrl,
				formattedFileName: session.name
			});
		} catch (err) {
			res.status(502).json({ error: err instanceof Error ? err.message : "Gagal menyiapkan sesi Google Drive." });
		}
	});
	app.post("/api/drive/finalize-upload", async (req, res) => {
		if (!getEnv().driveEnabled) return res.status(503).json({ error: "Google Drive belum dikonfigurasi." });
		const tokenData = verifyUploadToken(req.headers["x-upload-token"]);
		if (!tokenData) return res.status(401).json({ error: "Token sesi upload kedaluwarsa." });
		const parsedBody = driveUploadFinalizeRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "ID file Google Drive tidak valid." });
		const { driveFileId } = parsedBody.data;
		try {
			const meta = await getDriveFileMeta(driveFileId);
			const code = `u${tokenData.sessionId.slice(0, 6)}${Date.now().toString(36)}`;
			const saved = await storeRepo.recordUpload({
				code,
				file_name: meta.name,
				mime: meta.mimeType,
				size: meta.size,
				drive_file_id: meta.id,
				drive_web_link: meta.webViewLink,
				owner_wa: tokenData.caller === "admin" ? "admin" : tokenData.ownerWa || "tanpa-nomor",
				claimable_until: tokenData.caller === "customer" ? new Date(Date.now() + UPLOAD_CLAIM_WINDOW_MS).toISOString() : null
			});
			const signed = `/api/upload/${saved.code}?t=${uploadFileAccessToken(saved.code)}`;
			const claimable = tokenData.caller === "customer";
			if (claimable) await storeRepo.markUploadClaimable(saved.code, new Date(Date.now() + UPLOAD_CLAIM_WINDOW_MS).toISOString()).catch(() => void 0);
			res.json({
				id: saved.id,
				code: saved.code,
				url: signed,
				proxyUrl: signed,
				name: saved.file_name,
				size: saved.size,
				mime: saved.mime,
				storage: "drive",
				claimable,
				claimExpiresInMs: claimable ? UPLOAD_CLAIM_WINDOW_MS : 0
			});
		} catch (err) {
			res.status(502).json({ error: err instanceof Error ? err.message : "Gagal memverifikasi file di Google Drive." });
		}
	});
	app.get("/api/upload/:code", async (req, res) => {
		const code = String(req.params.code ?? "");
		let allowed = verifyFileAccessToken(code, req.query.t);
		if (!allowed) allowed = verifyAdminHeader(req).ok;
		if (!allowed) {
			const wa = normalizeWA(resolveCustomerCaller(req).wa);
			if (wa) allowed = (await storeRepo.getOrders()).some((o) => normalizeWA(String(o.wa ?? "")) === wa && String(o.file_link ?? "").includes(code));
		}
		if (!allowed) return res.status(403).send("Tautan berkas tidak sah atau sudah tidak berlaku.");
		const upload = await storeRepo.getUploadByCode(code);
		if (!getEnv().driveEnabled) return res.status(503).send("Penyimpanan berkas belum dikonfigurasi.");
		if (!upload || !upload.drive_file_id) return res.status(404).send("File tidak ditemukan.");
		try {
			const upstream = await streamDriveFile(upload.drive_file_id, req.headers.range);
			res.status(upstream.status === 206 ? 206 : 200);
			res.setHeader("Content-Type", upstream.headers.get("content-type") || upload.mime);
			res.setHeader("Content-Disposition", `inline; filename="${upload.file_name.replace(/["\\]/g, "_")}"`);
			res.setHeader("Cache-Control", "private, no-store");
			const buf = Buffer.from(await upstream.arrayBuffer());
			res.send(buf);
		} catch (err) {
			logger.error("upload gagal streaming dari Drive", { fields: {
				code,
				drive_file_id: upload.drive_file_id,
				error: err instanceof Error ? err.message : String(err)
			} });
			res.status(502).send("Gagal mengambil file dari Google Drive.");
		}
	});
}
// server/gateways/quiet-queue.ts
/**
* Mengirim ulang notifikasi yang tertahan jam tenang.
*
* Kenapa ini ada: `notifyAdmins`/`notifyCustomer` menahan push ketika penerima
* sedang jam tenang, dan tanpa antrean notifikasi itu **hilang selamanya** —
* tidak ada yang memberi tahu penerima setelah jam tenang berakhir.
*
* Aturan yang dipakai:
* - Hanya entri yang `next_attempt_at`-nya sudah lewat (jam tenang sudah selesai).
* - Penerima yang **kembali** masuk jam tenang (mis. mengubah jam tenang, atau
*   zona waktunya bergeser) tidak dikirimi; `next_attempt_at` dimajukan ke jam
*   selesai berikutnya alih-alih memaksa kirim.
* - Kegagalan kirim tidak membuang entri: entri dibiarkan supaya dicoba lagi.
* - `push_enabled` yang dimatikan penerima membuang entri — ia sudah memilih
*   untuk tidak menerima push.
*/
init_store();
init_quiet_hours();
var EMPTY = {
	configured: false,
	due: 0,
	sent: 0,
	rescheduled: 0,
	dropped: 0,
	failed: 0
};
/** Teks untuk notifikasi gabungan ketika beberapa perubahan tertahan. */
function bodyFor(entry) {
	if (entry.suppressed_count <= 1) return entry.body;
	return `${entry.body} (+${entry.suppressed_count - 1} pembaruan lain tertahan)`;
}
/**
* Batas percobaan kirim ulang. Setelah ini entri dibuang: endpoint yang
* benar-benar mati tidak boleh membuat antrean tumbuh tanpa akhir.
*/
var MAX_ATTEMPTS = 3;
/** Percobaan berikutnya sehari kemudian — cukup lama untuk melewati gangguan sesaat. */
function nextRetryFrom(now) {
	return new Date(now.getTime() + 864e5).toISOString();
}
/**
* Kirim semua notifikasi tertahan yang sudah jatuh tempo.
*
* `now` bisa diberikan supaya tes tidak bergantung pada jam dinding.
*/
async function drainQuietQueue(now = /* @__PURE__ */ new Date()) {
	if (!await isPushConfigured()) return EMPTY;
	let due;
	try {
		due = await storeRepo.listDueQuietPush(now);
	} catch (err) {
		logger.warn("push", {
			msg: "load quiet queue failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
		return {
			...EMPTY,
			configured: true
		};
	}
	if (due.length === 0) return {
		...EMPTY,
		configured: true
	};
	const result = {
		...EMPTY,
		configured: true,
		due: due.length
	};
	const done = [];
	for (const entry of due) try {
		const prefs = await storeRepo.getNotificationPreferences(entry.recipient_type, entry.recipient_ref);
		if (!prefs.push_enabled) {
			done.push(entry);
			result.dropped += 1;
			continue;
		}
		if (isWithinQuietHours(now, prefs)) {
			const end = quietHoursEnd(now, prefs, isWithinQuietHours);
			if (end) {
				await storeRepo.deferQuietPush([entry], end.toISOString());
				result.rescheduled += 1;
				continue;
			}
		}
		const records = await storeRepo.getPushSubscriptions(entry.recipient_type, entry.recipient_ref);
		if (records.length === 0) {
			done.push(entry);
			result.dropped += 1;
			continue;
		}
		const delivery = await deliverPush(records, {
			title: entry.title,
			body: bodyFor(entry),
			url: entry.url,
			tag: entry.tag,
			data: {
				queued: true,
				suppressed: entry.suppressed_count
			}
		});
		if (delivery.deadEndpoints?.length) await Promise.all(delivery.deadEndpoints.map((endpoint) => storeRepo.deletePushSubscription(endpoint).catch(() => 0)));
		if (delivery.failed > 0 && delivery.sent === 0) {
			if ((entry.attempts ?? 0) + 1 >= MAX_ATTEMPTS) {
				done.push(entry);
				result.dropped += 1;
			} else await storeRepo.markQuietPushFailed([entry], nextRetryFrom(now));
			result.failed += 1;
			continue;
		}
		done.push(entry);
		result.sent += delivery.sent;
	} catch (err) {
		result.failed += 1;
		logger.warn("push", {
			msg: "quiet queue send failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
	}
	try {
		await storeRepo.deleteQuietPush(done);
	} catch (err) {
		logger.warn("push", {
			msg: "clear quiet queue failed",
			fields: { error: err instanceof Error ? err.message.slice(0, 200) : "unknown" }
		});
	}
	return result;
}
// server/lib/blood-wasm.ts
/**
* Runtime bridge ke modul WebAssembly hasil kompilasi Blood Lang
* (`blood/` -> `public/wasm/intorma_core.wasm`, 5.3 KB).
*
* Berjalan di sisi server Node.js sehingga CSP browser (`script-src 'self'`)
* tetap ketat tanpa `'wasm-unsafe-eval'`.
*/
var cachedExports;
var loadPromise = null;
function findWasmPath() {
	const candidates = [path.resolve(process.cwd(), "public", "wasm", "intorma_core.wasm"), path.resolve(process.cwd(), "dist", "wasm", "intorma_core.wasm")];
	for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate;
	return null;
}
async function loadBloodWasm() {
	if (cachedExports !== void 0) return cachedExports;
	if (loadPromise) return loadPromise;
	loadPromise = (async () => {
		try {
			const filePath = findWasmPath();
			if (!filePath) {
				cachedExports = null;
				return null;
			}
			const bytes = fs.readFileSync(filePath);
			const { instance } = await WebAssembly.instantiate(bytes, {});
			const exportsObj = instance.exports;
			if (typeof exportsObj.intorma_wa_name_update_code !== "function") {
				cachedExports = null;
				return null;
			}
			cachedExports = exportsObj;
			return cachedExports;
		} catch {
			cachedExports = null;
			return null;
		}
	})();
	return loadPromise;
}
/**
* Keputusan pembaruan nama kontak WA lewat modul Blood WASM:
* - `0`: pertahankan nama sekarang (kandidat placeholder/kosong)
* - `1`: upgrade nama placeholder menjadi nama asli
* - `2`: perbarui nama asli dengan nama asli baru
*/
async function bloodWaNameUpdateCode(currentIsPlaceholder, candidateIsPlaceholder) {
	const wasm = await loadBloodWasm();
	if (wasm) {
		const code = Number(wasm.intorma_wa_name_update_code(currentIsPlaceholder ? 1n : 0n, candidateIsPlaceholder ? 1n : 0n));
		return {
			code: code === 1 ? 1 : code === 2 ? 2 : 0,
			engine: "blood-wasm"
		};
	}
	return {
		code: candidateIsPlaceholder ? 0 : currentIsPlaceholder ? 1 : 2,
		engine: "ts-fallback"
	};
}
// server/routes/wa.ts
init_env();
init_store();
init_gateway_config();
init_messages();
function normalizeWaJid(raw) {
	return parseWaPeerNumber(raw);
}
function parseWebhookTimestamp(raw) {
	if (raw == null || raw === "") return null;
	if (typeof raw === "number" && Number.isFinite(raw)) {
		const ms = raw > 1e12 ? raw : raw * 1e3;
		const d = new Date(ms);
		return Number.isNaN(d.getTime()) ? null : d.toISOString();
	}
	const str = String(raw).trim();
	if (!str) return null;
	if (/^\d+$/.test(str)) {
		const n = Number(str);
		const ms = n > 1e12 ? n : n * 1e3;
		const d = new Date(ms);
		return Number.isNaN(d.getTime()) ? null : d.toISOString();
	}
	const d = new Date(str);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
/**
* Ekstrak pesan 1:1 dari format webhook GoWA v10, Meta Cloud, Fonnte, atau OpenWA.
* Mengembalikan `null` untuk event non-pesan, grup, status broadcast, atau pesan kosong.
*/
function parseIncomingWaWebhook(body) {
	if (!body || typeof body !== "object") return null;
	const b = body;
	if (b.object === "whatsapp_business_account") {
		const value = b.entry?.[0]?.changes?.[0]?.value;
		const msg = value?.messages?.[0];
		if (!msg) return null;
		const wa = normalizeWaJid(msg.from);
		if (!wa) return null;
		const rawText = String(msg.text?.body ?? msg.button?.text ?? msg.interactive?.button_reply?.title ?? "").trim();
		const fallbackMedia = msg.image ? "[Gambar WhatsApp]" : msg.document ? `[Dokumen WhatsApp${msg.document.filename ? `: ${String(msg.document.filename).slice(0, 80)}` : ""}]` : msg.video ? "[Video WhatsApp]" : msg.audio ? "[Pesan suara WhatsApp]" : "";
		const text = rawText || fallbackMedia;
		if (!text) return null;
		return {
			wa,
			senderName: String(value?.contacts?.[0]?.profile?.name ?? "").trim().slice(0, 80),
			text,
			messageId: msg.id ? String(msg.id).trim() : null,
			isFromMe: false,
			provider: "cloud"
		};
	}
	const event = String(b.event ?? "").trim().toLowerCase();
	if (event && event !== "message" && event !== "messages.upsert" && event !== "message.created") return null;
	if (b.payload && typeof b.payload === "object") {
		const p = b.payload;
		const isFromMe = Boolean(p.is_from_me ?? p.fromMe ?? p.from_me);
		const wa = normalizeWaJid(isFromMe ? p.chat_id ?? p.to ?? p.from : p.from ?? p.chat_id ?? p.sender);
		if (!wa) return null;
		const rawText = String(p.body ?? p.text ?? p.message?.conversation ?? p.message?.extendedTextMessage?.text ?? "").trim();
		const mediaInfo = p.media_info && typeof p.media_info === "object" ? p.media_info : null;
		const detectedMediaKind = p.image ? "image" : p.video ? "video" : p.audio ? "audio" : p.document ? "document" : p.sticker ? "sticker" : typeof mediaInfo?.mime_type === "string" ? mediaInfo.mime_type.startsWith("image/") ? "image" : mediaInfo.mime_type.startsWith("video/") ? "video" : mediaInfo.mime_type.startsWith("audio/") ? "audio" : "document" : typeof p.media_type === "string" ? String(p.media_type).toLowerCase() : "";
		const text = rawText || (detectedMediaKind === "image" ? "[Gambar WhatsApp]" : detectedMediaKind === "document" ? "[Dokumen WhatsApp]" : detectedMediaKind === "video" ? "[Video WhatsApp]" : detectedMediaKind === "audio" || detectedMediaKind === "ptt" ? "[Pesan suara WhatsApp]" : detectedMediaKind === "sticker" ? "[Stiker WhatsApp]" : "");
		if (!text) return null;
		const mediaObj = detectedMediaKind ? {
			kind: detectedMediaKind,
			name: defaultFilenameForWaMedia(detectedMediaKind, p.filename ?? mediaInfo?.filename ?? p.document?.filename),
			mime: typeof mediaInfo?.mime_type === "string" && mediaInfo.mime_type ? mediaInfo.mime_type : mimeFromWaMediaType(detectedMediaKind, p.filename ?? mediaInfo?.filename),
			size: Number(mediaInfo?.file_length ?? p.file_length ?? 0) || 0
		} : null;
		return {
			wa,
			senderName: cleanWaDisplayName(p.from_name ?? p.push_name ?? p.pushname ?? p.notify_name ?? p.sender_display_name ?? p.contact_name),
			text,
			messageId: p.id ? String(p.id).trim() : null,
			isFromMe,
			provider: "gowa",
			...parseWebhookTimestamp(p.timestamp) ? { timestamp: parseWebhookTimestamp(p.timestamp) } : {},
			...mediaObj ? { media: mediaObj } : {}
		};
	}
	if (b.data && typeof b.data === "object") {
		const d = b.data;
		const isFromMe = Boolean(d.fromMe ?? d.isFromMe);
		const wa = normalizeWaJid(isFromMe ? d.to ?? d.chatId ?? d.from : d.from ?? d.chatId);
		if (!wa) return null;
		const text = String(d.body ?? d.text ?? "").trim();
		if (!text) return null;
		return {
			wa,
			senderName: String(d.notifyName ?? d.pushname ?? "").trim().slice(0, 80),
			text,
			messageId: d.id ? String(d.id).trim() : null,
			isFromMe,
			provider: "openwa"
		};
	}
	const wa = normalizeWaJid(b.sender);
	const text = String(b.message ?? "").trim() || (b.url ? "[Media WhatsApp]" : "");
	if (!wa || !text) return null;
	return {
		wa,
		senderName: String(b.name ?? "").trim().slice(0, 80),
		text,
		messageId: b.id ? String(b.id).trim() : null,
		isFromMe: false,
		provider: "fonnte"
	};
}
function mountWaRoutes(app) {
	const handleWaWebhookGet = (req, res) => {
		const env = getEnv();
		const mode = String(req.query["hub.mode"] ?? "");
		const token = String(req.query["hub.verify_token"] ?? "");
		const challenge = String(req.query["hub.challenge"] ?? "");
		if (mode === "subscribe" && env.metaWaVerifyToken && token === env.metaWaVerifyToken) return res.status(200).send(challenge);
		res.status(403).json({ ok: false });
	};
	const handleWaWebhookPost = async (req, res) => {
		const env = getEnv();
		const body = req.body ?? {};
		const rawBody = req.rawBody ?? JSON.stringify(body);
		const isCloud = Boolean(body && body.object === "whatsapp_business_account");
		if (isCloud) {
			if (!verifyMetaSignature(rawBody, String(req.headers["x-hub-signature-256"] ?? ""))) return res.status(401).json({ ok: false });
		} else {
			const pathSecret = String(req.params.secret ?? "");
			const headerSecret = String(req.headers["x-webhook-secret"] ?? "");
			const gowaSig = String(req.headers["x-hub-signature-256"] ?? "");
			if (!verifyWebhookSecret(pathSecret, env.waWebhookSecret) && !verifyWebhookSecret(headerSecret, env.waWebhookSecret) && !verifyGowaWebhookSignature(rawBody, gowaSig)) return res.status(401).json({ ok: false });
		}
		const rawEvent = String(body?.event ?? "").trim().toLowerCase();
		if (!isCloud && body?.payload && typeof body.payload === "object") {
			const p = body.payload;
			if (rawEvent === "message.ack" || rawEvent === "message.receipt") {
				const rawChatId = String(p.chat_id ?? "").trim().toLowerCase();
				const wa = normalizeWaJid(p.chat_id ?? p.from);
				const status = normalizeWaReceiptType(p.receipt_type ?? p.ack ?? p.status);
				const ids = Array.isArray(p.ids) ? p.ids.map((x) => String(x ?? "")).filter(Boolean) : p.id ? [String(p.id)] : [];
				const ts = parseWebhookTimestamp(body.timestamp ?? p.timestamp);
				if (rawChatId === "status@broadcast" && ids.length > 0) {
					const viewerWa = normalizeWaJid(p.from ?? p.participant ?? p.sender);
					if (viewerWa) {
						const contact = await storeRepo.getWaContact(viewerWa).catch(() => null);
						const viewerName = cleanWaDisplayName(contact?.display_name || contact?.push_name);
						for (const sid of ids) await storeRepo.recordWaStatusView(sid, {
							wa: viewerWa,
							name: viewerName,
							viewedAt: ts
						}).catch(logger.swallow(false, { msg: "recordWaStatusView failed" }));
					}
					return res.json({
						ok: true,
						saved: false,
						statusAck: true
					});
				}
				if (status && (ids.length > 0 || wa)) await storeRepo.applyWaReceipt(wa, ids, status, ts).catch(logger.swallow(0, { msg: "applyWaReceipt failed" }));
				return res.json({
					ok: true,
					saved: false,
					ack: status || null
				});
			}
			if ((rawEvent === "message" || rawEvent === "messages.upsert" || rawEvent === "message.created") && (String(p.chat_id ?? "").trim().toLowerCase() === "status@broadcast" || String(p.to ?? "").trim().toLowerCase() === "status@broadcast")) {
				const statusId = String(p.id ?? "").trim().slice(0, 120);
				const authorWa = normalizeWaJid(p.from ?? p.participant ?? p.sender);
				const isOwn = Boolean(p.is_from_me ?? p.fromMe ?? p.from_me);
				if (statusId && (authorWa || isOwn)) {
					const mediaInfo = p.media_info && typeof p.media_info === "object" ? p.media_info : null;
					const kind = p.image ? "image" : p.video ? "video" : p.audio ? "audio" : typeof mediaInfo?.mime_type === "string" ? mediaInfo.mime_type.startsWith("image/") ? "image" : mediaInfo.mime_type.startsWith("video/") ? "video" : mediaInfo.mime_type.startsWith("audio/") ? "audio" : "text" : "text";
					const text = String(p.body ?? p.caption ?? p.text ?? "").trim();
					const authorName = cleanWaDisplayName((authorWa ? await storeRepo.getWaContact(authorWa).catch(() => null) : null)?.display_name) || cleanWaDisplayName(p.from_name ?? p.push_name ?? p.pushname) || (isOwn ? "Studio in.torma" : authorWa ? `+${authorWa}` : "Kontak WA");
					const mediaUrl = kind !== "text" ? `/api/chat/wa/status-media/${encodeURIComponent(statusId)}?t=${waStatusMediaAccessToken(statusId)}` : "";
					await storeRepo.upsertWaStatus({
						id: statusId,
						authorWa: isOwn ? "" : authorWa,
						authorName,
						isOwn,
						mediaKind: kind,
						body: text,
						mediaUrl,
						mediaMime: typeof mediaInfo?.mime_type === "string" && mediaInfo.mime_type ? mediaInfo.mime_type : kind !== "text" ? mimeFromWaMediaType(kind, p.filename ?? mediaInfo?.filename) : "",
						createdAt: parseWebhookTimestamp(p.timestamp ?? body.timestamp)
					}).catch(logger.swallow(void 0, { msg: "upsertWaStatus failed" }));
					return res.json({
						ok: true,
						saved: true,
						status: true
					});
				}
			}
			if (rawEvent === "chat_presence" || rawEvent === "presence") {
				const wa = normalizeWaJid(p.chat_id ?? p.from ?? p.jid);
				if (wa) {
					const rawState = String(p.state ?? "").trim().toLowerCase();
					const rawMedia = String(p.media ?? "").trim().toLowerCase();
					const state = rawState === "composing" ? rawMedia === "audio" ? "recording" : "composing" : rawState === "paused" ? "" : rawState === "available" ? "available" : rawState === "unavailable" ? "unavailable" : "";
					const lastSeen = parseWebhookTimestamp(p.last_seen ?? (state === "available" ? body.timestamp : null));
					await storeRepo.updateWaPresence(wa, state, lastSeen).catch(logger.swallow(void 0, { msg: "updateWaPresence failed" }));
				}
				return res.json({
					ok: true,
					saved: false,
					presence: true
				});
			}
		}
		const parsed = parseIncomingWaWebhook(body);
		let saved = false;
		if (parsed) {
			try {
				const profile = await storeRepo.getCustomerProfile(parsed.wa).catch(() => null);
				const savedContact = await storeRepo.getWaContact(parsed.wa).catch(() => null);
				const webhookName = !parsed.isFromMe ? cleanWaDisplayName(parsed.senderName) : "";
				if (webhookName && parsed.provider === "gowa") await storeRepo.upsertWaContacts([{
					wa: parsed.wa,
					jid: `${parsed.wa}@s.whatsapp.net`,
					pushName: webhookName,
					displayName: webhookName
				}]).catch(() => void 0);
				const existingConvName = cleanWaDisplayName(savedContact?.full_name) || cleanWaDisplayName(savedContact?.display_name);
				const candidateName = cleanWaDisplayName(profile?.name) || existingConvName || webhookName;
				let customerName = (await bloodWaNameUpdateCode(isPlaceholderCustomerName(existingConvName), isPlaceholderCustomerName(candidateName))).code === 0 ? existingConvName : candidateName;
				if (!customerName && parsed.provider === "gowa" && env.waConfigured) {
					const info = await fetchGowaUserInfo(parsed.wa).catch(() => null);
					if (info?.name) {
						customerName = info.name;
						await storeRepo.upsertWaContacts([{
							wa: parsed.wa,
							jid: `${parsed.wa}@s.whatsapp.net`,
							displayName: info.name,
							businessName: info.verifiedName
						}]).catch(() => void 0);
					}
				}
				const conversation = await storeRepo.getOrCreateChatConversation({
					customerWa: parsed.wa,
					customerName,
					subject: "WhatsApp"
				});
				const displaySender = customerName || `+${parsed.wa}`;
				const safeId = parsed.messageId ? `wa-${parsed.messageId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 72)}` : null;
				const waMediaAttachment = parsed.media && parsed.messageId && parsed.provider === "gowa" ? {
					code: `wamedia-${parsed.messageId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56)}`,
					name: parsed.media.name,
					mime: parsed.media.mime,
					size: parsed.media.size
				} : null;
				const created = await storeRepo.createChatMessage({
					conversationId: conversation.id,
					sender: parsed.isFromMe ? "studio" : "customer",
					senderName: parsed.isFromMe ? "Studio (WhatsApp)" : displaySender,
					body: waMediaAttachment && /^\[(Gambar|Video|Dokumen|Pesan suara|Stiker) WhatsApp/.test(parsed.text) ? "" : parsed.text,
					clientMessageId: safeId && safeId.length >= 8 ? safeId : null,
					createdAt: parsed.timestamp ?? null,
					attachment: waMediaAttachment
				});
				saved = created.created;
				if (parsed.isFromMe) await storeRepo.markChatConversationRead(conversation.id, {
					role: "admin",
					ref: "studio"
				}).catch(() => void 0);
				else {
					if (created.created) await storeRepo.upsertWaChatMeta(conversation.id, { manualUnread: false }).catch(() => void 0);
					await storeRepo.updateWaPresence(parsed.wa, "", parsed.timestamp ?? (/* @__PURE__ */ new Date()).toISOString()).catch(() => void 0);
				}
				if (!parsed.isFromMe && created.created) {
					if ((await storeRepo.getNotificationPreferences("admin", "studio").catch(() => ({
						in_app_enabled: true,
						push_enabled: true
					}))).in_app_enabled) await storeRepo.createNotification({
						recipientType: "admin",
						recipientRef: "studio",
						kind: "chat",
						title: `Pesan WhatsApp dari ${displaySender}`,
						body: messageSnippet(parsed.text, 180),
						resourceType: "chat",
						resourceId: conversation.id,
						dedupeKey: `wa-chat:${created.message.id}:admin:studio`
					}).catch(logger.swallow(null, { msg: "createNotification failed (wa webhook)" }));
				}
			} catch (err) {
				logger.warn("failed to persist incoming wa message", {
					provider: parsed.provider,
					error: err instanceof Error ? err.message.slice(0, 200) : "unknown"
				});
			}
			if (!parsed.isFromMe) {
				const codeMatch = /\b(INT-\d{9,12})\b/i.exec(parsed.text);
				if (codeMatch) {
					const order = await storeRepo.getOrderByCode(codeMatch[1]);
					if (order) {
						const reply = formatStudioWhatsAppStatusUpdate({
							code: order.code,
							name: order.name,
							status: order.status,
							price: order.price,
							paid: order.paid,
							note: order.admin_note,
							trackUrl: `${env.siteUrl}/lacak/${order.code}`
						});
						await sendWhatsAppMessage(parsed.wa, reply);
					}
				}
			}
		}
		res.json({
			ok: true,
			saved
		});
	};
	app.get("/api/wa/webhook", handleWaWebhookGet);
	app.get("/api/wa/webhook/:secret", handleWaWebhookGet);
	app.post("/api/wa/webhook", webhookLimiter(), handleWaWebhookPost);
	app.post("/api/wa/webhook/:secret", webhookLimiter(), handleWaWebhookPost);
	const handleCronReminders = async (req, res) => {
		const env = getEnv();
		const auth = String(req.headers.authorization ?? "");
		const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
		const isLocal = req.hostname === "localhost" || req.hostname === "127.0.0.1";
		if (!(env.allowLocalCron && isLocal)) {
			if (!env.cronSecret || !verifyWebhookSecret(token, env.cronSecret)) return res.status(401).json({
				ok: false,
				error: "Unauthorized cron trigger."
			});
		}
		const settings = await storeRepo.getSettings();
		const orders = await storeRepo.getOrders();
		let reminded = 0;
		if (settings.reminderEnabled && env.waConfigured) {
			const soonCutoff = Date.now() + 1728e5;
			const candidates = orders.filter((o) => o.status !== "selesai" && o.status !== "batal" && (o.deadline_at && new Date(o.deadline_at).getTime() <= soonCutoff || o.price != null && !o.paid)).slice(0, 20);
			for (const order of candidates) {
				const msg = formatStudioWhatsAppStatusUpdate({
					code: order.code,
					name: order.name,
					status: order.status,
					price: order.price,
					paid: order.paid,
					trackUrl: `${env.siteUrl}/lacak/${order.code}`
				});
				const r = await sendWhatsAppMessage(order.wa, msg);
				await storeRepo.enqueueWaOutbox(order.wa, msg, `cron-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}-${order.code}`, r.ok, r.error);
				if (r.ok) reminded += 1;
			}
		}
		await storeRepo.addAudit("cron", "CRON_REMINDERS", "scheduler", `Diproses ${reminded} pengingat WA.`);
		const quiet = await drainQuietQueue();
		res.json({
			ok: true,
			reminded,
			waConfigured: env.waConfigured,
			quiet
		});
	};
	app.get("/api/cron/reminders", handleCronReminders);
	app.post("/api/cron/reminders", handleCronReminders);
}
// server/routes/customers.ts
init_store();
function mountCustomerRoutes(app) {
	app.post("/api/customers/lookup", customerLookupLimiter(), async (req, res) => {
		const raw = String(req.body?.query ?? "").trim();
		if (raw.length < 2) return res.status(400).json({ error: "Masukkan kode pesanan atau nomor WhatsApp." });
		const parsed = parseCustomerQuery(raw);
		if (parsed.kind !== "wa") return res.json({
			kind: parsed.kind === "code" ? "code" : "none",
			query: raw,
			customer: null,
			matches: [],
			notice: parsed.kind === "code" ? "Masukkan kode pesanan lengkap (INT-DDMMYY001) untuk membuka pesanan." : "Untuk melihat pesanan, masukkan nomor WhatsApp yang dipakai saat memesan."
		});
		const orders = (await storeRepo.getOrdersByWa(parsed.wa).catch(logger.swallow([], {
			msg: "getOrdersByWa failed",
			fields: { wa: parsed.wa }
		}))).filter((o) => isOrderOwnedBy(o, parsed.wa));
		const customer = orders.length ? await storeRepo.upsertCustomer({
			wa: parsed.wa,
			name: orders[0].name
		}).catch(logger.swallow(null, {
			msg: "upsert customer failed (customers lookup)",
			fields: { wa: parsed.wa }
		})) : null;
		res.json({
			kind: orders.length ? "wa" : "none",
			query: raw,
			customer,
			matches: orders.slice(0, 12).map(toCustomerOrderMatch),
			notice: orders.length ? void 0 : "Belum ada pesanan dengan nomor WhatsApp ini."
		});
	});
	app.post("/api/customer/auth", authLimiter(), async (req, res) => {
		const wa = normalizeWA(String(req.body?.wa ?? ""));
		const name = String(req.body?.name ?? "").trim();
		if (!wa) return res.status(400).json({ error: "Masukkan nomor WhatsApp yang dipakai saat memesan." });
		const orders = await storeRepo.getOrdersByWa(wa);
		const resolvedName = (await storeRepo.getCustomerProfile(wa).catch(logger.swallow(null, {
			msg: "getCustomerProfile failed",
			fields: { wa }
		})))?.name || orders[0]?.name || name || "Pelanggan in.torma";
		if (orders.length) await storeRepo.upsertCustomer({
			wa,
			name: resolvedName
		}).catch(logger.swallow(null, {
			msg: "upsert customer failed (customer auth)",
			fields: { wa }
		}));
		const session = orders.length ? issueCustomerSession(wa) : null;
		if (session) {
			res.set("Set-Cookie", customerSessionCookie(session.token));
			res.set("Cache-Control", "no-store");
		}
		res.json({
			customer: {
				name: resolvedName,
				wa
			},
			orders: orders.map(toCustomerPortalOrder),
			notice: orders.length ? void 0 : "Belum ada pesanan tercatat untuk nomor ini.",
			session: session ? {
				token: session.token,
				expiresAt: session.expiresAt
			} : null
		});
	});
}
// server/routes/reviews.ts
init_store();
function mountReviewRoutes(app) {
	app.post("/api/reviews", writeLimiter(), async (req, res) => {
		const { orderCode, name, role, rating, comment } = req.body ?? {};
		const cleanComment = String(comment ?? "").trim();
		const cleanName = String(name ?? "").trim();
		const cleanRole = String(role ?? "Pelanggan in.torma").trim() || "Pelanggan in.torma";
		const score = Number(rating ?? 5);
		if (cleanName.length < 2 || cleanName.length > 80 || cleanComment.length < 8 || cleanComment.length > 1e3) return res.status(400).json({ error: "Nama harus 2–80 karakter dan ulasan 8–1000 karakter." });
		if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ error: "Nilai ulasan harus bilangan bulat 1–5." });
		if (orderCode) {
			const code = normalizeCode(String(orderCode));
			if (!isValidCode(code)) return res.status(400).json({ error: "Kode pesanan tidak valid." });
			const order = await storeRepo.getOrderByCode(code);
			const isAdmin = verifyAdminHeader(req).ok;
			if (!order || !isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa)) return res.status(404).json({ error: "Pesanan tidak ditemukan atau akses tidak sesuai." });
			if (order.status !== "selesai") return res.status(409).json({ error: "Ulasan hanya dapat dikirim setelah pesanan selesai." });
		}
		const review = await storeRepo.createReview({
			orderCode: orderCode ? normalizeCode(String(orderCode)) : void 0,
			name: cleanName,
			role: cleanRole.slice(0, 80),
			rating: score,
			comment: cleanComment
		});
		await storeRepo.addAudit("pelanggan", "REVIEW_SUBMITTED", review.order_code || review.name, cleanComment);
		res.status(201).json({ review });
	});
}
// src/lib/analytics.ts
function buildCustomerSummaries(orders) {
	const byWa = /* @__PURE__ */ new Map();
	const sorted = [...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
	for (const order of sorted) {
		const key = order.wa || `anon-${order.name}`;
		const existing = byWa.get(key);
		const price = Number(order.price ?? 0);
		if (!existing) byWa.set(key, {
			wa: order.wa,
			name: order.name,
			orders: 1,
			paid_orders: order.paid ? 1 : 0,
			spent: order.paid ? price : 0,
			due: !order.paid && order.status !== "batal" ? price : 0,
			last_at: order.created_at,
			first_at: order.created_at,
			history: [order]
		});
		else {
			existing.orders += 1;
			if (order.paid) {
				existing.paid_orders += 1;
				existing.spent += price;
			} else if (order.status !== "batal") existing.due += price;
			if (new Date(order.created_at).getTime() < new Date(existing.first_at).getTime()) existing.first_at = order.created_at;
			existing.history.push(order);
		}
	}
	return Array.from(byWa.values()).sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime());
}
// server/lib/spk-pdf.ts
/**
* Generator PDF SPK ringkas (A4 cetak) memakai `pdf-lib`.
*
* Tidak menambah dependensi baru dan menormalisasi teks non-WinAnsi agar
* rendering StandardFonts.Helvetica selalu aman terhadap emoji/simbol khusus.
*/
init_workflow();
function pdfSafe(value, maxLen = 400) {
	return String(value ?? "").replace(/→/g, "->").replace(/×/g, "x").replace(/±/g, "+/-").replace(/—|–/g, "-").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "").trim().slice(0, maxLen);
}
function wrapText(text, maxChars) {
	const safe = pdfSafe(text, 2e3) || "-";
	const out = [];
	for (const para of safe.split(/\r?\n/)) {
		const words = para.split(/\s+/).filter(Boolean);
		if (words.length === 0) {
			out.push("");
			continue;
		}
		let line = "";
		for (const word of words) {
			const candidate = line ? `${line} ${word}` : word;
			if (candidate.length <= maxChars) line = candidate;
			else {
				if (line) out.push(line);
				line = word.slice(0, maxChars);
			}
		}
		if (line) out.push(line);
	}
	return out;
}
async function generateSpkPdfBytes(order, latestApprovedProof) {
	const doc = await PDFDocument.create();
	const font = await doc.embedFont(StandardFonts.Helvetica);
	const bold = await doc.embedFont(StandardFonts.HelveticaBold);
	const page = doc.addPage([595.28, 841.89]);
	const { width, height } = page.getSize();
	const margin = 40;
	let y = height - margin;
	const drawText = (text, x, size, useBold = false, color = rgb(.1, .1, .1)) => {
		page.drawText(pdfSafe(text, 240), {
			x,
			y,
			size,
			font: useBold ? bold : font,
			color
		});
	};
	drawText("in.torma — SURAT PERINTAH KERJA (SPK)", margin, 16, true, rgb(.05, .05, .05));
	y -= 18;
	drawText(`No. SPK: ${order.workflow.spk_no}   |   Kode Order: ${order.code}`, margin, 10, false, rgb(.35, .35, .35));
	y -= 14;
	page.drawLine({
		start: {
			x: margin,
			y
		},
		end: {
			x: width - margin,
			y
		},
		thickness: 1,
		color: rgb(.85, .35, .1)
	});
	y -= 20;
	const designerCode = order.designer_code || order.workflow.designer || "";
	const folderName = order.drive_folder_name || buildDriveFolderName(order.name, designerCode);
	const sizeLabel = order.width_cm && order.height_cm ? `${order.width_cm} x ${order.height_cm} cm${order.qty ? ` (qty ${order.qty})` : ""}` : order.qty ? `${order.qty} ${order.unit_label}` : "-";
	const paymentLabel = order.paid || order.payment_status === "approved" ? "LUNAS / TERKONFIRMASI" : order.payment_status === "pending_review" ? "MENUNGGU VERIFIKASI" : "BELUM BAYAR";
	const rows = [
		["Pelanggan", order.name],
		["Layanan / Bahan", order.service_label],
		["Ukuran / Qty", sizeLabel],
		["Finishing / Spek", order.spec_summary || "-"],
		["Prioritas", order.priority === "urgent" ? "URGENT" : "Normal"],
		["Pembayaran", paymentLabel],
		["Deadline", order.deadline_at ? new Date(order.deadline_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "-"],
		["Kode Desainer", designerCode || "-"],
		["Nama Folder Kerja", folderName],
		["Tahap Desain", designStageLabel(order.workflow.design_stage)],
		["Status QC", order.qc.status.toUpperCase()]
	];
	for (const [label, value] of rows) {
		drawText(label, margin, 9, true, rgb(.35, .35, .35));
		drawText(value, 165, 9.5, label === "Nama Folder Kerja" || label === "Prioritas");
		y -= 17;
	}
	if (latestApprovedProof) {
		y -= 4;
		page.drawRectangle({
			x: margin,
			y: y - 34,
			width: width - 80,
			height: 44,
			color: rgb(.94, .98, .95),
			borderColor: rgb(.2, .6, .35),
			borderWidth: .75
		});
		y -= 6;
		drawText(`ACC DISETUJUI (v${latestApprovedProof.version}) — ${latestApprovedProof.decided_at ? new Date(latestApprovedProof.decided_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) : "-"}`, 50, 9, true, rgb(.1, .45, .25));
		y -= 14;
		drawText(`File terkunci: ${latestApprovedProof.locked_file_url || latestApprovedProof.file_link}`, 50, 8, false, rgb(.15, .3, .2));
		y -= 28;
	}
	const drawSection = (title, content, maxLines = 8) => {
		if (y < 90) return;
		y -= 8;
		drawText(title, margin, 10, true, rgb(.1, .1, .1));
		y -= 14;
		const lines = wrapText(content, 92).slice(0, maxLines);
		for (const line of lines) {
			if (y < 55) break;
			drawText(line, margin, 8.8, false, rgb(.25, .25, .25));
			y -= 12.5;
		}
	};
	drawSection("BRIEF & CATATAN PRODUKSI", order.brief || "-", 10);
	drawSection("CATATAN DESAIN / PRE-FLIGHT", [order.workflow.design_note, order.workflow.preflight_note].filter(Boolean).join("\n") || "-", 6);
	if (y > 120) {
		y -= 10;
		drawText("CHECKLIST PRODUKSI", margin, 10, true);
		y -= 15;
		for (const task of (order.production_tasks ?? []).slice(0, 12)) {
			if (y < 55) break;
			drawText(`[${task.done ? "X" : " "}] ${task.label}`, margin, 9, false, rgb(.2, .2, .2));
			y -= 13;
		}
	}
	page.drawLine({
		start: {
			x: margin,
			y: 42
		},
		end: {
			x: width - margin,
			y: 42
		},
		thickness: .5,
		color: rgb(.8, .8, .8)
	});
	page.drawText(pdfSafe(`Dicetak dari in.torma SPK Generator | Folder: ${folderName}`, 120), {
		x: margin,
		y: 28,
		size: 7.5,
		font,
		color: rgb(.5, .5, .5)
	});
	return doc.save();
}
// src/lib/spk-state-machine.ts
/**
* Mesin transisi SPK (Surat Perintah Kerja) terpusat.
*
* Sebelumnya `canTransition` di `src/lib/status.ts` hanya mengenal 5 status
* kasar (menunggu/dikerjakan/revisi/selesai/batal). Modul ini menambahkan
* tahap-tahap SPK yang lebih rinci agar semua rute (admin, desainer, produksi,
* QC, pengambilan) memakai SATU mesin transisi yang sama, dan setiap transisi
* bisa dicatat sebagai event/timeline.
*
* Prinsip: transisi hanya boleh maju sesuai jalur, kecuali pembatalan dan
* revisi yang memang mundur satu langkah. Tahap `cancelled` bisa dicapai dari
* tahap mana pun sebelum `done`.
*/
var SPK_STAGES = [
	"draft",
	"admin_review",
	"invoiced",
	"paid",
	"designer_final_check",
	"production",
	"qc",
	"pickup",
	"done",
	"cancelled"
];
function isSpkStage(value) {
	return SPK_STAGES.includes(value);
}
var SPK_TRANSITIONS = {
	draft: ["admin_review", "cancelled"],
	admin_review: [
		"invoiced",
		"draft",
		"cancelled"
	],
	invoiced: [
		"paid",
		"admin_review",
		"cancelled"
	],
	paid: ["designer_final_check", "cancelled"],
	designer_final_check: [
		"production",
		"invoiced",
		"cancelled"
	],
	production: [
		"qc",
		"designer_final_check",
		"cancelled"
	],
	qc: [
		"pickup",
		"production",
		"cancelled"
	],
	pickup: [
		"done",
		"qc",
		"cancelled"
	],
	done: [],
	cancelled: ["draft"]
};
function allowedSpkStages(current) {
	if (!isSpkStage(current)) return SPK_STAGES;
	return [current, ...SPK_TRANSITIONS[current].filter((s) => s !== current)];
}
// src/lib/spk-completeness.ts
function cekKelengkapanSpk(spk) {
	const kurang = [];
	if (!spk.code || !spk.code.trim()) kurang.push("kode SPK");
	if (!spk.customerName || !spk.customerName.trim()) kurang.push("nama pelanggan");
	if (!Array.isArray(spk.items) || spk.items.length === 0) kurang.push("daftar item");
	else for (const it of spk.items) {
		if (!it.name || !it.name.trim()) kurang.push("nama item");
		if (!Number.isFinite(it.qty) || it.qty <= 0) kurang.push("jumlah item");
	}
	if (!spk.deadline) kurang.push("tenggat");
	return {
		lengkap: kurang.length === 0,
		kurang: Array.from(new Set(kurang))
	};
}
// src/lib/spk-intelligence.ts
init_workflow();
init_qc();
var JAM_MS = 36e5;
function orderAktif$1(order) {
	return order.status !== "selesai" && order.status !== "batal";
}
function pembayaranTerkonfirmasi(order) {
	return order.paid === true || order.payment_status === "approved";
}
function deadlineMs(order) {
	if (!order.deadline_at) return null;
	const ms = new Date(order.deadline_at).getTime();
	return Number.isNaN(ms) ? null : ms;
}
/** Sisa waktu dalam jam; negatif berarti sudah lewat tenggat. */
function sisaJamSpk(order, now = Date.now()) {
	const ms = deadlineMs(order);
	return ms === null ? null : (ms - now) / JAM_MS;
}
/** Kelengkapan field dasar SPK (kode, pelanggan, item, qty, tenggat, brief). */
function kekuranganDasarSpk(order) {
	const wf = order.workflow;
	const qty = order.qty != null && order.qty > 0 ? order.qty : 1;
	const kurang = [...cekKelengkapanSpk({
		code: wf.spk_no,
		customerName: order.name,
		items: [{
			name: order.service_label,
			qty
		}],
		deadline: order.deadline_at
	}).kurang];
	if (!String(order.brief ?? "").trim()) kurang.push("brief");
	return Array.from(new Set(kurang));
}
/** Kelengkapan SPK sesuai tahap: data dasar + syarat desain/verifikasi. */
function kekuranganSpk(order) {
	const kurang = [...kekuranganDasarSpk(order)];
	const wf = order.workflow;
	const stage = wf.design_stage;
	if (stage !== "tidak_wajib") {
		if (!wf.designer.trim()) kurang.push("desainer/PIC");
		if ((stage === "verifikasi" || stage === "siap") && !wf.folder_url.trim()) kurang.push("folder kerja");
		if (stage === "siap") {
			if (!wf.preflight_note.trim()) kurang.push("catatan pre-flight");
			if (!wf.verified_at) kurang.push("verifikasi desain");
		}
	}
	return Array.from(new Set(kurang));
}
function faktorRisiko(order, proofStatus, now) {
	const faktor = [];
	const wf = order.workflow;
	const stage = wf.design_stage;
	const sisa = sisaJamSpk(order, now);
	if (sisa !== null) {
		if (sisa < 0) {
			const jamTerlambat = Math.abs(sisa);
			if (jamTerlambat < 24) faktor.push({
				kode: "terlambat",
				label: "Lewat tenggat kurang dari 24 jam",
				bobot: 36
			});
			else {
				const hari = Math.ceil(jamTerlambat / 24);
				faktor.push({
					kode: "terlambat",
					label: `Lewat tenggat ${hari} hari`,
					bobot: Math.min(52, 36 + hari * 3)
				});
			}
		} else if (sisa <= 6) faktor.push({
			kode: "deadline-6j",
			label: "Tenggat kurang dari 6 jam",
			bobot: 30
		});
		else if (sisa <= 24) faktor.push({
			kode: "deadline-24j",
			label: "Tenggat kurang dari 24 jam",
			bobot: 24
		});
		else if (sisa <= 72) faktor.push({
			kode: "deadline-72j",
			label: "Tenggat kurang dari 3 hari",
			bobot: 12
		});
	} else faktor.push({
		kode: "tanpa-tenggat",
		label: "Belum ada tenggat",
		bobot: 6
	});
	const bobotTahap = {
		brief: 10,
		desain: 4,
		verifikasi: 12,
		revisi: 18,
		siap: 0,
		tidak_wajib: 0
	};
	const labelTahap = {
		brief: "Desain belum dimulai",
		desain: "Desain masih dikerjakan",
		verifikasi: "Menunggu verifikasi desain",
		revisi: "Revisi desain terbuka",
		siap: "",
		tidak_wajib: ""
	};
	if (bobotTahap[stage] > 0) faktor.push({
		kode: `tahap-${stage}`,
		label: labelTahap[stage],
		bobot: bobotTahap[stage]
	});
	if (stage !== "tidak_wajib" && !wf.designer.trim()) faktor.push({
		kode: "tanpa-pic",
		label: "Belum ada desainer/PIC",
		bobot: 12
	});
	if ((stage === "verifikasi" || stage === "siap") && !wf.folder_url.trim()) faktor.push({
		kode: "tanpa-folder",
		label: "Folder kerja belum diisi",
		bobot: 8
	});
	if (stage === "siap" && !wf.preflight_note.trim()) faktor.push({
		kode: "tanpa-preflight",
		label: "Catatan pre-flight belum diisi",
		bobot: 5
	});
	if (order.priority === "urgent") faktor.push({
		kode: "urgent",
		label: "Prioritas urgent",
		bobot: 10
	});
	if (!pembayaranTerkonfirmasi(order)) {
		const siapProduksi = stage === "siap" || stage === "tidak_wajib";
		const label = order.payment_status === "pending_review" ? "Bukti pembayaran menunggu verifikasi" : order.payment_status === "rejected" ? "Pembayaran ditolak, perlu tindak lanjut" : "Pembayaran belum dikonfirmasi";
		faktor.push({
			kode: "pembayaran",
			label,
			bobot: siapProduksi ? 26 : 14
		});
	}
	if (proofStatus === "revisi") faktor.push({
		kode: "proof-revisi",
		label: "Pelanggan meminta revisi proof",
		bobot: 16
	});
	else if (proofStatus === "menunggu") faktor.push({
		kode: "proof-menunggu",
		label: "Proof menunggu persetujuan pelanggan",
		bobot: 8
	});
	if (order.file_status === "perlu_follow_up") faktor.push({
		kode: "file-followup",
		label: "File perlu follow-up",
		bobot: 10
	});
	else if (order.file_status === "belum_ada") faktor.push({
		kode: "file-kosong",
		label: "File belum ada",
		bobot: 8
	});
	const qc = order.qc;
	if (qc?.status === "rework") {
		const berulang = Math.max(0, (qc.rework_count ?? 1) - 1);
		faktor.push({
			kode: "qc-rework",
			label: `QC rework${qc.rework_count > 1 ? ` (${qc.rework_count}×)` : ""}`,
			bobot: 18 + Math.min(12, berulang * 4)
		});
	} else if ((qc?.rework_count ?? 0) >= 2) faktor.push({
		kode: "qc-berulang",
		label: `Riwayat rework berulang (${qc.rework_count}×)`,
		bobot: 8
	});
	if (wf.field?.enabled && wf.field.status !== "selesai" && wf.field.status !== "batal") {
		const jadwal = wf.field.scheduled_at ? new Date(wf.field.scheduled_at).getTime() : NaN;
		const terlewat = Number.isFinite(jadwal) && jadwal < now;
		faktor.push({
			kode: "lapangan",
			label: terlewat ? "Jadwal lapangan terlewat" : "Tugas lapangan belum selesai",
			bobot: terlewat ? 14 : 8
		});
	}
	if (stage !== "siap" && stage !== "tidak_wajib") {
		const sentuhWorkflow = wf.updated_at ? new Date(wf.updated_at).getTime() : 0;
		const sentuhOrder = order.updated_at ? new Date(order.updated_at).getTime() : 0;
		const sentuh = Math.max(Number.isFinite(sentuhWorkflow) ? sentuhWorkflow : 0, Number.isFinite(sentuhOrder) ? sentuhOrder : 0);
		if (sentuh > 0 && now - sentuh > 2592e5) faktor.push({
			kode: "basi",
			label: "Tidak ada pembaruan lebih dari 3 hari",
			bobot: 6
		});
	}
	const kurangDasar = kekuranganDasarSpk(order).filter((item) => item !== "tenggat");
	if (kurangDasar.length > 0) faktor.push({
		kode: "data-dasar",
		label: `Data dasar SPK belum lengkap: ${kurangDasar.join(", ")}`,
		bobot: Math.min(9, kurangDasar.length * 3)
	});
	return faktor.sort((a, b) => b.bobot - a.bobot || a.label.localeCompare(b.label, "id"));
}
function nilaiRisikoSpk(order, ctx = {}) {
	if (!orderAktif$1(order)) return {
		risiko: 0,
		tingkat: "aman",
		faktor: []
	};
	const now = ctx.now ?? Date.now();
	const faktor = faktorRisiko(order, ctx.proofStatus, now);
	const total = Math.min(100, faktor.reduce((sum, item) => sum + item.bobot, 0));
	return {
		risiko: total,
		tingkat: total >= 70 ? "kritis" : total >= 40 ? "waspada" : "aman",
		faktor
	};
}
function langkahSpk(order, proofStatus) {
	const wf = order.workflow;
	const stage = wf.design_stage;
	const langkah = [{
		kode: "data",
		label: "Data dasar SPK lengkap",
		selesai: kekuranganDasarSpk(order).length === 0,
		wajib: true
	}];
	if (stage !== "tidak_wajib") {
		langkah.push({
			kode: "desainer",
			label: "Desainer/PIC ditugaskan",
			selesai: Boolean(wf.designer.trim()),
			wajib: true
		});
		langkah.push({
			kode: "folder",
			label: "Folder kerja tersedia",
			selesai: Boolean(wf.folder_url.trim()),
			wajib: stage === "verifikasi" || stage === "siap"
		});
		langkah.push({
			kode: "preflight",
			label: "Catatan pre-flight diisi",
			selesai: Boolean(wf.preflight_note.trim()),
			wajib: stage === "siap"
		});
	}
	if (proofStatus !== void 0) langkah.push({
		kode: "proof",
		label: "Proof disetujui pelanggan",
		selesai: proofStatus === "disetujui",
		wajib: false
	});
	langkah.push({
		kode: "pembayaran",
		label: "Pembayaran terkonfirmasi",
		selesai: pembayaranTerkonfirmasi(order),
		wajib: stage === "siap" || stage === "tidak_wajib"
	});
	if (wf.field?.enabled) langkah.push({
		kode: "lapangan",
		label: "Tugas lapangan selesai",
		selesai: wf.field.status === "selesai",
		wajib: true
	});
	if (stage === "siap" || stage === "tidak_wajib") {
		langkah.push({
			kode: "verifikasi",
			label: "Verifikasi desain terkunci",
			selesai: Boolean(wf.verified_at) || stage === "tidak_wajib",
			wajib: stage === "siap"
		});
		if (order.qc && order.qc.status !== "tidak_wajib") langkah.push({
			kode: "qc",
			label: "QC akhir lolos",
			selesai: order.qc.status === "lolos",
			wajib: order.status === "dikerjakan"
		});
	}
	return langkah;
}
function cekGerbangTahapSpk(order, target, ctx = {}) {
	const blockers = [];
	const warnings = [];
	if (!orderAktif$1(order)) return {
		boleh: false,
		blockers: ["Pesanan sudah ditutup."],
		warnings
	};
	const wf = order.workflow;
	if (target === wf.design_stage) return {
		boleh: true,
		blockers: [],
		warnings: []
	};
	if (target === "siap") {
		if (!wf.designer.trim()) blockers.push("Nama desainer wajib diisi sebelum verifikasi.");
		if (!wf.folder_url.trim()) blockers.push("Folder kerja wajib diisi sebelum verifikasi.");
		if (!wf.preflight_note.trim()) warnings.push("Catatan pre-flight belum diisi.");
		if (ctx.proofStatus === "revisi") warnings.push("Pelanggan meminta revisi proof desain.");
		else if (ctx.proofStatus === "menunggu") warnings.push("Proof belum disetujui pelanggan.");
		if (!pembayaranTerkonfirmasi(order)) warnings.push("Pembayaran belum terkonfirmasi; produksi tetap tertahan.");
		if (wf.field?.enabled && wf.field.status !== "selesai") warnings.push("Tugas lapangan belum selesai.");
	}
	if (target === "revisi" && wf.design_note.trim().length < 3) blockers.push("Alasan revisi wajib diisi minimal 3 karakter.");
	return {
		boleh: blockers.length === 0,
		blockers,
		warnings
	};
}
function rekomendasiAksiSpk(order, ctx = {}) {
	const wf = order.workflow;
	const stage = wf.design_stage;
	const proof = ctx.proofStatus;
	if (!orderAktif$1(order)) return {
		jenis: "tutup",
		label: order.status === "batal" ? "Pesanan dibatalkan" : "Pesanan selesai",
		alasan: "Tidak ada tindakan lanjutan yang diperlukan.",
		bolehLanjut: false
	};
	if (stage !== "tidak_wajib" && !wf.designer.trim()) {
		const saran = ctx.saranDesainer;
		return {
			jenis: "tugaskan",
			label: saran ? `Tugaskan ${saran.nama} sebagai desainer` : "Tentukan desainer/PIC",
			alasan: saran ? saran.alasan : "SPK belum memiliki penanggung jawab desain.",
			bolehLanjut: false
		};
	}
	switch (stage) {
		case "brief": return {
			jenis: "mulai",
			label: "Mulai desain",
			alasan: "Brief sudah masuk dan desainer siap mengerjakan.",
			targetStage: "desain",
			bolehLanjut: true
		};
		case "desain": return {
			jenis: "kerjakan",
			label: "Ajukan verifikasi desain",
			alasan: "Ajukan hasil desain ke verifikasi setelah konsep siap.",
			targetStage: "verifikasi",
			bolehLanjut: true
		};
		case "revisi": return {
			jenis: "revisi",
			label: "Kirim ulang hasil revisi",
			alasan: "Revisi desain terbuka dan perlu dikirim ulang untuk verifikasi.",
			targetStage: "verifikasi",
			bolehLanjut: true
		};
		case "verifikasi": {
			if (proof === "revisi") return {
				jenis: "proof",
				label: "Tindak lanjuti revisi proof pelanggan",
				alasan: "Pelanggan meminta revisi proof sebelum produksi.",
				bolehLanjut: false
			};
			if (proof === "menunggu") return {
				jenis: "proof",
				label: "Kejar persetujuan proof pelanggan",
				alasan: "Proof sudah dikirim dan menunggu ACC pelanggan.",
				bolehLanjut: false
			};
			const gate = cekGerbangTahapSpk(order, "siap", { proofStatus: proof });
			if (!gate.boleh) return {
				jenis: "lengkapi",
				label: "Lengkapi data verifikasi",
				alasan: gate.blockers.join(" "),
				bolehLanjut: false
			};
			return {
				jenis: "verifikasi",
				label: "Verifikasi & siap produksi",
				alasan: "Syarat verifikasi lengkap; kunci SPK agar siap produksi.",
				targetStage: "siap",
				bolehLanjut: true
			};
		}
		case "siap":
		case "tidak_wajib": {
			if (!pembayaranTerkonfirmasi(order)) return {
				jenis: "pembayaran",
				label: order.payment_status === "pending_review" ? "Verifikasi bukti pembayaran" : "Konfirmasi pembayaran sebelum produksi",
				alasan: "SPK siap, tetapi produksi tertahan sampai pembayaran terkonfirmasi.",
				bolehLanjut: false
			};
			if (order.status === "menunggu") return {
				jenis: "produksi",
				label: "Lepas ke produksi",
				alasan: "Pembayaran terkonfirmasi dan SPK sudah siap produksi.",
				bolehLanjut: false
			};
			const qcBlocker = qcCompletionBlocker(order.qc);
			if (qcBlocker) return {
				jenis: "qc",
				label: order.qc.status === "rework" ? "Selesaikan rework QC" : "Catat hasil QC akhir",
				alasan: qcBlocker,
				bolehLanjut: false
			};
			if (wf.field?.enabled && wf.field.status !== "selesai") return {
				jenis: "lapangan",
				label: "Selesaikan tugas lapangan",
				alasan: "Instalasi/lapangan belum selesai.",
				bolehLanjut: false
			};
			const blocker = workflowCompletionBlocker(wf);
			if (blocker) return {
				jenis: "lengkapi",
				label: "Lengkapi verifikasi SPK",
				alasan: blocker,
				bolehLanjut: false
			};
			return {
				jenis: "selesai",
				label: "Tandai pesanan selesai",
				alasan: "SPK, pembayaran, QC, dan lapangan sudah beres.",
				bolehLanjut: false
			};
		}
	}
}
/** Beban kerja tiap desainer untuk SPK aktif; urut dari yang paling longgar. */
function hitungBebanDesainer(orders, now = Date.now()) {
	const peta = /* @__PURE__ */ new Map();
	for (const order of orders) {
		if (!orderAktif$1(order)) continue;
		const nama = order.workflow.designer.trim();
		if (!nama) continue;
		const entry = peta.get(nama) ?? {
			aktif: 0,
			revisi: 0,
			mepet: 0,
			terlambat: 0
		};
		entry.aktif += 1;
		if (order.workflow.design_stage === "revisi") entry.revisi += 1;
		const sisa = sisaJamSpk(order, now);
		if (sisa !== null) {
			if (sisa < 0) entry.terlambat += 1;
			else if (sisa <= 72) entry.mepet += 1;
		}
		peta.set(nama, entry);
	}
	return [...peta.entries()].map(([nama, beban]) => {
		const skorBeban = beban.aktif + beban.revisi * 2 + beban.mepet + beban.terlambat * 2;
		return {
			nama,
			...beban,
			skorBeban,
			alasan: `Beban ${beban.aktif} SPK aktif, ${beban.revisi} revisi, ${beban.mepet} mepet tenggat`
		};
	}).sort((a, b) => a.skorBeban - b.skorBeban || a.aktif - b.aktif || a.nama.localeCompare(b.nama, "id"));
}
/** Desainer paling longgar untuk order target (order target tidak dihitung bebannya). */
function rekomendasiDesainer(orders, target, now = Date.now()) {
	return hitungBebanDesainer(target ? orders.filter((order) => order.code !== target.code) : orders, now);
}
function analisisSpk(order, ctx = {}) {
	const now = ctx.now ?? Date.now();
	const risiko = nilaiRisikoSpk(order, {
		now,
		proofStatus: ctx.proofStatus
	});
	const aktif = orderAktif$1(order);
	const tanpaPic = order.workflow.design_stage !== "tidak_wajib" && !order.workflow.designer.trim();
	const saranDesainer = aktif && tanpaPic && ctx.semuaOrder ? rekomendasiDesainer(ctx.semuaOrder, order, now)[0] ?? null : null;
	const aksi = rekomendasiAksiSpk(order, {
		proofStatus: ctx.proofStatus,
		saranDesainer
	});
	const sisa = orderAktif$1(order) ? sisaJamSpk(order, now) : null;
	return {
		orderCode: order.code,
		spkNo: order.workflow.spk_no,
		tahap: order.workflow.design_stage,
		risiko: risiko.risiko,
		tingkat: risiko.tingkat,
		faktor: risiko.faktor,
		alasanUtama: risiko.faktor[0]?.label ?? "Tidak ada pemicu risiko",
		aksi,
		langkah: langkahSpk(order, ctx.proofStatus),
		kurang: orderAktif$1(order) ? kekuranganSpk(order) : [],
		sisaJam: sisa === null ? null : Math.round(sisa * 10) / 10,
		terlambat: sisa !== null && sisa < 0,
		tanpaPic: aktif && tanpaPic,
		saranDesainer
	};
}
function analisisAntreanSpk(orders, ctx = {}) {
	const now = ctx.now ?? Date.now();
	const proofByCode = ctx.proofStatusByCode ?? {};
	const aktif = orders.filter(orderAktif$1);
	const byCode = new Map(orders.map((order) => [order.code, order]));
	const bebanDesainer = hitungBebanDesainer(orders, now);
	const items = aktif.map((order) => analisisSpk(order, {
		now,
		proofStatus: proofByCode[order.code],
		semuaOrder: orders
	})).sort((a, b) => {
		if (b.risiko !== a.risiko) return b.risiko - a.risiko;
		const deadlineA = byCode.get(a.orderCode) ? deadlineMs(byCode.get(a.orderCode)) : null;
		const deadlineB = byCode.get(b.orderCode) ? deadlineMs(byCode.get(b.orderCode)) : null;
		const da = deadlineA ?? Number.POSITIVE_INFINITY;
		const db = deadlineB ?? Number.POSITIVE_INFINITY;
		if (da !== db) return da - db;
		return a.orderCode.localeCompare(b.orderCode, "id");
	});
	const jumlah = (predicate) => items.filter(predicate).length;
	const totalRisiko = items.reduce((sum, item) => sum + item.risiko, 0);
	return {
		items,
		ringkasan: {
			total: items.length,
			kritis: jumlah((item) => item.tingkat === "kritis"),
			waspada: jumlah((item) => item.tingkat === "waspada"),
			aman: jumlah((item) => item.tingkat === "aman"),
			terlambat: jumlah((item) => item.terlambat),
			mepet72Jam: jumlah((item) => item.sisaJam !== null && item.sisaJam >= 0 && item.sisaJam <= 72),
			tanpaPic: jumlah((item) => item.tanpaPic),
			siapProduksi: jumlah((item) => item.tahap === "siap" || item.tahap === "tidak_wajib"),
			menungguPembayaran: aktif.filter((order) => !pembayaranTerkonfirmasi(order)).length,
			risikoRataRata: items.length === 0 ? 0 : Math.round(totalRisiko / items.length),
			desainerPalingLonggar: bebanDesainer[0]?.nama ?? null
		},
		bebanDesainer
	};
}
// src/lib/spk-engine.ts
init_workflow();
init_qc();
var SPK_STAGE_LABEL = {
	draft: "Draft / brief masuk",
	admin_review: "Peninjauan admin",
	invoiced: "Menunggu pembayaran",
	paid: "Sudah dibayar, siap produksi",
	designer_final_check: "Desain & verifikasi",
	production: "Produksi",
	qc: "Quality control",
	pickup: "Serah terima",
	done: "Selesai",
	cancelled: "Dibatalkan"
};
var SPK_STAGE_PROGRESS = {
	draft: 5,
	admin_review: 15,
	invoiced: 30,
	paid: 45,
	designer_final_check: 55,
	production: 70,
	qc: 85,
	pickup: 95,
	done: 100,
	cancelled: 0
};
function orderAktif(order) {
	return order.status !== "selesai" && order.status !== "batal";
}
/**
* Proyeksikan data pesanan nyata (status, tahap desain, pembayaran, checklist
* produksi, QC) menjadi satu tahap SPK kanonik.
*/
function proyeksiTahapSpk(order) {
	if (order.status === "batal") return "cancelled";
	if (order.status === "selesai") return "done";
	const wf = order.workflow;
	const designReady = wf.design_stage === "siap" && Boolean(wf.verified_at) || wf.design_stage === "tidak_wajib";
	const bayar = pembayaranTerkonfirmasi(order);
	if (order.status === "revisi") return "designer_final_check";
	if (order.status === "dikerjakan") {
		if (!designReady) return "designer_final_check";
		const qcStatus = order.qc?.status ?? "tidak_wajib";
		if (qcStatus === "rework") return "production";
		const tasks = order.production_tasks ?? [];
		const semuaTugasSelesai = tasks.length > 0 && tasks.every((task) => task.done);
		if (qcStatus === "belum") return semuaTugasSelesai ? "qc" : "production";
		if (tasks.length > 0 && !semuaTugasSelesai) return "production";
		return "pickup";
	}
	if (designReady) return bayar ? "paid" : "invoiced";
	if (wf.design_stage === "brief") return wf.designer.trim() ? "admin_review" : "draft";
	return "designer_final_check";
}
/** Lima gerbang utama SPK; pesan mengikuti aturan yang ditegakkan server. */
function gerbangSpk(order, ctx = {}) {
	const wf = order.workflow;
	const wfStage = wf.design_stage;
	const bayarLolos = pembayaranTerkonfirmasi(order);
	const desainLolos = wfStage === "tidak_wajib" || wfStage === "siap" && Boolean(wf.verified_at);
	const desainPesan = desainLolos ? wfStage === "tidak_wajib" ? "Tanpa desain." : "Desain siap dan terverifikasi." : wfStage === "siap" ? "Verifikasi desain belum dikunci." : `Desain belum siap produksi (tahap: ${designStageLabel(wfStage)}).`;
	const proof = ctx.proofStatus;
	const proofLolos = proof !== "menunggu" && proof !== "revisi";
	const proofPesan = proof === "menunggu" ? "Proof desain terbaru masih menunggu persetujuan pelanggan." : proof === "revisi" ? "Pelanggan masih meminta revisi proof desain. Selesaikan proof dulu sebelum menutup pesanan." : "Tidak ada proof tertunda.";
	const qcBlocker = qcCompletionBlocker(order.qc);
	const fieldLolos = !(wf.field?.enabled && wf.field?.status !== "selesai");
	return [
		{
			kode: "pembayaran",
			label: "Pembayaran",
			lolos: bayarLolos,
			pesan: bayarLolos ? "Pembayaran terkonfirmasi." : "Pembayaran belum terkonfirmasi."
		},
		{
			kode: "desain",
			label: "Desain & verifikasi",
			lolos: desainLolos,
			pesan: desainPesan
		},
		{
			kode: "proof",
			label: "Proof pelanggan",
			lolos: proofLolos,
			pesan: proofPesan
		},
		{
			kode: "qc",
			label: "Quality control",
			lolos: qcBlocker === null,
			pesan: qcBlocker ?? "QC lolos atau tidak wajib."
		},
		{
			kode: "lapangan",
			label: "Tim lapangan",
			lolos: fieldLolos,
			pesan: fieldLolos ? "Tidak ada tugas lapangan tertunda." : "Tim lapangan belum menyelesaikan pekerjaan."
		}
	];
}
/** Blocker bila pesanan belum boleh masuk produksi (aturan uang). */
function blokirMulaiProduksi(order) {
	return pembayaranTerkonfirmasi(order) ? null : "Pembayaran belum terkonfirmasi. Konfirmasi pembayaran/DP dulu sebelum lanjut produksi.";
}
/** Blocker penyelesaian pesanan: proof, workflow/desain/lapangan, lalu QC. */
function blokirPenyelesaianSpk(order, ctx = {}) {
	if (ctx.proofStatus === "menunggu") return "Proof desain terbaru masih menunggu persetujuan pelanggan.";
	if (ctx.proofStatus === "revisi") return "Pelanggan masih meminta revisi proof desain. Selesaikan proof dulu sebelum menutup pesanan.";
	const workflowBlocker = workflowCompletionBlocker(order.workflow);
	if (workflowBlocker) return workflowBlocker;
	return qcCompletionBlocker(order.qc);
}
/**
* Pesanan selesai hanya boleh diubah QC-nya bila hasilnya tetap lolos/tidak
* wajib; membuka kembali ke rework/belum harus lewat status Dikerjakan dulu.
*/
function blokirPerubahanQc(order, nextQc) {
	if (order.status === "selesai" && nextQc && nextQc.status !== "lolos" && nextQc.status !== "tidak_wajib") return "Pesanan sudah selesai. Ubah status ke Dikerjakan dulu sebelum mencatat QC ulang.";
	return null;
}
/**
* Susun item mesin dari insight risiko yang sudah dihitung. Dipakai UI agar
* tidak menghitung analisis risiko dua kali untuk pesanan yang sama.
*/
function susunItemMesinSpk(order, insight, proofStatus) {
	const tahap = proyeksiTahapSpk(order);
	const aktif = orderAktif(order);
	const gerbang = gerbangSpk(order, { proofStatus });
	const peringatan = [];
	if (aktif && order.workflow.design_stage === "siap" && !order.workflow.preflight_note.trim()) peringatan.push("Catatan pre-flight belum diisi.");
	return {
		orderCode: order.code,
		spkNo: order.workflow.spk_no,
		tahap,
		tahapLabel: SPK_STAGE_LABEL[tahap],
		progres: SPK_STAGE_PROGRESS[tahap],
		transisiSah: allowedSpkStages(tahap).filter((stage) => stage !== tahap),
		gerbang,
		blocker: aktif ? gerbang.filter((item) => !item.lolos).map((item) => item.pesan) : [],
		peringatan,
		aksi: insight.aksi,
		risiko: insight.risiko,
		tingkat: insight.tingkat
	};
}
/**
* Antrean SPK aktif diurutkan risiko (sama dengan analisis SPK Cerdas),
* dilengkapi tahap kanonik, gerbang, dan ringkasan per tahap.
*/
function evaluasiAntreanSpk(orders, ctx = {}) {
	const now = ctx.now ?? Date.now();
	const proofStatusByCode = ctx.proofStatusByCode ?? {};
	const antrean = analisisAntreanSpk(orders, {
		now,
		proofStatusByCode
	});
	const byCode = new Map(orders.map((order) => [order.code, order]));
	const items = [];
	for (const insight of antrean.items) {
		const order = byCode.get(insight.orderCode);
		if (!order) continue;
		items.push(susunItemMesinSpk(order, insight, proofStatusByCode[order.code]));
	}
	const perTahap = {
		draft: 0,
		admin_review: 0,
		invoiced: 0,
		paid: 0,
		designer_final_check: 0,
		production: 0,
		qc: 0,
		pickup: 0,
		done: 0,
		cancelled: 0
	};
	for (const item of items) perTahap[item.tahap] += 1;
	return {
		generatedAt: new Date(now).toISOString(),
		items,
		ringkasan: {
			total: items.length,
			perTahap,
			terblokir: items.filter((item) => item.blocker.length > 0).length,
			siapProduksi: perTahap.paid
		}
	};
}
function isPaymentReminderEligible(order) {
	return Boolean(!order.paid && order.status !== "selesai" && order.status !== "batal" && order.payment_status !== "pending_review" && typeof order.price === "number" && Number.isFinite(order.price) && order.price > 0);
}
function buildPaymentReminderMessage(input) {
	const lines = [`Halo ${input.name}, kami mengingatkan pembayaran untuk pesanan ${input.code} (${input.serviceLabel}).`, `Total tagihan: ${rupiah(input.amount)}.`];
	const account = input.settings.bankAccount.trim();
	if (input.settings.enabled && account) {
		const bank = input.settings.bankName.trim() || "rekening studio";
		const holder = input.settings.bankHolder.trim();
		lines.push(`Transfer ke ${bank}: ${account}${holder ? ` a.n. ${holder}` : ""}.`);
	} else lines.push("Detail metode pembayaran tersedia di halaman lacak pesanan.");
	const note = input.settings.note.trim();
	if (note) lines.push(note);
	lines.push(`Lihat detail dan konfirmasi pembayaran: ${input.trackUrl}`);
	return lines.join("\n");
}
// src/lib/stok-audit.ts
var TIPE_VALID = [
	"in",
	"out",
	"adjust",
	"reserve",
	"waste",
	"release"
];
function validasiMutasi(catatan) {
	const errors = [];
	if (!TIPE_VALID.includes(catatan.tipe)) errors.push(`tipe mutasi tidak dikenal: ${catatan.tipe}`);
	if (!catatan.itemId || !catatan.itemId.trim()) errors.push("itemId wajib diisi");
	if (!catatan.itemName || !catatan.itemName.trim()) errors.push("itemName wajib diisi");
	if (!Number.isFinite(catatan.quantity)) errors.push("quantity harus angka terbatas");
	if (!Number.isFinite(catatan.previousQuantity)) errors.push("previousQuantity harus angka terbatas");
	if (!Number.isFinite(catatan.newQuantity)) errors.push("newQuantity harus angka terbatas");
	const selisih = Math.round((catatan.newQuantity - catatan.previousQuantity) * 1e3) / 1e3;
	const qty = Math.round(catatan.quantity * 1e3) / 1e3;
	const tipe = catatan.tipe;
	if (tipe === "in" || tipe === "release") {
		if (Math.abs(selisih - qty) > 1e-9) errors.push(`in/release: new-previous (${selisih}) != quantity (${qty})`);
		if (qty < 0) errors.push("in/release: quantity harus >= 0");
	} else if (tipe === "out" || tipe === "reserve" || tipe === "waste") {
		if (Math.abs(selisih + qty) > 1e-9) errors.push(`${tipe}: new-previous (${selisih}) != -quantity (-${qty})`);
		if (qty < 0) errors.push(`${tipe}: quantity harus >= 0`);
	} else if (tipe === "adjust") {
		if (Math.abs(selisih - qty) > 1e-9) errors.push(`adjust: new-previous (${selisih}) != quantity (${qty})`);
	}
	if (catatan.newQuantity < 0 && tipe !== "adjust") errors.push("stok baru tidak boleh negatif");
	return {
		ok: errors.length === 0,
		errors
	};
}
function ringkasMutasi(catatan) {
	const selisih = Math.round((catatan.newQuantity - catatan.previousQuantity) * 1e3) / 1e3;
	return `${catatan.tipe.toUpperCase()} ${catatan.itemName}: ${catatan.previousQuantity} -> ${catatan.newQuantity} (${selisih >= 0 ? "+" : ""}${selisih})${catatan.orderCode ? ` [${catatan.orderCode}]` : ""}`;
}
/**
* Periksa deretan catatan mutasi stok yang tersimpan.
*
* `validasiMutasi` memeriksa satu catatan; fungsi ini memakainya untuk seluruh
* riwayat sehingga baris lama yang rusak (mis. ditulis versi kode yang salah
* menghitung delta) bisa ditemukan sebelum dipakai di laporan.
*/
function auditMutasi(movements) {
	const temuan = [];
	for (const movement of movements) {
		const catatan = {
			tipe: movement.type,
			itemId: movement.item_id,
			itemName: movement.item_name,
			quantity: movement.quantity,
			previousQuantity: movement.previous_quantity,
			newQuantity: movement.new_quantity,
			actor: movement.actor,
			note: movement.note,
			orderCode: movement.order_code ?? void 0
		};
		const hasil = validasiMutasi(catatan);
		if (!hasil.ok) temuan.push({
			movement,
			errors: hasil.errors,
			ringkasan: ringkasMutasi(catatan)
		});
	}
	return {
		total: movements.length,
		konsisten: movements.length - temuan.length,
		temuan,
		ok: temuan.length === 0
	};
}
// server/routes/admin.ts
init_env();
init_store();
init_config_store();
init_gateway_config();
init_status();
init_customer_followup();
init_production();
init_qc();
init_workflow();
init_pickup();
init_inventory();
init_procurement();
init_rbac();
function mountAdminRoutes(app) {
	app.get("/api/admin/auth-status", async (_req, res) => {
		const status = await storeRepo.needsAdminSetup();
		const env = getEnv();
		res.json({
			...status,
			secretConfigured: !env.adminSecretEphemeral,
			secretRequired: env.isProduction && env.adminSecretEphemeral
		});
	});
	const adminSecretMissing = () => {
		const env = getEnv();
		return env.isProduction && env.adminSecretEphemeral;
	};
	const adminSecretMissingError = "Konsol admin belum siap: ADMIN_SECRET belum diset di server. Hubungi pemilik deployment.";
	app.post("/api/admin/bootstrap", authLimiter(), async (req, res) => {
		if (adminSecretMissing()) return res.status(503).json({
			error: adminSecretMissingError,
			secretMissing: true
		});
		const password = String(req.body?.password ?? "");
		const claimed = await storeRepo.claimInitialAdmin(password);
		if (!claimed.ok) return res.status(409).json({ error: claimed.error || "Setup awal admin sudah dikunci." });
		const signed = signAdminTokenWithJti(claimed.actor);
		await recordAdminSession(signed.jti, claimed.actor, signed.expiresAt);
		const token = signed.token;
		const roles = await storeRepo.getAdminRoles(claimed.actor).catch(() => []);
		const permissions = getPermissionsForRoles(roles);
		await storeRepo.addAudit(claimed.actor, "ADMIN_BOOTSTRAP", "auth", "Setup password admin awal");
		res.status(201).json({
			token,
			actor: claimed.actor,
			roles,
			permissions
		});
	});
	app.post("/api/admin/login", authLimiter(), async (req, res) => {
		if (adminSecretMissing()) {
			logger.error("admin login ditolak: ADMIN_SECRET belum diset", { msg: "admin secret missing" });
			return res.status(503).json({
				error: adminSecretMissingError,
				secretMissing: true
			});
		}
		const password = String(req.body?.password ?? "");
		const verified = await storeRepo.verifyAdminPassword(password);
		if (!verified.ok) {
			await storeRepo.addAudit("unknown", "ADMIN_LOGIN_FAILED", "auth", "Percobaan masuk admin gagal").catch(() => void 0);
			return res.status(401).json({ error: "Password admin tidak sesuai." });
		}
		const roles = await storeRepo.getAdminRoles(verified.actor).catch(() => []);
		if (roles.length === 0) {
			await storeRepo.addAudit(verified.actor, "ADMIN_LOGIN_DENIED_NO_ROLE", "auth", "Akun aktif tanpa role yang sah").catch(() => void 0);
			return res.status(403).json({ error: "Akun ini belum memiliki role aktif. Hubungi Owner." });
		}
		const signed = signAdminTokenWithJti(verified.actor);
		await recordAdminSession(signed.jti, verified.actor, signed.expiresAt);
		const permissions = getPermissionsForRoles(roles);
		await storeRepo.addAudit(verified.actor, "ADMIN_LOGIN", "auth", "Masuk konsol admin").catch((err) => {
			logger.error("gagal mencatat audit ADMIN_LOGIN", { err });
		});
		res.json({
			token: signed.token,
			actor: verified.actor,
			roles,
			permissions
		});
	});
	app.get("/api/admin/me", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const permissions = getPermissionsForRoles(auth.roles);
		res.json({
			actor: auth.actor,
			roles: auth.roles,
			permissions
		});
	});
	app.get("/api/admin/users", async (req, res) => {
		if (!await checkAdminPermission(req, res, "users:manage")) return;
		const users = await storeRepo.listAdminUsersWithRoles();
		res.json({ users });
	});
	app.put("/api/admin/users/:username/roles", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "users:manage");
		if (!auth) return;
		const username = String(req.params.username ?? "").trim();
		const parsed = adminUserRolesRequestSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Daftar role tidak valid." });
		const roles = Array.from(new Set(parsed.data.roles));
		const result = await storeRepo.setAdminAccountRoles(username, roles);
		if (!result.ok) return res.status(400).json({ error: result.error || "Gagal menyimpan role." });
		await storeRepo.addAudit(auth.actor, "ADMIN_ROLES_UPDATED", username, roles.join(", "));
		res.json({
			ok: true,
			username,
			roles
		});
	});
	app.post("/api/admin/users", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "users:manage");
		if (!auth) return;
		const parsed = adminCreateUserRequestSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data akun tidak valid." });
		const { username, password, label, roles } = parsed.data;
		const result = await storeRepo.createAdminAccount({
			username,
			password,
			label,
			roles
		});
		if (!result.ok) return res.status(result.status ?? 400).json({ error: result.error || "Gagal membuat akun." });
		await storeRepo.addAudit(auth.actor, "ADMIN_ACCOUNT_CREATED", username, (roles ?? ["ADMIN"]).join(", "));
		res.status(201).json({
			ok: true,
			username
		});
	});
	app.post("/api/admin/password", authLimiter(), async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const parsed = adminChangePasswordRequestSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Input password tidak valid." });
		const result = await storeRepo.changeAdminPassword(parsed.data.current, parsed.data.next, auth.actor);
		if (!result.ok) return res.status(result.status ?? 400).json({ error: result.error });
		await storeRepo.addAudit(auth.actor, "ADMIN_PASSWORD_CHANGED", "auth", "Kata sandi admin diubah dari aplikasi");
		res.json({ ok: true });
	});
	/**
	* Logout admin. Dulu ini hanya membalas `{ok:true}` tanpa mencabut apa pun:
	* token yang sudah bocor tetap berlaku sampai 7 hari. Sekarang `jti` token
	* yang dikirim benar-benar dicabut, jadi token itu ditolak pada request
	* berikutnya (terbukti oleh server/lib/admin-sessions.test.ts).
	*
	* Tanpa token, endpoint tetap membalas ok agar klien lama tidak patah; klien
	* yang benar-benar ingin mencabut sesi mengirim Bearer token-nya.
	*/
	app.post("/api/admin/logout", async (req, res) => {
		const auth = verifyAdminHeader(req);
		if (!auth.ok) return res.json({
			ok: true,
			revoked: false
		});
		if (!auth.jti) return res.json({
			ok: true,
			revoked: false,
			reason: "legacy-token"
		});
		const revoked = await revokeAdminSession(auth.jti);
		await storeRepo.addAudit(auth.actor, "ADMIN_LOGOUT", "auth", "Keluar dari konsol admin").catch(() => void 0);
		return res.json({
			ok: true,
			revoked
		});
	});
	app.get("/api/admin/integrations", async (req, res) => {
		if (!await checkAdminPermission(req, res, "settings:manage")) return;
		const env = getEnv();
		const [dbHealth, waStatus, pushSubscriptions, pushConfigured] = await Promise.all([
			storeRepo.checkHealth(),
			lookupWhatsAppStatus(),
			storeRepo.countPushSubscriptions("admin").catch(logger.swallow(0, { msg: "countPushSubscriptions failed (integrations)" })),
			isPushConfigured()
		]);
		res.json({
			siteUrl: env.siteUrl,
			database: dbHealth,
			whatsapp: waStatus,
			midtrans: {
				enabled: env.midtrans.enabled,
				environment: env.midtrans.environment,
				keyEnvironment: env.midtrans.keyEnvironment,
				mismatch: env.midtrans.mismatch,
				clientKeyConfigured: env.midtransClientKeyConfigured
			},
			drive: {
				enabled: env.driveEnabled,
				authMode: env.driveAuthMode,
				folderConfigured: Boolean(env.driveFolderId)
			},
			security: {
				adminSecretConfigured: !env.adminSecretEphemeral,
				cronConfigured: Boolean(env.cronSecret),
				vapidConfigured: pushConfigured,
				pushSubscriptions,
				adminPasswordEnabled: env.adminPasswordEnabled,
				waWebhookSecretConfigured: Boolean(env.waWebhookSecret)
			}
		});
	});
	app.get("/api/admin/dashboard", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const canViewAll = rolesHavePermission(auth.roles, "dashboard:all");
		const isFieldOnly = rolesHavePermission(auth.roles, "field:view") && !rolesHavePermission(auth.roles, "order:review") && !rolesHavePermission(auth.roles, "production:view_queue");
		const canFollowUpCustomers = rolesHavePermission(auth.roles, "customers:followup");
		const [allOrders, services, promos, reviews, settings, audits, messageUnread, proofStatus, customerFollowUps] = await Promise.all([
			storeRepo.getOrders(),
			storeRepo.getServices(true),
			storeRepo.getPromos(false),
			storeRepo.getReviews(false),
			storeRepo.getSettings(),
			canViewAll ? storeRepo.getAudits(60) : Promise.resolve([]),
			storeRepo.getStudioUnreadMessageCounts(),
			storeRepo.getLatestProofStatusByOrder(),
			canFollowUpCustomers ? storeRepo.getCustomerFollowUps({ limit: 1e3 }) : Promise.resolve([])
		]);
		const orders = isFieldOnly ? allOrders.filter((order) => order.workflow.field.enabled) : allOrders;
		const customers = isFieldOnly ? [] : buildCustomerSummaries(orders);
		res.json({
			orders,
			services,
			promos,
			reviews,
			customers,
			customerFollowUps,
			canFollowUpCustomers,
			settings,
			audits,
			messageUnread,
			proofStatus
		});
	});
	app.get("/api/admin/customers/followups", async (req, res) => {
		if (!await checkAdminPermission(req, res, "customers:followup")) return;
		const rawWa = String(req.query.wa ?? "").trim();
		const wa = rawWa ? normalizeWA(rawWa) : "";
		if (rawWa && !wa) return res.status(400).json({ error: "Nomor WhatsApp pelanggan tidak valid." });
		const followUps = await storeRepo.getCustomerFollowUps({
			...wa ? { customerWa: wa } : {},
			limit: 500
		});
		res.json({ followUps });
	});
	app.post("/api/admin/customers/followups", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "customers:followup");
		if (!auth) return;
		const wa = normalizeWA(String(req.body?.customerWa ?? req.body?.customer_wa ?? "").trim());
		if (!wa) return res.status(400).json({ error: "Nomor WhatsApp pelanggan tidak valid." });
		const parsed = parseCustomerFollowUpInput(req.body ?? {}, /* @__PURE__ */ new Date());
		if (!parsed.ok) return res.status(400).json({ error: parsed.error });
		if (!await storeRepo.getCustomerProfile(wa)) return res.status(404).json({ error: "Pelanggan tidak ditemukan." });
		const followUp = await storeRepo.createCustomerFollowUp({
			customerWa: wa,
			outcome: parsed.value.outcome,
			note: parsed.value.note,
			nextFollowUpAt: parsed.value.nextFollowUpAt,
			createdBy: auth.actor
		});
		await storeRepo.addAudit(auth.actor, "CUSTOMER_FOLLOWUP_LOGGED", "jurnal-followup", `Follow-up pelanggan dicatat: ${followUp.outcome}${followUp.next_follow_up_at ? ` (jadwal berikutnya ${followUp.next_follow_up_at})` : ""}.`);
		res.status(201).json({ followUp });
	});
	app.get("/api/admin/orders/:code/spk.pdf", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, [
			"production:view_queue",
			"design:final_check",
			"order:review"
		])) return;
		const code = normalizeCode(String(req.params.code ?? ""));
		const order = await storeRepo.getOrderByCode(code);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const bytes = await generateSpkPdfBytes(order, [...await storeRepo.getOrderProofs(code, 50)].reverse().find((p) => p.status === "disetujui") ?? null);
		res.setHeader("Content-Type", "application/pdf");
		res.setHeader("Content-Disposition", `attachment; filename="SPK-${order.code}.pdf"`);
		res.setHeader("Cache-Control", "no-store");
		res.send(Buffer.from(bytes));
	});
	app.get("/api/admin/spk/engine", async (req, res) => {
		if (!await checkAdminPermission(req, res, "production:view_queue")) return;
		const [orders, proofStatus] = await Promise.all([storeRepo.getOrders(), storeRepo.getLatestProofStatusByOrder()]);
		res.json(evaluasiAntreanSpk(orders, { proofStatusByCode: proofStatus }));
	});
	app.post("/api/admin/orders/:code/payment-reminder", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "payment:confirm");
		if (!auth) return;
		const code = normalizeCode(String(req.params.code ?? ""));
		const order = await storeRepo.getOrderByCode(code);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (!isPaymentReminderEligible(order)) return res.status(409).json({ error: "Pesanan ini tidak memenuhi syarat untuk pengingat pembayaran." });
		const env = getEnv();
		if (!env.waConfigured) return res.status(503).json({ error: "Gateway WhatsApp belum dikonfigurasi." });
		const settings = await storeRepo.getSettings();
		const message = buildPaymentReminderMessage({
			code: order.code,
			name: order.name,
			serviceLabel: order.service_label,
			amount: order.price ?? 0,
			settings,
			trackUrl: `${env.siteUrl}/lacak/${order.code}`
		});
		const result = await sendWhatsAppMessage(order.wa, message);
		await storeRepo.enqueueWaOutbox(order.wa, message, `admin-payment-reminder-${order.code}-${Date.now()}`, result.ok, result.error);
		await storeRepo.addAudit(auth.actor, result.ok ? "PAYMENT_REMINDER_SENT" : "PAYMENT_REMINDER_FAILED", order.code, result.ok ? `Pengingat pembayaran dikirim melalui ${result.provider}.` : `Pengiriman gagal melalui ${result.provider}.`);
		if (!result.ok) return res.status(result.configured ? 502 : 503).json({ error: result.error || "Pengingat pembayaran gagal dikirim." });
		res.json({ ok: true });
	});
	app.get("/api/admin/inventory", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, ["inventory:manage", "production:view_queue"])) return;
		const [items, movements] = await Promise.all([storeRepo.getInventoryItems(), storeRepo.getInventoryMovements(100)]);
		res.json({
			items,
			movements,
			audit: auditMutasi(movements)
		});
	});
	app.post("/api/admin/inventory/items", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const input = {
			name: req.body?.name,
			category: req.body?.category,
			unit: req.body?.unit,
			minimum_quantity: req.body?.minimum_quantity
		};
		const validationError = validateInventoryItemInput(input);
		if (validationError) return res.status(400).json({ error: validationError });
		const name = String(input.name).trim();
		if ((await storeRepo.getInventoryItems()).some((item) => item.name.toLocaleLowerCase("id") === name.toLocaleLowerCase("id"))) return res.status(409).json({ error: "Nama bahan tersebut sudah terdaftar." });
		const item = await storeRepo.createInventoryItem({
			name,
			category: input.category,
			unit: String(input.unit).trim(),
			minimum_quantity: Number(input.minimum_quantity)
		});
		await storeRepo.addAudit(auth.actor, "INVENTORY_ITEM_CREATED", item.id, `Bahan baru: ${item.name}.`);
		res.status(201).json({ item });
	});
	app.patch("/api/admin/inventory/items/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const id = String(req.params.id ?? "");
		const current = (await storeRepo.getInventoryItems()).find((item) => item.id === id);
		if (!current) return res.status(404).json({ error: "Bahan tidak ditemukan." });
		const input = {
			name: req.body?.name,
			category: req.body?.category,
			unit: req.body?.unit,
			minimum_quantity: req.body?.minimum_quantity
		};
		const validationError = validateInventoryItemInput(input);
		if (validationError) return res.status(400).json({ error: validationError });
		if (req.body?.active !== void 0 && typeof req.body.active !== "boolean") return res.status(400).json({ error: "Status aktif bahan tidak valid." });
		const name = String(input.name).trim();
		if ((await storeRepo.getInventoryItems()).some((item) => item.id !== id && item.name.toLocaleLowerCase("id") === name.toLocaleLowerCase("id"))) return res.status(409).json({ error: "Nama bahan tersebut sudah terdaftar." });
		const item = await storeRepo.updateInventoryItem(id, {
			name,
			category: input.category,
			unit: String(input.unit).trim(),
			minimum_quantity: Number(input.minimum_quantity),
			active: req.body?.active ?? current.active
		});
		if (!item) return res.status(404).json({ error: "Bahan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "INVENTORY_ITEM_UPDATED", item.id, `${item.name} diperbarui${item.active ? "." : " dan diarsipkan."}`);
		res.json({ item });
	});
	app.post("/api/admin/inventory/items/:id/stocktake", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const rawQuantity = req.body?.quantity;
		const quantity = Number(rawQuantity);
		const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
		if (rawQuantity === void 0 || rawQuantity === null || String(rawQuantity).trim() === "" || !Number.isFinite(quantity) || quantity < 0 || quantity > 1e9 || Number(quantity.toFixed(3)) !== quantity) return res.status(400).json({ error: "Jumlah fisik harus nol atau lebih (maksimal 3 angka desimal)." });
		if (!note || note.length > 200) return res.status(400).json({ error: "Catatan stock opname wajib diisi (maksimal 200 karakter)." });
		const result = await storeRepo.adjustInventoryToCount(String(req.params.id ?? ""), quantity, note, auth.actor);
		if (!result) return res.status(404).json({ error: "Bahan tidak ditemukan atau sudah diarsipkan." });
		if (!result.movement) {
			await storeRepo.addAudit(auth.actor, "INVENTORY_STOCKTAKE_UNCHANGED", result.item.id, `Stock opname ${result.item.name}: jumlah fisik ${quantity} ${result.item.unit}; saldo sudah sesuai. ${note}`);
			return res.json({
				item: result.item,
				movement: null,
				unchanged: true
			});
		}
		await storeRepo.addAudit(auth.actor, "INVENTORY_STOCKTAKE_ADJUSTED", result.item.id, `Stock opname ${result.item.name}: ${result.movement.previous_quantity} → ${result.movement.new_quantity} ${result.item.unit}. ${note}`);
		res.status(201).json({
			item: result.item,
			movement: result.movement,
			unchanged: false
		});
	});
	app.post("/api/admin/inventory/items/:id/movements", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const type = req.body?.type;
		const quantity = Number(req.body?.quantity);
		const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
		if (type !== "in" && type !== "out") return res.status(400).json({ error: "Jenis transaksi stok tidak valid." });
		const orderReference = validateInventoryOrderReference(type, req.body?.order_code);
		if (orderReference.error) return res.status(400).json({ error: orderReference.error });
		if (orderReference.orderCode && !await storeRepo.getOrderByCode(orderReference.orderCode)) return res.status(404).json({ error: "Pesanan terkait tidak ditemukan." });
		if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e9 || Number(quantity.toFixed(3)) !== quantity) return res.status(400).json({ error: "Jumlah harus lebih dari nol (maksimal 3 angka desimal)." });
		if (!note || note.length > 200) return res.status(400).json({ error: "Catatan transaksi wajib diisi (maksimal 200 karakter)." });
		const movement = await storeRepo.recordInventoryMovement(String(req.params.id ?? ""), type, quantity, note, auth.actor, orderReference.orderCode);
		if (!movement) {
			const item = (await storeRepo.getInventoryItems()).find((candidate) => candidate.id === req.params.id);
			return res.status(item?.active ? 409 : 404).json({ error: item?.active ? "Stok tidak mencukupi untuk transaksi keluar." : "Bahan tidak ditemukan atau sudah diarsipkan." });
		}
		await storeRepo.addAudit(auth.actor, type === "in" ? "INVENTORY_STOCK_IN" : "INVENTORY_STOCK_OUT", movement.item_id, `${type === "in" ? "Stok masuk" : "Stok keluar"} ${movement.quantity} ${movement.item_name}; ${movement.previous_quantity} → ${movement.new_quantity}.${movement.order_code ? ` Pesanan ${movement.order_code}.` : ""} ${movement.note}`);
		res.status(201).json({ movement });
	});
	app.get("/api/admin/procurement", async (req, res) => {
		if (!await checkAdminPermission(req, res, "inventory:manage")) return;
		const [suppliers, purchaseOrders] = await Promise.all([storeRepo.getSuppliers(true), storeRepo.getPurchaseOrders(200)]);
		res.json({
			suppliers,
			purchaseOrders
		});
	});
	app.post("/api/admin/suppliers", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		let leadDays = req.body?.lead_days;
		if (leadDays === void 0 || leadDays === null || String(leadDays).trim() === "") {
			const leadCfg = await configRepo.resolveValue("inventory.reorder_lead_days").catch(() => null);
			const parsedLead = Number(leadCfg?.value);
			if (Number.isFinite(parsedLead) && parsedLead >= 0) leadDays = Math.round(parsedLead);
		}
		const raw = {
			name: req.body?.name,
			contact_name: req.body?.contact_name,
			wa: req.body?.wa,
			email: req.body?.email,
			address: req.body?.address,
			lead_days: leadDays,
			notes: req.body?.notes
		};
		const validationError = validateSupplierInput(raw);
		if (validationError) return res.status(400).json({ error: validationError });
		const values = normalizeSupplierInput(raw);
		if ((await storeRepo.getSuppliers(true)).find((supplier) => supplier.name.toLocaleLowerCase("id") === values.name.toLocaleLowerCase("id"))) return res.status(409).json({ error: "Nama pemasok tersebut sudah terdaftar." });
		const supplier = await storeRepo.createSupplier(values);
		await storeRepo.addAudit(auth.actor, "SUPPLIER_CREATED", supplier.id, `Pemasok baru: ${supplier.name}${supplier.wa ? ` (${supplier.wa})` : ""}.`);
		res.status(201).json({ supplier });
	});
	app.patch("/api/admin/suppliers/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const id = String(req.params.id ?? "");
		const current = (await storeRepo.getSuppliers(true)).find((supplier) => supplier.id === id);
		if (!current) return res.status(404).json({ error: "Pemasok tidak ditemukan." });
		if (req.body?.active !== void 0 && typeof req.body.active !== "boolean") return res.status(400).json({ error: "Status aktif pemasok tidak valid." });
		const raw = {
			name: req.body?.name ?? current.name,
			contact_name: req.body?.contact_name ?? current.contact_name,
			wa: req.body?.wa ?? current.wa,
			email: req.body?.email ?? current.email,
			address: req.body?.address ?? current.address,
			lead_days: req.body?.lead_days ?? current.lead_days,
			notes: req.body?.notes ?? current.notes
		};
		const validationError = validateSupplierInput(raw);
		if (validationError) return res.status(400).json({ error: validationError });
		const values = normalizeSupplierInput(raw);
		if ((await storeRepo.getSuppliers(true)).find((supplier) => supplier.id !== id && supplier.name.toLocaleLowerCase("id") === values.name.toLocaleLowerCase("id"))) return res.status(409).json({ error: "Nama pemasok tersebut sudah terdaftar." });
		const nextActive = req.body?.active ?? current.active;
		if (current.active && !nextActive) {
			const openOrder = (await storeRepo.getPurchaseOrders(1e3)).find((order) => order.supplier_id === id && (order.status === "draft" || order.status === "dipesan"));
			if (openOrder) return res.status(409).json({ error: `Pemasok masih memiliki PO berjalan ${openOrder.code}. Terima atau batalkan PO tersebut terlebih dahulu.` });
		}
		const supplier = await storeRepo.updateSupplier(id, {
			...values,
			active: nextActive
		});
		if (!supplier) return res.status(404).json({ error: "Pemasok tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "SUPPLIER_UPDATED", supplier.id, `${supplier.name} diperbarui${supplier.active ? "." : " dan diarsipkan."}`);
		res.json({ supplier });
	});
	app.post("/api/admin/purchase-orders", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const header = {
			supplier_id: req.body?.supplier_id,
			expected_at: req.body?.expected_at ?? "",
			note: req.body?.note ?? ""
		};
		const headerError = validatePurchaseOrderInput(header);
		if (headerError) return res.status(400).json({ error: headerError });
		const supplierId = String(header.supplier_id).trim();
		const supplier = (await storeRepo.getSuppliers(true)).find((entry) => entry.id === supplierId);
		if (!supplier) return res.status(404).json({ error: "Pemasok tidak ditemukan." });
		if (!supplier.active) return res.status(409).json({ error: "Pemasok sudah diarsipkan." });
		const items = await storeRepo.getInventoryItems();
		const parsedLines = normalizePurchaseOrderLines(req.body?.lines, items);
		if (parsedLines.error) return res.status(400).json({ error: parsedLines.error });
		const total = calculatePurchaseOrderTotal(parsedLines.lines);
		const purchaseOrder = await storeRepo.createPurchaseOrder({
			supplier_id: supplier.id,
			supplier_name: supplier.name,
			expected_at: header.expected_at ? String(header.expected_at) : null,
			note: String(header.note).trim(),
			lines: parsedLines.lines,
			total,
			actor: auth.actor
		});
		await storeRepo.addAudit(auth.actor, "PURCHASE_ORDER_CREATED", purchaseOrder.id, `${purchaseOrder.code} untuk ${supplier.name}: ${parsedLines.lines.length} bahan, total Rp${total.toLocaleString("id-ID")}.`);
		res.status(201).json({ purchaseOrder });
	});
	app.patch("/api/admin/purchase-orders/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const id = String(req.params.id ?? "");
		const current = await storeRepo.getPurchaseOrder(id);
		if (!current) return res.status(404).json({ error: "Pesanan pembelian tidak ditemukan." });
		if (current.status !== "draft") return res.status(409).json({ error: "Hanya PO berstatus draft yang dapat diubah." });
		const header = {
			supplier_id: req.body?.supplier_id,
			expected_at: req.body?.expected_at ?? "",
			note: req.body?.note ?? ""
		};
		const headerError = validatePurchaseOrderInput(header);
		if (headerError) return res.status(400).json({ error: headerError });
		const supplierId = String(header.supplier_id).trim();
		const supplier = (await storeRepo.getSuppliers(true)).find((entry) => entry.id === supplierId);
		if (!supplier) return res.status(404).json({ error: "Pemasok tidak ditemukan." });
		if (!supplier.active) return res.status(409).json({ error: "Pemasok sudah diarsipkan." });
		const items = await storeRepo.getInventoryItems();
		const parsedLines = normalizePurchaseOrderLines(req.body?.lines, items);
		if (parsedLines.error) return res.status(400).json({ error: parsedLines.error });
		const total = calculatePurchaseOrderTotal(parsedLines.lines);
		const purchaseOrder = await storeRepo.updatePurchaseOrder(id, {
			supplier_id: supplier.id,
			supplier_name: supplier.name,
			expected_at: header.expected_at ? String(header.expected_at) : null,
			note: String(header.note).trim(),
			lines: parsedLines.lines,
			total
		});
		if (!purchaseOrder) return res.status(409).json({ error: "PO sudah berubah; muat ulang data." });
		await storeRepo.addAudit(auth.actor, "PURCHASE_ORDER_UPDATED", purchaseOrder.id, `${purchaseOrder.code} diperbarui: ${parsedLines.lines.length} bahan, total Rp${total.toLocaleString("id-ID")}.`);
		res.json({ purchaseOrder });
	});
	app.post("/api/admin/purchase-orders/:id/order", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const purchaseOrder = await storeRepo.markPurchaseOrderOrdered(String(req.params.id ?? ""));
		if (!purchaseOrder) return res.status(409).json({ error: "Hanya PO draft yang dapat ditandai dipesan." });
		await storeRepo.addAudit(auth.actor, "PURCHASE_ORDER_ORDERED", purchaseOrder.id, `${purchaseOrder.code} ditandai dipesan ke ${purchaseOrder.supplier_name}.`);
		res.json({ purchaseOrder });
	});
	app.post("/api/admin/purchase-orders/:id/receive", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const id = String(req.params.id ?? "");
		const existing = await storeRepo.getPurchaseOrder(id);
		if (!existing) return res.status(404).json({ error: "Pesanan pembelian tidak ditemukan." });
		if (existing.status !== "draft" && existing.status !== "dipesan") return res.status(409).json({ error: "PO ini sudah selesai dan tidak dapat diterima lagi." });
		const parsed = normalizePurchaseOrderReceipts(existing, req.body?.lines);
		if (parsed.error) return res.status(400).json({ error: parsed.error });
		const purchaseOrder = await storeRepo.receivePurchaseOrder(id, auth.actor, parsed.receipts);
		if (!purchaseOrder) return res.status(409).json({ error: "PO berubah saat diproses. Muat ulang data lalu coba lagi." });
		const done = purchaseOrder.status === "diterima";
		await storeRepo.addAudit(auth.actor, "PURCHASE_ORDER_RECEIVED", purchaseOrder.id, `${purchaseOrder.code} ${done ? "diterima lengkap" : "diterima sebagian"} dari ${purchaseOrder.supplier_name}; ${parsed.receipts.length} bahan ditambahkan ke stok.${done ? "" : " Sisa PO masih berjalan."}`);
		res.json({ purchaseOrder });
	});
	app.post("/api/admin/purchase-orders/:id/cancel", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const purchaseOrder = await storeRepo.cancelPurchaseOrder(String(req.params.id ?? ""));
		if (!purchaseOrder) return res.status(409).json({ error: "PO ini tidak dapat dibatalkan lagi." });
		await storeRepo.addAudit(auth.actor, "PURCHASE_ORDER_CANCELLED", purchaseOrder.id, `${purchaseOrder.code} dibatalkan.`);
		res.json({ purchaseOrder });
	});
	app.post("/api/admin/orders", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const body = req.body ?? {};
		const name = String(body.name ?? "").trim();
		const wa = normalizeWA(String(body.wa ?? ""));
		const brief = String(body.brief ?? "").trim();
		const fileLink = String(body.fileLink ?? body.file_link ?? "").trim();
		const fileName = String(body.fileName ?? body.file_name ?? "").trim();
		const serviceId = String(body.serviceId ?? body.service_id ?? "").trim();
		const orderTypeRaw = String(body.orderType ?? body.order_type ?? "OFFLINE_STORE").trim().toUpperCase();
		const orderType = [
			"ONLINE",
			"OFFLINE_STORE",
			"OFFLINE_WHATSAPP"
		].includes(orderTypeRaw) ? orderTypeRaw : "OFFLINE_STORE";
		const fileStatusRaw = String(body.fileStatus ?? body.file_status ?? "").trim().toLowerCase();
		const specSummary = String(body.specSummary ?? body.spec_summary ?? "").trim();
		const deadlineAt = body.deadlineAt || body.deadline_at ? String(body.deadlineAt || body.deadline_at) : null;
		const qty = body.qty === "" || body.qty == null ? null : Number(body.qty);
		const widthCm = body.widthCm === "" || body.widthCm == null ? null : Number(body.widthCm);
		const heightCm = body.heightCm === "" || body.heightCm == null ? null : Number(body.heightCm);
		const price = body.price === "" || body.price == null ? null : Math.max(0, Number(body.price));
		if (name.length < 2) return res.status(400).json({ error: "Nama pelanggan minimal 2 karakter." });
		if (!wa) return res.status(400).json({ error: "Nomor WhatsApp tidak valid." });
		if (brief.length < 3) return res.status(400).json({ error: "Catatan/brief minimal 3 karakter." });
		const services = await storeRepo.getServices(true);
		const service = services.find((s) => s.id === serviceId) ?? services.find((s) => s.id === "lain") ?? services[0];
		if (!service) return res.status(400).json({ error: "Layanan belum tersedia. Tambahkan layanan dulu." });
		const normalizedQty = Number.isFinite(qty) && qty > 0 ? Math.floor(qty) : null;
		const normalizedWidth = Number.isFinite(widthCm) && widthCm > 0 ? Number(widthCm) : null;
		const normalizedHeight = Number.isFinite(heightCm) && heightCm > 0 ? Number(heightCm) : null;
		const normalizedPrice = Number.isFinite(price) ? Number(price) : null;
		const normalizedDeadline = deadlineAt && !Number.isNaN(new Date(deadlineAt).getTime()) ? new Date(deadlineAt).toISOString() : null;
		const order = await storeRepo.createOrder({
			service,
			name,
			wa,
			brief,
			fileLink,
			fileName: fileName || void 0,
			qty: normalizedQty,
			widthCm: normalizedWidth,
			heightCm: normalizedHeight,
			unitRate: null,
			subtotal: normalizedPrice,
			discountAmount: 0,
			promoCode: "",
			total: normalizedPrice,
			deadlineAt: normalizedDeadline,
			snapshot: null,
			orderType,
			fileStatus: fileStatusRaw || void 0,
			specSummary
		});
		await storeRepo.addAudit(auth.actor, "ORDER_CREATED_MANUAL", order.code, `Manual ${orderType} ${service.name}`);
		res.status(201).json({ order });
	});
	app.patch("/api/admin/orders/:code", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const parsedBody = adminOrderPatchRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Perubahan pesanan tidak valid." });
		const body = parsedBody.data;
		const workflowObj = body.workflow && typeof body.workflow === "object" && !Array.isArray(body.workflow) ? body.workflow : null;
		const workflowKeys = workflowObj ? Object.keys(workflowObj) : [];
		const touchesFieldOnly = body.workflow !== void 0 && workflowKeys.length === 1 && workflowKeys[0] === "field";
		const touchesPayment = body.paid !== void 0 || body.payment_status !== void 0;
		const touchesOrderReview = body.status !== void 0 || body.forceStatus !== void 0 || body.price !== void 0 || body.admin_note !== void 0 || body.deadline_at !== void 0 || body.order_type !== void 0 || body.file_status !== void 0 || body.spec_summary !== void 0 || body.priority !== void 0 || body.customer_notified !== void 0;
		const touchesProduction = body.production_tasks !== void 0;
		const touchesQc = body.qc !== void 0;
		const touchesDesign = body.workflow !== void 0 && !touchesFieldOnly;
		if (touchesPayment && !rolesHavePermission(auth.roles, "payment:confirm")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah status pembayaran." });
		if (touchesOrderReview && !rolesHavePermission(auth.roles, "order:review")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah detail pesanan." });
		if (touchesProduction && !rolesHavePermission(auth.roles, "production:update") && !rolesHavePermission(auth.roles, "order:review")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah checklist produksi." });
		if (touchesQc && !rolesHavePermission(auth.roles, "qc:manage")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah hasil QC." });
		if (touchesDesign && !rolesHavePermission(auth.roles, "design:final_check")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah tahap desain/SPK." });
		if (touchesFieldOnly && !rolesHavePermission(auth.roles, "field:update")) return res.status(403).json({ error: "Akses ditolak: Anda tidak memiliki izin mengubah tugas lapangan." });
		if (!touchesPayment && !touchesOrderReview && !touchesProduction && !touchesQc && !touchesDesign && !touchesFieldOnly) {
			if (!rolesHavePermission(auth.roles, "order:review")) return res.status(403).json({ error: "Akses ditolak: role Anda tidak memiliki izin untuk tindakan ini." });
		}
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		let nextProductionTasks;
		if (body.production_tasks !== void 0) {
			const sanitized = sanitizeProductionTasks(body.production_tasks, existing.production_tasks ?? []);
			if (!sanitized) return res.status(400).json({ error: "Checklist produksi tidak valid." });
			nextProductionTasks = sanitized;
		}
		const currentQc = normalizeQcRecord(existing.qc);
		let nextQc;
		if (body.qc !== void 0) {
			const parsed = sanitizeQcPatch(body.qc, currentQc, Date.now(), code);
			if (typeof parsed === "string") return res.status(400).json({ error: parsed });
			nextQc = parsed;
		}
		const effectiveQc = nextQc ?? currentQc;
		let nextWorkflow;
		if (body.workflow !== void 0) {
			const parsed = sanitizeWorkflowPatch(workflowObj && !rolesHavePermission(auth.roles, "field:update") ? Object.fromEntries(Object.entries(workflowObj).filter(([key]) => key !== "field")) : body.workflow, existing.workflow, auth.actor, code);
			if (typeof parsed === "string") return res.status(400).json({ error: parsed });
			nextWorkflow = parsed;
		}
		const effectiveWorkflow = nextWorkflow ?? existing.workflow;
		const requestedStatus = body.status ? asStatus(String(body.status)) : existing.status;
		const statusChanges = Boolean(body.status && requestedStatus !== existing.status);
		if (statusChanges) {
			if (!canTransition(existing.status, requestedStatus) && !body.forceStatus) return res.status(400).json({ error: `Transisi dari ${existing.status} ke ${requestedStatus} tidak valid.` });
			const effectivePaid = typeof body.paid === "boolean" ? body.paid : existing.paid;
			const effectivePaymentStatus = body.payment_status ?? existing.payment_status;
			const paymentBlocker = requestedStatus === "dikerjakan" || requestedStatus === "selesai" ? blokirMulaiProduksi({
				paid: effectivePaid,
				payment_status: effectivePaymentStatus
			}) : null;
			if (paymentBlocker) return res.status(409).json({ error: paymentBlocker });
		}
		if (existing.status === "selesai" && !statusChanges && nextQc) {
			const qcEditBlocker = blokirPerubahanQc(existing, nextQc);
			if (qcEditBlocker) return res.status(409).json({ error: qcEditBlocker });
		}
		if (requestedStatus === "selesai") {
			const [latestProof] = await storeRepo.getOrderProofs(code, 1);
			const completionBlocker = blokirPenyelesaianSpk({
				workflow: effectiveWorkflow,
				qc: effectiveQc
			}, { proofStatus: latestProof?.status });
			if (completionBlocker) {
				if (workflowCompletionBlocker(effectiveWorkflow)) return res.status(409).json({
					error: completionBlocker,
					designStage: effectiveWorkflow.design_stage
				});
				if (qcCompletionBlocker(effectiveQc)) return res.status(409).json({
					error: completionBlocker,
					qcStatus: effectiveQc.status
				});
				return res.status(409).json({ error: completionBlocker });
			}
		}
		const nextOrderType = body.order_type !== void 0 ? String(body.order_type) : void 0;
		const nextFileStatus = body.file_status !== void 0 ? String(body.file_status) : void 0;
		const nextSpecSummary = body.spec_summary !== void 0 ? String(body.spec_summary) : void 0;
		const updated = await storeRepo.updateOrder(code, {
			status: body.status ? asStatus(String(body.status)) : void 0,
			paid: typeof body.paid === "boolean" ? body.paid : void 0,
			payment_status: body.payment_status,
			price: body.price !== void 0 ? body.price === null || body.price === "" ? null : Math.round(body.price) : void 0,
			admin_note: body.admin_note !== void 0 ? String(body.admin_note) : void 0,
			deadline_at: body.deadline_at !== void 0 ? body.deadline_at ? String(body.deadline_at) : null : void 0,
			production_tasks: nextProductionTasks,
			qc: nextQc,
			workflow: nextWorkflow,
			order_type: nextOrderType,
			file_status: nextFileStatus,
			spec_summary: nextSpecSummary,
			priority: body.priority !== void 0 ? String(body.priority) === "urgent" ? "urgent" : "normal" : void 0,
			customer_notified_at: body.customer_notified === true ? (/* @__PURE__ */ new Date()).toISOString() : void 0,
			customer_notified_by: body.customer_notified === true ? auth.actor : void 0
		});
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (statusChanges) await storeRepo.addAudit(auth.actor, "ORDER_STATUS_CHANGED", code, `${existing.status} -> ${updated.status}`);
		if (existing.price !== updated.price) await storeRepo.addAudit(auth.actor, "ORDER_PRICE_CHANGED", code, `${existing.price ?? "kosong"} -> ${updated.price ?? "kosong"}`);
		if (existing.paid !== updated.paid || existing.payment_status !== updated.payment_status) await storeRepo.addAudit(auth.actor, "ORDER_PAYMENT_CHANGED", code, `paid=${String(existing.paid)}->${String(updated.paid)}, payment_status=${existing.payment_status}->${updated.payment_status}`);
		if ((existing.deadline_at ?? null) !== (updated.deadline_at ?? null)) await storeRepo.addAudit(auth.actor, "ORDER_DEADLINE_CHANGED", code, `${existing.deadline_at ?? "kosong"} -> ${updated.deadline_at ?? "kosong"}`);
		if ((existing.priority ?? "normal") !== (updated.priority ?? "normal")) await storeRepo.addAudit(auth.actor, "ORDER_PRIORITY_CHANGED", code, `${existing.priority ?? "normal"} -> ${updated.priority ?? "normal"}`);
		await storeRepo.addAudit(auth.actor, "ORDER_UPDATED", code, `status=${updated.status}, paid=${String(updated.paid)}, checklist=${updated.production_tasks?.length ?? 0}, qc=${updated.qc.status}, desain=${updated.workflow.design_stage}`);
		const env = getEnv();
		if (env.waConfigured && (updated.status !== existing.status || updated.paid !== existing.paid)) {
			const msg = formatStudioWhatsAppStatusUpdate({
				code: updated.code,
				name: updated.name,
				status: updated.status,
				price: updated.price,
				paid: updated.paid,
				note: updated.admin_note,
				trackUrl: `${env.siteUrl}/lacak/${updated.code}`
			});
			const r = await sendWhatsAppMessage(updated.wa, msg);
			await storeRepo.enqueueWaOutbox(updated.wa, msg, `upd-${updated.code}-${Date.now()}`, r.ok, r.error);
		}
		if (updated.status !== existing.status || updated.paid !== existing.paid) {
			const meta = STATUS_META[updated.status];
			const note = updated.admin_note?.trim();
			const body = updated.status !== existing.status ? `Status sekarang: ${meta.label}.${note ? ` Catatan studio: ${note.slice(0, 140)}` : ""}` : `Pembayaran pesanan ${updated.code} sudah terverifikasi.`;
			await notifyCustomer(updated.wa, {
				title: `Pesanan ${updated.code}`,
				body,
				url: `/lacak/${updated.code}`,
				tag: `status-${updated.code}`,
				data: {
					kind: "order-status",
					orderCode: updated.code,
					status: updated.status
				}
			});
		}
		res.json({ order: updated });
	});
	app.patch("/api/admin/orders/:code/cancel-request", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const code = normalizeCode(String(req.params.code ?? ""));
		const action = String(req.body?.action ?? "");
		if (action !== "approve" && action !== "reject") return res.status(400).json({ error: "Aksi pembatalan tidak valid." });
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (!existing.cancel_requested_at) return res.status(409).json({ error: "Pesanan ini tidak memiliki permintaan pembatalan aktif." });
		const order = await storeRepo.resolveCancelRequest(code, action);
		if (!order) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, action === "approve" ? "CANCEL_APPROVED" : "CANCEL_REJECTED", code, action === "approve" ? "Pembatalan disetujui" : "Permintaan pembatalan ditolak");
		if (getEnv().waConfigured) {
			const msg = action === "approve" ? `Halo ${order.name}, pesanan ${order.code} (${order.service_label}) telah dibatalkan. Jika ada pembayaran yang masuk, admin studio akan menghubungi Anda untuk pengembalian dana.` : `Halo ${order.name}, permintaan pembatalan pesanan ${order.code} belum dapat disetujui. Pesanan tetap diproses. Hubungi admin studio bila perlu penyesuaian.`;
			const wa = await sendWhatsAppMessage(order.wa, msg);
			await storeRepo.enqueueWaOutbox(order.wa, msg, `cancel-${action}-${order.code}-${Date.now()}`, wa.ok, wa.error);
		}
		await notifyCustomer(order.wa, {
			title: action === "approve" ? `Pesanan ${order.code} dibatalkan` : `Pembatalan ${order.code} ditolak`,
			body: action === "approve" ? "Pesanan telah dibatalkan. Studio akan menghubungi Anda bila ada dana yang perlu dikembalikan." : "Permintaan pembatalan belum disetujui dan pesanan tetap diproses.",
			url: `/lacak/${order.code}`,
			tag: `cancel-${order.code}`,
			data: {
				kind: "cancel-decision",
				orderCode: order.code,
				action
			}
		});
		res.json({ order });
	});
	app.patch("/api/admin/orders/:code/production", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "production:update");
		if (!auth) return;
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const body = req.body ?? {};
		let nextProductionTasks = existing.production_tasks ?? [];
		if (body.production_tasks !== void 0) {
			const sanitized = sanitizeProductionTasks(body.production_tasks, existing.production_tasks ?? []);
			if (!sanitized) return res.status(400).json({ error: "Checklist produksi tidak valid." });
			nextProductionTasks = sanitized;
		}
		const requestedStatus = body.status ? asStatus(String(body.status)) : void 0;
		if (requestedStatus && ![
			"menunggu",
			"dikerjakan",
			"revisi"
		].includes(requestedStatus)) return res.status(400).json({ error: "Produksi hanya dapat mengubah status ke menunggu/dikerjakan/revisi." });
		if (requestedStatus && requestedStatus !== existing.status) {
			if (!canTransition(existing.status, requestedStatus)) return res.status(400).json({ error: `Transisi dari ${existing.status} ke ${requestedStatus} tidak valid.` });
			if (requestedStatus === "dikerjakan") {
				const paymentBlocker = blokirMulaiProduksi(existing);
				if (paymentBlocker) return res.status(409).json({ error: paymentBlocker });
			}
		}
		const updated = await storeRepo.updateOrder(code, {
			production_tasks: nextProductionTasks,
			...requestedStatus ? { status: requestedStatus } : {}
		});
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_PRODUCTION_UPDATED", code, `checklist=${updated.production_tasks?.length ?? 0}${requestedStatus ? ` status=${requestedStatus}` : ""}`);
		res.json({ order: updated });
	});
	app.patch("/api/admin/orders/:code/qc", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "qc:manage");
		if (!auth) return;
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const currentQc = normalizeQcRecord(existing.qc);
		const parsed = sanitizeQcPatch(req.body?.qc ?? req.body ?? {}, currentQc, Date.now(), code);
		if (typeof parsed === "string") return res.status(400).json({ error: parsed });
		const qcEditBlocker = blokirPerubahanQc(existing, parsed);
		if (qcEditBlocker) return res.status(409).json({ error: qcEditBlocker });
		const updated = await storeRepo.updateOrder(code, { qc: parsed });
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_QC_UPDATED", code, `qc=${updated.qc.status}${(updated.qc.rework_tasks?.length ?? 0) > 0 ? ` tugas_rework=${updated.qc.rework_tasks.length}` : ""}`);
		res.json({ order: updated });
	});
	app.patch("/api/admin/orders/:code/pickup", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "pickup:manage");
		if (!auth) return;
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		if (existing.status === "batal") return res.status(409).json({ error: "Pesanan dibatalkan tidak bisa diserahkan." });
		const total = existing.qty != null && existing.qty > 0 ? existing.qty : 1;
		const result = applyPickup(existing.pickup, req.body?.qty, total, auth.actor, req.body?.note);
		if (typeof result === "string") return res.status(400).json({ error: result });
		const updated = await storeRepo.updateOrder(code, { pickup: result });
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_PICKUP", code, `diserahkan=${result.handed}/${total}`);
		res.json({
			order: updated,
			pickup: updated.pickup
		});
	});
	app.patch("/api/admin/orders/:code/field", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "field:update");
		if (!auth) return;
		const parsedBody = adminFieldPatchRequestSchema.safeParse(req.body);
		if (!parsedBody.success) return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? "Data tugas lapangan tidak valid." });
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const parsed = sanitizeWorkflowPatch({ field: parsedBody.data.field }, existing.workflow, auth.actor, code);
		if (typeof parsed === "string") return res.status(400).json({ error: parsed });
		const updated = await storeRepo.updateOrder(code, { workflow: parsed });
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_FIELD_UPDATED", code, `status_lapangan=${updated.workflow.field.status}`);
		res.json({ order: updated });
	});
	app.patch("/api/admin/orders/:code/design", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "design:final_check");
		if (!auth) return;
		const code = normalizeCode(req.params.code);
		const existing = await storeRepo.getOrderByCode(code);
		if (!existing) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		const rawWorkflow = req.body?.workflow && typeof req.body.workflow === "object" && !Array.isArray(req.body.workflow) ? req.body.workflow : {};
		const parsed = sanitizeWorkflowPatch(rolesHavePermission(auth.roles, "field:update") ? rawWorkflow : Object.fromEntries(Object.entries(rawWorkflow).filter(([key]) => key !== "field")), existing.workflow, auth.actor, code);
		if (typeof parsed === "string") return res.status(400).json({ error: parsed });
		const updated = await storeRepo.updateOrder(code, { workflow: parsed });
		if (!updated) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_DESIGN_UPDATED", code, `desain=${updated.workflow.design_stage}`);
		res.json({ order: updated });
	});
	app.post("/api/admin/orders/bulk", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const { codes, status, paid } = req.body ?? {};
		if (!Array.isArray(codes) || codes.length === 0) return res.status(400).json({ error: "Pilih minimal satu pesanan." });
		if (codes.length > 100) return res.status(400).json({ error: "Maksimal 100 pesanan per aksi massal." });
		const requestedStatus = status ? asStatus(String(status)) : void 0;
		if (requestedStatus === "dikerjakan" || requestedStatus === "selesai") {
			const effectivePaidForBulk = typeof paid === "boolean" ? paid : void 0;
			for (const raw of codes.map(String)) {
				const code = normalizeCode(raw);
				const order = await storeRepo.getOrderByCode(code);
				if (!order) continue;
				if (blokirMulaiProduksi(effectivePaidForBulk === true ? {
					...order,
					paid: true
				} : order)) return res.status(409).json({ error: `Pesanan ${code}: pembayaran belum terkonfirmasi.` });
			}
		}
		if (requestedStatus === "selesai") for (const raw of codes.map(String)) {
			const code = normalizeCode(raw);
			const order = await storeRepo.getOrderByCode(code);
			if (!order) continue;
			const [latestProof] = await storeRepo.getOrderProofs(code, 1);
			const completionBlocker = blokirPenyelesaianSpk(order, { proofStatus: latestProof?.status });
			if (completionBlocker) return res.status(409).json({ error: `Pesanan ${code}: ${completionBlocker}` });
		}
		const updated = await storeRepo.bulkUpdateOrders(codes.map(String), {
			status: requestedStatus,
			paid: typeof paid === "boolean" ? paid : void 0
		});
		await storeRepo.addAudit(auth.actor, "ORDER_BULK_UPDATE", `${updated} pesanan`, `status=${status || "-"}, paid=${String(paid)}`);
		res.json({ updated });
	});
	app.delete("/api/admin/orders/:code", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const code = normalizeCode(req.params.code);
		if (!await storeRepo.deleteOrder(code)) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "ORDER_DELETED", code, "Pesanan dihapus");
		res.json({ ok: true });
	});
	app.get("/api/admin/pricing-audit", async (req, res) => {
		if (!await checkAdminPermission(req, res, "settings:manage")) return;
		const services = await storeRepo.getServices(true);
		const warnings = auditServicePricing(services);
		res.json(summarizePricingAudit(warnings, services.length));
	});
	app.post("/api/admin/services", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		const body = req.body ?? {};
		const name = String(body.name ?? "").trim();
		if (name.length < 2) return res.status(400).json({ error: "Nama layanan wajib diisi." });
		const id = String(body.id ?? "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-") || `svc-${Date.now()}`;
		const existing = await storeRepo.getServices(true);
		const service = {
			id,
			name,
			blurb: String(body.blurb ?? "").trim() || "Layanan desain & cetak in.torma.",
			category: body.category === "print" || body.category === "other" ? body.category : "design",
			pricing_model: body.pricing_model === "area" || body.pricing_model === "per_unit" ? body.pricing_model : "flat",
			unit_label: String(body.unit_label ?? "").trim(),
			price_from: Math.max(0, Number(body.price_from ?? 0)),
			min_price: Math.max(0, Number(body.min_price ?? body.price_from ?? 0)),
			min_qty: Math.max(1, Number(body.min_qty ?? 1)),
			max_qty: Math.max(1, Number(body.max_qty ?? 1e4)),
			round_to: Math.max(0, Number(body.round_to ?? 0)),
			min_area_m2: Math.max(.1, Number(body.min_area_m2 ?? 1)),
			requires_file: Boolean(body.requires_file),
			days: Math.max(1, Number(body.days ?? 2)),
			sort: existing.length + 1,
			active: true,
			price_note: String(body.price_note ?? "").trim(),
			option_groups: Array.isArray(body.option_groups) ? body.option_groups : []
		};
		try {
			const created = await storeRepo.createService(service);
			await storeRepo.addAudit(auth.actor, "SERVICE_CREATED", id, name);
			res.status(201).json({ service: created });
		} catch (err) {
			res.status(400).json({ error: err instanceof Error ? err.message : "Gagal membuat layanan." });
		}
	});
	app.patch("/api/admin/services/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		const body = req.body ?? {};
		const updated = await storeRepo.updateService(req.params.id, {
			...body.name !== void 0 ? { name: String(body.name).trim() } : {},
			...body.blurb !== void 0 ? { blurb: String(body.blurb).trim() } : {},
			...body.price_from !== void 0 ? { price_from: Math.max(0, Number(body.price_from)) } : {},
			...body.min_price !== void 0 ? { min_price: Math.max(0, Number(body.min_price)) } : {},
			...body.days !== void 0 ? { days: Math.max(1, Number(body.days)) } : {},
			...body.active !== void 0 ? { active: Boolean(body.active) } : {},
			...body.price_note !== void 0 ? { price_note: String(body.price_note).trim() } : {},
			...body.category !== void 0 ? { category: body.category } : {},
			...body.pricing_model !== void 0 ? { pricing_model: body.pricing_model } : {},
			...body.unit_label !== void 0 ? { unit_label: String(body.unit_label).trim() } : {}
		});
		if (!updated) return res.status(404).json({ error: "Layanan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "SERVICE_UPDATED", updated.id, `${updated.name} · aktif=${String(updated.active)}`);
		res.json({ service: updated });
	});
	app.delete("/api/admin/services/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		await storeRepo.deleteService(req.params.id);
		await storeRepo.addAudit(auth.actor, "SERVICE_DELETED", req.params.id, "Layanan dinonaktifkan/dihapus");
		res.json({ ok: true });
	});
	app.post("/api/admin/promos", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		const body = req.body ?? {};
		const code = String(body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
		if (code.length < 3) return res.status(400).json({ error: "Kode promo minimal 3 karakter." });
		const promoType = body.type === "fixed" ? "fixed" : "percent";
		const promoValue = Math.max(1, Number(body.value ?? 10));
		if (promoType === "percent" && promoValue > 100) return res.status(400).json({ error: "Diskon persen maksimal 100%." });
		if (promoType === "percent" && !auth.roles.includes("OWNER")) {
			const maxCfg = await configRepo.resolveValue("billing.max_discount_percent_admin").catch(() => null);
			const maxPct = Number(maxCfg?.value);
			const cap = Number.isFinite(maxPct) && maxPct >= 0 ? maxPct : 15;
			if (promoValue > cap) return res.status(403).json({ error: `Diskon admin (${promoValue}%) melebihi batas kebijakan Control Center (${cap}%). Minta persetujuan OWNER.` });
		}
		try {
			const promo = await storeRepo.createPromo({
				code,
				description: String(body.description ?? "").trim() || `Potongan kode ${code}`,
				type: promoType,
				value: promoValue,
				min_order: Math.max(0, Number(body.min_order ?? 0)),
				max_discount: body.max_discount ? Math.max(0, Number(body.max_discount)) : null,
				active: true,
				used_count: 0
			});
			await storeRepo.addAudit(auth.actor, "PROMO_CREATED", code, promo.description);
			res.status(201).json({ promo });
		} catch (err) {
			res.status(400).json({ error: err instanceof Error ? err.message : "Gagal membuat promo." });
		}
	});
	app.patch("/api/admin/promos/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		const promo = await storeRepo.updatePromoActive(req.params.id, Boolean(req.body?.active));
		if (!promo) return res.status(404).json({ error: "Promo tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "PROMO_UPDATED", promo.code, `aktif=${String(promo.active)}`);
		res.json({ promo });
	});
	app.delete("/api/admin/promos/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		await storeRepo.deletePromo(req.params.id);
		await storeRepo.addAudit(auth.actor, "PROMO_DELETED", req.params.id, "Promo dihapus");
		res.json({ ok: true });
	});
	app.patch("/api/admin/reviews/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "reviews:manage");
		if (!auth) return;
		const review = await storeRepo.moderateReview(req.params.id, Boolean(req.body?.approved));
		if (!review) return res.status(404).json({ error: "Ulasan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, "REVIEW_MODERATED", review.name, `tampil=${String(review.approved)}`);
		res.json({ review });
	});
	app.patch("/api/admin/reviews/:id/reply", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "reviews:manage");
		if (!auth) return;
		const reply = String(req.body?.reply ?? "").trim();
		if (reply.length > 1e3) return res.status(400).json({ error: "Balasan maksimal 1000 karakter." });
		const review = await storeRepo.replyToReview(String(req.params.id ?? ""), reply);
		if (!review) return res.status(404).json({ error: "Ulasan tidak ditemukan." });
		await storeRepo.addAudit(auth.actor, reply ? "REVIEW_REPLIED" : "REVIEW_REPLY_REMOVED", review.name, reply ? reply.slice(0, 140) : "Balasan studio dihapus");
		res.json({ review });
	});
	app.put("/api/admin/settings", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "settings:manage");
		if (!auth) return;
		const body = req.body ?? {};
		const updated = await storeRepo.updateSettings({
			...body.enabled !== void 0 ? { enabled: Boolean(body.enabled) } : {},
			...body.bankName !== void 0 ? { bankName: String(body.bankName).trim() } : {},
			...body.bankAccount !== void 0 ? { bankAccount: String(body.bankAccount).trim() } : {},
			...body.bankHolder !== void 0 ? { bankHolder: String(body.bankHolder).trim() } : {},
			...body.note !== void 0 ? { note: String(body.note).trim() } : {},
			...body.waNumber !== void 0 ? { waNumber: normalizeWA(String(body.waNumber)) || void 0 } : {},
			...body.waDisplay !== void 0 ? { waDisplay: String(body.waDisplay).trim() } : {},
			...body.reminderEnabled !== void 0 ? { reminderEnabled: Boolean(body.reminderEnabled) } : {},
			...body.digestEnabled !== void 0 ? { digestEnabled: Boolean(body.digestEnabled) } : {},
			...body.reorderEnabled !== void 0 ? { reorderEnabled: Boolean(body.reorderEnabled) } : {}
		});
		await storeRepo.addAudit(auth.actor, "SETTINGS_UPDATED", "pembayaran & wa", `${updated.bankName} ${updated.bankAccount}`);
		res.json({ settings: updated });
	});
	app.post("/api/admin/drive/verify", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const env = getEnv();
		if (!env.driveEnabled) return res.status(503).json({ error: "Google Drive belum diaktifkan. Atur kredensial & folder Drive terlebih dahulu." });
		const body = req.body ?? {};
		const url = String(body.url ?? "").trim();
		const rawFileId = String(body.fileId ?? "").trim();
		const orderCodeRaw = String(body.orderCode ?? "").trim();
		let fileId = rawFileId;
		if (!fileId && url) fileId = extractDriveFileId(url) || "";
		if (!fileId) return res.status(400).json({ error: "Tautan atau ID Google Drive tidak valid. Gunakan URL drive.google.com atau ID file langsung." });
		let orderCode = "";
		let expectedName = "";
		let expectedSummary = "";
		if (orderCodeRaw) {
			const normalized = normalizeCode(orderCodeRaw);
			const order = normalized ? await storeRepo.getOrderByCode(normalized) : null;
			if (!order) return res.status(404).json({ error: `Pesanan ${normalized || orderCodeRaw} tidak ditemukan.` });
			orderCode = order.code;
			expectedName = (order.file_name || "").trim();
			expectedSummary = (order.snapshot?.summary || "").toLowerCase();
		}
		try {
			const meta = await getDriveFileMeta(fileId);
			const checks = [];
			const inStudioFolder = Boolean(env.driveFolderId) && Array.isArray(meta.parents) && meta.parents.includes(env.driveFolderId);
			if (env.driveFolderId) checks.push({
				key: "folder",
				tone: inStudioFolder ? "ok" : "warn",
				message: inStudioFolder ? "Berada di folder studio yang dikonfigurasi." : "File berada di luar folder studio — periksa apakah ini benar file pelanggan."
			});
			if (expectedName) {
				const expected = expectedName.toLowerCase();
				const actual = meta.name.toLowerCase();
				const matches = actual === expected;
				const fuzzier = !matches && (actual.includes(expected.split(".")[0]) || expected.includes(actual.split(".")[0]));
				if (matches) checks.push({
					key: "name",
					tone: "ok",
					message: `Nama file cocok dengan catatan pesanan (${meta.name}).`
				});
				else if (fuzzier) checks.push({
					key: "name",
					tone: "warn",
					message: `Nama file mirip tetapi tidak identik: catatan "${expectedName}" vs Drive "${meta.name}".`
				});
				else checks.push({
					key: "name",
					tone: "bad",
					message: `Nama file tidak cocok: catatan "${expectedName}" vs Drive "${meta.name}".`
				});
			}
			const mime = (meta.mimeType || "").toLowerCase();
			const suspiciousMime = !mime || mime.includes("application/x-msdownload") || mime.includes("application/x-msdos-program") || mime.includes("application/x-sh") || mime.includes("application/x-exe");
			checks.push({
				key: "mime",
				tone: suspiciousMime ? "bad" : "ok",
				message: suspiciousMime ? `Tipe MIME mencurigakan: ${meta.mimeType}. Tolak & minta pelanggan mengirim ulang.` : `Tipe file: ${meta.mimeType || "tidak diketahui"}.`
			});
			if (meta.size <= 0) checks.push({
				key: "size",
				tone: "warn",
				message: "Ukuran file tercatat 0 byte — kemungkinan file kosong atau folder Drive."
			});
			else if (meta.size > 0xc800000) checks.push({
				key: "size",
				tone: "warn",
				message: `Ukuran file ${formatBytes(meta.size)} melebihi batas unggah studio (200 MB).`
			});
			else if (expectedSummary.includes("pdf") && mime !== "application/pdf") checks.push({
				key: "format",
				tone: "warn",
				message: `Pesanan tampak meminta PDF, tetapi file Drive bertipe ${meta.mimeType}.`
			});
			let tamperedHint = "";
			if (meta.createdTime && meta.modifiedTime) {
				const c = new Date(meta.createdTime).getTime();
				const m = new Date(meta.modifiedTime).getTime();
				if (Number.isFinite(c) && Number.isFinite(m) && m - c > 3e5) tamperedHint = `File dimodifikasi ${formatTimeAgo(m)} setelah dibuat — pastikan ini revisi yang dikehendaki.`;
			}
			if (tamperedHint) checks.push({
				key: "recency",
				tone: "warn",
				message: tamperedHint
			});
			const allOk = checks.every((c) => c.tone === "ok");
			const summary = checks.some((c) => c.tone === "bad") ? "Ditemukan catatan penting — tinjau dulu sebelum menerima pesanan." : allOk ? "Semua pemeriksaan lulus. File aman untuk dilanjutkan ke produksi." : "File dapat diterima dengan beberapa catatan minor.";
			await storeRepo.addAudit(auth.actor, "DRIVE_FILE_VERIFIED", orderCode || fileId, `${meta.name} · ${meta.mimeType} · ${formatBytes(meta.size)} · folder=${inStudioFolder ? "ok" : "luar"}`);
			res.json({
				ok: true,
				summary,
				orderCode: orderCode || null,
				fileId: meta.id,
				file: {
					id: meta.id,
					name: meta.name,
					mimeType: meta.mimeType,
					size: meta.size,
					sizeLabel: formatBytes(meta.size),
					webViewLink: meta.webViewLink,
					createdTime: meta.createdTime ?? null,
					modifiedTime: meta.modifiedTime ?? null,
					md5Checksum: meta.md5Checksum ?? null,
					version: meta.version ?? null,
					owners: meta.owners ?? [],
					parents: meta.parents ?? [],
					inStudioFolder
				},
				checks,
				checkedAt: (/* @__PURE__ */ new Date()).toISOString()
			});
		} catch (err) {
			res.status(502).json({ error: err instanceof Error ? err.message : "Gagal memverifikasi file di Google Drive." });
		}
	});
}
function formatBytes(bytes) {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
	const units = [
		"B",
		"KB",
		"MB",
		"GB",
		"TB"
	];
	let value = bytes;
	let unitIndex = 0;
	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}
	return `${value >= 10 || unitIndex === 0 ? Math.round(value) : value.toFixed(1)} ${units[unitIndex]}`;
}
function formatTimeAgo(ms) {
	const diff = Date.now() - ms;
	if (!Number.isFinite(diff) || diff <= 0) return "baru saja";
	const minutes = Math.floor(diff / 6e4);
	if (minutes < 1) return "baru saja";
	if (minutes < 60) return `${minutes} menit`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} jam`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days} hari`;
	const months = Math.floor(days / 30);
	if (months < 12) return `${months} bulan`;
	return `${Math.floor(months / 12)} tahun`;
}
// server/routes/push.ts
init_env();
init_store();
function asRecord(raw) {
	return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : null;
}
function parseSubscription(raw) {
	const body = asRecord(raw);
	const keys = asRecord(body?.keys);
	const endpoint = String(body?.endpoint ?? "").trim();
	const p256dh = String(keys?.p256dh ?? "").trim();
	const auth = String(keys?.auth ?? "").trim();
	if (!endpoint.startsWith("https://") || endpoint.length > 2048) return null;
	if (!/^[A-Za-z0-9_-]{20,512}$/.test(p256dh)) return null;
	if (!/^[A-Za-z0-9_-]{8,256}$/.test(auth)) return null;
	return {
		endpoint,
		p256dh,
		auth
	};
}
/** Admin lewat bearer token; pelanggan lewat sesi bertanda tangan (lalu jalur lama). */
function resolveCaller(req) {
	if (verifyAdminHeader(req).ok) return {
		role: "admin",
		wa: "",
		isAdmin: true
	};
	const wa = resolveCustomerCaller(req).wa;
	if (wa) return {
		role: "customer",
		wa,
		isAdmin: false
	};
	return {
		role: null,
		wa: "",
		isAdmin: false
	};
}
async function customerHasOrder(wa) {
	if (!wa) return false;
	return (await storeRepo.getOrdersByWa(wa).catch(logger.swallow([], {
		msg: "getOrdersByWa failed (push)",
		fields: { wa }
	}))).length > 0;
}
function deviceLabel(req) {
	return String(req.get("user-agent") ?? "").slice(0, 300);
}
function testPayload(title, body, url) {
	return {
		title,
		body,
		url,
		tag: "intorma-test",
		requireInteraction: false,
		data: {
			kind: "test",
			url
		}
	};
}
function pushRoutes(app) {
	app.get("/api/push/config", async (req, res) => {
		const env = getEnv();
		const state = await getPushConfigState();
		res.set("cache-control", "no-store");
		res.json({
			configured: state.configured,
			publicKey: state.publicKey,
			subjectHost: (() => {
				try {
					return new URL(env.siteUrl).hostname;
				} catch {
					return "";
				}
			})(),
			error: state.configured ? void 0 : state.error
		});
	});
	app.post("/api/push/subscribe", writeLimiter(), async (req, res) => {
		const caller = resolveCaller(req);
		if (!caller.role) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		if (!await isPushConfigured()) return res.status(503).json({ error: "Notifikasi tembus belum dikonfigurasi di server." });
		const parsed = parseSubscription(req.body);
		if (!parsed) return badRequest(res, "Data langganan notifikasi tidak valid.");
		if (caller.role === "customer") {
			if (!await customerHasOrder(caller.wa)) return unauthorized(res, "Nomor WhatsApp ini belum memiliki pesanan.");
		}
		const input = {
			...parsed,
			role: caller.role,
			customerWa: caller.role === "customer" ? caller.wa : null,
			userAgent: deviceLabel(req)
		};
		const saved = await storeRepo.savePushSubscription(input);
		const total = await storeRepo.countPushSubscriptions(caller.role).catch(logger.swallow(0, { msg: "countPushSubscriptions failed" }));
		res.json({
			ok: true,
			role: saved.role,
			customerWa: saved.customer_wa,
			configured: true,
			total
		});
	});
	app.delete("/api/push/subscribe", writeLimiter(), async (req, res) => {
		const caller = resolveCaller(req);
		if (!caller.role) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const parsed = parseSubscription(req.body);
		if (!parsed) return badRequest(res, "Data langganan notifikasi tidak valid.");
		const removed = await storeRepo.deletePushSubscription(parsed.endpoint, caller.role, caller.role === "customer" ? caller.wa : null);
		res.json({
			ok: true,
			removed
		});
	});
	app.post("/api/push/test", writeLimiter(), async (req, res) => {
		const caller = resolveCaller(req);
		if (!caller.role) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		if (!await isPushConfigured()) return res.status(503).json({ error: "Notifikasi tembus belum dikonfigurasi di server." });
		const records = await storeRepo.getPushSubscriptions(caller.role, caller.role === "customer" ? caller.wa : null).catch(logger.swallow([], { msg: "getPushSubscriptions failed (test)" }));
		if (records.length === 0) return res.status(409).json({ error: "Belum ada perangkat yang berlangganan. Aktifkan dulu notifikasi ini." });
		const orderCode = caller.role === "customer" ? (await storeRepo.getOrdersByWa(caller.wa).catch(logger.swallow([], { msg: "getOrdersByWa failed (push test)" })))[0]?.code : "";
		const url = caller.role === "admin" ? "/admin/pesanan" : orderCode && isValidCode(orderCode) ? `/lacak/${orderCode}` : "/portal";
		const result = await deliverPush(records, testPayload("Notifikasi tembus aktif", caller.role === "admin" ? "Pesanan baru akan muncul di layar perangkat ini meski aplikasi sedang ditutup." : "Kabar pesanan akan sampai ke perangkat ini meski aplikasi sedang ditutup.", url));
		if (result.deadEndpoints?.length) await Promise.all(result.deadEndpoints.map((endpoint) => storeRepo.deletePushSubscription(endpoint).catch(() => 0)));
		if (result.sent === 0) return res.status(502).json({ error: result.error || "Layanan push menolak pengiriman. Coba aktifkan ulang notifikasi." });
		res.json({
			ok: true,
			sent: result.sent,
			failed: result.failed
		});
	});
}
// server/routes/inbox.ts
init_store();
function mountInboxRoutes(app) {
	app.get("/api/inbox", customerLookupLimiter(), async (req, res) => {
		const isAdmin = verifyAdminHeader(req).ok;
		const wa = (isAdmin ? {
			wa: "",
			via: "session"
		} : resolveCustomerCaller(req)).wa;
		if (!isAdmin && !wa) return res.status(403).json({ error: "Akses ditolak: tanpa identitas customer atau admin." });
		const viewer = isAdmin ? "studio" : "customer";
		const threads = await storeRepo.listInboxThreads(viewer, { wa: isAdmin ? void 0 : wa }).catch(logger.swallow([], {
			msg: "listInboxThreads failed",
			fields: { viewer }
		}));
		const totalUnread = threads.reduce((sum, thread) => sum + thread.unread, 0);
		res.set("cache-control", "no-store");
		res.json({
			viewer,
			threads,
			totalUnread
		});
	});
}
function resolveChatCaller(req) {
	const admin = verifyAdminHeader(req);
	if (admin.ok) return {
		role: "admin",
		ref: "studio",
		actor: admin.actor,
		isAdmin: true
	};
	const wa = normalizeWA(String(req.get("x-customer-wa") ?? ""));
	if (!wa) return null;
	return {
		role: "customer",
		ref: wa,
		actor: wa,
		isAdmin: false
	};
}
function isConversationId(value) {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ""));
}
init_messages();
init_env();
init_store();
var MAX_CLIENT_MESSAGE_ID = 80;
/** Pola kode upload (lihat routes/drive.ts: `u` + sesi + timestamp base36). */
var ATTACHMENT_CODE_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;
/**
* Tambahkan URL bertanda tangan pada metadata lampiran.
*
* Kode upload bukan rahasia (mudah ditebak), jadi unduhan harus lewat
* `?t=<HMAC>`; identitas pemanggil tidak dipakai untuk menyusun tautan ini
* karena penerima cukup menjadi anggota percakapan untuk membacanya.
*/
function withAttachmentUrl(message, conversationWa) {
	if (!message.attachment) return message;
	const code = message.attachment.code;
	if (code.startsWith("wamedia-") && conversationWa) {
		const waMsgId = code.slice(8);
		const cleanWa = normalizeWA(conversationWa);
		if (cleanWa && waMsgId) return {
			...message,
			attachment: {
				...message.attachment,
				url: `/api/chat/wa/media/${cleanWa}/${encodeURIComponent(waMsgId)}?t=${waMediaAccessToken(cleanWa, waMsgId)}`
			}
		};
	}
	return {
		...message,
		attachment: {
			...message.attachment,
			url: `/api/upload/${code}?t=${uploadFileAccessToken(code)}`
		}
	};
}
function waAttachmentFromGowaMsg(msg) {
	const mt = String(msg.mediaType ?? "").trim().toLowerCase();
	if (!mt || mt === "call" || mt === "location" || mt === "contact" || mt === "vcard") return null;
	const cleanId = msg.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56);
	if (!cleanId) return null;
	return {
		code: `wamedia-${cleanId}`,
		name: defaultFilenameForWaMedia(mt, msg.filename),
		mime: mimeFromWaMediaType(mt, msg.filename),
		size: Math.max(0, Number(msg.fileLength ?? 0) || 0)
	};
}
function captionBodyForGowaMsg(content, hasAttachment) {
	if (!hasAttachment) return content;
	return /^\[(Gambar|Video|Dokumen|Pesan suara|Stiker|Media) WhatsApp/.test(content.trim()) ? "" : content;
}
function parseLimit$1(raw, fallback) {
	const value = Number(raw);
	return Number.isFinite(value) ? Math.max(1, Math.min(60, Math.floor(value))) : fallback;
}
async function ownedConversation(caller, id) {
	if (!isConversationId(id)) return null;
	const conversation = await storeRepo.getChatConversation(id);
	if (!conversation) return null;
	if (caller.role === "customer" && conversation.customer_wa !== caller.ref) return null;
	return conversation;
}
async function displayNameFor(caller) {
	if (caller.role === "admin") return caller.actor ? `Studio · ${caller.actor}` : "Studio in.torma";
	return (await storeRepo.getCustomerProfile(caller.ref).catch(() => null))?.name || "Pelanggan";
}
function waAvatarProxyUrl(wa) {
	const env = getEnv();
	const clean = normalizeWA(wa);
	if (!clean || env.waProvider !== "gowa" || !env.waConfigured) return void 0;
	return `/api/chat/wa/avatar/${clean}?t=${waAvatarAccessToken(clean)}`;
}
function enrichConversationWithContact(conversation, contactMap, isAdmin) {
	const wa = normalizeWA(conversation.customer_wa);
	const contact = contactMap.get(wa);
	const waName = cleanWaDisplayName(contact?.display_name);
	const resolvedName = isPlaceholderCustomerName(conversation.customer_name) && waName ? waName : conversation.customer_name;
	return {
		...conversation,
		customer_name: resolvedName,
		...waName ? { wa_name: waName } : {},
		...isAdmin ? { avatar_url: waAvatarProxyUrl(wa) } : {},
		...isAdmin && contact?.last_seen_at ? { last_seen_at: contact.last_seen_at } : {},
		...isAdmin && contact?.presence_state ? { presence_state: contact.presence_state } : {},
		...isAdmin && contact?.presence_updated_at ? { presence_updated_at: contact.presence_updated_at } : {}
	};
}
function safeWaMessageClientId(rawId) {
	const clean = rawId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 72);
	if (!clean) return null;
	const candidate = `wa-${clean}`;
	return candidate.length >= 8 ? candidate : null;
}
async function sendChatPush(conversation, recipient, senderName, body) {
	if (!(await storeRepo.getNotificationPreferences(recipient.role, recipient.ref)).push_enabled) return;
	const records = await storeRepo.getPushSubscriptions(recipient.role, recipient.role === "customer" ? recipient.ref : null).catch(logger.swallow([], { msg: "getPushSubscriptions failed (chat)" }));
	if (records.length === 0) return;
	const isAdminRecipient = recipient.role === "admin";
	const result = await deliverPush(records, {
		title: isAdminRecipient ? `Pesan baru dari ${senderName}` : "Pesan baru dari in.torma",
		body: messageSnippet(body, 140),
		url: isAdminRecipient ? `/admin/pesan?chat=${conversation.id}` : `/chat/${conversation.id}`,
		tag: `chat-${conversation.id}`,
		data: {
			kind: "chat",
			conversationId: conversation.id
		}
	});
	if (result.deadEndpoints?.length) await Promise.all(result.deadEndpoints.map((endpoint) => storeRepo.deletePushSubscription(endpoint).catch(() => 0)));
}
function mountChatRoutes(app) {
	app.get("/api/chat/conversations", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		await storeRepo.syncOrderMessagesToChat(caller.role === "customer" ? { wa: caller.ref } : void 0).catch(logger.swallow(0, { msg: "syncOrderMessagesToChat failed (list conversations)" }));
		const conversations = await storeRepo.listChatConversations({
			role: caller.role,
			ref: caller.ref
		});
		const contacts = caller.role === "admin" ? await storeRepo.listWaContacts("", 1e3).catch(() => []) : [];
		const contactMap = new Map(contacts.map((c) => [c.wa, c]));
		res.set("cache-control", "no-store");
		res.json({ conversations: conversations.map((c) => enrichConversationWithContact(c, contactMap, caller.role === "admin")) });
	});
	app.get("/api/chat/wa/avatar/:wa", async (req, res) => {
		const wa = normalizeWA(String(req.params.wa ?? ""));
		if (!wa || !verifyWaAvatarAccessToken(wa, req.query.t)) return res.status(403).end();
		const avatar = await fetchGowaAvatarImage(wa, req.query.full === "1" || req.query.full === "true");
		if (!avatar.ok || !avatar.body) {
			res.set("cache-control", "private, max-age=300");
			return res.status(404).end();
		}
		res.set("content-type", avatar.contentType || "image/jpeg");
		res.set("cache-control", "private, max-age=3600");
		return res.status(200).send(avatar.body);
	});
	app.get("/api/chat/wa/status-media/:waMessageId", async (req, res) => {
		const waMessageId = String(req.params.waMessageId ?? "").trim();
		if (!waMessageId || !verifyWaStatusMediaAccessToken(waMessageId, req.query.t)) return res.status(403).end();
		const media = await fetchGowaMessageMedia("status@broadcast", waMessageId);
		if (!media.ok || !media.body) {
			res.set("cache-control", "private, max-age=60");
			return res.status(media.status === 404 ? 404 : 502).end();
		}
		res.set("content-type", media.contentType || "application/octet-stream");
		res.set("cache-control", "private, max-age=3600");
		return res.status(200).send(media.body);
	});
	app.get("/api/chat/wa/statuses", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat melihat Snap WhatsApp.");
		const [statuses, contacts] = await Promise.all([storeRepo.listWaStatuses(), storeRepo.listWaContacts("", 1e3).catch(() => [])]);
		const contactMap = new Map(contacts.map((c) => [c.wa, c]));
		res.set("cache-control", "no-store");
		res.json({ statuses: statuses.map((s) => {
			const contact = s.author_wa ? contactMap.get(normalizeWA(s.author_wa)) : void 0;
			const resolvedName = s.is_own ? s.author_name || "Studio in.torma" : cleanWaDisplayName(contact?.display_name) || s.author_name || (s.author_wa ? `+${s.author_wa}` : "Kontak WA");
			return {
				id: s.id,
				author_wa: s.author_wa,
				author_name: resolvedName,
				...s.author_wa && !s.is_own ? { author_avatar_url: waAvatarProxyUrl(s.author_wa) } : {},
				is_own: s.is_own,
				media_kind: s.media_kind,
				body: s.body,
				bg_color: s.bg_color,
				text_color: s.text_color,
				media_url: s.media_data || s.media_url,
				media_mime: s.media_mime,
				viewers: s.viewers.map((v) => {
					const vc = contactMap.get(normalizeWA(v.wa));
					return {
						wa: v.wa,
						name: cleanWaDisplayName(vc?.display_name) || v.name || `+${v.wa}`,
						...waAvatarProxyUrl(v.wa) ? { avatar_url: waAvatarProxyUrl(v.wa) } : {},
						viewed_at: v.viewed_at
					};
				}),
				created_at: s.created_at,
				expires_at: s.expires_at
			};
		}) });
	});
	app.post("/api/chat/wa/statuses", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat membuat Snap WhatsApp.");
		const kind = String(req.body?.kind ?? "text").trim();
		if (![
			"text",
			"image",
			"video",
			"audio"
		].includes(kind)) return badRequest(res, "Jenis Snap tidak valid.");
		let statusId = `st-${Date.now()}`;
		let bodyText = "";
		let bgColor = "#111b21";
		let textColor = "#ffffff";
		let mediaMime = "";
		let mediaData = null;
		if (kind === "text") {
			bodyText = String(req.body?.text ?? "").trim().slice(0, 700);
			if (!bodyText) return badRequest(res, "Teks Snap wajib diisi.");
			bgColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.backgroundColor ?? "") ? String(req.body.backgroundColor) : "#111b21";
			textColor = /^#[0-9a-fA-F]{6}$/.test(req.body?.textColor ?? "") ? String(req.body.textColor) : "#ffffff";
			const sent = await sendGowaTextStatus({
				text: bodyText,
				backgroundColor: bgColor,
				textColor
			});
			if (!sent.ok) return res.status(422).json({
				ok: false,
				error: sent.error
			});
			if (sent.messageId) statusId = sent.messageId;
		} else {
			const rawBase64 = String(req.body?.base64 ?? "").trim();
			const filename = String(req.body?.filename ?? "snap").trim().slice(0, 140) || "snap";
			mediaMime = String(req.body?.mime ?? "application/octet-stream").trim().slice(0, 120);
			bodyText = String(req.body?.caption ?? "").trim().slice(0, 700);
			if (!rawBase64) return badRequest(res, "Berkas Snap tidak ditemukan.");
			const cleanB64 = rawBase64.includes(",") ? rawBase64.slice(rawBase64.indexOf(",") + 1) : rawBase64;
			const buffer = Buffer.from(cleanB64, "base64");
			if (buffer.length === 0 || buffer.length > 3670016) return badRequest(res, "Ukuran media Snap maksimal 3,5 MB.");
			const sent = await sendGowaMediaBuffer({
				to: "status@broadcast",
				kind,
				buffer,
				filename,
				mime: mediaMime,
				caption: bodyText
			});
			if (!sent.ok) return res.status(422).json({
				ok: false,
				error: sent.error
			});
			if (sent.messageId) statusId = sent.messageId;
			if (buffer.length <= 2306867.2) mediaData = `data:${mediaMime || "application/octet-stream"};base64,${cleanB64}`;
		}
		const saved = await storeRepo.upsertWaStatus({
			id: statusId,
			authorWa: "",
			authorName: "Studio in.torma",
			isOwn: true,
			mediaKind: kind,
			body: bodyText,
			bgColor,
			textColor,
			mediaMime,
			mediaData
		});
		res.status(201).json({
			ok: true,
			status: {
				id: saved.id,
				author_wa: saved.author_wa,
				author_name: saved.author_name,
				is_own: saved.is_own,
				media_kind: saved.media_kind,
				body: saved.body,
				bg_color: saved.bg_color,
				text_color: saved.text_color,
				media_url: saved.media_data || saved.media_url,
				media_mime: saved.media_mime,
				viewers: [],
				created_at: saved.created_at,
				expires_at: saved.expires_at
			}
		});
	});
	app.delete("/api/chat/wa/statuses/:id", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat menghapus Snap WhatsApp.");
		const id = String(req.params.id ?? "").trim();
		const existing = await storeRepo.getWaStatus(id);
		if (!existing) return notFound(res, "Snap tidak ditemukan.");
		if (existing.is_own) await revokeGowaStatus(id).catch(() => void 0);
		await storeRepo.deleteWaStatus(id);
		res.json({ ok: true });
	});
	app.get("/api/chat/wa/media/:wa/:waMessageId", async (req, res) => {
		const wa = normalizeWA(String(req.params.wa ?? ""));
		const waMessageId = String(req.params.waMessageId ?? "").trim();
		if (!wa || !waMessageId || !verifyWaMediaAccessToken(wa, waMessageId, req.query.t)) return res.status(403).end();
		const media = await fetchGowaMessageMedia(wa, waMessageId);
		if (!media.ok || !media.body) {
			res.set("cache-control", "private, max-age=60");
			return res.status(media.status === 404 ? 404 : 502).end();
		}
		const ct = media.contentType || "application/octet-stream";
		const previewable = ct.startsWith("image/") || ct.startsWith("video/") || ct.startsWith("audio/") || ct === "application/pdf";
		res.set("content-type", ct);
		if (media.filename) {
			const safeName = media.filename.replace(/["\\\r\n]/g, "_");
			res.set("content-disposition", `${previewable ? "inline" : "attachment"}; filename="${safeName}"`);
		}
		res.set("cache-control", "private, max-age=3600");
		return res.status(200).send(media.body);
	});
	app.post("/api/chat/conversations/:id/wa-media", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengirim media WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const rawBase64 = String(req.body?.base64 ?? "").trim();
		const filename = String(req.body?.filename ?? "media").trim().slice(0, 140) || "media";
		const mime = String(req.body?.mime ?? "application/octet-stream").trim().slice(0, 120);
		const caption = normalizeMessageBody(req.body?.caption ?? "").slice(0, 1e3);
		const replyMessageId = String(req.body?.replyMessageId ?? "").trim() || void 0;
		if (!rawBase64) return badRequest(res, "Data berkas tidak ditemukan.");
		const cleanB64 = rawBase64.includes(",") ? rawBase64.slice(rawBase64.indexOf(",") + 1) : rawBase64;
		const buffer = Buffer.from(cleanB64, "base64");
		if (buffer.length === 0 || buffer.length > 3670016) return badRequest(res, "Ukuran media langsung maksimal 3,5 MB (gunakan Google Drive untuk file besar).");
		const forcedSticker = Boolean(req.body?.asSticker);
		const ptt = Boolean(req.body?.ptt);
		const kind = forcedSticker && mime.startsWith("image/") ? "sticker" : mime.startsWith("image/") ? "image" : mime.startsWith("video/") ? "video" : mime.startsWith("audio/") ? "audio" : "document";
		const sent = await sendGowaMediaBuffer({
			to: conversation.customer_wa,
			kind,
			buffer,
			filename,
			mime,
			caption,
			replyMessageId,
			ptt
		});
		if (!sent.ok) return res.status(422).json({
			ok: false,
			error: sent.error || "Gagal mengirim media ke WhatsApp."
		});
		const waId = (sent.messageId || `out-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56);
		const created = await storeRepo.createChatMessage({
			conversationId: conversation.id,
			sender: "studio",
			senderName: await displayNameFor(caller),
			body: caption,
			clientMessageId: `wa-${waId}`,
			attachment: {
				code: `wamedia-${waId}`,
				name: filename,
				mime,
				size: buffer.length
			}
		});
		res.status(201).json({
			ok: true,
			message: withAttachmentUrl(created.message, conversation.customer_wa)
		});
	});
	app.post("/api/chat/conversations/:id/wa-contact", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengirim kontak WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const contactName = String(req.body?.contactName ?? "").trim().slice(0, 80);
		const contactPhone = normalizeWA(String(req.body?.contactPhone ?? ""));
		if (!contactName || !contactPhone) return badRequest(res, "Nama dan nomor kontak wajib diisi.");
		const sent = await sendGowaContact(conversation.customer_wa, contactName, contactPhone);
		if (!sent.ok) return res.status(422).json({
			ok: false,
			error: sent.error
		});
		const waId = (sent.messageId || `cnt-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56);
		const created = await storeRepo.createChatMessage({
			conversationId: conversation.id,
			sender: "studio",
			senderName: await displayNameFor(caller),
			body: `Kontak: ${contactName} (+${contactPhone})`,
			clientMessageId: `wa-${waId}`
		});
		res.status(201).json({
			ok: true,
			message: created.message
		});
	});
	app.post("/api/chat/conversations/:id/wa-poll", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengirim polling WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const question = String(req.body?.question ?? "").trim().slice(0, 255);
		const options = Array.isArray(req.body?.options) ? req.body.options.map((o) => String(o ?? "").trim().slice(0, 100)).filter(Boolean).slice(0, 12) : [];
		const maxAnswer = Number(req.body?.maxAnswer ?? 1) || 1;
		if (!question || options.length < 2) return badRequest(res, "Pertanyaan & minimal 2 opsi wajib diisi.");
		const sent = await sendGowaPoll(conversation.customer_wa, question, options, maxAnswer);
		if (!sent.ok) return res.status(422).json({
			ok: false,
			error: sent.error
		});
		const waId = (sent.messageId || `poll-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56);
		const summary = `Polling: ${question}\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}`;
		const created = await storeRepo.createChatMessage({
			conversationId: conversation.id,
			sender: "studio",
			senderName: await displayNameFor(caller),
			body: summary,
			clientMessageId: `wa-${waId}`
		});
		res.status(201).json({
			ok: true,
			message: created.message
		});
	});
	app.post("/api/chat/conversations/:id/wa-location", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengirim lokasi WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const latitude = String(req.body?.latitude ?? "").trim();
		const longitude = String(req.body?.longitude ?? "").trim();
		const name = String(req.body?.name ?? "").trim().slice(0, 120);
		const address = String(req.body?.address ?? "").trim().slice(0, 240);
		if (!latitude || !longitude) return badRequest(res, "Koordinat lokasi tidak valid.");
		const sent = await sendGowaLocation(conversation.customer_wa, latitude, longitude, name, address);
		if (!sent.ok) return res.status(422).json({
			ok: false,
			error: sent.error
		});
		const waId = (sent.messageId || `loc-${Date.now()}`).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 56);
		const body = `Lokasi${name ? `: ${name}` : ""}${address ? `\n${address}` : ""}\nhttps://maps.google.com/?q=${latitude},${longitude}`;
		const created = await storeRepo.createChatMessage({
			conversationId: conversation.id,
			sender: "studio",
			senderName: await displayNameFor(caller),
			body,
			clientMessageId: `wa-${waId}`
		});
		res.status(201).json({
			ok: true,
			message: created.message
		});
	});
	app.post("/api/chat/conversations/:id/typing", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return res.json({ ok: false });
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return res.json({ ok: false });
		const raw = String(req.body?.action ?? "start");
		const action = raw === "stop" ? "stop" : raw === "recording" ? "recording" : "start";
		const ok = await sendGowaChatPresence(conversation.customer_wa, action).catch(() => false);
		res.json({ ok });
	});
	app.get("/api/chat/wa/contacts", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengakses kontak WhatsApp.");
		const q = typeof req.query.q === "string" ? req.query.q.slice(0, 80) : "";
		const contacts = await storeRepo.listWaContacts(q, 500);
		res.set("cache-control", "no-store");
		res.json({ contacts: contacts.map((c) => ({
			...c,
			avatar_url: waAvatarProxyUrl(c.wa)
		})) });
	});
	app.post("/api/chat/wa/sync", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat menyinkronkan WhatsApp.");
		const env = getEnv();
		if (env.waProvider !== "gowa" || !env.waConfigured) return res.status(422).json({
			ok: false,
			error: "Gateway GoWA belum aktif di environment server."
		});
		const includeMessages = req.body?.includeMessages !== false;
		const warnings = [];
		let contactsSynced = 0;
		let chatsSynced = 0;
		let namesRepaired = 0;
		let messagesImported = 0;
		const [contactsRes, chatsRes] = await Promise.all([fetchGowaContactsDetailed(500), fetchGowaChats(100)]);
		const upsertItems = [];
		if (contactsRes.ok) {
			for (const c of contactsRes.contacts) upsertItems.push({
				wa: c.wa,
				jid: c.jid,
				displayName: c.displayName,
				fullName: c.fullName,
				pushName: c.pushName,
				businessName: c.businessName
			});
			contactsSynced = contactsRes.contacts.length;
		} else if (contactsRes.error) warnings.push(`Kontak GoWA: ${contactsRes.error}`);
		if (chatsRes.ok) for (const chat of chatsRes.chats) upsertItems.push({
			wa: chat.wa,
			jid: chat.jid,
			displayName: chat.name,
			archived: chat.archived
		});
		else if (chatsRes.error) warnings.push(`Daftar chat GoWA: ${chatsRes.error}`);
		if (upsertItems.length > 0) {
			const upserted = await storeRepo.upsertWaContacts(upsertItems);
			namesRepaired += upserted.namesRepaired;
		}
		const syncedContacts = await storeRepo.listWaContacts("", 1e3).catch(() => []);
		const contactMap = new Map(syncedContacts.map((c) => [c.wa, c]));
		const unresolved = (await storeRepo.listChatConversations({
			role: "admin",
			ref: "studio"
		}, 200)).filter((c) => isPlaceholderCustomerName(c.customer_name) && !contactMap.get(c.customer_wa)?.display_name).slice(0, 10);
		for (const conv of unresolved) {
			const info = await fetchGowaUserInfo(conv.customer_wa);
			if (info.ok && info.name) {
				const up = await storeRepo.upsertWaContacts([{
					wa: conv.customer_wa,
					jid: `${conv.customer_wa}@s.whatsapp.net`,
					displayName: info.name,
					businessName: info.verifiedName
				}]);
				namesRepaired += up.namesRepaired;
				contactMap.set(conv.customer_wa, {
					wa: conv.customer_wa,
					jid: `${conv.customer_wa}@s.whatsapp.net`,
					display_name: info.name,
					full_name: "",
					push_name: "",
					business_name: info.verifiedName,
					archived: false,
					updated_at: (/* @__PURE__ */ new Date()).toISOString()
				});
			}
		}
		if (chatsRes.ok) {
			const targets = chatsRes.chats.slice(0, 25);
			for (const chat of targets) {
				const profile = await storeRepo.getCustomerProfile(chat.wa).catch(() => null);
				const contactName = cleanWaDisplayName(contactMap.get(chat.wa)?.display_name);
				const name = cleanWaDisplayName(profile?.name) || contactName || chat.name || "";
				const conv = await storeRepo.getOrCreateChatConversation({
					customerWa: chat.wa,
					customerName: name,
					subject: "WhatsApp"
				});
				if (chat.archived) await storeRepo.upsertWaChatMeta(conv.id, { archived: true }).catch(() => void 0);
				chatsSynced += 1;
				if (includeMessages && chatsSynced <= 12) {
					const hist = await fetchGowaChatMessages(chat.jid || chat.wa, 25, 0);
					if (!hist.ok) continue;
					if (hist.chatName && isPlaceholderCustomerName(conv.customer_name)) {
						await storeRepo.upsertWaContacts([{
							wa: chat.wa,
							jid: chat.jid,
							displayName: hist.chatName
						}]);
						namesRepaired += 1;
					}
					const ordered = [...hist.messages].reverse();
					for (const msg of ordered) {
						const clientId = safeWaMessageClientId(msg.id);
						const waAtt = waAttachmentFromGowaMsg(msg);
						const senderName = msg.isFromMe ? "Studio (WhatsApp)" : cleanWaDisplayName(msg.senderDisplayName) || name || `+${chat.wa}`;
						if ((await storeRepo.createChatMessage({
							conversationId: conv.id,
							sender: msg.isFromMe ? "studio" : "customer",
							senderName,
							body: captionBodyForGowaMsg(msg.content, Boolean(waAtt)),
							clientMessageId: clientId,
							createdAt: msg.timestamp || null,
							attachment: waAtt
						})).created) messagesImported += 1;
						else if (waAtt && clientId) await storeRepo.backfillChatMessageAttachment(conv.id, clientId, waAtt).catch(() => false);
					}
				}
			}
		}
		res.json({
			ok: true,
			contactsSynced,
			chatsSynced,
			namesRepaired,
			messagesImported,
			warnings
		});
	});
	app.post("/api/chat/conversations/:id/wa-sync", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat menyinkronkan riwayat WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const env = getEnv();
		if (env.waProvider !== "gowa" || !env.waConfigured) return res.status(422).json({
			ok: false,
			error: "Gateway GoWA belum aktif."
		});
		const [hist, info] = await Promise.all([fetchGowaChatMessages(conversation.customer_wa, 60, 0), fetchGowaUserInfo(conversation.customer_wa)]);
		const resolvedName = cleanWaDisplayName(info.name) || cleanWaDisplayName(hist.chatName);
		if (resolvedName) {
			await storeRepo.upsertWaContacts([{
				wa: conversation.customer_wa,
				jid: `${conversation.customer_wa}@s.whatsapp.net`,
				displayName: resolvedName,
				businessName: info.verifiedName
			}]);
			if (isPlaceholderCustomerName(conversation.customer_name)) await storeRepo.updateChatConversation(conversation.id, { customerName: resolvedName });
		}
		let imported = 0;
		if (hist.ok) {
			const ordered = [...hist.messages].reverse();
			for (const msg of ordered) {
				const clientId = safeWaMessageClientId(msg.id);
				const waAtt = waAttachmentFromGowaMsg(msg);
				const senderName = msg.isFromMe ? "Studio (WhatsApp)" : cleanWaDisplayName(msg.senderDisplayName) || resolvedName || (isPlaceholderCustomerName(conversation.customer_name) ? `+${conversation.customer_wa}` : conversation.customer_name);
				if ((await storeRepo.createChatMessage({
					conversationId: conversation.id,
					sender: msg.isFromMe ? "studio" : "customer",
					senderName,
					body: captionBodyForGowaMsg(msg.content, Boolean(waAtt)),
					clientMessageId: clientId,
					createdAt: msg.timestamp || null,
					attachment: waAtt
				})).created) imported += 1;
				else if (waAtt && clientId) await storeRepo.backfillChatMessageAttachment(conversation.id, clientId, waAtt).catch(() => false);
			}
		}
		res.json({
			ok: hist.ok || info.ok,
			imported,
			name: resolvedName || conversation.customer_name,
			error: !hist.ok ? hist.error : void 0
		});
	});
	app.post("/api/chat/conversations/:id/wa-react", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengirim reaksi WhatsApp.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const waMessageId = String(req.body?.waMessageId ?? "").trim();
		const messageId = String(req.body?.messageId ?? "").trim();
		const emoji = String(req.body?.emoji ?? "").trim().slice(0, 8);
		if (!waMessageId && !messageId) return badRequest(res, "ID pesan tidak valid.");
		if (messageId) await storeRepo.upsertMessageMeta({
			messageId,
			conversationId: conversation.id,
			waMessageId,
			reaction: emoji
		}).catch(() => void 0);
		if (waMessageId) {
			const env = getEnv();
			if (env.waProvider === "gowa" && env.waConfigured) {
				const reacted = await reactGowaMessage(waMessageId, conversation.customer_wa, emoji);
				if (!reacted.ok) return res.status(422).json({
					ok: false,
					error: reacted.error
				});
			}
		}
		res.json({
			ok: true,
			reaction: emoji
		});
	});
	app.patch("/api/chat/conversations/:id/messages/:messageId", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const messageId = String(req.params.messageId ?? "").trim();
		const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
		if (!existing) return notFound(res, "Pesan tidak ditemukan.");
		const ownRole = caller.role === "admin" ? "studio" : "customer";
		if (existing.sender !== ownRole) return forbidden(res, "Hanya dapat mengedit pesan milik sendiri.");
		const body = normalizeMessageBody(req.body?.body);
		const bodyError = messageBodyError(body);
		if (bodyError) return badRequest(res, bodyError);
		const updated = await storeRepo.editChatMessage(conversation.id, messageId, body);
		if (!updated) return notFound(res, "Pesan tidak dapat diedit.");
		const waId = existing.client_message_id?.startsWith("wa-") ? existing.client_message_id.slice(3) : "";
		if (waId && caller.role === "admin") editGowaMessage(waId, conversation.customer_wa, body).catch(() => void 0);
		res.json({
			ok: true,
			message: withAttachmentUrl(updated)
		});
	});
	app.delete("/api/chat/conversations/:id/messages/:messageId", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const messageId = String(req.params.messageId ?? "").trim();
		const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
		if (!existing) return notFound(res, "Pesan tidak ditemukan.");
		const ownRole = caller.role === "admin" ? "studio" : "customer";
		if (caller.role !== "admin" && existing.sender !== ownRole) return forbidden(res, "Hanya dapat menghapus pesan milik sendiri.");
		const deleted = await storeRepo.deleteChatMessage(conversation.id, messageId);
		if (!deleted) return notFound(res, "Pesan tidak ditemukan.");
		const waId = existing.client_message_id?.startsWith("wa-") ? existing.client_message_id.slice(3) : "";
		const forEveryone = req.query.forEveryone === "1" && existing.sender === ownRole;
		if (waId && caller.role === "admin") {
			if (forEveryone) revokeGowaMessage(waId, conversation.customer_wa).catch(() => void 0);
			else deleteGowaMessageForMe(waId, conversation.customer_wa).catch(() => void 0);
		}
		res.json({
			ok: true,
			message: withAttachmentUrl(deleted)
		});
	});
	app.post("/api/chat/conversations/:id/messages/:messageId/meta", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const messageId = String(req.params.messageId ?? "").trim();
		const existing = await storeRepo.getChatMessageById(conversation.id, messageId);
		if (!existing) return notFound(res, "Pesan tidak ditemukan.");
		const waId = existing.client_message_id?.startsWith("wa-") ? existing.client_message_id.slice(3) : "";
		const starred = typeof req.body?.starred === "boolean" ? req.body.starred : void 0;
		const pinned = typeof req.body?.pinned === "boolean" ? req.body.pinned : void 0;
		const meta = await storeRepo.upsertMessageMeta({
			messageId,
			conversationId: conversation.id,
			waMessageId: waId,
			starred,
			pinned
		});
		if (waId && caller.role === "admin") {
			if (starred !== void 0) starGowaMessage(waId, conversation.customer_wa, starred).catch(() => void 0);
			if (pinned !== void 0) pinGowaMessage(waId, conversation.customer_wa, pinned).catch(() => void 0);
		}
		res.json({
			ok: true,
			meta
		});
	});
	app.post("/api/chat/conversations/:id/messages/:messageId/forward", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat meneruskan pesan.");
		const source = await ownedConversation(caller, String(req.params.id));
		if (!source) return notFound(res, "Percakapan asal tidak ditemukan.");
		const messageId = String(req.params.messageId ?? "").trim();
		const existing = await storeRepo.getChatMessageById(source.id, messageId);
		if (!existing || existing.deleted_at) return notFound(res, "Pesan tidak ditemukan.");
		const target = await ownedConversation(caller, String(req.body?.targetConversationId ?? "").trim());
		if (!target) return notFound(res, "Percakapan tujuan tidak ditemukan.");
		const text = existing.body || (existing.attachment ? `Lampiran: ${existing.attachment.name}` : "");
		if (!text) return badRequest(res, "Pesan kosong tidak dapat diteruskan.");
		const forwarded = await storeRepo.createChatMessage({
			conversationId: target.id,
			sender: "studio",
			senderName: await displayNameFor(caller),
			body: text,
			clientMessageId: `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
			attachment: existing.attachment
		});
		const env = getEnv();
		if (env.waProvider === "gowa" && env.waConfigured) {
			const waId = existing.client_message_id?.startsWith("wa-") ? existing.client_message_id.slice(3) : "";
			if (waId) {
				if (!(await forwardGowaMessage(waId, target.customer_wa)).ok) sendWhatsAppMessage(target.customer_wa, text).catch(() => void 0);
			} else sendWhatsAppMessage(target.customer_wa, text).catch(() => void 0);
		}
		res.status(201).json({
			ok: true,
			message: withAttachmentUrl(forwarded.message)
		});
	});
	app.patch("/api/chat/conversations/:id", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengubah percakapan.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const customerName = typeof req.body?.customerName === "string" ? req.body.customerName.trim().slice(0, 80) : void 0;
		const status = req.body?.status === "open" || req.body?.status === "closed" ? req.body.status : void 0;
		const updated = await storeRepo.updateChatConversation(conversation.id, {
			customerName,
			status
		});
		if (!updated) return notFound(res, "Percakapan tidak ditemukan.");
		if (customerName && !isPlaceholderCustomerName(customerName)) await storeRepo.upsertWaContacts([{
			wa: updated.customer_wa,
			jid: `${updated.customer_wa}@s.whatsapp.net`,
			fullName: customerName,
			displayName: customerName
		}]).catch(() => void 0);
		const summary = await storeRepo.getChatConversationSummary(updated.id, {
			role: caller.role,
			ref: caller.ref
		});
		const contacts = await storeRepo.listWaContacts(updated.customer_wa, 5).catch(() => []);
		res.json({ conversation: summary ? enrichConversationWithContact(summary, new Map(contacts.map((c) => [c.wa, c])), true) : null });
	});
	app.get("/api/chat/unread", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const unread = await storeRepo.getUnreadTotals(caller.role, caller.ref);
		res.set("cache-control", "no-store");
		res.json({
			total: unread.total,
			chat: unread.chat,
			order: unread.order
		});
	});
	app.post("/api/chat/conversations", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const requestedWa = caller.role === "admin" ? normalizeWA(String(req.body?.customerWa ?? "")) : caller.ref;
		if (!requestedWa) return badRequest(res, "Nomor WhatsApp pelanggan tidak valid.");
		if (caller.role === "customer" && requestedWa !== caller.ref) return forbidden(res, "Tidak dapat membuka percakapan pelanggan lain.");
		const profile = await storeRepo.getCustomerProfile(requestedWa).catch(() => null);
		if (caller.role === "customer" && !profile) return notFound(res, "Pelanggan dengan nomor ini belum memiliki pesanan.");
		const waContact = caller.role === "admin" ? await storeRepo.getWaContact(requestedWa).catch(() => null) : null;
		let resolvedName = cleanWaDisplayName(profile?.name) || cleanWaDisplayName(waContact?.display_name) || cleanWaDisplayName(req.body?.customerName);
		if (caller.role === "admin" && !resolvedName) {
			const env = getEnv();
			if (env.waProvider === "gowa" && env.waConfigured) {
				const info = await fetchGowaUserInfo(requestedWa).catch(() => null);
				if (info?.name) {
					resolvedName = info.name;
					await storeRepo.upsertWaContacts([{
						wa: requestedWa,
						jid: `${requestedWa}@s.whatsapp.net`,
						displayName: info.name,
						businessName: info.verifiedName
					}]).catch(() => void 0);
				}
			}
		}
		const conversation = await storeRepo.getOrCreateChatConversation({
			customerWa: requestedWa,
			customerName: resolvedName,
			subject: String(req.body?.subject ?? (caller.role === "admin" && !profile ? "WhatsApp" : "")).slice(0, 120)
		});
		const summary = await storeRepo.getChatConversationSummary(conversation.id, {
			role: caller.role,
			ref: caller.ref
		});
		res.status(201).json({ conversation: summary ? enrichConversationWithContact(summary, waContact ? /* @__PURE__ */ new Map([[waContact.wa, waContact]]) : /* @__PURE__ */ new Map(), caller.role === "admin") : conversation });
	});
	app.get("/api/chat/conversations/:id", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const summary = await storeRepo.getChatConversationSummary(conversation.id, {
			role: caller.role,
			ref: caller.ref
		});
		const contacts = caller.role === "admin" ? await storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => []) : [];
		res.set("cache-control", "no-store");
		res.json({ conversation: summary ? enrichConversationWithContact(summary, new Map(contacts.map((c) => [c.wa, c])), caller.role === "admin") : null });
	});
	app.get("/api/chat/conversations/:id/messages", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const page = await storeRepo.listChatMessages(conversation.id, {
			role: caller.role,
			ref: caller.ref
		}, {
			beforeId: typeof req.query.before === "string" ? req.query.before : null,
			limit: parseLimit$1(req.query.limit, 30)
		});
		if (!page) return notFound(res, "Percakapan tidak ditemukan.");
		if (caller.role === "admin") {
			const env = getEnv();
			if (env.waProvider === "gowa" && env.waConfigured) subscribeGowaPresence(conversation.customer_wa).catch(() => false);
		}
		const contactRows = caller.role === "admin" ? await storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => []) : [];
		const enrichedConv = enrichConversationWithContact(page.conversation, new Map(contactRows.map((c) => [c.wa, c])), caller.role === "admin");
		res.set("cache-control", "no-store");
		res.json({
			...page,
			conversation: enrichedConv,
			messages: page.messages.map((m) => withAttachmentUrl(m, conversation.customer_wa)),
			viewer: {
				role: caller.role,
				name: await displayNameFor(caller)
			}
		});
	});
	app.post("/api/chat/conversations/:id/messages", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		if (conversation.status === "closed") return badRequest(res, "Percakapan ini sudah ditutup. Hubungi studio lewat WhatsApp.");
		const body = normalizeMessageBody(req.body?.body);
		const attachmentCode = String(req.body?.attachmentCode ?? "").trim();
		if (attachmentCode && !ATTACHMENT_CODE_PATTERN.test(attachmentCode)) return badRequest(res, "Kode lampiran tidak valid.");
		const bodyError = attachmentCode ? null : messageBodyError(body);
		if (bodyError) return badRequest(res, bodyError);
		const rawClientId = String(req.body?.clientMessageId ?? "").trim();
		if (rawClientId && !/^[A-Za-z0-9_-]{8,80}$/.test(rawClientId)) return badRequest(res, "ID pesan klien tidak valid.");
		const clientMessageId = rawClientId.slice(0, MAX_CLIENT_MESSAGE_ID) || null;
		let attachment = null;
		if (attachmentCode) {
			const upload = await storeRepo.getUploadByCode(attachmentCode);
			if (!upload) return notFound(res, "Berkas lampiran tidak ditemukan.");
			if (caller.role === "customer" && normalizeWA(String(upload.owner_wa ?? "")) !== caller.ref) return forbidden(res, "Lampiran hanya boleh berkas milik nomor WhatsApp Anda.");
			attachment = {
				code: upload.code,
				name: upload.file_name,
				mime: upload.mime,
				size: upload.size
			};
		}
		const senderName = await displayNameFor(caller);
		const result = await storeRepo.createChatMessage({
			conversationId: conversation.id,
			sender: caller.role === "admin" ? "studio" : "customer",
			senderName,
			body,
			clientMessageId,
			attachment
		});
		if (result.created) {
			const messageText = body || (attachment ? `Lampiran: ${attachment.name}` : "");
			const recipient = caller.role === "admin" ? {
				role: "customer",
				ref: conversation.customer_wa,
				actor: conversation.customer_wa,
				isAdmin: false
			} : {
				role: "admin",
				ref: "studio",
				actor: "studio",
				isAdmin: true
			};
			if ((await storeRepo.getNotificationPreferences(recipient.role, recipient.ref).catch(() => ({
				in_app_enabled: true,
				push_enabled: true
			}))).in_app_enabled) await storeRepo.createNotification({
				recipientType: recipient.role,
				recipientRef: recipient.ref,
				kind: "chat",
				title: caller.role === "admin" ? "Pesan baru dari in.torma" : `Pesan baru dari ${conversation.customer_name || "pelanggan"}`,
				body: messageSnippet(messageText, 180),
				resourceType: "chat",
				resourceId: conversation.id,
				dedupeKey: `chat:${result.message.id}:${recipient.role}:${recipient.ref}`
			}).catch(logger.swallow(null, { msg: "createNotification failed (chat)" }));
			await sendChatPush(conversation, recipient, senderName, messageText).catch(logger.swallow(void 0, { msg: "sendChatPush failed" }));
			const env = getEnv();
			if (env.waConfigured) {
				if (caller.role === "admin") {
					const r = await sendWhatsAppMessage(conversation.customer_wa, messageText);
					await storeRepo.enqueueWaOutbox(conversation.customer_wa, messageText, `chat-admin-${conversation.id}-${result.message.id}`, r.ok, r.error).catch(logger.swallow(void 0, { msg: "enqueueWaOutbox failed (chat admin)" }));
				} else if (env.adminWaNumber && env.adminWaNumber !== conversation.customer_wa) {
					const snippet = messageSnippet(messageText, 260);
					const adminMsg = `Pesan baru dari ${conversation.customer_name || "Pelanggan"} (+${conversation.customer_wa}):\n"${snippet}"\n\nBalas di: ${env.siteUrl}/admin/pesan?chat=${conversation.id}`;
					const r = await sendWhatsAppMessage(env.adminWaNumber, adminMsg);
					await storeRepo.enqueueWaOutbox(env.adminWaNumber, adminMsg, `chat-cust-${conversation.id}-${result.message.id}`, r.ok, r.error).catch(logger.swallow(void 0, { msg: "enqueueWaOutbox failed (chat customer)" }));
				}
			}
		}
		res.status(201).json({
			message: withAttachmentUrl(result.message),
			created: result.created
		});
	});
	app.post("/api/chat/conversations/:id/read", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const marked = await storeRepo.markChatConversationRead(conversation.id, {
			role: caller.role,
			ref: caller.ref
		});
		await storeRepo.markChatNotificationsRead(conversation.id, caller.role, caller.ref).catch(logger.swallow(0, { msg: "markChatNotificationsRead failed" }));
		await storeRepo.markCustomerOrderMessagesRead(conversation.customer_wa, caller.role === "admin" ? "studio" : "customer").catch(logger.swallow(0, { msg: "markCustomerOrderMessagesRead failed" }));
		if (caller.role === "admin") {
			const env = getEnv();
			if (env.waProvider === "gowa" && env.waConfigured) markGowaChatRead(conversation.customer_wa, true).catch(() => false);
		}
		res.json({
			ok: true,
			marked
		});
	});
	app.post("/api/chat/conversations/:id/meta", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat mengatur obrolan.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const body = req.body ?? {};
		const patch = {};
		if (typeof body.archived === "boolean") patch.archived = body.archived;
		if (body.mutedUntil === null || typeof body.mutedUntil === "string") patch.mutedUntil = body.mutedUntil;
		if (typeof body.pinned === "boolean") patch.pinned = body.pinned;
		if (typeof body.assignedTo === "string") patch.assignedTo = body.assignedTo;
		if (typeof body.manualUnread === "boolean") patch.manualUnread = body.manualUnread;
		if (typeof body.favorite === "boolean") patch.favorite = body.favorite;
		if (typeof body.listLabel === "string") patch.listLabel = body.listLabel;
		const meta = await storeRepo.upsertWaChatMeta(conversation.id, patch);
		if (patch.manualUnread === false) await storeRepo.markChatConversationRead(conversation.id, {
			role: "admin",
			ref: "studio"
		});
		const env = getEnv();
		if (env.waProvider === "gowa" && env.waConfigured) {
			if (typeof patch.archived === "boolean") archiveGowaChat(conversation.customer_wa, patch.archived).catch(() => false);
			if (patch.mutedUntil !== void 0) {
				const muted = Boolean(patch.mutedUntil && new Date(patch.mutedUntil).getTime() > Date.now());
				muteGowaChat(conversation.customer_wa, muted).catch(() => false);
			}
			if (typeof patch.pinned === "boolean") pinGowaChat(conversation.customer_wa, patch.pinned).catch(() => false);
			if (typeof patch.manualUnread === "boolean") markGowaChatRead(conversation.customer_wa, !patch.manualUnread).catch(() => false);
		}
		res.json({
			ok: true,
			meta
		});
	});
	app.post("/api/chat/conversations/:id/clear", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat membersihkan obrolan.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const deleted = await storeRepo.clearChatMessages(conversation.id);
		res.json({
			ok: true,
			deleted
		});
	});
	app.delete("/api/chat/conversations/:id", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller || caller.role !== "admin") return unauthorized(res, "Hanya admin studio yang dapat menghapus obrolan.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		await storeRepo.deleteChatConversation(conversation.id);
		res.json({ ok: true });
	});
	app.get("/api/chat/conversations/:id/updates", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const conversation = await ownedConversation(caller, String(req.params.id));
		if (!conversation) return notFound(res, "Percakapan tidak ditemukan.");
		const page = await storeRepo.listChatMessages(conversation.id, {
			role: caller.role,
			ref: caller.ref
		}, { limit: 30 });
		const contactRows = caller.role === "admin" ? await storeRepo.listWaContacts(conversation.customer_wa, 5).catch(() => []) : [];
		const baseConv = page?.conversation ?? {
			...conversation,
			unread_count: 0,
			last_message: "",
			last_sender: null
		};
		res.set("cache-control", "no-store");
		res.json({
			conversation: enrichConversationWithContact(baseConv, new Map(contactRows.map((c) => [c.wa, c])), caller.role === "admin"),
			messages: (page?.messages ?? []).map((m) => withAttachmentUrl(m, conversation.customer_wa))
		});
	});
}
// server/routes/notifications.ts
init_quiet_hours();
init_store();
function parseLimit(raw, fallback) {
	const value = Number(raw);
	return Number.isFinite(value) ? Math.max(1, Math.min(50, Math.floor(value))) : fallback;
}
function isNotificationId(value) {
	return /^[A-Za-z0-9_-]{3,80}$/.test(String(value ?? ""));
}
function mountNotificationRoutes(app) {
	app.get("/api/notifications", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const prefs = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
		if (!prefs.in_app_enabled) {
			res.set("cache-control", "no-store");
			return res.json({
				items: [],
				next_cursor: null,
				has_more: false,
				unread: 0,
				preferences: prefs
			});
		}
		const page = await storeRepo.listNotifications(caller.role, caller.ref, {
			beforeId: typeof req.query.before === "string" ? req.query.before : null,
			limit: parseLimit(req.query.limit, 20)
		});
		res.set("cache-control", "no-store");
		res.json({
			...page,
			preferences: prefs
		});
	});
	app.get("/api/notifications/unread-count", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const total = (await storeRepo.getNotificationPreferences(caller.role, caller.ref)).in_app_enabled ? await storeRepo.getUnreadNotificationCount(caller.role, caller.ref) : 0;
		res.set("cache-control", "no-store");
		res.json({ total });
	});
	app.post("/api/notifications/read-all", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const marked = await storeRepo.markAllNotificationsRead(caller.role, caller.ref);
		res.json({
			ok: true,
			marked
		});
	});
	app.post("/api/notifications/:id/read", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		if (!isNotificationId(String(req.params.id))) return badRequest(res, "ID notifikasi tidak valid.");
		if (!await storeRepo.markNotificationRead(String(req.params.id), caller.role, caller.ref)) return notFound(res, "Notifikasi tidak ditemukan.");
		res.json({ ok: true });
	});
	app.get("/api/notifications/preferences", async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const preferences = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
		res.set("cache-control", "no-store");
		res.json({ preferences });
	});
	app.patch("/api/notifications/preferences", writeLimiter(), async (req, res) => {
		const caller = resolveChatCaller(req);
		if (!caller) return unauthorized(res, "Aktifkan sesi pelanggan atau admin terlebih dahulu.");
		const body = req.body;
		if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest(res, "Preferensi notifikasi tidak valid.");
		const current = await storeRepo.getNotificationPreferences(caller.role, caller.ref);
		const inApp = typeof body.in_app_enabled === "boolean" ? body.in_app_enabled : current.in_app_enabled;
		const push = typeof body.push_enabled === "boolean" ? body.push_enabled : current.push_enabled;
		if (!inApp && !push) return forbidden(res, "Minimal satu kanal notifikasi harus aktif. Anda tetap dapat mematikan push dari perangkat.");
		const quiet = sanitizeQuietHours(body);
		const preferences = await storeRepo.saveNotificationPreferences(caller.role, caller.ref, {
			in_app_enabled: inApp,
			push_enabled: push,
			quiet_hours_enabled: quiet.quiet_hours_enabled ?? current.quiet_hours_enabled,
			quiet_start: quiet.quiet_start ?? current.quiet_start,
			quiet_end: quiet.quiet_end ?? current.quiet_end,
			timezone: quiet.timezone ?? current.timezone
		});
		res.json({ preferences });
	});
}
// server/routes/config.ts
init_config_store();
var draftSchema = z.object({
	key: z.string().trim().min(2).max(120),
	value: z.unknown(),
	companyId: z.string().trim().max(80).optional(),
	locationId: z.string().trim().max(80).optional(),
	scopeType: z.enum([
		"global",
		"company",
		"location",
		"department",
		"grade"
	]).optional(),
	scopeId: z.string().trim().max(80).optional(),
	effectiveFrom: z.string().trim().max(80).optional(),
	effectiveUntil: z.string().trim().max(80).nullable().optional(),
	reason: z.string().trim().max(500).optional(),
	sourceDocument: z.string().trim().max(500).optional()
});
var rollbackSchema = z.object({ reason: z.string().trim().min(5, "Alasan rollback minimal 5 karakter.").max(500) });
var wageRuleSchema = z.object({
	id: z.string().trim().max(120).optional().default(""),
	country_code: z.string().trim().max(8).optional().default("ID"),
	province_code: z.string().trim().min(1).max(20),
	province_name: z.string().trim().min(2).max(100),
	regency_code: z.string().trim().min(1).max(20),
	regency_name: z.string().trim().min(2).max(120),
	minimum_type: z.enum([
		"UMP",
		"UMK",
		"UMSP",
		"UMSK"
	]),
	sector_code: z.string().trim().max(40).optional().default(""),
	amount: z.number().int().min(0).max(1e8),
	valid_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	valid_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
	decree_number: z.string().trim().max(160).optional().default(""),
	source_document_url: z.string().trim().max(500).optional().default(""),
	verification_status: z.enum([
		"draft",
		"verified",
		"superseded"
	]).default("draft")
});
function mountConfigRoutes(app) {
	app.get("/api/admin/config", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:view");
		if (!auth) return;
		const companyId = typeof req.query.companyId === "string" ? req.query.companyId : void 0;
		const locationId = typeof req.query.locationId === "string" ? req.query.locationId : void 0;
		const snapshot = await configRepo.getSnapshot(auth.roles, {
			companyId,
			locationId
		});
		res.setHeader("Cache-Control", "no-store");
		res.json(snapshot);
	});
	app.get("/api/admin/config/export", async (req, res) => {
		if (!await checkAdminPermission(req, res, "config:view")) return;
		const payload = await configRepo.exportNonSecretConfig();
		res.setHeader("Cache-Control", "no-store");
		res.setHeader("Content-Disposition", "attachment; filename=\"intorma-config-non-secret.json\"");
		res.json(payload);
	});
	app.post("/api/admin/config/draft", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:draft");
		if (!auth) return;
		const parsed = draftSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Draft konfigurasi tidak valid." });
		const result = await configRepo.createDraft({
			...parsed.data,
			actor: auth.actor,
			roles: auth.roles
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json(result);
	});
	app.post("/api/admin/config/:versionId/publish", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:publish");
		if (!auth) return;
		const result = await configRepo.publishVersion({
			versionId: String(req.params.versionId ?? ""),
			actor: auth.actor,
			roles: auth.roles
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.post("/api/admin/config/:versionId/rollback", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:rollback");
		if (!auth) return;
		const parsed = rollbackSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Alasan rollback tidak valid." });
		const result = await configRepo.rollbackToVersion({
			versionId: String(req.params.versionId ?? ""),
			actor: auth.actor,
			roles: auth.roles,
			reason: parsed.data.reason
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.get("/api/admin/config/wage-rules", async (req, res) => {
		if (!await checkAdminPermission(req, res, "wage_rules:manage")) return;
		const rules = await configRepo.listWageRules();
		res.setHeader("Cache-Control", "no-store");
		res.json({ rules });
	});
	app.post("/api/admin/config/wage-rules", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "wage_rules:manage");
		if (!auth) return;
		const parsed = wageRuleSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Aturan UMK/UMP tidak valid." });
		const result = await configRepo.upsertWageRule(parsed.data, auth.actor);
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json(result);
	});
}
// server/routes/ops.ts
init_ops_store();
var employeeSchema = z.object({
	employee_code: z.string().trim().min(2).max(40),
	full_name: z.string().trim().min(2).max(120),
	phone: z.string().trim().max(30).optional().default(""),
	department: z.string().trim().max(60).optional().default("Produksi"),
	position_title: z.string().trim().max(80).optional().default("Operator"),
	job_grade: z.enum([
		"G1",
		"G2",
		"G3",
		"G4",
		"G5",
		"G6"
	]).default("G1"),
	work_location_id: z.string().trim().max(60).optional().default("default"),
	regency_code: z.string().trim().min(2).max(20).default("6172"),
	employment_type: z.enum([
		"PKWTT",
		"PKWT",
		"DAILY",
		"APPRENTICESHIP"
	]),
	employment_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	employment_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
	has_probation_flag: z.boolean().optional().default(false),
	probation_months: z.number().int().min(0).max(12).optional().default(0),
	has_written_contract: z.boolean().optional().default(true),
	social_security_enrolled: z.boolean().optional().default(true),
	apprenticeship_agreement_ref: z.string().trim().max(120).optional().default(""),
	apprenticeship_mentor: z.string().trim().max(100).optional().default(""),
	apprenticeship_has_allowance: z.boolean().optional().default(false),
	apprenticeship_has_coverage: z.boolean().optional().default(false),
	apprenticeship_duration_months: z.number().int().min(0).max(12).optional().default(0),
	basic_salary: z.number().int().min(0).max(5e8),
	fixed_allowances: z.number().int().min(0).max(5e8).optional().default(0),
	non_fixed_allowances: z.number().int().min(0).max(5e8).optional().default(0)
});
var attendanceEventTypeEnum = z.enum([
	"clock_in",
	"clock_out",
	"break_start",
	"break_end"
]);
var eventAtSchema = z.string().trim().max(60).refine((value) => value === "" || Number.isFinite(Date.parse(value)), { message: "Waktu absensi tidak valid." });
var adjustedEventAtSchema = z.string().trim().min(8).max(60).refine((value) => Number.isFinite(Date.parse(value)), { message: "Waktu koreksi absensi tidak valid." });
var attendanceSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	eventType: attendanceEventTypeEnum,
	eventAt: eventAtSchema.optional(),
	source: z.string().trim().max(40).optional(),
	note: z.string().trim().max(200).optional()
});
var selfClockSchema = z.object({
	eventType: attendanceEventTypeEnum,
	note: z.string().trim().max(200).optional()
});
var selfAdjustmentSchema = z.object({
	eventType: attendanceEventTypeEnum,
	adjustedEventAt: adjustedEventAtSchema,
	reason: z.string().trim().min(5).max(300)
});
var linkUserSchema = z.object({ username: z.string().trim().max(60) });
var adjustmentSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	originalEventId: z.string().trim().max(80).nullable().optional(),
	eventType: attendanceEventTypeEnum,
	adjustedEventAt: adjustedEventAtSchema,
	reason: z.string().trim().min(5).max(300)
});
var attendanceDecisionSchema = z.object({ decision: z.enum(["APPROVED", "REJECTED"]) });
var overtimeSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	hours: z.number().positive().max(16),
	reason: z.string().trim().min(3).max(300),
	workerConsented: z.boolean()
});
var overtimeDecisionSchema = z.object({ decision: z.enum(["APPROVED_AND_VERIFIED", "REJECTED"]) });
var leaveSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	leaveType: z.enum([
		"annual",
		"sick",
		"permit",
		"unpaid"
	]),
	startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	days: z.number().int().min(1).max(90),
	reason: z.string().trim().max(300).optional().default("")
});
var leaveDecisionSchema = z.object({
	decision: z.enum(["APPROVED", "REJECTED"]),
	note: z.string().trim().max(200).optional().default("")
});
var leaveBalanceSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	year: z.number().int().min(2e3).max(2100),
	entitlementDays: z.number().int().min(0).max(365),
	carryoverDays: z.number().int().min(0).max(365).optional().default(0),
	note: z.string().trim().max(200).optional().default("")
});
var salaryRevisionSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	basicSalary: z.number().int().min(1).max(1e9),
	fixedAllowances: z.number().int().min(0).max(5e8).optional().default(0),
	nonFixedAllowances: z.number().int().min(0).max(5e8).optional().default(0),
	reason: z.string().trim().max(200).optional().default("")
});
var workScheduleSchema = z.object({
	shiftStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
	shiftEndTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
	breakDurationMinutes: z.number().int().min(0).max(240),
	lateToleranceMinutes: z.number().int().min(0).max(60)
});
var payrollPreviewSchema = z.object({ periodKey: z.string().regex(/^\d{4}-\d{2}$/) });
var payrollAdjustmentSchema = z.object({
	employeeId: z.string().trim().min(2).max(80),
	periodKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
	kind: z.enum(PAYROLL_ADJUSTMENT_KINDS),
	amount: z.number().int().min(1).max(5e8),
	note: z.string().trim().max(200).optional().default("")
});
var payrollStatusSchema = z.object({
	targetStatus: z.enum(["LOCKED", "REOPENED_WITH_APPROVAL"]),
	reason: z.string().trim().max(300).optional().default("")
});
var collectionActivitySchema = z.object({
	orderCode: z.string().trim().min(4).max(40),
	channel: z.enum([
		"wa",
		"call",
		"email",
		"visit",
		"internal"
	]),
	outcome: z.string().trim().min(2).max(120),
	note: z.string().trim().max(400).optional().default(""),
	status: z.enum([
		"not_due",
		"due_soon",
		"overdue",
		"promise_to_pay",
		"disputed",
		"collection_hold",
		"settled",
		"written_off"
	]).optional(),
	promiseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
	disputeReason: z.string().trim().max(300).optional()
});
var issueSchema = z.object({
	category: z.string().trim().min(2).max(60).default("bug"),
	module: z.string().trim().min(2).max(60).default("general"),
	description: z.string().trim().min(5).max(1e3),
	severity: z.enum([
		"P0",
		"P1",
		"P2",
		"P3"
	]).optional()
});
var incidentUpdateSchema = z.object({
	status: z.enum([
		"detected",
		"acknowledged",
		"assigned",
		"investigating",
		"mitigated",
		"resolved",
		"closed"
	]),
	note: z.string().trim().max(500).optional().default(""),
	assignedTo: z.string().trim().max(80).optional(),
	rootCause: z.string().trim().max(500).optional(),
	mitigation: z.string().trim().max(500).optional()
});
function mountOpsRoutes(app) {
	app.get("/api/admin/ops/hr", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, ["hr:manage", "payroll:view_all"])) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await opsRepo.getHrSnapshot());
	});
	app.post("/api/admin/ops/hr/employees", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = employeeSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data karyawan tidak valid." });
		const result = await opsRepo.createEmployee(parsed.data, auth.actor);
		if (!result.ok) return res.status(result.status).json({
			error: result.error,
			code: result.code
		});
		res.status(201).json(result);
	});
	app.patch("/api/admin/ops/hr/employees/:id/link-user", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = linkUserSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Username akun tidak valid." });
		const result = await opsRepo.linkEmployeeUsername(String(req.params.id), parsed.data.username, auth.actor);
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.put("/api/admin/ops/hr/employees/:id/schedule", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = workScheduleSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Jadwal kerja karyawan tidak valid." });
		const result = await opsRepo.setEmployeeWorkSchedule({
			employeeId: String(req.params.id),
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.delete("/api/admin/ops/hr/employees/:id/schedule", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const result = await opsRepo.clearEmployeeWorkSchedule({
			employeeId: String(req.params.id),
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.get("/api/admin/ops/me/attendance", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await opsRepo.getMyAttendance(auth.actor));
	});
	app.post("/api/admin/ops/me/attendance", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const parsed = selfClockSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data absensi tidak valid." });
		const result = await opsRepo.selfClock({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json(result);
	});
	app.post("/api/admin/ops/me/attendance/adjustments", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const parsed = selfAdjustmentSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Koreksi absensi tidak valid." });
		const result = await opsRepo.selfRequestAdjustment({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json(result);
	});
	app.post("/api/admin/ops/hr/attendance", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = attendanceSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data absensi tidak valid." });
		const result = await opsRepo.recordAttendance({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json(result);
	});
	app.post("/api/admin/ops/hr/attendance/adjustments", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = adjustmentSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Koreksi absensi tidak valid." });
		const result = await opsRepo.requestAttendanceAdjustment({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json({ adjustment: result.adjustment });
	});
	app.patch("/api/admin/ops/hr/attendance/adjustments/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = attendanceDecisionSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Keputusan koreksi absensi tidak valid." });
		const result = await opsRepo.decideAttendanceAdjustment({
			id: String(req.params.id),
			decision: parsed.data.decision,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.post("/api/admin/ops/hr/overtime", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = overtimeSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Pengajuan lembur tidak valid." });
		const overtime = await opsRepo.createOvertimeRequest({
			...parsed.data,
			actor: auth.actor
		});
		res.status(201).json({ overtime });
	});
	app.patch("/api/admin/ops/hr/overtime/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "payroll:approve");
		if (!auth) return;
		const parsed = overtimeDecisionSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Keputusan lembur tidak valid." });
		const result = await opsRepo.decideOvertime({
			id: String(req.params.id),
			decision: parsed.data.decision,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.post("/api/admin/ops/hr/leave", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = leaveSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Pengajuan cuti tidak valid." });
		const result = await opsRepo.createLeaveRequest({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.status(201).json({ leave: result.leave });
	});
	app.patch("/api/admin/ops/hr/leave/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = leaveDecisionSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Keputusan cuti tidak valid." });
		const result = await opsRepo.decideLeaveRequest({
			id: String(req.params.id),
			decision: parsed.data.decision,
			note: parsed.data.note,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.put("/api/admin/ops/hr/leave/balances", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = leaveBalanceSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Saldo cuti tidak valid." });
		const result = await opsRepo.upsertLeaveBalance({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.put("/api/admin/ops/hr/salary-revisions", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = salaryRevisionSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Revisi gaji tidak valid." });
		const result = await opsRepo.setSalaryRevision({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.delete("/api/admin/ops/hr/salary-revisions/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const result = await opsRepo.clearSalaryRevision({
			id: String(req.params.id),
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.put("/api/admin/ops/payroll/adjustments", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["payroll:manage", "payroll:approve"]);
		if (!auth) return;
		const parsed = payrollAdjustmentSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Penyesuaian payroll tidak valid." });
		const result = await opsRepo.setPayrollAdjustment({
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.delete("/api/admin/ops/payroll/adjustments/:id", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["payroll:manage", "payroll:approve"]);
		if (!auth) return;
		const result = await opsRepo.clearPayrollAdjustment({
			id: String(req.params.id),
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.post("/api/admin/ops/payroll/preview", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["payroll:manage", "payroll:approve"]);
		if (!auth) return;
		const parsed = payrollPreviewSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Format periode harus YYYY-MM." });
		const result = await opsRepo.generatePayrollPreview(parsed.data.periodKey, auth.actor);
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.post("/api/admin/ops/payroll/periods/:periodKey/status", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "payroll:approve");
		if (!auth) return;
		const parsed = payrollStatusSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Status periode tidak valid." });
		const result = await opsRepo.setPayrollPeriodStatus({
			periodKey: String(req.params.periodKey),
			targetStatus: parsed.data.targetStatus,
			reason: parsed.data.reason,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
	app.get("/api/admin/ops/receivables", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, ["billing:collect", "payment:confirm"])) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await opsRepo.getReceivables());
	});
	app.post("/api/admin/ops/receivables/activity", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["billing:collect", "payment:confirm"]);
		if (!auth) return;
		const parsed = collectionActivitySchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Aktivitas penagihan tidak valid." });
		const result = await opsRepo.logCollectionActivity({
			...parsed.data,
			orderCode: normalizeCode(parsed.data.orderCode),
			actor: auth.actor
		});
		res.status(201).json(result);
	});
	app.post("/api/admin/ops/issues", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "dashboard:own");
		if (!auth) return;
		const parsed = issueSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Laporan masalah tidak valid." });
		const result = await opsRepo.createIssueAndIncident({
			...parsed.data,
			actor: auth.actor
		});
		res.status(201).json(result);
	});
	app.get("/api/admin/ops/incidents", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, ["settings:manage", "dashboard:all"])) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await opsRepo.getIncidentsSnapshot());
	});
	app.patch("/api/admin/ops/incidents/:id", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "dashboard:all"]);
		if (!auth) return;
		const parsed = incidentUpdateSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Pembaruan insiden tidak valid." });
		const result = await opsRepo.updateIncident({
			id: String(req.params.id),
			...parsed.data,
			actor: auth.actor
		});
		if (!result.ok) return res.status(result.status).json({ error: result.error });
		res.json(result);
	});
}
// server/routes/ops-ext.ts
init_ops_ext_store();
var cashAccountSchema = z.object({
	code: z.string().trim().min(2).max(24),
	name: z.string().trim().min(2).max(100),
	accountType: z.enum([
		"cash",
		"petty_cash",
		"bank",
		"gateway"
	]),
	openingBalance: z.number().int().min(0).max(1e11)
});
var cashTxSchema = z.object({
	accountId: z.string().trim().min(2).max(80),
	txType: z.enum(["in", "out"]),
	category: z.string().trim().min(2).max(80),
	amount: z.number().int().positive().max(1e11),
	orderCode: z.string().trim().max(40).optional(),
	counterparty: z.string().trim().max(120).optional(),
	proofRef: z.string().trim().max(300).optional(),
	note: z.string().trim().max(400).optional()
});
var cashCloseSchema = z.object({
	accountId: z.string().trim().min(2).max(80),
	closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
	countedBalance: z.number().int().min(0).max(1e11),
	varianceNote: z.string().trim().max(400).optional().default("")
});
var jobCostSchema = z.object({
	orderCode: z.string().trim().min(4).max(40),
	costType: z.enum([
		"material",
		"ink",
		"machine",
		"labor",
		"finishing",
		"packaging",
		"rework",
		"overhead"
	]),
	amount: z.number().int().min(0).max(1e11),
	confidence: z.enum([
		"estimated",
		"partial_actual",
		"actual_complete"
	]).default("estimated"),
	note: z.string().trim().max(300).optional().default("")
});
var assetSchema = z.object({
	assetCode: z.string().trim().min(2).max(32),
	name: z.string().trim().min(2).max(120),
	machineType: z.string().trim().max(60).default("printer"),
	brandModel: z.string().trim().max(120).optional().default(""),
	location: z.string().trim().max(80).optional().default("Utama"),
	hourlyRate: z.number().int().min(0).max(1e8).default(0)
});
var ticketSchema = z.object({
	assetId: z.string().trim().min(2).max(80),
	priority: z.enum([
		"low",
		"medium",
		"high",
		"critical"
	]).default("medium"),
	symptom: z.string().trim().min(4).max(500),
	downtimeStart: z.string().trim().max(60).nullable().optional(),
	downtimeEnd: z.string().trim().max(60).nullable().optional()
});
var reservationSchema = z.object({
	orderCode: z.string().trim().min(4).max(40),
	inventoryItemId: z.string().trim().min(1).max(80),
	qty: z.number().positive().max(1e6),
	note: z.string().trim().max(300).optional().default("")
});
var reservationStatusSchema = z.object({ status: z.enum(["consumed", "released"]) });
var trainingSchema = z.object({
	code: z.string().trim().min(2).max(32),
	title: z.string().trim().min(3).max(120),
	department: z.string().trim().max(60).default("Produksi"),
	duration_hours: z.number().int().min(1).max(500).default(4),
	target_level: z.enum([
		"L1",
		"L2",
		"L3",
		"L4"
	]).default("L2"),
	mentor: z.string().trim().max(100).optional().default("")
});
var competencySchema = z.object({
	employee_id: z.string().trim().min(2).max(80),
	competency_name: z.string().trim().min(2).max(120),
	machine_or_area: z.string().trim().max(100).optional().default(""),
	level: z.enum([
		"L0",
		"L1",
		"L2",
		"L3",
		"L4"
	]),
	evidence_note: z.string().trim().max(400).optional().default(""),
	expires_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null)
});
function mountOpsExtRoutes(app) {
	app.get("/api/admin/ops-ext", async (req, res) => {
		if (!await checkAdminAnyPermission(req, res, [
			"settings:manage",
			"dashboard:all",
			"inventory:manage"
		])) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await opsExtRepo.getSnapshot());
	});
	app.post("/api/admin/ops-ext/cash/accounts", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "payment:confirm"]);
		if (!auth) return;
		const parsed = cashAccountSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Akun kas tidak valid." });
		res.status(201).json({ account: await opsExtRepo.createCashAccount(parsed.data, auth.actor) });
	});
	app.post("/api/admin/ops-ext/cash/transactions", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "payment:confirm"]);
		if (!auth) return;
		const parsed = cashTxSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Transaksi kas tidak valid." });
		const r = await opsExtRepo.recordCashTransaction({
			...parsed.data,
			actor: auth.actor
		});
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
	app.post("/api/admin/ops-ext/cash/close", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "payment:confirm"]);
		if (!auth) return;
		const parsed = cashCloseSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data tutup kas tidak valid." });
		const r = await opsExtRepo.closeDailyCash({
			...parsed.data,
			actor: auth.actor
		});
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
	app.post("/api/admin/ops-ext/job-costs", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "payment:confirm"]);
		if (!auth) return;
		const parsed = jobCostSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Biaya pekerjaan tidak valid." });
		res.status(201).json(await opsExtRepo.addJobCost({
			...parsed.data,
			orderCode: normalizeCode(parsed.data.orderCode),
			actor: auth.actor
		}));
	});
	app.post("/api/admin/ops-ext/assets", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "production:update"]);
		if (!auth) return;
		const parsed = assetSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Data aset tidak valid." });
		res.status(201).json({ asset: await opsExtRepo.createAsset(parsed.data, auth.actor) });
	});
	app.post("/api/admin/ops-ext/maintenance", async (req, res) => {
		const auth = await checkAdminAnyPermission(req, res, ["settings:manage", "production:update"]);
		if (!auth) return;
		const parsed = ticketSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Tiket maintenance tidak valid." });
		const r = await opsExtRepo.createMaintenanceTicket({
			...parsed.data,
			actor: auth.actor
		});
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
	app.post("/api/admin/ops-ext/reservations", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const parsed = reservationSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Reservasi stok tidak valid." });
		const r = await opsExtRepo.reserveStock({
			...parsed.data,
			orderCode: normalizeCode(parsed.data.orderCode),
			actor: auth.actor
		});
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
	app.patch("/api/admin/ops-ext/reservations/:id", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "inventory:manage");
		if (!auth) return;
		const parsed = reservationStatusSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: "Status reservasi tidak valid." });
		const r = await opsExtRepo.setReservationStatus(String(req.params.id), parsed.data.status, auth.actor);
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.json(r);
	});
	app.post("/api/admin/ops-ext/training", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = trainingSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Program training tidak valid." });
		res.status(201).json({ program: await opsExtRepo.createTrainingProgram(parsed.data, auth.actor) });
	});
	app.post("/api/admin/ops-ext/competencies", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "hr:manage");
		if (!auth) return;
		const parsed = competencySchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Asesmen kompetensi tidak valid." });
		res.status(201).json({ competency: await opsExtRepo.recordCompetencyAssessment(parsed.data, auth.actor) });
	});
}
// server/routes/v4-meta.ts
init_v4_meta_store();
var orderItemSchema = z.object({
	order_code: z.string().trim().min(4).max(40),
	product_name: z.string().trim().min(2).max(120),
	category: z.string().trim().max(40).default("print"),
	width_mm: z.number().int().positive().nullable().optional().default(null),
	height_mm: z.number().int().positive().nullable().optional().default(null),
	qty: z.number().int().min(1).default(1),
	material: z.string().trim().max(100).optional().default(""),
	finishing: z.string().trim().max(100).optional().default(""),
	unit_price: z.number().int().min(0).default(0),
	snapshot_json: z.record(z.string(), z.unknown()).optional().default({})
});
var workOrderSchema = z.object({
	orderCode: z.string().trim().min(4).max(40),
	orderItemId: z.string().trim().max(80).nullable().optional(),
	machineCode: z.string().trim().min(1).max(60),
	assignedOperator: z.string().trim().max(80).optional(),
	routeSteps: z.array(z.string().trim().min(2).max(40)).optional(),
	proofVersionRef: z.string().trim().max(80).optional(),
	notes: z.string().trim().max(500).optional()
});
var customFieldSchema = z.object({
	entity: z.enum([
		"order",
		"customer",
		"product",
		"employee"
	]),
	field_key: z.string().trim().min(2).max(50),
	label: z.string().trim().min(2).max(100),
	field_type: z.enum([
		"text",
		"long_text",
		"number",
		"decimal",
		"currency",
		"date",
		"boolean",
		"select",
		"multi_select"
	]),
	required: z.boolean().optional().default(false),
	options_json: z.array(z.string().trim().max(80)).optional().default([])
});
function mountV4MetaRoutes(app) {
	app.get("/api/admin/v4", async (req, res) => {
		if (!await checkAdminPermission(req, res, "config:view")) return;
		res.setHeader("Cache-Control", "no-store");
		res.json(await v4MetaRepo.getSnapshot());
	});
	app.post("/api/admin/v4/order-items", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "order:review");
		if (!auth) return;
		const parsed = orderItemSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Item order tidak valid." });
		res.status(201).json({ item: await v4MetaRepo.createOrderItem({
			...parsed.data,
			order_code: normalizeCode(parsed.data.order_code)
		}, auth.actor) });
	});
	app.post("/api/admin/v4/work-orders", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "production:update");
		if (!auth) return;
		const parsed = workOrderSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "SPK tidak valid." });
		res.status(201).json({ workOrder: await v4MetaRepo.createWorkOrder({
			...parsed.data,
			orderCode: normalizeCode(parsed.data.orderCode),
			actor: auth.actor
		}) });
	});
	app.post("/api/admin/v4/custom-fields", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:draft");
		if (!auth) return;
		const parsed = customFieldSchema.safeParse(req.body);
		if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Custom field tidak valid." });
		const r = await v4MetaRepo.createCustomField(parsed.data, auth.actor);
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
	app.post("/api/admin/v4/rules", async (req, res) => {
		const auth = await checkAdminPermission(req, res, "config:publish");
		if (!auth) return;
		const rule = req.body;
		const r = await v4MetaRepo.createRule(rule, auth.actor);
		if (!r.ok) return res.status(r.status).json({ error: r.error });
		res.status(201).json(r);
	});
}
// server/app.ts
/**
* Orkestrator aplikasi Express.
*
* Titik masuk tipis: keamanan dasar + parser body + request logging, lalu
* mount semua router per-resource dari ./routes/*. Logika handler ada di
* masing-masing modul agar file ini mudah dibaca dan diuji.
*/
function createApiApp() {
	const app = express();
	app.disable("x-powered-by");
	app.set("trust proxy", 1);
	app.use(helmet({
		contentSecurityPolicy: false,
		crossOriginResourcePolicy: { policy: "same-site" }
	}));
	app.use((_req, res, next) => {
		res.setHeader(CSP_HEADER, buildCsp(process.env.NODE_ENV === "production" ? "production" : "development"));
		next();
	});
	app.use(express.json({
		limit: "5mb",
		verify: (req, _res, buf) => {
			req.rawBody = buf.toString("utf8");
		}
	}));
	app.use((req, res, next) => {
		const id = newRequestId();
		req.id = id;
		res.setHeader("x-request-id", id);
		const started = Date.now();
		res.on("finish", () => {
			logger.info("http", {
				reqId: id,
				method: req.method,
				path: req.originalUrl,
				status: res.statusCode,
				ms: Date.now() - started
			});
		});
		next();
	});
	mountPublicRoutes(app);
	mountQuoteRoutes(app);
	mountOrderRoutes(app);
	mountPaymentRoutes(app);
	mountDriveRoutes(app);
	mountWaRoutes(app);
	mountCustomerRoutes(app);
	mountReviewRoutes(app);
	mountAdminRoutes(app);
	mountInboxRoutes(app);
	pushRoutes(app);
	mountChatRoutes(app);
	mountNotificationRoutes(app);
	mountConfigRoutes(app);
	mountOpsRoutes(app);
	mountOpsExtRoutes(app);
	mountV4MetaRoutes(app);
	return app;
}
// server/api-entry.ts
var app = createApiApp();
export { app as default };
