import Link from 'next/link';
import { NextShell } from '../_components/NextShell';

export default function LacakIndexPage() {
  return (
    <NextShell>
      <section className="shell py-12 md:py-16">
        <div className="oc-card mx-auto max-w-lg space-y-5 p-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">Lacak Pesanan</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Gunakan tautan tracking bertoken (<code className="font-mono">/track/…</code>) yang diberikan setelah checkout untuk memantau timeline 8 tahap secara real-time.
          </p>
          <p className="text-xs text-[var(--v2-text-faint)]">
            Belum punya pesanan?{' '}
            <Link href="/order" className="font-medium text-[var(--v2-text-accent)] hover:underline">
              Buat pesanan baru
            </Link>
            .
          </p>
        </div>
      </section>
    </NextShell>
  );
}
