'use client';

import { useMemo, useState } from 'react';
import { CalendarDays } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import {
  EVENT_MONTHS,
  EVENT_TYPE_META,
  eventsForMonth,
  formatEventDate,
} from '../../../src/lib/national-events';

export default function AdminKalenderPage() {
  const [month, setMonth] = useState(() => new Date().getMonth());
  const events = useMemo(() => eventsForMonth(month), [month]);

  return (
    <NextAdminShell title="Kalender Event">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Kalender Event Tahunan</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Antisipasi lonjakan order musiman dan persiapan stok bahan H-14 hingga H-45.
          </p>
        </div>
        <Select
          value={String(month)}
          onChange={(e) => setMonth(Number(e.target.value))}
          aria-label="Pilih bulan"
          className="min-w-[160px]"
        >
          {EVENT_MONTHS.map((label, idx) => (
            <option key={label} value={String(idx)}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {events.length === 0 ? (
        <p className="card p-6 text-sm text-[var(--text-muted)]">Tidak ada event besar tercatat pada bulan ini.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <article key={event.id} className="card space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-muted)]">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {formatEventDate(event)}
                </p>
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px]">
                  {EVENT_TYPE_META[event.type].label}
                </span>
              </div>
              <h2 className="text-base font-semibold">{event.name}</h2>
              <p className="text-xs text-[var(--text-secondary)]">{event.angle}</p>
              <p className="font-mono text-[11px] text-[var(--accent)]">
                Mulai persiapan: H-{event.lead_days}
              </p>
            </article>
          ))}
        </div>
      )}
    </NextAdminShell>
  );
}
