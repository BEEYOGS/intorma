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
      <header className="mb-4 flex flex-col gap-3 rounded-[var(--radius-sharp)] border border-line bg-panel/35 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 items-center gap-4">
          <h1 className="shrink-0">
            <picture className="block">
              <source media="(prefers-color-scheme: light)" srcSet="/brand/intorma-dev-black.svg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/intorma-dev-white.svg" alt="intorma.dev" className="w-32 max-w-full sm:w-40" />
            </picture>
          </h1>
          <div className="hidden h-10 w-px shrink-0 bg-line sm:block" aria-hidden />
          <p className="min-w-0 text-xs leading-5 text-mute sm:text-sm">
            Workspace pengembangan owner-only untuk <span className="mono text-[var(--text)]">BEEYOGS/intorma</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono inline-flex min-h-10 items-center gap-2 rounded-tag-sm border border-line px-3 text-2xs uppercase tracking-[0.1em] text-mute">
            <GitBranch aria-hidden className="size-3.5 text-accent" /> BEEYOGS/intorma
          </span>
          <span className="mono inline-flex min-h-10 items-center gap-2 rounded-tag-sm border border-line px-3 text-2xs uppercase tracking-[0.1em] text-mute">
            <ShieldCheck aria-hidden className="size-3.5 text-accent" /> Owner only
          </span>
          <span className="mono inline-flex min-h-10 items-center rounded-tag-sm border border-line px-3 text-xs text-mute">
            {configuredCount}/{contexts.length} dikonfigurasi
          </span>
          <Link href="/admin/dev-agent" className="btn btn-outline min-h-10 gap-2 px-3 text-xs">
            <Terminal aria-hidden className="size-4" /> Agen <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>
      </header>

      <DevConsole cards={contexts} />
    </AdminShell>
  );
}
