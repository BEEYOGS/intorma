'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Truck } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { getDeliverySlotsForHour, type DeliverySlot } from '../../src/lib/delivery-slot';

export default function JadwalAmbilPage() {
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
    <NextShell>
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[var(--accent)]">
            <Truck className="size-3.5" aria-hidden="true" />
            Pengambilan &amp; kurir lokal
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Slot Jadwal Ambil &amp; Antar Singkawang</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pilih sesi pengambilan di studio atau pengiriman kurir lokal hari ini (Senin–Sabtu, WIB).
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {slots.map((slot) => (
            <div key={slot.id} className={`card space-y-2 p-5 ${slot.available ? '' : 'opacity-60'}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{slot.label}</h2>
                <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${slot.available ? 'bg-[var(--success)]/15 text-[var(--success-fg)]' : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'}`}>
                  {slot.available ? 'Tersedia' : 'Lewat'}
                </span>
              </div>
              <p className="font-mono text-sm text-[var(--accent)]">{slot.window}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          {wibHour !== null ? `Status diperbarui berdasarkan waktu saat ini sekitar pukul ${String(wibHour).padStart(2, '0')}:00 WIB.` : 'Menyesuaikan dengan jam WIB.'}{' '}
          Sesi yang sudah lewat otomatis dialihkan ke hari kerja berikutnya.
        </p>

        <div className="flex flex-wrap gap-3">
          <Link href="/order" className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]">
            Buat Pesanan
          </Link>
          <Link href="/jam-buka" className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] px-5 text-sm font-medium hover:bg-[var(--surface-hover)]">
            Lihat Jam Buka Studio
          </Link>
        </div>
      </section>
    </NextShell>
  );
}
