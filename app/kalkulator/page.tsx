import { NextShell } from '../_components/NextShell';
import { NextCalculatorClient } from '../_components/NextCalculatorClient';
import { storeRepo } from '../../server/store';

export const dynamic = 'force-dynamic';

export default async function KalkulatorPage() {
  const services = await storeRepo.getServices(false).catch(() => []);
  return (
    <NextShell>
      <section className="shell space-y-6 py-10 md:py-14">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-semibold tracking-tight">Kalkulator Cetak</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Hitung estimasi biaya meteran maupun satuan. Harga akhir selalu diverifikasi ulang di server saat checkout.
          </p>
        </div>
        <NextCalculatorClient services={services} />
      </section>
    </NextShell>
  );
}
