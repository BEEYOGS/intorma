import { useEffect, useState } from 'react';
import { AppLink } from '../../lib/router';
import { Clock, MapPin, MessageCircle } from '../../components/ui/d2-icons';
import { Header } from '../../components/layout/Header';
import { Footer } from '../../components/layout/Footer';
import { getStudioStatus, SINGKAWANG_SCHEDULE, type StudioStatus } from '../../lib/studio-hours';

export function JamBukaPage() {
  const [status, setStatus] = useState<StudioStatus | null>(null);

  useEffect(() => {
    setStatus(getStudioStatus(new Date()));
    const timer = window.setInterval(() => setStatus(getStudioStatus(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]">
      <Header />
      <main id="konten" className="flex-1">
      <section className="shell max-w-4xl space-y-8 py-10 md:py-14">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
            Operasional &amp; lokasi studio
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Jam Buka in.torma Singkawang</h1>
          <p className="text-sm text-[var(--v2-text-muted)]">
            Seluruh jadwal mengikuti zona waktu Waktu Indonesia Barat (WIB / UTC+7).
          </p>
        </div>

        <div className="oc-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-medium">
              <span
                className={`inline-block size-2 rounded-full ${
                  status?.isOpen ? 'bg-[var(--v2-success-fg)]' : 'bg-[var(--v2-warning-fg)]'
                }`}
              />
              <span className={status?.isOpen ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-warning-fg)]'}>
                {status ? status.statusText : 'Memeriksa status jam operasional…'}
              </span>
            </div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
              {status ? `${status.dayLabel}, ${status.wibTimeLabel}` : '--:-- WIB'}
            </p>
            <p className="text-xs text-[var(--v2-text-faint)]">
              {status?.nextOpenLabel ?? 'Senin–Sabtu 08:00–17:00 WIB'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <AppLink
              href="/order"
              className="oc-btn-contrast inline-flex min-h-11 items-center rounded-[4px] px-4 text-sm font-semibold"
            >
              Buat Pesanan
            </AppLink>
            <AppLink
              href="/pesan"
              className="oc-btn-neutral inline-flex min-h-11 items-center gap-2 rounded-[4px] px-4 text-sm font-medium"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Chat Studio
            </AppLink>
          </div>
        </div>

        <div className="oc-card overflow-x-auto oc-chat-scrollbar">
          <table className="w-full min-w-[360px] text-left text-sm">
            <thead className="border-b border-[var(--v2-border-muted)] font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
              <tr>
                <th className="px-4 py-3">Hari</th>
                <th className="px-4 py-3 text-right">Jam Operasional (WIB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--v2-border-muted)]">
              {SINGKAWANG_SCHEDULE.map((day) => {
                const isToday = status?.dayLabel === day.label;
                return (
                  <tr key={day.dayIndex} className={isToday ? 'bg-[var(--v2-info-bg)]' : 'hover:bg-[var(--v2-row-hover)]'}>
                    <td className="px-4 py-3 font-medium text-[var(--v2-text-base)]">
                      {day.label}
                      {isToday && (
                        <span className="ml-2 rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-bg-accent)] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          Hari ini
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--v2-text-muted)]">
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
          <div className="oc-card space-y-2 p-5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--v2-text-base)]">
              <MapPin className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Lokasi Pengambilan
            </div>
            <p className="text-sm text-[var(--v2-text-muted)]">
              Studio in.torma, Kota Singkawang, Kalimantan Barat. Ambil langsung tanpa ongkir setelah status pesanan siap diambil.
            </p>
          </div>
          <div className="oc-card space-y-2 p-5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--v2-text-base)]">
              <Clock className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
              Order di Luar Jam Buka
            </div>
            <p className="text-sm text-[var(--v2-text-muted)]">
              Formulir order &amp; unggah desain tetap buka 24 jam. Pesanan yang masuk malam hari diproses mulai pukul 08:00 WIB hari kerja berikutnya.
            </p>
          </div>
        </div>
      </section>
          </main>
      <Footer />
    </div>
  );
}
