'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, MapPin, MessageCircle } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { getStudioStatus, SINGKAWANG_SCHEDULE, type StudioStatus } from '../../src/lib/studio-hours';

export default function JamBukaPage() {
  const [status, setStatus] = useState<StudioStatus | null>(null);

  useEffect(() => {
    setStatus(getStudioStatus(new Date()));
    const timer = window.setInterval(() => setStatus(getStudioStatus(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <NextShell>
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Operasional &amp; lokasi studio
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Jam Buka in.torma Singkawang</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Seluruh jadwal mengikuti zona waktu Waktu Indonesia Barat (WIB / UTC+7).
          </p>
        </div>

        <div className="card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-medium">
              <span
                className={`inline-block size-2.5 rounded-full ${
                  status?.isOpen ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                }`}
              />
              <span className={status?.isOpen ? 'text-[var(--success-fg)]' : 'text-[var(--warning-fg)]'}>
                {status ? status.statusText : 'Memeriksa status jam operasional…'}
              </span>
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {status ? `${status.dayLabel}, ${status.wibTimeLabel}` : '--:-- WIB'}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {status?.nextOpenLabel ?? 'Senin–Sabtu 08:00–17:00 WIB'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/order"
              className="inline-flex min-h-11 items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]"
            >
              Buat Pesanan
            </Link>
            <Link
              href="/pesan"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-hover)]"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Chat Studio
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[360px] text-left text-sm">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Hari</th>
                <th className="px-4 py-3 text-right">Jam Operasional (WIB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {SINGKAWANG_SCHEDULE.map((day) => {
                const isToday = status?.dayLabel === day.label;
                return (
                  <tr key={day.dayIndex} className={isToday ? 'bg-[var(--accent-soft)]' : undefined}>
                    <td className="px-4 py-3 font-medium">
                      {day.label}
                      {isToday && (
                        <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--on-accent)]">
                          Hari ini
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {day.openHour !== null && day.closeHour !== null
                        ? `${String(day.openHour).padStart(2, '0')}:00 – ${String(day.closeHour).padStart(2, '0')}:00 WIB`
                        : 'Tutup'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="card space-y-2 p-5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold">
              <MapPin className="size-4 text-[var(--accent)]" aria-hidden="true" />
              Lokasi Pengambilan
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Studio in.torma, Kota Singkawang, Kalimantan Barat. Ambil langsung tanpa ongkir setelah status pesanan siap diambil.
            </p>
          </div>
          <div className="card space-y-2 p-5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold">
              <Clock className="size-4 text-[var(--accent)]" aria-hidden="true" />
              Order di Luar Jam Buka
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              Formulir order &amp; unggah desain tetap buka 24 jam. Pesanan yang masuk malam hari diproses mulai pukul 08:00 WIB hari kerja berikutnya.
            </p>
          </div>
        </div>
      </section>
    </NextShell>
  );
}
