/**
 * Varian desain beranda — eksplorasi visual, BUKAN pengganti beranda produksi.
 *
 * Kenapa ada berkas ini: pengukuran di browser pada 320px menunjukkan UI lama
 * TIDAK punya cacat terukur (overflow 0px, 0 teks gagal kontras WCAG, target
 * sentuh sudah 44px). Jadi permintaan "rombak total" bukan soal memperbaiki
 * cacat, melainkan soal bahasa visual. Menebak lewat kode adalah cara buruk
 * untuk memutuskan hal itu — lebih baik tiga arah desain yang benar-benar
 * berbeda dirender, dilihat, lalu dipilih.
 *
 * Semua varian ini memakai DATA YANG SAMA dengan beranda asli (`services`,
 * `settings`, `reviews` dari bootstrap) dan URL yang sama, jadi tidak ada
 * fitur atau data baru yang dikarang: yang berubah hanya cara menyajikannya.
 *
 * Rute: `/varian/a`, `/varian/b`, `/varian/c`. Beranda `/` tidak disentuh.
 */
import { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Package, Palette, Printer, Search, Sparkles, Star } from '../../components/ui/d2-icons';
import { AppLink, useApp } from '../../lib/router';
import { priceLabel } from '../../lib/pricing';
import { formatWaDisplay, waHref } from '../../lib/format';
import { isiBintang } from '../../lib/star-rating';

/** Angka statis yang dihitung dari data nyata, sama seperti beranda asli. */
function useHomeFacts() {
  const { bootstrap } = useApp();
  const { services, reviews, settings } = bootstrap;

  return useMemo(() => {
    const approved = reviews.filter((review) => review.approved);
    const rating = approved.length
      ? approved.reduce((sum, review) => sum + review.rating, 0) / approved.length
      : 5;
    const minDays = services.length ? Math.min(...services.map((service) => service.days)) : 0;

    // Urutkan untuk keperluan sorotan; tidak mengubah urutan data asli.
    const cheapest = [...services].sort((a, b) => a.price_from - b.price_from).slice(0, 4);
    const fastest = [...services].sort((a, b) => a.days - b.days).slice(0, 3);

    return { services, approved, rating, minDays, cheapest, fastest, settings };
  }, [services, reviews, settings]);
}

/**
 * Varian bisa memakai latar di luar palet token (krem/putih), sehingga
 * `--star` dan `--border-strong` tidak selalu terbaca. Terukur: di atas krem
 * `#e6d9c3`, `--star` (#d4d4d8) hanya mencapai kontras 1.29 — bintang nyaris
 * tak terlihat. Karena itu warna di varian ditulis eksplisit, bukan diwarisi.
 */
/*
 * Bintang rating varian memakai emas gelap di atas krem (#8a5a00 = 4.26:1 di
 * #e6d9c3) karena kuning terang gagal kontras grafis 3:1 di latar terang.
 * Nilai pecahan dibulatkan ke kelipatan 0,5: 4,5 = 4 penuh + 1 setengah.
 * Setengah digambar dengan menumpuk bintang terisi di lapisan `overflow-hidden`
 * selebar 50%, tetap vektor dan memakai `fill: onColor` eksplisit.
 */
