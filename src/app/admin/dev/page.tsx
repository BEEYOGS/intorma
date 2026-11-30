import { redirect } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { DevConsole, type DevContextCard } from "@/components/DevConsole";
import { requireAdminPermission } from "@/lib/auth";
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

  // Hanya boolean yang dikirim ke klien. Tidak ada URL internal, path, atau secret.
  const contexts: DevContextCard[] = [
    {
      key: "repo",
      title: "Repo",
      description: "Sumber kode dan riwayat perubahan aplikasi.",
      href: repoHref,
      configured: Boolean(repoSlug),
    },
    {
      key: "fonte",
      title: "Fonte",
      description: "Dokumentasi API WhatsApp untuk notifikasi order.",
      href: "https://docs.fonnte.com/",
      configured: Boolean(process.env.FONNTE_TOKEN?.trim()),
    },
    {
      key: "neon",
      title: "Neon",
      description: "Database Postgres yang dipakai aplikasi.",
      href: "https://console.neon.tech/",
      configured: Boolean(process.env.DATABASE_URL?.trim()),
    },
    {
      key: "vercel",
      title: "Vercel",
      description: "Dashboard deployment dan environment produksi.",
      href: "https://vercel.com/dashboard",
      configured: Boolean(process.env.VERCEL || process.env.VERCEL_URL),
    },
    {
      key: "opencode",
      title: "OpenCode",
      description: "Server OpenCode V2 yang menjalankan perintah console ini.",
      href: "https://opencode.ai/docs",
      configured: readOpencodeConfig().configured,
    },
  ];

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
              Sesi kerja untuk memeriksa alur aplikasi dan merencanakan perubahan aman.
              Perintah dijalankan sebagai eksekusi kode di server, bukan sekadar obrolan.
            </p>
          </div>
        </div>
      </section>

      <DevConsole contexts={contexts} />
    </AdminShell>
  );
}
