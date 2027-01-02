/**
 * Indeks perbandingan varian beranda.
 *
 * Tujuan: menampilkan ketiga arah desain berdampingan sebagai gambar mini
 * (iframe ke rute aslinya) supaya perbandingan dilakukan dengan melihat, bukan
 * membayangkan. Setiap varian dirender di iframe berukuran HP (390x700) dan
 * desktop (1280x800) sekaligus.
 */
import { useState } from 'react';
import { AppLink } from '../../lib/router';

const VARIAN = [
  {
    id: 'a',
    nama: 'A — Rak Katalog',
    ringkas:
      'Merah studio, tipografi padat, angka besar, kartu bergaya label nota. Berani dan berkarakter percetakan.',
    sifat: ['Kontras tinggi', 'Padat informasi', 'Terasa "cetak"'],
  },
  {
    id: 'b',
    nama: 'B — Konsol Pertanyaan',
    ringkas:
      'Putih bersih, satu kotak pencarian besar. Pelanggan langsung bertanya "mau bikin apa?" tanpa diganggu.',
    sifat: ['Tenang', 'Satu fokus', 'Cepat sampai tujuan'],
  },
  {
    id: 'c',
    nama: 'C — Lembar Kerja',
    ringkas:
      'Kertas krem hangat, blok besar mudah diketuk di HP, alur 1-2-3 mengikuti cara orang benar-benar memesan.',
    sifat: ['Ramah', 'Mobile-first', 'Alur jelas'],
  },
] as const;

type Ukuran = 'hp' | 'desktop';

export function VariantIndex() {
  const [ukuran, setUkuran] = useState<Ukuran>('hp');

  return (
    <div className="min-h-dvh bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <header className="sticky top-0 z-10 border-b border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]/95 backdrop-blur">
        <div className="shell flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <h1 className="text-[15px] font-semibold">Perbandingan varian beranda</h1>
            <p className="text-xs text-[var(--v2-text-muted)]">
              Tiga arah visual. Beranda asli tidak berubah.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-[var(--v2-border-base)] p-1">
            {(['hp', 'desktop'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUkuran(u)}
                aria-pressed={ukuran === u}
                className={
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors ' +
                  (ukuran === u
                    ? 'bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)]'
                    : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]')
                }
              >
                {u === 'hp' ? 'HP 390px' : 'Desktop 1280px'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="shell py-6">
        <div className={ukuran === 'hp' ? 'grid gap-6 md:grid-cols-3' : 'grid gap-6'}>
          {VARIAN.map((v) => (
            <section key={v.id} className="min-w-0">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">{v.nama}</h2>
                <AppLink
                  href={`/varian/${v.id}`}
                  className="shrink-0 text-xs text-[var(--v2-text-muted)] underline hover:text-[var(--v2-text-base)]"
                >
                  buka penuh
                </AppLink>
              </div>
              <p className="mb-3 text-xs leading-relaxed text-[var(--v2-text-muted)]">{v.ringkas}</p>
              <ul className="mb-3 flex flex-wrap gap-1.5">
                {v.sifat.map((s) => (
                  <li
                    key={s}
                    className="rounded-full border border-[var(--v2-border-base)] px-2 py-0.5 text-[11px] text-[var(--v2-text-muted)]"
                  >
                    {s}
                  </li>
                ))}
              </ul>
              <div className="overflow-hidden rounded-lg border border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)]">
                <iframe
                  src={`/varian/${v.id}`}
                  title={`Pratinjau varian ${v.nama}`}
                  loading="lazy"
                  className="block border-0"
                  style={{
                    width: ukuran === 'hp' ? 390 : 1280,
                    height: ukuran === 'hp' ? 700 : 800,
                    // Skala iframe HP agar muat di kolom sempit tanpa memotong.
                    transform: ukuran === 'hp' ? 'scale(0.62)' : 'scale(0.62)',
                    transformOrigin: 'top left',
                    marginBottom: ukuran === 'hp' ? -266 : -304,
                    marginRight: ukuran === 'hp' ? -148 : -486,
                  }}
                />
              </div>
            </section>
          ))}
        </div>

        <p className="mt-8 border-t border-[var(--v2-border-base)] pt-4 text-xs text-[var(--v2-text-muted)]">
          Pilih satu arah, lalu arah itu diterapkan ke seluruh aplikasi lewat token desain —
          bukan dengan menulis ulang setiap halaman.
        </p>
      </main>
    </div>
  );
}
