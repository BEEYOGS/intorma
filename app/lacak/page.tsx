import Link from 'next/link';
import { NextShell } from '../_components/NextShell';

export default function LacakIndexPage() {
  return (
    <NextShell>
      <section className="shell py-12 md:py-16">
        <div className="mx-auto max-w-lg space-y-5 card p-6">
          <h1 className="text-2xl font-semibold tracking-tight">Lacak Pesanan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Gunakan tautan tracking bertoken (<code className="font-mono">/track/…</code>) yang diberikan setelah checkout untuk memantau timeline 8 tahap secara real-time.
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Belum punya pesanan?{' '}
            <Link href="/order" className="font-medium text-[var(--accent)] hover:underline">
              Buat pesanan baru
            </Link>
            .
          </p>
        </div>
      </section>
    </NextShell>
  );
}
