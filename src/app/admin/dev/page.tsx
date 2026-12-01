import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, GitBranch, ShieldCheck, Terminal } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { DevConsole, type DevContextCard } from "@/components/DevConsole";
import { requireAdminPermission } from "@/lib/auth";
import { driveEnabled } from "@/lib/drive";
import { readOpencodeConfig } from "@/lib/opencode-gateway";
import { waConfigured } from "@/lib/wa";

export const dynamic = "force-dynamic";
export const metadata = { title: "intorma.dev", robots: { index: false, follow: false } };

export default async function DevPage() {
  // Izin diperiksa ulang di server walaupun middleware sudah menjaga /admin.
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) redirect("/admin/login");

  const repoSlug = process.env.GITHUB_REPOSITORY?.trim() || "BEEYOGS/intorma";
  const repoHref = `https://github.com/${repoSlug.split("/").map(encodeURIComponent).join("/")}`;

  // Hanya status boolean, peran, dan tautan publik yang dikirim ke klien.
  // Tidak ada URL internal, connection string, atau secret. Tidak ada query DB baru.
  const contexts: DevContextCard[] = [
    {
      key: "repo",
      title: "Repo",
      role: "Sumber kode dan riwayat perubahan aplikasi.",
      href: repoHref,
      configured: true,
      hint: "Repository utama proyek in.torma.",
    },
    {
      key: "vercel",
      title: "Vercel",
      role: "Tempat aplikasi dijalankan dan dipantau.",
      href: "https://vercel.com/dashboard",
      configured: Boolean(
        process.env.VERCEL ||
          process.env.VERCEL_URL ||
          (process.env.VERCEL_TOKEN && process.env.VERCEL_PROJECT_ID),
      ),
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
      configured: waConfigured(),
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
  const configuredCount = contexts.filter((context) => context.configured).length;

  return (
    <AdminShell active="dev">
      <section
          data-motion="reveal-scale"
          className="card relative isolate overflow-hidden rounded-[var(--radius-sharp)] border-accent/25 bg-panel/70 p-5 sm:p-7 xl:p-8"
      >
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-2/3 bg-gradient-to-l from-accent/[0.12] via-accent/[0.035] to-transparent" />
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-32 size-80 rounded-full border border-accent/10" />
          <div aria-hidden className="pointer-events-none absolute -right-5 -top-20 size-56 rounded-full border border-accent/10" />
          <div className="relative grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(17rem,0.7fr)] xl:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-tag-sm border border-accent/30 bg-accent/[0.08] px-2.5 py-1.5">
                  <span aria-hidden className="size-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />
                  <span className="mono text-2xs uppercase tracking-[0.14em] text-accent">Private control plane</span>
                </span>
                <span className="mono text-2xs uppercase tracking-[0.14em] text-[var(--text-3)]">Owner only · production-aware</span>
              </div>
              <h1 className="mt-5">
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
              <p className="mt-4 max-w-2xl text-sm leading-6 text-mute sm:text-base">
                Satu ruang untuk mengobservasi sistem, mendiagnosis gateway, dan mengarahkan pekerjaan ke workspace OpenCode.
                Aksi tetap lewat proxy server dan mengikuti batas aman produksi.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link href="/admin/dev-agent" className="btn min-h-12 gap-2 bg-accent px-4 text-sm text-white hover:bg-accent-strong">
                  Buka workspace agen <ArrowRight aria-hidden className="size-4" />
                </Link>
                <a href="#gateway" className="btn btn-outline min-h-12 px-4 text-sm">
                  Status gateway
                </a>
              </div>
            </div>

            <aside aria-label="Batas dan konteks sistem" className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1">
              <div className="flex min-w-0 items-center gap-3 rounded-tag-sm border border-line bg-[var(--bg)]/55 p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-tag-sm border border-accent/25 bg-accent/[0.07] text-accent">
                  <GitBranch aria-hidden className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="mono block text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">Source of truth</span>
                  <span className="mt-1 block truncate text-sm font-medium text-[var(--text)]">BEEYOGS/intorma</span>
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-3 rounded-tag-sm border border-line bg-[var(--bg)]/55 p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-tag-sm border border-accent/25 bg-accent/[0.07] text-accent">
                  <Terminal aria-hidden className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="mono block text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">Execution</span>
                  <span className="mt-1 block truncate text-sm font-medium text-[var(--text)]">Remote · OpenCode</span>
                </span>
              </div>
              <div className="flex min-w-0 items-center gap-3 rounded-tag-sm border border-line bg-[var(--bg)]/55 p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-tag-sm border border-accent/25 bg-accent/[0.07] text-accent">
                  <ShieldCheck aria-hidden className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="mono block text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">Secret boundary</span>
                  <span className="mt-1 block truncate text-sm font-medium text-[var(--text)]">Server-side proxy</span>
                </span>
              </div>
            </aside>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="mono text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">
              System map <span className="mx-1 text-accent">/</span> {contexts.length} integrations
            </p>
            <p className="mono rounded-tag-sm border border-line bg-[var(--bg)]/50 px-3 py-2 text-xs text-mute">
              {configuredCount}/{contexts.length} dikonfigurasi
            </p>
          </div>
      </section>

      <DevConsole cards={contexts} />
    </AdminShell>
  );
}
