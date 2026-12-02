import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/newui/layout/AdminShell";
import { requireAdminPermission } from "@/lib/auth";
import { driveEnabled } from "@/lib/drive";
import { readOpencodeConfig } from "@/lib/opencode-gateway";
import { waConfigured } from "@/lib/wa";
import { execSync } from "node:child_process";

export const dynamic = "force-dynamic";
export const metadata = { title: "intorma.dev", robots: { index: false, follow: false } };

type ContextCard = {
  key: string;
  title: string;
  role: string;
  href: string;
  configured: boolean;
  hint: string;
};

async function gitInfo() {
  try {
    const branch = execSync("git branch --show-current", { encoding: "utf8" }).trim();
    const commit = execSync("git log -1 --pretty=%h %s", { encoding: "utf8" }).trim();
    const status = execSync("git status --porcelain", { encoding: "utf8" }).trim();
    return { branch, commit, dirty: status.length > 0 };
  } catch {
    return { branch: "-", commit: "-", dirty: false };
  }
}

export default async function DevPage() {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) redirect("/admin/login");

  const repoSlug = process.env.GITHUB_REPOSITORY?.trim() || "BEEYOGS/intorma";
  const repoHref = `https://github.com/${repoSlug.split("/").map(encodeURIComponent).join("/")}`;

  const contexts: ContextCard[] = [
    { key: "repo", title: "Repo", role: "Sumber kode dan riwayat perubahan.", href: repoHref, configured: true, hint: "Repository utama proyek." },
    { key: "vercel", title: "Vercel", role: "Tempat aplikasi dijalankan.", href: "https://vercel.com/dashboard", configured: Boolean(process.env.VERCEL || process.env.VERCEL_URL), hint: "Hubungkan project ke Vercel." },
    { key: "neon", title: "Neon", role: "Order, pelanggan, promo, log.", href: "https://console.neon.tech/", configured: Boolean(process.env.DATABASE_URL?.trim()), hint: "Atur DATABASE_URL di Vercel." },
    { key: "drive", title: "Google Drive", role: "Penyimpanan berkas order.", href: "https://drive.google.com/", configured: driveEnabled(), hint: "Atur kredensial Google Drive." },
    { key: "wa", title: "WhatsApp", role: "Notifikasi status order.", href: "https://docs.fonnte.com/", configured: waConfigured(), hint: "Atur penyedia WhatsApp." },
    { key: "opencode", title: "OpenCode", role: "Daemon AI (opsional).", href: "https://opencode.ai/docs", configured: readOpencodeConfig().configured, hint: "Butuh daemon + env server-only." },
  ];
  const configuredCount = contexts.filter((c) => c.configured).length;
  const git = await gitInfo();

  return (
    <AdminShell active="dev" title="Dev Console">
      <header className="mb-4 flex flex-col gap-3 rounded-[var(--radius-sharp)] border border-line bg-panel/35 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="shrink-0">
            <picture className="block">
              <source media="(prefers-color-scheme: light)" srcSet="/brand/intorma-dev-black.svg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/intorma-dev-white.svg" alt="intorma.dev" className="w-28 max-w-full sm:w-36" />
            </picture>
          </h1>
          <p className="text-xs text-mute">Pemantauan integrasi dan sistem.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono inline-flex min-h-9 items-center rounded-tag-sm border border-line px-3 text-xs text-mute">
            {configuredCount}/{contexts.length} terkonfigurasi
          </span>
          <Link href="/admin/dev-agent" className="btn btn-outline min-h-9 px-3 text-xs">Workspace Agen</Link>
        </div>
      </header>

      <section className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {contexts.map((c) => (
          <a key={c.key} href={c.href} target="_blank" rel="noreferrer" className="card block p-4 transition-colors hover:bg-panel/60">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{c.title}</span>
              <span className={`mono text-2xs uppercase tracking-wider ${c.configured ? "text-accent-strong" : "text-mute"}`}>
                {c.configured ? "OK" : "BELUM"}
              </span>
            </div>
            <p className="mt-1 text-xs text-mute">{c.role}</p>
            {!c.configured && <p className="mt-2 text-2xs text-mute">{c.hint}</p>}
          </a>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-1">
        <div className="card p-4">
          <h2 className="text-sm font-medium">Git</h2>
          <p className="mt-2 mono text-xs text-mute">Branch: {git.branch}</p>
          <p className="mono text-xs text-mute">Commit: {git.commit}</p>
          <p className="mono text-xs text-mute">Working tree: {git.dirty ? "ada perubahan" : "bersih"}</p>
        </div>
      </section>
    </AdminShell>
  );
}