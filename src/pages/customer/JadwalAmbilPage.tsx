import { useEffect, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Truck } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { getDeliverySlotsForHour, type DeliverySlot } from '../../lib/delivery-slot';

export function JadwalAmbilPage() {
  const [slots, setSlots] = useState<DeliverySlot[]>(() => getDeliverySlotsForHour(9));
  const [wibHour, setWibHour] = useState<number | null>(null);

  useEffect(() => {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
    const wib = new Date(utcMs + 7 * 3_600_000);
    setWibHour(wib.getHours());
    setSlots(getDeliverySlotsForHour(wib.getHours()));
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            <Truck className="size-3.5" aria-hidden="true" />
            Pengambilan &amp; kurir lokal
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Slot Jadwal Ambil &amp; Antar Singkawang</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Pilih sesi pengambilan di studio atau pengiriman kurir lokal hari ini (Senin–Sabtu, WIB).
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {slots.map((slot) => (
            <div key={slot.id} className={`oc-card space-y-2 p-5 ${slot.available ? '' : 'opacity-60'}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--v2-text-base)]">{slot.label}</h2>
                <span className={`rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold ${slot.available ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] text-[var(--v2-success-fg)]' : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]'}`}>
                  {slot.available ? 'Tersedia' : 'Lewat'}
                </span>
              </div>
              <p className="font-mono text-sm tabular-nums text-[var(--v2-text-accent)]">{slot.window}</p>
            </div>
          ))}
        </div>

        <p className="text-xs tabular-nums text-[var(--v2-text-faint)]">
          {wibHour !== null ? `Status diperbarui berdasarkan waktu saat ini sekitar pukul ${String(wibHour).padStart(2, '0')}:00 WIB.` : 'Menyesuaikan dengan jam WIB.'}{' '}
          Sesi yang sudah lewat otomatis dialihkan ke hari kerja berikutnya.
        </p>

        <div className="flex flex-wrap gap-3">
          <AppLink href="/order" className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-semibold">
            Buat Pesanan
          </AppLink>
          <AppLink href="/jam-buka" className="oc-btn-neutral inline-flex min-h-11 items-center rounded-[4px] px-5 text-sm font-medium">
            Lihat Jam Buka Studio
          </AppLink>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
