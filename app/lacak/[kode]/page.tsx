import Link from 'next/link';
import { NextShell } from '../../_components/NextShell';

export default async function LacakKodePage(props: { params: Promise<{ kode: string }> }) {
  const { kode } = await props.params;
  return (
    <NextShell>
      <section className="shell py-12 md:py-16">
        <div className="mx-auto max-w-lg space-y-4 card p-6">
          <p className="font-mono text-xs text-[var(--v2-text-muted)]">{decodeURIComponent(kode)}</p>
          <h1 className="text-xl font-semibold">Pelacakan Memerlukan Token atau Verifikasi</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Untuk melindungi privasi pelanggan, halaman pelacakan publik menggunakan token acak di <code className="font-mono">/track/:token</code>. Hubungi studio via WhatsApp jika tautan tracking Anda hilang.
          </p>
          <Link href="/lacak" className="inline-flex text-sm font-medium text-[var(--v2-text-accent)] hover:underline">
            ← Kembali ke halaman lacak
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
