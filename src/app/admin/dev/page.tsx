import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { DevConsole, type DevContextCard } from "@/components/DevConsole";
import { requireAdminPermission } from "@/lib/auth";
import { driveEnabled } from "@/lib/drive";
import { readOpencodeConfig } from "@/lib/opencode-gateway";

export const dynamic = "force-dynamic";
export const metadata = { title: "intorma.dev", robots: { index: false, follow: false } };

const FLOW = [
  { step: "01", title: "Pelanggan", detail: "Form order, cek status, portal file" },
  { step: "02", title: "in.torma", detail: "Validasi server, harga, izin, audit" },
  { step: "03", title: "Layanan", detail: "Data, berkas, notifikasi nyata" },
  { step: "04", title: "Console owner", detail: "Perintah kerja lewat gateway" },
] as const;

export default async function DevPage() {
  // Izin diperiksa ulang di server walaupun middleware sudah menjaga /admin.
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) redirect("/admin/login");

  const repoSlug = process.env.GITHUB_REPOSITORY?.trim() ?? "";
  const repoHref = repoSlug
    ? `https://github.com/${repoSlug.split("/").map(encodeURIComponent).join("/")}`
    : "https://github.com";

  // Hanya status boolean, peran, dan tautan publik yang dikirim ke klien.
  // Tidak ada URL internal, connection string, atau secret. Tidak ada query DB baru.
  const contexts: DevContextCard[] = [
    {
      key: "repo",
      title: "Repo",
      role: "Sumber kode dan riwayat perubahan aplikasi.",
      href: repoHref,
      configured: Boolean(repoSlug),
      hint: "Atur GITHUB_REPOSITORY agar tautan repo aktif.",
    },
    {
      key: "vercel",
      title: "Vercel",
      role: "Tempat aplikasi dijalankan dan dipantau.",
      href: "https://vercel.com/dashboard",
      configured: Boolean(process.env.VERCEL || process.env.VERCEL_URL || process.env.NEXT_PUBLIC_SITE_URL),
      hint: "Hubungkan project ke deployment Vercel.",
    },
    {
      key: "neon",
      title: "Neon",
      role: "Order, pelanggan, promo, dan log aktivitas.",
      href: "https://console.neon.tech/",
      configured: Boolean(process.env.DATABASE_URL?.trim()),
      hint: "Atur DATABASE_URL di environment Vercel.",
    },
    {
      key: "drive",
      title: "Google Drive",
      role: "Tempat penyimpanan berkas order dan upload.",
      href: "https://drive.google.com/",
      configured: driveEnabled(),
      hint: "Atur kredensial Google dan folder Drive.",
    },
    {
      key: "wa",
      title: "WhatsApp",
      role: "Notifikasi status dan pengingat order.",
      href: "https://docs.fonnte.com/",
      configured: Boolean(
        process.env.FONNTE_TOKEN?.trim() ||
          process.env.OPENWA_API_KEY?.trim() ||
          process.env.META_WA_TOKEN?.trim(),
      ),
      hint: "Atur penyedia WhatsApp yang dipakai aplikasi.",
    },
    {
      key: "opencode",
      title: "OpenCode",
      role: "Server yang menjalankan perintah console ini.",
      href: "https://opencode.ai/docs",
      configured: readOpencodeConfig().configured,
      hint: "Atur OPENCODE_BASE_URL dan secret hanya di server.",
    },
  ];
  const connected = contexts.filter((context) => context.configured).length;

  return (
    <AdminShell active="dev">
      <section className="card rounded-tag-lg p-5 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">Owner only · maintenance</p>
            <h1 className="mt-4">
              <picture className="block">
                <source media="(prefers-color-scheme: light)" srcSet="/brand/intorma-dev-black.svg" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/intorma-dev-white.svg"
                  alt="intorma.dev"
                  className="w-44 max-w-full sm:w-56"
                />
              </picture>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute sm:text-base">
              Ruang kerja owner untuk memeriksa alur aplikasi, status integrasi, dan perubahan aman.
              Perintah dijalankan sebagai eksekusi kode di server, bukan sekadar obrolan.
            </p>
          </div>
        </div>
      </section>

      <section id="koneksi" aria-labelledby="koneksi-title" className="card mt-6 rounded-tag-lg p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">Peta koneksi</p>
            <h2 id="koneksi-title" className="mt-2 text-xl font-semibold">Satu alur, semua terhubung</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mute">
              Status di bawah dibaca dari environment server saat halaman dimuat. Tidak ada pemeriksaan
              database tambahan, tidak ada polling, dan tidak ada secret yang dikirim ke browser.
            </p>
          </div>
          <p className="mono shrink-0 rounded-tag-sm border border-line bg-panel-2 px-3 py-2 text-xs text-[var(--text)]">
            {connected}/{contexts.length} terhubung
          </p>
        </div>

        <ol className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="Alur data aplikasi">
          {FLOW.map((item, index) => (
            <li
              key={item.step}
              className="rounded-tag-sm border border-line bg-panel/40 px-3 py-3"
            >
              <p className="mono text-[10px] text-accent">{item.step}</p>
              <p className="mt-1 text-sm font-semibold text-[var(--text)]">{item.title}</p>
              <p className="mt-0.5 text-xs leading-5 text-mute">{item.detail}</p>
              {index < FLOW.length - 1 ? (
                <span aria-hidden className="mt-2 block text-xs text-[var(--text-3)]">↓</span>
              ) : null}
            </li>
          ))}
        </ol>

        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {contexts.map((context) => (
            <li key={context.key}>
              <a
                href={context.href}
                target="_blank"
                rel="noreferrer noopener"
                className="flex h-full min-h-28 flex-col justify-between gap-3 rounded-[var(--radius-sharp)] border border-line bg-panel/40 p-3 transition-colors hover:border-[var(--border-2)] hover:bg-panel-2"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text)]">{context.title}</span>
                  <span
                    className={`mono shrink-0 rounded-tag-sm border px-2 py-0.5 text-[10px] ${
                      context.configured
                        ? "border-accent/50 text-accent"
                        : "border-line text-[var(--text-3)]"
                    }`}
                  >
                    {context.configured ? "Terhubung" : "Perlu diatur"}
                  </span>
                </span>
                <span className="block text-xs leading-5 text-[var(--text-2)]">{context.role}</span>
                <span className="text-[10px] leading-4 text-mute">
                  {context.configured ? "Buka layanan ↗" : context.hint}
                </span>
              </a>
            </li>
          ))}
        </ul>

        <p className="mt-5 border-t border-line pt-4 text-xs leading-5 text-mute">
          Halaman ini tidak menulis ke database, tidak mengirim WhatsApp, dan tidak mengubah environment.
          Perintah dari console tercatat di log audit dengan aktor owner.
        </p>
      </section>

      <DevConsole />
    </AdminShell>
  );
}
