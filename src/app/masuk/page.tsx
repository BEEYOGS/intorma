import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { CustomerAuthForm } from "@/components/CustomerAuthForm";
import { TopBar } from "@/components/TopBar";
import { getCustomer } from "@/lib/customer-auth";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Masuk ke portal",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; alasan?: string }>;
}) {
  const { next, alasan } = await searchParams;
  const destination =
    next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
      ? next.slice(0, 240)
      : "/portal";
  if (await getCustomer()) redirect(destination);

  const notice =
    alasan === "password"
      ? "Password berhasil diubah. Masuk lagi dengan password baru."
      : alasan === "sesi"
        ? "Semua perangkat telah dikeluarkan. Masuk lagi untuk melanjutkan."
        : alasan === "reset"
          ? "Password berhasil diganti. Masuk lagi dengan password baru."
          : null;

  return (
    <div className="animate-in">
      <TopBar />
      <div data-motion-stagger className="wrap grid gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-center">
        {notice && (
          <p role="status" className="-mb-4 rounded-tag-sm border border-line bg-panel/40 px-4 py-3 text-sm text-[var(--text-2)] lg:col-span-2">
            {notice}
          </p>
        )}
        <div data-motion="reveal">
          <p data-motion="hero-item" className="eyebrow mb-3">Portal klien</p>
          <h1 data-motion="headline" className="display text-3xl sm:text-4xl">Semua pesananmu, dalam satu tempat.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-[var(--text-2)]">
            Masuk untuk melihat status, total, dan riwayat pesanan tanpa perlu mengingat kode satu per satu.
            Membuat akun juga menghubungkan pesanan lama yang memakai nomor WhatsApp yang sama.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-[var(--text-2)]">
            {[
              "Riwayat pesanan lengkap dengan rincian harga",
              "Pesan ulang layanan favorit dalam satu klik",
              "Data diri tersimpan, formulir jadi lebih cepat",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--text-3)]" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm text-mute">
            Belum siap pesan?{" "}
            <Link href="/order" className="inline-flex min-h-12 items-center gap-1 text-[var(--text)] underline underline-offset-4 hover:text-[var(--accent)]">
              Langsung buat pesanan <ArrowRight aria-hidden className="inline size-3.5 align-[-2px]" />
            </Link>
          </p>
        </div>
        <CustomerAuthForm next={destination} />
      </div>
    </div>
  );
}
