import { NextShell } from '../_components/NextShell';
import { NextOrderClient } from '../_components/NextOrderClient';
import { storeRepo } from '../../server/store';

export const dynamic = 'force-dynamic';

export default async function OrderPage(props: {
  searchParams: Promise<{ layanan?: string; w?: string; h?: string }>;
}) {
  const params = await props.searchParams;
  const services = await storeRepo.getServices(false).catch(() => []);
  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-semibold tracking-tight">Buat Pesanan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Lengkapi spesifikasi, periksa file lewat Pre-Press Checker, dan dapatkan tautan tracking real-time.
          </p>
        </div>
        <NextOrderClient
          services={services}
          initialServiceId={params.layanan}
          initialWidth={params.w}
          initialHeight={params.h}
        />
      </section>
    </NextShell>
  );
}
