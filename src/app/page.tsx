import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Calculator,
  Check,
  CreditCard,
  Layers3,
  MessageCircle,
  Palette,
  Search,
  Sparkles,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { HeroMotionArt } from "@/components/HeroMotionArt";
import { ProductIllustration } from "@/components/ProductIllustration";
import { StatusBadge } from "@/components/Chrome";
import { BankLogo } from "@/components/BankLogo";
import { CopyTextButton } from "@/components/CopyTextButton";
import { WhatsAppIcon, WhatsAppLink } from "@/components/WhatsApp";
import { STATUS_META, asStatus } from "@/lib/status";
import { isAdmin } from "@/lib/auth";
import { getPublicActivity } from "@/lib/data";
import { getServices } from "@/lib/db";
import { sql } from "@/lib/db";
import { tanggal } from "@/lib/format";
import { priceLabel } from "@/lib/pricing";

export const metadata = {
  alternates: { canonical: "/" },
};

const WORKFLOW_STEPS = [
  { num: "01", title: "Pilih & atur", desc: "Pilih layanan, lalu tentukan paket atau spesifikasi yang tersedia.", icon: Palette },
  { num: "02", title: "Lihat total", desc: "Total dihitung dari pilihanmu dan terlihat sebelum pesanan dibuat.", icon: Calculator },
  { num: "03", title: "Bayar & konfirmasi", desc: "Transfer sesuai total, lalu kirim bukti transfer lewat WhatsApp.", icon: CreditCard },
  { num: "04", title: "Lacak & terima", desc: "Pantau status lewat halaman lacak. File final dikirim setelah produksi.", icon: Search },
] as const;

