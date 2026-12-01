import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { DevConsole, type DevContextCard } from "@/components/DevConsole";
import { requireAdminPermission } from "@/lib/auth";
import { driveEnabled } from "@/lib/drive";
import { readOpencodeConfig } from "@/lib/opencode-gateway";

export const dynamic = "force-dynamic";
export const metadata = { title: "intorma.dev", robots: { index: false, follow: false } };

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

  return (
    <AdminShell active="dev">
      <section data-motion="reveal" className="card rounded-[var(--radius-sharp)] p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="eyebrow">Owner only · maintenance</p>
            <h1 className="mt-3">
              <picture className="block">
                <source media="(prefers-color-scheme: light)" srcSet="/brand/intorma-dev-black.svg" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/intorma-dev-white.svg"
                  alt="intorma.dev"
                  className="w-40 max-w-full sm:w-52"
                />
              </picture>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-mute">
              Console owner untuk memantau integrasi dan menjalankan perintah aman lewat gateway OpenCode.
            </p>
          </div>
          <p className="mono shrink-0 self-start rounded-tag-sm border border-line bg-panel-2 px-3 py-2 text-xs text-mute sm:self-center">
            {(() => { const connected = contexts.filter((context) => context.configured).length; return `${connected}/${contexts.length} terhubung`; })()}
          </p>
        </div>
      </section>

      <div className="mt-4">
        <Link href="/admin/dev-agent" className="btn btn-outline min-h-12 px-4 text-sm">
          Workspace sesi &amp; progres
        </Link>
      </div>

      <DevConsole cards={contexts} />
    </AdminShell>
  );
}