function StarRow({
  value,
  className = 'size-3.5',
  onColor = 'currentColor',
  offColor = 'currentColor',
}: {
  value: number;
  className?: string;
  onColor?: string;
  offColor?: string;
}) {
  const isi = isiBintang(value);
  return (
    <span
      role="img"
      className="inline-flex items-center gap-0.5"
      aria-label={`${value.toFixed(1)} dari 5`}
    >
      {isi.map((level, i) => (
        <span key={i} aria-hidden="true" className="relative inline-flex shrink-0">
          <Star
            className={className}
            style={level > 0 ? { color: onColor } : { color: offColor }}
          />
          {level > 0 && (
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: level === 0.5 ? '50%' : '100%' }}
            >
              <Star className={`${className} [&_path]:fill-current`} style={{ color: onColor }} />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// VARIAN A — "Rak Katalog": merah studio, tipografi padat, angka besar.
//
// Arah: meniru label kemasan & spesimen tipografi cetak. Warna aksen merah
// menyala (identitas percetakan), garis tebal, dan setiap kartu menampilkan
// spesifikasi seperti nota kerja — bukan gradien dekoratif.
// ---------------------------------------------------------------------------

export function HomeVariantA() {
  const { services, approved, rating, minDays, cheapest, settings } = useHomeFacts();
  const [kategori, setKategori] = useState<'semua' | 'design' | 'print' | 'other'>('semua');
  const tampil = (kategori === 'semua' ? services : services.filter((s) => s.category === kategori)).slice(0, 8);

  return (
    <div className="min-h-dvh bg-[#0b0b0c] text-[#f5f2ec]" style={{ fontFamily: 'var(--font-sans)' }}>
      {/* Bilah atas tipis, seperti kepala surat nota */}
      <div className="border-b border-[#2a2724] bg-[#8f1d14] px-4 py-1.5 text-[11px] font-medium tracking-[0.14em] text-[#ffe9e2] uppercase">
        Studio desain &amp; cetak · {formatWaDisplay(settings.waNumber)}
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span className="font-serif text-2xl font-semibold tracking-tight">
          in.torma<span className="text-[#ff4a35]">.</span>
        </span>
        <nav className="hidden items-center gap-7 text-sm text-[#b8b2a8] sm:flex">
          <AppLink href="/katalog" className="hover:text-[#ff4a35]">Katalog</AppLink>
          <AppLink href="/kalkulator" className="hover:text-[#ff4a35]">Hitung</AppLink>
          <AppLink href="/lacak" className="hover:text-[#ff4a35]">Lacak</AppLink>
        </nav>
        <AppLink
          href="/order"
          className="inline-flex items-center gap-2 rounded-full bg-[#ff4a35] px-5 py-2.5 text-sm font-semibold text-[#0b0b0c] transition-colors hover:bg-[#ff6a58]"
        >
          Mulai pesan <ArrowRight className="size-4" aria-hidden="true" />
        </AppLink>
      </header>

      {/* Hero: angka raksasa, bukan ilustrasi */}
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-14">
        <p className="mb-5 text-[11px] font-semibold tracking-[0.2em] text-[#ff4a35] uppercase">
          Spesimen · 2026
        </p>
        <h1 className="max-w-4xl text-[clamp(2.6rem,9vw,5.6rem)] leading-[0.92] font-semibold tracking-[-0.035em]">
          Cetak yang
          <br />
          <span className="text-[#ff4a35]">bisa dihitung</span>
          <br />
          sebelum bayar.
        </h1>
        <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-[#b8b2a8]">
          Ukuran, bahan, finishing, harga, dan hari kerja — semuanya terbuka di layar ini.
          Tanpa menebak, tanpa menunggu balasan.
        </p>

        {/* Deret angka: angka besar + label kecil, pola nota */}
        <dl className="mt-12 grid grid-cols-2 gap-px border border-[#2a2724] bg-[#2a2724] sm:grid-cols-4">
          {[
            { n: String(services.length), l: 'Layanan aktif' },
            { n: `${minDays}`, l: 'Hari tercepat' },
            { n: rating.toFixed(1), l: 'Rating klien' },
            { n: String(approved.length), l: 'Ulasan' },
          ].map((s) => (
            <div key={s.l} className="bg-[#0b0b0c] px-5 py-5">
              <dd className="text-4xl font-semibold tracking-tight tabular-nums">{s.n}</dd>
              <dt className="mt-1 text-[11px] tracking-[0.12em] text-[#8a847a] uppercase">{s.l}</dt>
            </div>
          ))}
        </dl>
      </section>

      {/* Rak layanan: filter kategori + kartu bergaya label */}
      <section className="border-t border-[#2a2724] bg-[#111012] py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold tracking-tight">Rak layanan</h2>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter kategori">
              {(['semua', 'design', 'print', 'other'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kategori === k}
                  onClick={() => setKategori(k)}
                  className={
                    'inline-flex min-h-11 items-center rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ' +
                    (kategori === k
                      ? 'bg-[#ff4a35] text-[#0b0b0c]'
                      : 'border border-[#2a2724] text-[#b8b2a8] hover:border-[#ff4a35] hover:text-[#ff4a35]')
                  }
                >
                  {k === 'semua' ? 'Semua' : k === 'design' ? 'Desain' : k === 'print' ? 'Cetak' : 'Lainnya'}
                </button>
              ))}
            </div>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tampil.map((s) => (
              <li key={s.id}>
                <AppLink
                  href={`/order?layanan=${s.id}`}
                  className="group flex h-full flex-col justify-between border border-[#2a2724] bg-[#0b0b0c] p-5 transition-colors hover:border-[#ff4a35]"
                >
                  <div>
                    <span className="text-[10px] font-semibold tracking-[0.16em] text-[#8a847a] uppercase">
                      {s.category === 'design' ? 'Desain' : s.category === 'print' ? 'Cetak' : 'Lainnya'}
                      {' · '}
                      {s.days} hari
                    </span>
                    <h3 className="mt-2 text-[17px] leading-snug font-medium">{s.name}</h3>
                  </div>
                  <div className="mt-6 flex items-end justify-between">
                    <span className="text-sm font-semibold tabular-nums text-[#ff4a35]">
                      {priceLabel(s)}
                    </span>
                    <ArrowRight
                      className="size-4 text-[#8a847a] transition-transform group-hover:translate-x-0.5 group-hover:text-[#ff4a35]"
                      aria-hidden="true"
                    />
                  </div>
                </AppLink>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Sorotan harga: tabel, bukan kartu */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Paling ramah kantong</h2>
        <ul className="divide-y divide-[#2a2724] border-y border-[#2a2724]">
          {cheapest.map((s, i) => (
            <li key={s.id}>
              <AppLink
                href={`/order?layanan=${s.id}`}
                className="group grid grid-cols-[2rem_1fr_auto] items-center gap-4 py-4 transition-colors hover:bg-[#111012]"
              >
                <span className="text-xs tabular-nums text-[#8a847a]">{String(i + 1).padStart(2, '0')}</span>
                <span className="text-[15px] group-hover:text-[#ff4a35]">{s.name}</span>
                <span className="text-sm font-semibold tabular-nums">{priceLabel(s)}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-[#2a2724] px-4 py-10 text-center text-sm text-[#8a847a]">
        <p>
          Varian A — arah visual untuk dipilih. Beranda asli tetap di{' '}
          <AppLink href="/" className="text-[#ff4a35] underline">/</AppLink>.
        </p>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// VARIAN B — "Konsol Pertanyaan": putih bersih, satu kotak, sangat tenang.
//
// Arah: pelanggan datang dengan pertanyaan ("berapa?"), bukan untuk melihat
// galeri. Jadi layar pertama adalah satu input besar; semua layanan ada di
// belakangnya, disaring saat mengetik. Tanpa hero gambar, tanpa kartu.
// ---------------------------------------------------------------------------

export function HomeVariantB() {
  const { services, minDays, settings } = useHomeFacts();
  const [q, setQ] = useState('');
  const hasil = q.trim()
    ? services.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6)
    : [];

  return (
    <div className="min-h-dvh bg-white text-neutral-900" style={{ fontFamily: 'var(--font-sans)' }}>
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-6">
        <span className="text-lg font-semibold tracking-tight">
          in.torma
        </span>
        <AppLink href="/lacak" className="text-sm text-neutral-500 transition-colors hover:text-neutral-900">
          Lacak pesanan
        </AppLink>
      </header>

      <main className="mx-auto max-w-3xl px-5 pt-8 sm:pt-16">
        <h1 className="text-[clamp(1.9rem,5.5vw,2.9rem)] leading-[1.1] font-semibold tracking-[-0.025em]">
          Mau bikin apa?
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-neutral-500">
          Ketik jenis pekerjaan, lalu lihat harga dan estimasi harinya saat itu juga.
        </p>

        {/* Satu kotak, fokus penuh */}
        <div className="mt-8">
          <label htmlFor="varian-b-cari" className="sr-only">
            Cari layanan
          </label>
          <div className="flex items-center gap-3 rounded-2xl border-2 border-neutral-900 px-4 py-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--v2-border-focus)]">
            <Search className="size-5 shrink-0 text-neutral-400" aria-hidden="true" />
            <input
              id="varian-b-cari"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="logo, spanduk, kaos, stiker…"
              className="w-full bg-transparent text-[16px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-border-focus)] placeholder:text-neutral-400"
              autoComplete="off"
            />
          </div>

          {q.trim() && (
            <ul className="mt-2 overflow-hidden rounded-2xl border border-neutral-200">
              {hasil.length === 0 ? (
                <li className="px-4 py-4 text-sm text-neutral-500">
                  Tidak ada yang cocok. Coba kata lain, atau{' '}
                  <a href={waHref(settings.waNumber, 'Halo, saya mau tanya layanan.')} className="underline">
                    tanya langsung
                  </a>
                  .
                </li>
              ) : (
                hasil.map((s) => (
                  <li key={s.id} className="border-b border-neutral-100 last:border-0">
                    <AppLink
                      href={`/order?layanan=${s.id}`}
                      className="flex items-center justify-between px-4 py-3.5 transition-colors hover:bg-neutral-50"
                    >
                      <span className="text-[15px]">{s.name}</span>
                      <span className="text-sm tabular-nums text-neutral-500">{priceLabel(s)}</span>
                    </AppLink>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        {/* Jalan pintas: tiga tugas paling sering */}
        <h2 className="mt-14 text-[11px] font-semibold tracking-[0.16em] text-neutral-400 uppercase">
          Paling sering dipakai
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            { href: '/order', icon: Package, t: 'Buat pesanan', d: 'Pilih spesifikasi, lihat total' },
            { href: '/kalkulator', icon: Calculator, t: 'Hitung dulu', d: 'Tanpa komitmen memesan' },
            { href: '/lacak', icon: Search, t: 'Cek pesanan', d: 'Lihat progres produksi' },
          ].map(({ href, icon: Icon, t, d }) => (
            <li key={t}>
              <AppLink
                href={href}
                className="flex h-full items-start gap-3 rounded-xl border border-neutral-200 p-4 transition-colors hover:border-neutral-900"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-medium">{t}</span>
                  <span className="mt-0.5 block text-[13px] text-neutral-500">{d}</span>
                </span>
              </AppLink>
            </li>
          ))}
        </ul>

        <p className="mt-14 border-t border-neutral-200 pt-6 text-[13px] text-neutral-500">
          {services.length} layanan · waktu tercepat {minDays} hari · harga sudah termasuk
          spesifikasi yang kamu pilih.
        </p>
      </main>

      <footer className="mx-auto max-w-3xl px-5 py-10 text-[13px] text-neutral-400">
        Varian B — arah visual untuk dipilih. Beranda asli tetap di{' '}
        <AppLink href="/" className="underline">/</AppLink>.
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// VARIAN C — "Lembar Kerja": berwarna, blok besar, ramah seperti formulir.
//
// Arah: hangat dan jelas, memakai warna kertas krem, blok besar yang mudah
// diketuk di HP, dan alur "1-2-3" yang meniru cara orang benar-benar memesan.
// ---------------------------------------------------------------------------

export function HomeVariantC() {
  const { services, fastest, approved, rating } = useHomeFacts();
  const [buka, setBuka] = useState(0);

  const langkah = [
    { n: 1, t: 'Pilih pekerjaan', d: 'Desain, cetak, atau keduanya — dalam satu formulir.' },
    { n: 2, t: 'Atur ukuran & bahan', d: 'Setiap pilihan langsung mengubah harga di bawahnya.' },
    { n: 3, t: 'Kirim & pantau', d: 'Satu kode untuk status, nota, dan progres produksi.' },
  ];

  return (
    <div className="min-h-dvh bg-[#f2ede3] text-[#1f1a14]" style={{ fontFamily: 'var(--font-sans)' }}>
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6">
        <span className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-[#1f1a14] text-[#f2ede3]">
            <Palette className="size-4" aria-hidden="true" />
          </span>
          in.torma
        </span>
        <AppLink
          href="/order"
          className="rounded-lg bg-[#1f1a14] px-4 py-2 text-sm font-medium text-[#f2ede3] transition-colors hover:bg-[#3a3128]"
        >
          Pesan sekarang
        </AppLink>
      </header>

      <main className="mx-auto max-w-4xl px-5">
        {/* Blok pembuka berwarna */}
        <section className="rounded-3xl bg-[#e6d9c3] px-6 py-10 sm:px-10 sm:py-14">
          <h1 className="max-w-lg text-[clamp(1.9rem,5.5vw,3rem)] leading-[1.05] font-semibold tracking-[-0.025em]">
            Dari ide ke barang cetak, dalam satu lembar kerja.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#5c5347]">
            Tidak perlu bolak-balik tanya harga. Isi spesifikasinya, totalnya muncul di layar.
          </p>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <AppLink
              href="/order"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1f1a14] px-5 py-3 text-sm font-semibold text-[#f2ede3] transition-colors hover:bg-[#3a3128]"
            >
              Mulai pesan <ArrowRight className="size-4" aria-hidden="true" />
            </AppLink>
            <AppLink
              href="/kalkulator"
              className="inline-flex items-center gap-2 rounded-xl border border-[#c4b7a2] px-5 py-3 text-sm font-semibold transition-colors hover:border-[#1f1a14]"
            >
              Hitung tanpa pesan
            </AppLink>
          </div>
          <p className="mt-5 flex items-center gap-2 text-[13px] text-[#5c5347]">
            <StarRow value={rating} onColor="#8a5a00" offColor="#8a7458" />
            <span className="tabular-nums">{rating.toFixed(1)}</span>
            <span>· {approved.length} ulasan</span>
          </p>
        </section>

        {/* Langkah 1-2-3, blok besar untuk HP */}
        <section className="mt-10">
          <h2 className="text-[11px] font-semibold tracking-[0.16em] text-[#585040] uppercase">
            Cara kerjanya
          </h2>
          <ol className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {langkah.map((l) => (
              <li key={l.n} className="rounded-2xl border border-[#d9ccb6] bg-white/60 p-5">
                <span className="grid size-7 place-items-center rounded-full bg-[#1f1a14] text-xs font-semibold text-[#f2ede3] tabular-nums">
                  {l.n}
                </span>
                <h3 className="mt-3 text-[15px] font-semibold">{l.t}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-[#5c5347]">{l.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Daftar cepat */}
        <section className="mt-10">
          <h2 className="text-[11px] font-semibold tracking-[0.16em] text-[#585040] uppercase">
            Tercepat selesai
          </h2>
          <ul className="mt-3 space-y-2">
            {fastest.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setBuka(buka === i ? -1 : i)}
                  aria-expanded={buka === i}
                  className="w-full rounded-2xl border border-[#d9ccb6] bg-white px-5 py-4 text-left transition-colors hover:border-[#1f1a14]"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5">
                      {s.category === 'print' ? (
                        <Printer className="size-4 text-[#585040]" aria-hidden="true" />
                      ) : s.category === 'design' ? (
                        <Palette className="size-4 text-[#585040]" aria-hidden="true" />
                      ) : (
                        <Sparkles className="size-4 text-[#585040]" aria-hidden="true" />
                      )}
                      <span className="text-[15px] font-medium">{s.name}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{priceLabel(s)}</span>
                  </span>
                  {buka === i && (
                    <span className="mt-3 block border-t border-[#e8dfcf] pt-3 text-[13px] text-[#5c5347]">
                      Selesai dalam ±{s.days} hari kerja.{' '}
                      <AppLink href={`/order?layanan=${s.id}`} className="font-semibold text-[#1f1a14] underline">
                        Pesan layanan ini
                      </AppLink>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-12 text-[13px] text-[#585040]">
          {services.length} layanan tersedia. Varian C — arah visual untuk dipilih. Beranda asli
          tetap di <AppLink href="/" className="underline">/</AppLink>.
        </p>
      </main>

      <footer className="mx-auto max-w-4xl px-5 py-10" />
    </div>
  );
}
