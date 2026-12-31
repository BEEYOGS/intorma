import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ClipboardCopy,
  Megaphone,
  Search,
  Sparkles,
  Timer,
} from '../../components/ui/d2-icons';
import { copyText, copyFailureMessage } from '../../lib/clipboard';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import {
  EVENT_MONTHS,
  EVENT_TYPE_META,
  NATIONAL_EVENTS_2026,
  daysUntil,
  eventCampaignStart,
  eventsForMonth,
  formatEventDate,
  type NationalEvent,
  type NationalEventType,
} from '../../lib/national-events';

const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

function campaignBrief(event: NationalEvent): string {
  return [
    'BRIEF KAMPANYE — IN.TORMA',
    'Acara : ' + event.name,
    'Tanggal : ' + formatEventDate(event),
    'Tipe : ' + EVENT_TYPE_META[event.type].label,
    'Mulai siap: ' + eventCampaignStart(event).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) + ' (H-' + event.lead_days + ')',
    '',
    'SUDUT KAMPANYE',
    event.angle,
    '',
    'CHECKLIST',
    '- Siapkan 3 opsi visual (feed, story, banner cetak).',
    '- Cek stok bahan dan slot produksi H-14.',
    '- Jadwalkan posting H-7 dan reminder H-1.',
    '- Siapkan diskon/paket khusus dan tautan order.',
    '- Catat performa kampanye setelah acara.',
  ].join('\n');
}

export function AdminCalendarPage() {
  const { showToast } = useToast();
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [type, setType] = useState<'semua' | NationalEventType>('semua');
  const [query, setQuery] = useState('');

  const now = new Date();
  const monthEvents = useMemo(() => eventsForMonth(month), [month]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthEvents.filter((event) => {
      if (type !== 'semua' && event.type !== type) return false;
      if (q && !(event.name + ' ' + event.angle).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [monthEvents, type, query]);

  const activePreparation = useMemo(
    () =>
      NATIONAL_EVENTS_2026.filter((event) => {
        const days = daysUntil(event, now);
        return days >= 0 && days <= event.lead_days;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const copyBrief = async (event: NationalEvent) => {
    const result = await copyText(campaignBrief(event));
    if (result.ok) {
      showToast('Brief kampanye ' + event.name + ' disalin.', 'success');
    } else {
      showToast(copyFailureMessage('brief kampanye', result), 'error');
    }
  };

  return (
    <AdminShell
      active="calendar"
      title="Kalender Kampanye"
      actions={
        <span className="rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-2.5 py-1 font-mono text-[10px] text-[var(--v2-text-muted)]">
          {NATIONAL_EVENTS_2026.length} momen 2026
        </span>
      }
    >
      <div className="space-y-5">
        <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--v2-text-accent)]">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                Kalender nasional &amp; komersial
              </p>
              <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--v2-text-base)]">Siapkan kampanye sebelum orang lain ramai.</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--v2-text-muted)]">
                Hari nasional, hari besar agama, dan momen belanja Indonesia dalam satu tempat. Setiap acara punya
                tenggat persiapan sendiri supaya desain, stok, dan produksi tidak bertabrakan.
              </p>
            </div>
            <div className="rounded-[6px] border-[0.5px] border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] px-3.5 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-warning-fg)]">Sedang disiapkan</p>
              <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[var(--v2-warning-fg)]">{activePreparation.length} acara</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
            {EVENT_MONTHS.map((label, index) => {
              const count = eventsForMonth(index).length;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setMonth(index)}
                  className={cx(
                    'rounded-[4px] border-[0.5px] px-1.5 py-2 text-center transition-colors cursor-pointer',
                    month === index
                      ? 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)] shadow-[var(--v2-elevation-raised)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)] hover:border-[var(--v2-border-base)] hover:text-[var(--v2-text-base)]',
                  )}
                >
                  <span className="block text-[10px] font-medium">{label.slice(0, 3)}</span>
                  <span className="mt-0.5 block font-mono text-[9px] opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--v2-border-muted)] p-3">
            <h2 className="text-[13px] font-semibold">{EVENT_MONTHS[month]} 2026</h2>
            <span className="oc-tag tabular-nums">{filtered.length}</span>
            <div className="relative ml-auto min-w-0 sm:w-56">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-3.5 -translate-y-1/2 text-[var(--v2-text-muted)]" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari acara…" className="pl-8" aria-label="Cari acara" />
            </div>
            <Select
              value={type}
              onValueChange={(value) => setType(value as typeof type)}
              options={[
                { value: 'semua', label: 'Semua tipe' },
                ...Object.entries(EVENT_TYPE_META).map(([value, meta]) => ({ value, label: meta.label })),
              ]}
              className="w-full sm:w-44"
              aria-label="Filter tipe acara"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="Tidak ada acara di bulan ini" description="Coba bulan lain atau ubah filter." />
          ) : (
            <div className="grid gap-3 p-3 lg:grid-cols-2">
              {filtered.map((event) => {
                const days = daysUntil(event, now);
                const meta = EVENT_TYPE_META[event.type];
                const start = eventCampaignStart(event);
                const close = days >= 0 && days <= 14;
                return (
                  <article key={event.id} className={cx('rounded-[6px] border-[0.5px] bg-[var(--v2-bg-base)] p-3.5', close ? 'border-[var(--v2-warning-border)]' : 'border-[var(--v2-border-muted)]')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={cx('inline-flex rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-semibold', meta.className)}>{meta.label}</span>
                        <h3 className="mt-1.5 text-sm font-semibold text-[var(--v2-text-base)]">{event.name}</h3>
                        <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">{formatEventDate(event)}</p>
                      </div>
                      <span className={cx('shrink-0 rounded-[4px] border-[0.5px] px-2 py-1 font-mono text-[10px] font-semibold tabular-nums', days < 0 ? 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]' : close ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)] text-[var(--v2-warning-fg)]' : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-muted)]')}>
                        {days < 0 ? 'Lewat' : days === 0 ? 'Hari ini' : 'H-' + days}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--v2-text-muted)]">{event.angle}</p>
                    <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                      <Timer aria-hidden="true" className="size-3" />
                      Mulai persiapan {start.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} · H-{event.lead_days}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--v2-border-muted)] pt-2.5">
                      <Button size="sm" variant="secondary" onClick={() => void copyBrief(event)}>
                        <ClipboardCopy aria-hidden="true" className="size-3.5" />
                        Salin brief
                      </Button>
                      {event.type === 'momen-komersial' && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--v2-warning-fg)]">
                          <Megaphone aria-hidden="true" className="size-3" />
                          Peluang promo
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4 text-[var(--v2-text-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">Cara pakai kalender ini</h2>
          </div>
          <ol className="mt-2 grid gap-1.5 text-xs leading-relaxed text-[var(--v2-text-muted)] sm:grid-cols-2">
            <li>1. Cek acara H-45 sampai H-30, lalu salin brief kampanye.</li>
            <li>2. Kunci stok bahan dan slot produksi sebelum promo naik.</li>
            <li>3. Siapkan 3 opsi visual: feed, story, dan banner cetak.</li>
            <li>4. Evaluasi performa H+3 dan simpan aset untuk tahun berikutnya.</li>
          </ol>
        </section>
      </div>
    </AdminShell>
  );
}
