import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Layers3,
  Palette,
  Printer,
  Shirt,
  Smartphone,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { BankLogo } from "@/components/BankLogo";
import { HomeHeroPreview } from "@/components/HomeHeroPreview";
import { WhatsAppIcon, WhatsAppLink } from "@/components/WhatsApp";
import { isAdmin } from "@/lib/auth";
import { getServices } from "@/lib/db";
import { sql } from "@/lib/db";
import { priceLabel } from "@/lib/pricing";

export const metadata = {
  alternates: { canonical: "/" },
};

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Pilih & atur spesifikasi",
    desc: "Tentukan layanan desain atau cetak, lalu pilih ukuran, bahan, dan finishing.",
  },
  {
    num: "02",
    title: "Lihat total otomatis",
    desc: "Rincian biaya dan estimasi pengerjaan muncul seketika sebelum kamu memesan.",
  },
  {
    num: "03",
    title: "Bayar & konfirmasi",
    desc: "Transfer sesuai nominal tagihan, lalu catat konfirmasi lewat halaman lacak atau WhatsApp.",
  },
  {
    num: "04",
    title: "Lacak & terima hasil",
    desc: "Pantau progres produksi dengan kode pesanan dan unduh nota PDF kapan saja.",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Bagaimana harga ditentukan?",
    a: "Untuk layanan cetak dan paket desain standar, harga dihitung otomatis berdasarkan ukuran, jumlah unit, bahan, dan finishing pilihanmu. Untuk kebutuhan custom tanpa harga awal, admin mengonfirmasi estimasi biaya via WhatsApp sebelum produksi berjalan.",
  },
  {
    q: "Berapa lama pengerjaannya?",
    a: "Setiap layanan memiliki estimasi hari kerja yang tertera di katalog. Kamu juga dapat memilih opsi pengerjaan cepat pada layanan tertentu atau menetapkan target deadline pada formulir pemesanan.",
  },
  {
    q: "Format file apa yang diterima untuk cetak?",
    a: "Kami menerima PDF siap cetak (CMYK), AI, PSD, CDR, TIFF, PNG resolusi tinggi, atau JPG. File berukuran besar dapat dilampirkan melalui tautan Google Drive atau diunggah lewat formulir pesanan.",
  },
  {
    q: "Bagaimana cara memantau progres pesanan?",
    a: "Setelah pesanan dikirim, kamu menerima kode pesanan. Buka halaman Lacak, masukkan kode tersebut, dan lihat status produksi terbaru kapan saja.",
  },
  {
    q: "Bagaimana pembayarannya?",
    a: "Transfer bank sesuai total di halaman pesanan, lalu konfirmasi lewat WhatsApp atau halaman lacak. Admin menandai pesanan lunas setelah dana terverifikasi.",
  },
] as const;

const PREVIEW_IDS = ["logo", "spanduk-flexi", "kaos-dtf"];

function CategoryArt({ kind }: { kind: "design" | "print" | "merch" }) {
  const Icon = kind === "design" ? Palette : kind === "print" ? Printer : Shirt;
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--bg-2)]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            "linear-gradient(currentColor 0.75px, transparent 0.75px), linear-gradient(90deg, currentColor 0.75px, transparent 0.75px)",
          backgroundSize: "46px 46px",
        }}
      />
      <span className="intorma-frame relative flex size-16 items-center justify-center border border-[var(--border)] bg-[var(--panel)] text-[var(--accent-2)]">
        <Icon aria-hidden className="size-7" />
      </span>
    </div>
  );
}