export default async function ProductPage() {
  const [activity, admin, services, reviews] = await Promise.all([
    getPublicActivity(),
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
  const featuredServices = services.slice(0, 9);
  const serviceHighlights = [
    {
      icon: Layers3,
      title: `${services.length} layanan aktif`,
      description: "Desain, cetak, dan kebutuhan kreatif dalam satu katalog.",
    },
    {
      icon: Calculator,
      title: "Harga transparan",
      description: "Atur paket atau spesifikasi; total terlihat sebelum pesanan dibuat.",
    },
    {
      icon: Search,
      title: "Progres dapat dilacak",
      description: "Pantau pesanan menggunakan kode yang kamu terima.",
    },
    {
      icon: MessageCircle,
      title: "Bantuan langsung",
      description: "Tanyakan spesifikasi lewat WhatsApp sebelum memesan.",
    },
  ];

  return (
    <div className="animate-in">
      <TopBar isAdmin={admin} />
      {/* Hero */}
      <section data-motion="hero-section" className="hero-motion pt-24 pb-16 sm:pt-32 sm:pb-20">
        <HeroMotionArt />
        <div className="wrap relative">
          <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
            <div className="hero-copy max-w-3xl">
              <p data-motion="hero-item" className="eyebrow mb-4">Studio desain & cetak — Indonesia</p>
              <h1 data-motion="headline" className="display gradient-text mb-6 text-[clamp(2.5rem,5.5vw,4.25rem)]">
                Ide kamu, dibikin kelihatan.
              </h1>
              <p data-motion="hero-item" className="text-lg leading-relaxed text-[var(--text-2)] max-w-xl mb-8">
                Logo, poster, konten sosial, kemasan, sampai spanduk dan kartu nama. Pilih layanan, atur paket atau spesifikasinya, lalu lihat total sebelum membuat pesanan.
              </p>
              <div className="hero-actions flex flex-wrap items-center gap-3">
                <Link data-motion="magnetic" href="/order" className="btn btn-primary">
                  Mulai pesan <ArrowRight aria-hidden className="hero-cta-arrow size-4" />
                </Link>
                <Link data-motion="magnetic" href="/lacak" className="btn btn-ghost">
                  <Search aria-hidden className="size-4" /> Lacak pesanan
                </Link>
                <a
                  href="#layanan"
                  className="inline-flex min-h-12 items-center text-sm text-[var(--text-2)] underline underline-offset-4 hover:text-[var(--text)]"
                >
                  Lihat layanan
                </a>
              </div>
            </div>
            {featuredServices[0] && (
              <Link
                href={`/order?layanan=${featuredServices[0].id}`}
                className="hero-showcase card"
                aria-label={`Pesan layanan ${featuredServices[0].name}`}
              >
                <div className="hero-showcase__art">
                  <span className="hero-showcase__badge">
                    <Sparkles aria-hidden className="size-3.5" /> Ilustrasi layanan
                  </span>
                  <span aria-hidden className="hero-showcase__orbit" />
                  <ProductIllustration service={featuredServices[0]} className="hero-showcase__illustration" />
                </div>
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="eyebrow">Mulai dari idemu</p>
                      <h2 className="mt-2 text-xl font-semibold tracking-tight text-[var(--text)]">
                        {featuredServices[0].name}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-2)]">
                        {featuredServices[0].blurb}
                      </p>
                    </div>
                    <ArrowUpRight aria-hidden className="hero-showcase__arrow size-5 shrink-0 text-[var(--accent-2)]" />
                  </div>
                  <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-4">
                    <div>
                      <p className="eyebrow">Mulai dari</p>
                      <p className="mono mt-1 text-sm font-semibold text-[var(--accent-2)]">
                        {priceLabel(featuredServices[0])}
                      </p>
                    </div>
                    <span className="text-xs text-[var(--text-3)]">± {featuredServices[0].days} hari</span>
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Service highlights */}
      <section aria-label="Keunggulan layanan" className="border-y border-[var(--border)]">
        <div className="wrap">
          <div data-motion="stagger" className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sharp)] border border-[var(--border)] bg-[var(--border)] lg:grid-cols-4">
            {serviceHighlights.map(({ icon: Icon, title, description }) => (
              <article key={title} className="bg-[var(--panel)] p-4 sm:p-5">
                <Icon aria-hidden className="size-5 text-[var(--accent-2)]" />
                <h2 className="mt-3 text-sm font-semibold text-[var(--text)]">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--text-3)]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="layanan" className="section scroll-mt-24">
        <div className="wrap">
          <div className="flex items-end justify-between mb-8">
            <div data-motion="reveal">
              <p className="eyebrow mb-2">Layanan & harga</p>
              <h2 className="display text-2xl sm:text-3xl">Pilih bentuk yang kamu butuhkan.</h2>
            </div>
            <Link data-motion="magnetic" href="/katalog" className="btn btn-ghost text-sm">
              Semua layanan <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          <p className="text-base text-[var(--text-2)] max-w-2xl mb-10">
            Pilih bahan, ukuran, finishing, dan jumlah—total dihitung otomatis sebelum kamu membayar.
          </p>

          <div data-motion="stagger" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--border)] border border-[var(--border)] rounded-[var(--radius-sharp)] overflow-hidden">
            {featuredServices.map((svc) => (
              <Link
                key={svc.id}
                href={`/order?layanan=${svc.id}`}
                data-motion="reveal"
                className="card-lift group bg-[var(--panel)] p-5 sm:p-6 hover:bg-[var(--panel-2)]"
              >
                <div className="relative mb-4 grid h-32 place-items-center overflow-hidden rounded-tag-sm border border-line bg-white/[0.015] px-4 text-[var(--text-2)] transition-colors group-hover:text-[var(--text)]">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 opacity-[0.16]"
                    style={{
                      backgroundImage: "radial-gradient(currentColor 0.6px, transparent 0.6px)",
                      backgroundSize: "11px 11px",
                    }}
                  />
                  <ProductIllustration service={svc} className="relative h-24 w-full max-w-[220px]" />
                  <ArrowUpRight aria-hidden className="absolute right-3 top-3 size-4 text-[var(--text-3)] transition-colors group-hover:text-[var(--accent-2)]" />
                </div>
                <h3 className="text-base font-medium text-[var(--text)] mb-1">{svc.name}</h3>
                <p className="text-xs text-[var(--text-3)] leading-relaxed min-h-[2.5rem]">{svc.blurb}</p>
                <div className="flex items-center justify-between mt-4">
                  <span className="mono text-sm text-[var(--accent-2)]">{priceLabel(svc)}</span>
                  <span className="text-xs text-[var(--text-3)]">± {svc.days} hari</span>
                </div>
              </Link>
            ))}
          </div>
          {services.length > featuredServices.length && (
            <p className="mt-4 text-xs text-[var(--text-3)]">
              Menampilkan <span data-motion="count">{featuredServices.length}</span> dari{" "}
              <span data-motion="count">{services.length}</span> layanan.{" "}
              <Link href="/katalog" className="inline-flex items-center gap-1 text-[var(--text-2)] underline underline-offset-4 hover:text-[var(--text)]">
                Lihat katalog lengkap <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            </p>
          )}
        </div>
      </section>

      {/* How it works */}
      <section className="section-sm border-t border-[var(--border)]">
        <div className="wrap">
          <div data-motion="reveal">
            <p className="eyebrow mb-2">Cara kerja</p>
            <h2 className="display text-2xl sm:text-3xl mb-10">Jelas dari awal sampai akhir.</h2>
          </div>

          <div data-motion="stagger" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border)] border border-[var(--border)] rounded-[var(--radius-sharp)] overflow-hidden">
            {WORKFLOW_STEPS.map(({ num, title, desc, icon: Icon }) => (
              <div key={num} className="workflow-step bg-[var(--panel)] p-6">
                <div className="mb-4 flex items-center justify-between">
                  <span className="mono text-xs text-[var(--text-3)]">{num}</span>
                  <span className="workflow-icon grid size-9 place-items-center rounded-tag-sm border border-line bg-white/[0.03]">
                    <Icon aria-hidden className="size-4 text-[var(--accent-2)]" />
                  </span>
                </div>
                <h3 className="text-base font-medium text-[var(--text)] mb-2">{title}</h3>
                <p className="text-sm text-[var(--text-2)] leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Payment */}
      <section className="section-sm border-t border-[var(--border)]">
        <div className="wrap">
          <div data-motion="stagger" className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
            <div>
              <p className="eyebrow mb-2">Pembayaran</p>
              <h2 className="display text-2xl sm:text-3xl mb-4">Transfer bank, tanpa ribet.</h2>
              <p className="text-base text-[var(--text-2)] leading-relaxed max-w-md">
                Total sudah tertera di halaman pesanan. Transfer sesuai nominal tersebut, lalu konfirmasi lewat WhatsApp supaya pesanan segera diproses.
              </p>
              <ul className="mt-6 space-y-2 text-sm text-[var(--text-2)]">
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
            <div className="card p-6">
              <p className="eyebrow mb-4">Rekening tujuan</p>
              <div className="flex items-center gap-4 mb-4">
                <div className="grid h-8 w-12 place-items-center rounded border border-[var(--border)] bg-white p-1">
                  <BankLogo bank="BCA" className="h-full w-auto max-w-full object-contain" />
                </div>
                <div>
                  <p className="mono text-lg font-medium text-[var(--text)]">8171700213</p>
                  <p className="text-sm text-[var(--text-2)]">a.n. Yogi</p>
                </div>
              </div>
              <p className="text-xs text-[var(--text-3)]">
                Transfer sesuai total, lalu konfirmasi lewat WhatsApp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="section-sm border-t border-[var(--border)]">
        <div className="wrap">
          <div data-motion="reveal">
            <p className="eyebrow mb-2">Pertanyaan</p>
            <h2 className="display text-2xl sm:text-3xl mb-8">Hal yang sering ditanya.</h2>
          </div>

          <div data-motion="stagger" className="max-w-2xl space-y-px bg-[var(--border)] border border-[var(--border)] rounded-[var(--radius-sharp)] overflow-hidden">
            {[
              { q: "Bagaimana harga ditentukan?", a: "Pilih bahan, ukuran, finishing, dan jumlah. Total langsung dihitung otomatis dan terlihat sebelum kamu membuat pesanan." },
              { q: "Berapa lama pengerjaannya?", a: "Tergantung jenis layanan, rata-rata 1-5 hari kerja. Jadwal pasti dibahas saat konfirmasi." },
              { q: "Bagaimana cara memantau pesanan?", a: "Setelah pesan, kamu dapat kode pesanan. Lacak progresnya kapan saja di halaman lacak." },
              { q: "Bisa revisi?", a: "Bisa. Revisi minor biasanya sudah termasuk. Revisi besar dibahas dulu agar tidak keluar lingkup." },
              { q: "Bagaimana pembayarannya?", a: "Transfer bank sesuai total di halaman pesanan. Konfirmasi via WhatsApp, lalu admin menandai pesanan lunas." },
            ].map((faq) => (
              <details data-motion="reveal" key={faq.q} className="bg-[var(--panel)] group">
                <summary className="flex items-center justify-between p-5 cursor-pointer text-base font-medium text-[var(--text)] hover:bg-[var(--panel-2)] transition-colors list-none">
                  {faq.q}
                  <span className="text-[var(--text-3)] group-open:rotate-45 transition-transform text-lg">+</span>
                </summary>
                <div className="flex items-start justify-between gap-3 px-5 pb-5 text-sm leading-relaxed text-[var(--text-2)]">
                  <span>{faq.a}</span>
                  <CopyTextButton value={faq.a} label={`Salin jawaban: ${faq.q}`} className="shrink-0" />
                </div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="section-sm border-t border-[var(--border)]">
          <div className="wrap">
            <div data-motion="reveal">
              <p className="eyebrow mb-2">Ulasan klien</p>
              <h2 className="display text-2xl sm:text-3xl mb-8">Apa kata mereka.</h2>
            </div>
            <div data-motion="stagger" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((review, index) => (
                <article key={index} className="card p-5">
                  <div className="flex items-center gap-1" role="img" aria-label={`${review.rating} dari 5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span
                        key={i}
                        aria-hidden
                        className="text-sm"
                        style={{ color: i < review.rating ? "var(--accent)" : "var(--text-3)" }}
                      >
                        ★
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-sm leading-6 text-[var(--text-2)]">“{review.comment}”</p>
                  <p className="mt-4 text-xs font-semibold text-[var(--text)]">{review.name}</p>
                  {review.service && <p className="text-xs text-[var(--text-3)]">{review.service}</p>}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="section-sm border-t border-[var(--border)]">
        <div className="wrap">
          <div data-motion="reveal" className="card p-8 sm:p-12 text-center">
            <h2 className="display text-2xl sm:text-3xl mb-3">Mulai dari ceritamu.</h2>
            <p className="text-base text-[var(--text-2)] max-w-md mx-auto mb-6">
              Brief belum rapi? Nggak masalah. Pilih layanan dan isi yang sudah kamu tahu. Sisanya bisa dibicarakan setelahnya.
            </p>
            <div data-motion="stagger" className="flex flex-wrap justify-center gap-3">
              <Link href="/order" className="btn btn-primary">
                Mulai pesan
              </Link>
              <WhatsAppLink text="Halo in.torma, saya mau tanya soal layanan desain dan cetak." className="btn btn-ghost">
                <WhatsAppIcon aria-hidden className="size-4" /> Tanya dulu
              </WhatsAppLink>
            </div>
          </div>
        </div>
      </section>

      {/* Public activity: layanan, status, dan tanggal saja. Nama pelanggan dan
          kode pesanan tidak pernah dirender ke pengunjung anonim. */}
      {activity.length > 0 && (
        <section className="section-sm border-t border-[var(--border)]">
          <div className="wrap">
            <div data-motion="reveal">
              <p className="eyebrow mb-2">Aktivitas terbaru</p>
              <h2 className="display text-2xl sm:text-3xl mb-8">Pesanan terbaru.</h2>
            </div>
            <div data-motion="reveal" className="border border-[var(--border)] rounded-[var(--radius-sharp)] overflow-hidden">
              <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Layanan</th>
                    <th>Status</th>
                    <th>Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.map((item) => (
                    <tr key={item.id}>
                      <td className="text-[var(--text)]">{item.service}</td>
                      <td>
                        <StatusBadge
                          color={STATUS_META[asStatus(item.status)].color}
                          label={STATUS_META[asStatus(item.status)].label}
                          status={asStatus(item.status)}
                          compact
                        />
                      </td>
                      <td className="mono text-xs">{tanggal(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-[var(--border)] py-8">
        <div className="wrap">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[var(--text)]">in.torma</p>
              <p className="text-xs text-[var(--text-3)] mt-1">Studio desain & cetak independen. CREATIVE WITHOUT IDEA.</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-3)]">
              <Link href="/order" className="inline-flex min-h-12 items-center hover:text-[var(--text-2)] transition-colors">Pesan</Link>
              <Link href="/kalkulator" className="inline-flex min-h-12 items-center hover:text-[var(--text-2)] transition-colors">Hitung cetak</Link>
              <Link href="/lacak" className="inline-flex min-h-12 items-center hover:text-[var(--text-2)] transition-colors">Lacak</Link>
              <Link href="/download" className="inline-flex min-h-12 items-center hover:text-[var(--text-2)] transition-colors">Aplikasi</Link>
              <WhatsAppLink text="Halo in.torma, saya mau tanya soal layanan desain dan cetak." className="inline-flex min-h-12 items-center gap-1.5 hover:text-[var(--text-2)] transition-colors">
                <WhatsAppIcon aria-hidden className="size-3.5" /> WhatsApp
              </WhatsAppLink>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}