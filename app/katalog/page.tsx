import Link from 'next/link';
import { NextShell } from '../_components/NextShell';
import { storeRepo } from '../../server/store';
import { rupiah } from '../../src/lib/format';

export const dynamic = 'force-dynamic';

export default async function KatalogPage(props: {
  searchParams: Promise<{ q?: string; kategori?: string }>;
}) {
  const params = await props.searchParams;
  const q = String(params.q ?? '').trim().toLowerCase();
  const kategori = String(params.kategori ?? '').trim().toLowerCase();
  const allServices = await storeRepo.getServices(false).catch(() => []);

  const filtered = allServices.filter((s) => {
    if (kategori && kategori !== 'semua' && s.category !== kategori) return false;
    if (q) {
      const hay = `${s.name} ${s.blurb} ${s.id} ${s.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Katalog Layanan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {filtered.length} layanan ditampilkan dari {allServices.length} layanan aktif.
          </p>
        </div>

        <form action="/katalog" method="GET" className="flex flex-wrap gap-2">
          <input
            type="search"
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Cari layanan..."
            className="min-h-11 min-w-[200px] flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          />
          <select
            name="kategori"
            defaultValue={kategori || 'semua'}
            className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="semua">Semua kategori</option>
            <option value="print">Cetak</option>
            <option value="design">Desain</option>
            <option value="other">Lainnya</option>
          </select>
          <button
            type="submit"
            className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] cursor-pointer"
          >
            Filter
          </button>
        </form>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((service) => (
            <div key={service.id} className="card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-1.5">
                <span className="inline-block rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  {service.category} · {service.pricing_model}
                </span>
                <h2 className="text-base font-semibold">{service.name}</h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{service.blurb}</p>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
                <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                  {service.price_from > 0 ? `Mulai ${rupiah(service.price_from)}` : 'Sesuai brief'}
                </span>
                <Link
                  href={`/order?layanan=${encodeURIComponent(service.id)}`}
                  className="inline-flex min-h-9 items-center rounded-md border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
                >
                  Pesan →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </NextShell>
  );
}