export default async function ProductPage() {
  const [admin, services, reviews] = await Promise.all([
    isAdmin(),
    getServices(),
    sql`
      select r.name, r.rating, r.comment, r.created_at, coalesce(s.name, o.service_label) as service
      from reviews r
      left join orders o on o.id = r.order_id
      left join services s on s.id = o.service_id
      where r.approved = true
      order by r.created_at desc
      limit 6
    `.then((rows) => rows as Array<{ name: string; rating: number; comment: string; created_at: string | Date; service: string | null }>),
  ]);

  const featuredServices = services.slice(0, 8);
  const previewServices = (() => {
    const picked = PREVIEW_IDS.map((id) => services.find((svc) => svc.id === id)).filter(
      (svc): svc is (typeof services)[number] => Boolean(svc),
    );
    return (picked.length > 0 ? picked : services).slice(0, 3).map((svc) => ({
      id: svc.id,
      name: svc.name,
      blurb: svc.blurb,
      days: svc.days,
      price: priceLabel(svc),
    }));
  })();

  return (
    <div className="animate-in bg-[var(--bg)] text-[var(--text)]">
      <TopBar isAdmin={admin} />

      {/* Hero */}
      <section data-motion="hero-section" className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between gap-8 lg:col-span-6">
              <div>
                <p data-motion="hero-item" className="font-mono text-xs text-[var(--text-3)]">
                  Studio desain &amp; cetak — Indonesia
                </p>
                <h1
                  data-motion="headline"
                  suppressHydrationWarning
                  className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl lg:leading-[1.08] [text-wrap:balance]"
                >
                  Ide kamu, dibikin <span className="text-[var(--accent-2)]">kelihatan.</span>
                </h1>
                <p data-motion="hero-item" className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-2)] sm:text-lg">
                  Desain identitas visual, materi kampanye, dan produksi cetak dalam satu alur terstruktur. Atur
                  spesifikasi, lihat total biaya secara langsung, dan pantau progres produksi tanpa bolak-balik bertanya.
                </p>
                <div data-motion="hero-item" className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    href="/order"
                    className="intorma-pill inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[var(--accent)] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-deep)]"
                  >
                    <span>Mulai Pesan</span>
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                  <Link
                    href="/download"
                    className="intorma-pill inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap border border-[var(--border)] bg-[var(--panel)] px-4 py-3 text-sm font-medium text-[var(--text-2)] transition-colors hover:bg-[var(--panel-2)] hover:text-[var(--text)]"
                  >
                    <Smartphone aria-hidden className="size-4 text-[var(--accent-2)]" />
                    <span>Unduh Aplikasi</span>
                  </Link>
                  <Link
                    href="/katalog"
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 py-2 text-sm font-medium text-[var(--text-2)] underline decoration-[var(--border-2)] underline-offset-4 transition-colors hover:text-[var(--text)]"
                  >
                    Jelajahi <span data-motion="count" suppressHydrationWarning>{services.length}</span> Layanan
                  </Link>
                </div>
              </div>
              <div
                data-motion="hero-item"
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)] pt-5 text-xs text-[var(--text-3)]"
              >
                <span>
                  <span data-motion="count" suppressHydrationWarning>{services.length}</span> layanan aktif
                </span>
                <span aria-hidden>·</span>
                <Link href="/kalkulator" className="underline decoration-[var(--border-2)] underline-offset-4 hover:text-[var(--text-2)]">
                  Kalkulasi harga otomatis
                </Link>
                <span aria-hidden>·</span>
                <span>Kode pelacakan &amp; nota PDF</span>
              </div>
            </div>
            <div data-motion="hero-art" className="flex lg:col-span-6">
              <HomeHeroPreview services={previewServices} />
            </div>
          </div>
        </div>
      </section>

      {/* Kapabilitas studio */}
      <section className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
          <div data-motion="reveal" className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-[var(--text-3)]">Kapabilitas Studio</p>
              <h2 data-motion="split-section" suppressHydrationWarning className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Tiga jalur produksi terintegrasi.
              </h2>
            </div>
            <Link
              href="/kalkulator"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-2)] underline-offset-4 hover:underline"
            >
              <span>Buka Kalkulator Cetak</span>
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </div>

          <div data-motion="stagger" className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Link
              href="/katalog?kategori=design"
              className="intorma-card group overflow-hidden border border-[var(--border)] bg-[var(--panel)] transition-colors hover:border-[var(--border-2)] lg:col-span-6"
            >
              <div className="h-36 w-full overflow-hidden border-b border-[var(--border)] sm:h-44">
                <CategoryArt kind="design" />
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-2xs font-medium text-[var(--accent-2)]">01 — Desain &amp; Identitas</span>
                  <ArrowUpRight aria-hidden className="size-4 text-[var(--text-3)] transition-colors group-hover:text-[var(--text)]" />
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold sm:text-lg">
                  Identitas Brand, UI Web &amp; Materi Kampanye
                </h3>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--text-2)]">
                  Logo, panduan warna, feed media sosial, fotografi produk, hingga desain landing page.
                </p>
                <p className="mt-3 font-mono text-2xs text-[var(--text-3)]">Logo &amp; Brand · UI Web · Feed &amp; Foto</p>
              </div>
            </Link>

            <Link
              href="/katalog?kategori=print"
              className="intorma-card group overflow-hidden border border-[var(--border)] bg-[var(--panel)] transition-colors hover:border-[var(--border-2)] lg:col-span-3"
            >
              <div className="h-36 w-full overflow-hidden border-b border-[var(--border)] sm:h-44">
                <CategoryArt kind="print" />
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xs font-medium text-[var(--success)]">02 — Cetak Presisi</span>
                  <ArrowUpRight aria-hidden className="size-4 text-[var(--text-3)] transition-colors group-hover:text-[var(--text)]" />
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold">Spanduk, Poster &amp; Kartu Nama</h3>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--text-2)]">
                  Hitung otomatis per m² atau per unit lengkap dengan laminasi.
                </p>
                <p className="mt-3 font-mono text-2xs text-[var(--text-3)]">CMYK 300 DPI · Hitung / m² · Laminasi</p>
              </div>
            </Link>

            <Link
              href="/order?layanan=kaos-dtf"
              className="intorma-card group overflow-hidden border border-[var(--border)] bg-[var(--panel)] transition-colors hover:border-[var(--border-2)] lg:col-span-3"
            >
              <div className="h-36 w-full overflow-hidden border-b border-[var(--border)] sm:h-44">
                <CategoryArt kind="merch" />
              </div>
              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-2xs font-medium text-[var(--text-2)]">03 — Kemasan &amp; Merch</span>
                  <ArrowUpRight aria-hidden className="size-4 text-[var(--text-3)] transition-colors group-hover:text-[var(--text)]" />
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold">Label Produk, Vinyl &amp; Kaos DTF</h3>
                <p className="mt-1 line-clamp-2 text-sm text-[var(--text-2)]">
                  Potong kiss cut/die cut presisi serta sablon DTF mulai 1 pcs.
                </p>
                <p className="mt-3 font-mono text-2xs text-[var(--text-3)]">Kiss Cut · Cotton 24s · DTF 1 Pcs</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Layanan */}
      <section id="layanan" className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
          <div data-motion="reveal" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-[var(--text-3)]">Layanan &amp; Harga Awal</p>
              <h2 data-motion="split-section" suppressHydrationWarning className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                Pilih layanan yang kamu butuhkan.
              </h2>
            </div>
            <Link
              href="/katalog"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-2)] transition-colors hover:text-[var(--accent-2)]"
            >
              <span>Lihat semua {services.length} layanan</span>
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>

          <div
            data-motion="stagger"
            className="intorma-card mt-8 divide-y divide-[var(--border)] overflow-hidden border border-[var(--border)] bg-[var(--panel)]"
          >
            {featuredServices.map((svc) => {
              const tone =
                svc.category === "design"
                  ? "border-sky-500/25 bg-sky-500/5"
                  : svc.category === "print"
                    ? "border-emerald-500/25 bg-emerald-500/5"
                    : "border-[var(--border)] bg-[var(--bg-2)]";
              return (
                <Link
                  key={svc.id}
                  href={`/order?layanan=${svc.id}`}
                  data-motion="reveal"
                  className="group flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-[var(--bg-2)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className={`intorma-frame hidden size-10 shrink-0 items-center justify-center border sm:flex ${tone}`}>
                      <Layers3 aria-hidden className="size-4 text-[var(--text-2)]" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-2xs text-[var(--text-3)]">
                        {svc.category === "design" ? "Desain" : svc.category === "print" ? "Cetak & Produksi" : "Konsultasi"} ·{" "}
                        {svc.days} hari
                      </p>
                      <h3 className="font-display text-sm font-semibold text-[var(--text)] transition-colors group-hover:text-[var(--accent-2)] sm:text-base">
                        {svc.name}
                      </h3>
                      <p className="max-w-2xl truncate text-xs text-[var(--text-2)] sm:text-sm">{svc.blurb}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-5 sm:justify-end">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text)] sm:text-sm">
                      {priceLabel(svc)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-3)] group-hover:text-[var(--accent-2)]">
                      <span>Pesan</span>
                      <ArrowRight aria-hidden className="size-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
          {services.length > featuredServices.length && (
            <p className="mt-4 text-xs text-[var(--text-3)]">
              Menampilkan <span data-motion="count" suppressHydrationWarning>{featuredServices.length}</span> dari{" "}
              <span data-motion="count" suppressHydrationWarning>{services.length}</span> layanan.{" "}
              <Link
                href="/katalog"
                className="inline-flex items-center gap-1 text-[var(--text-2)] underline underline-offset-4 hover:text-[var(--text)]"
              >
                Lihat katalog lengkap <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            </p>
          )}
        </div>
      </section>

      {/* Alur pemesanan */}
      <section className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
          <div data-motion="reveal">
            <p className="font-mono text-xs text-[var(--text-3)]">Alur Pemesanan</p>
            <h2 data-motion="split-section" suppressHydrationWarning className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Jelas dari spesifikasi sampai serah terima.
            </h2>
          </div>
          <div
            data-motion="stagger"
            className="intorma-card mt-8 grid grid-cols-1 gap-px overflow-hidden border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-4"
          >
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.num} className="flex flex-col justify-between gap-4 bg-[var(--bg)] p-6">
                <span className="font-mono text-xs font-semibold text-[var(--accent-2)]">{step.num}</span>
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--text)]">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-2)]">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pembayaran + ulasan */}
      <section id="pembayaran" className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div data-motion="reveal" className="space-y-4 lg:col-span-5">
              <div>
                <p className="font-mono text-xs text-[var(--text-3)]">Pembayaran Langsung</p>
                <h2 data-motion="split-section" suppressHydrationWarning className="mt-1 font-display text-2xl font-semibold tracking-tight">Transfer bank, terverifikasi.</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-2)]">
                  Total sudah tertera di halaman pesanan. Transfer sesuai nominal tersebut, lalu konfirmasi lewat
                  WhatsApp atau halaman lacak supaya pesanan segera diproses.
                </p>
              </div>
              <div className="intorma-card border border-[var(--border)] bg-[var(--panel)] p-5">
                <p className="font-mono text-2xs uppercase tracking-[0.12em] text-[var(--text-3)]">Rekening tujuan</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="grid h-8 w-12 place-items-center rounded border border-[var(--border)] bg-white p-1">
                    <BankLogo bank="BCA" className="h-full w-auto max-w-full object-contain" />
                  </div>
                  <div>
                    <p className="mono text-lg font-medium text-[var(--text)]">8171700213</p>
                    <p className="text-sm text-[var(--text-2)]">a.n. Yogi</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-2)]">
                  <li className="flex items-start gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--accent-2)]" />
                    Nominal sesuai total di halaman pesanan.
                  </li>
                  <li className="flex items-start gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--accent-2)]" />
                    Status pembayaran ditandai lunas oleh admin.
                  </li>
                  <li className="flex items-start gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--accent-2)]" />
                    Bukti transfer bisa dikirim langsung di WhatsApp.
                  </li>
                </ul>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-7">
              <div data-motion="reveal">
                <p className="font-mono text-xs text-[var(--text-3)]">Ulasan Klien Terverifikasi</p>
                <h2 data-motion="split-section" suppressHydrationWarning className="mt-1 font-display text-2xl font-semibold tracking-tight">Pengalaman dari proyek nyata.</h2>
              </div>
              {reviews.length > 0 ? (
                <div
                  data-motion="stagger"
                  className="intorma-card divide-y divide-[var(--border)] overflow-hidden border border-[var(--border)] bg-[var(--panel)]"
                >
                  {reviews.slice(0, 3).map((review, index) => (
                    <article key={index} className="space-y-2 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div role="img" className="flex items-center gap-1 text-amber-500" aria-label={`${review.rating} dari 5 bintang`}>
                          {Array.from({ length: review.rating }).map((_, star) => (
                            <span key={star} aria-hidden className="text-sm">
                              ★
                            </span>
                          ))}
                        </div>
                        {review.service && <span className="font-mono text-xs text-[var(--text-3)]">{review.service}</span>}
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--text)]">&ldquo;{review.comment}&rdquo;</p>
                      <p className="text-xs text-[var(--text-3)]">
                        <span className="font-medium text-[var(--text)]">{review.name}</span>
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="intorma-card border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--text-2)]">
                  Ulasan klien akan tampil di sini setelah pesanan pertama selesai.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* PWA */}
      <section className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-12">
          <div
            data-motion="reveal"
            className="intorma-card flex flex-col gap-5 border border-[var(--border)] bg-[var(--panel)] p-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-4 sm:items-center">
              <span className="intorma-pill flex size-12 shrink-0 items-center justify-center border border-[var(--border)] bg-[var(--bg-2)] text-[var(--accent-2)]">
                <Smartphone aria-hidden className="size-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="font-mono text-2xs text-[var(--text-3)]">Android · iOS · Desktop</p>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text)]">
                  Pasang aplikasi in.torma langsung di layar utama perangkatmu.
                </h2>
                <p className="text-xs text-[var(--text-2)] sm:text-sm">
                  Lacak pesanan, hitung kalkulator cetak, dan buka nota A4 lebih cepat tanpa perlu toko aplikasi.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link
                href="/download"
                className="intorma-pill inline-flex items-center gap-2 bg-[var(--accent)] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-deep)]"
              >
                <Smartphone aria-hidden className="size-3.5" />
                <span>Halaman Unduh App</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 sm:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div data-motion="reveal" className="space-y-3 lg:col-span-5">
            <p className="font-mono text-xs text-[var(--text-3)]">Pertanyaan Umum</p>
            <h2 data-motion="split-section" suppressHydrationWarning className="font-display text-2xl font-semibold tracking-tight">Hal yang sering ditanyakan.</h2>
            <p className="text-sm text-[var(--text-2)]">
              Masih ragu soal format file atau spesifikasi bahan? Konsultasikan langsung lewat WhatsApp studio.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/order"
                className="intorma-pill inline-flex items-center gap-2 bg-[var(--text)] px-4 py-2 text-xs font-medium text-[var(--bg)] transition-colors hover:bg-[var(--text-2)]"
              >
                Mulai Pesan
              </Link>
              <WhatsAppLink
                text="Halo in.torma, saya ingin tanya mengenai spesifikasi desain atau cetak."
                className="intorma-pill inline-flex items-center gap-2 border border-[var(--border)] px-4 py-2 text-xs font-medium transition-colors hover:bg-[var(--panel-2)]"
              >
                <WhatsAppIcon aria-hidden className="size-3.5" />
                Chat WhatsApp
              </WhatsAppLink>
            </div>
          </div>

          <div
            data-motion="faq"
            data-motion-stagger
            className="intorma-card divide-y divide-[var(--border)] overflow-hidden border border-[var(--border)] bg-[var(--panel)] lg:col-span-7"
          >
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-[var(--text)] transition-colors hover:bg-[var(--bg-2)]">
                  <span>{item.q}</span>
                  <span aria-hidden className="font-mono text-[var(--text-3)] group-open:hidden">
                    +
                  </span>
                  <span aria-hidden className="hidden font-mono text-[var(--text-3)] group-open:inline">
                    −
                  </span>
                </summary>
                <div className="px-5 pb-4 text-sm leading-relaxed text-[var(--text-2)]">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)] py-8">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-[var(--text)]">in.torma</p>
              <p className="mt-1 text-xs text-[var(--text-3)]">
                Studio desain &amp; cetak independen. Desain jelas, cetak rapi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-3)]">
              <Link href="/order" className="inline-flex min-h-12 items-center transition-colors hover:text-[var(--text-2)]">
                Pesan
              </Link>
              <Link href="/kalkulator" className="inline-flex min-h-12 items-center transition-colors hover:text-[var(--text-2)]">
                Hitung cetak
              </Link>
              <Link href="/lacak" className="inline-flex min-h-12 items-center transition-colors hover:text-[var(--text-2)]">
                Lacak
              </Link>
              <Link href="/download" className="inline-flex min-h-12 items-center transition-colors hover:text-[var(--text-2)]">
                Aplikasi
              </Link>
              <Link href="/faq" className="inline-flex min-h-12 items-center transition-colors hover:text-[var(--text-2)]">
                FAQ
              </Link>
              <WhatsAppLink
                text="Halo in.torma, saya mau tanya soal layanan desain dan cetak."
                className="inline-flex min-h-12 items-center gap-1.5 transition-colors hover:text-[var(--text-2)]"
              >
                <WhatsAppIcon aria-hidden className="size-3.5" /> WhatsApp
              </WhatsAppLink>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
