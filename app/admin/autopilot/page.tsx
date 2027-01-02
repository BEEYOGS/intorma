'use client';

import { useMemo, useState } from 'react';
import { Send } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { Select } from '../../../src/components/ui/Input';
import { computeDynamicSlaPromise } from '../../../src/lib/smart-sla-engine';
import { simulateMarginBands } from '../../../src/lib/margin-optimizer';
import { computeRfmScore } from '../../../src/lib/rfm-engine';
import { forecastWeeklyCapacity } from '../../../src/lib/capacity-forecast';
import { groupJobsByMedia } from '../../../src/lib/production-batcher';
import { buildOwnerDailyDigest } from '../../../src/lib/whatsapp-digest';
import { type PriorityTier } from '../../../src/lib/rush-surcharge';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminAutopilotPage() {
  const [queueCount, setQueueCount] = useState('14');
  const [dailyCap, setDailyCap] = useState('6');
  const [priority, setPriority] = useState<PriorityTier>('reguler');

  const [hpp, setHpp] = useState('45000');

  const [rfmDays, setRfmDays] = useState('18');
  const [rfmFreq, setRfmFreq] = useState('9');
  const [rfmSpend, setRfmSpend] = useState('5200000');

  const [digestPhone, setDigestPhone] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNote, setSentNote] = useState<{ ok: boolean; text: string } | null>(null);

  const sla = useMemo(
    () =>
      computeDynamicSlaPromise({
        activeQueueOrders: Number(queueCount) || 0,
        dailyCapacity: Number(dailyCap) || 6,
        priority,
      }),
    [queueCount, dailyCap, priority],
  );
  const bands = useMemo(() => simulateMarginBands(Number(hpp) || 0), [hpp]);
  const rfm = useMemo(
    () =>
      computeRfmScore({
        daysSinceLastOrder: Number(rfmDays) || 0,
        orderCount: Number(rfmFreq) || 0,
        totalSpent: Number(rfmSpend) || 0,
      }),
    [rfmDays, rfmFreq, rfmSpend],
  );
  const forecast = useMemo(
    () => forecastWeeklyCapacity([5, 6, 9, 7, 8, 4], Number(dailyCap) || 6),
    [dailyCap],
  );
  const batches = useMemo(
    () =>
      groupJobsByMedia([
        { code: 'INT-261201', media: 'Flexi 340g', areaM2: 3.0 },
        { code: 'INT-261202', media: 'Stiker Vinyl A3+', areaM2: 0.9 },
        { code: 'INT-261203', media: 'Flexi 340g', areaM2: 4.5 },
        { code: 'INT-261204', media: 'Korcin 440g', areaM2: 8.0 },
        { code: 'INT-261205', media: 'Stiker Vinyl A3+', areaM2: 1.5 },
      ]),
    [],
  );

  const digestText = useMemo(
    () =>
      buildOwnerDailyDigest({
        dateLabel: new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        revenueToday: 3_450_000,
        ordersIn: Number(queueCount) || 0,
        ordersPaid: Math.max(0, (Number(queueCount) || 0) - 3),
        ordersOverdue: sla.confidence === 'KETAT' ? 2 : 0,
        bottleneckLabel:
          forecast.overtimeDaysCount > 0
            ? `${forecast.peakDay?.day} (${forecast.peakDay?.utilizationPercent}%)`
            : null,
        lowStockItems: ['Flexi 340g'],
      }),
    [queueCount, sla.confidence, forecast],
  );

  const sendDigest = async () => {
    const phone = digestPhone.trim();
    if (!phone) {
      setSentNote({ ok: false, text: 'Masukkan nomor WA tujuan terlebih dahulu.' });
      return;
    }
    const token = getNextAdminToken();
    if (!token) {
      setSentNote({ ok: false, text: 'Sesi admin belum aktif. Silakan masuk di /admin/login.' });
      return;
    }
    setSending(true);
    setSentNote(null);
    try {
      const res = await fetch('/api/admin/wa/gowa/send', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone, message: digestText }),
      });
      setSentNote(
        res.ok
          ? { ok: true, text: `Digest berhasil dikirim ke ${phone}!` }
          : { ok: false, text: `Gagal kirim (HTTP ${res.status}).` },
      );
    } catch {
      setSentNote({ ok: false, text: 'Gagal menghubungi gateway WhatsApp.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <NextAdminShell title="Autopilot Engine v2">
      <div className="space-y-5">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            High Engine System v2
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Autopilot Operasional Studio
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Dynamic SLA promise, elastisitas margin, RFM scoring, proyeksi kapasitas mingguan, batching bahan, &amp; kirim digest WA otomatis.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              1. Dynamic SLA Promise
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Antrean
                <input
                  type="number"
                  min={0}
                  value={queueCount}
                  onChange={(e) => setQueueCount(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Kapasitas/hr
                <input
                  type="number"
                  min={1}
                  value={dailyCap}
                  onChange={(e) => setDailyCap(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <div>
                <span className="mb-1 block text-xs text-[var(--v2-text-muted)]">Prioritas</span>
                <Select
                  aria-label="Prioritas SLA"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityTier)}
                >
                  <option value="reguler">Reguler</option>
                  <option value="ekspres_24h">Ekspres</option>
                  <option value="kilat_sameday">Kilat</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--v2-text-faint)]">
                  Janji Selesai Realistis
                </p>
                <p className="mt-1 text-base font-semibold text-[var(--v2-text-accent)]">
                  {sla.promiseLabel}
                </p>
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  sla.confidence === 'KETAT'
                    ? 'text-[var(--v2-danger-fg)]'
                    : sla.confidence === 'SEDANG'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-success-fg)]'
                }`}
              >
                {sla.confidence}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. Customer RFM Scoring (1–5)
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Recency (hr)
                <input
                  type="number"
                  min={0}
                  value={rfmDays}
                  onChange={(e) => setRfmDays(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Frequency
                <input
                  type="number"
                  min={0}
                  value={rfmFreq}
                  onChange={(e) => setRfmFreq(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Monetary (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(rfmSpend)}
                  onChange={(e) => setRfmSpend(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
              <span className="font-mono text-xs tabular-nums text-[var(--v2-text-muted)]">
                R:{rfm.r} · F:{rfm.f} · M:{rfm.m} (Total {rfm.total}/15)
              </span>
              <span className="rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--v2-info-fg)]">
                {rfm.segment}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                3. Simulasi Elastisitas Margin
              </h2>
              <label className="flex items-center gap-2 text-xs text-[var(--v2-text-muted)]">
                <span>HPP (Rp)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(hpp)}
                  onChange={(e) => setHpp(digitsOnly(e.target.value))}
                  className="oc-input h-9 w-28 rounded-[4px] px-2.5 font-mono text-xs tabular-nums text-[var(--v2-text-base)]"
                  aria-label="HPP dasar"
                />
              </label>
            </div>
            <div className="space-y-1.5 text-xs">
              {bands.map((b) => (
                <div
                  key={b.targetMarginPercent}
                  className="flex items-center justify-between rounded-[4px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 py-2"
                >
                  <span className="font-mono tabular-nums text-[var(--v2-text-muted)]">
                    Margin {b.targetMarginPercent}%
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--v2-text-accent)]">
                    {rupiah(b.sellingPrice)}
                  </span>
                  <span className="tabular-nums text-[var(--v2-text-faint)]">
                    Ruang diskon ≤{b.maxPromoDiscountPercent}%
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Proyeksi Kapasitas Mingguan
            </h2>
            <div className="grid grid-cols-6 gap-2 text-center">
              {forecast.days.map((d) => (
                <div
                  key={d.day}
                  className={`rounded-[4px] border-[0.5px] p-2 ${
                    d.needsOvertime
                      ? 'border-[var(--v2-warning-border)] bg-[var(--v2-warning-bg)]'
                      : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]'
                  }`}
                >
                  <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">{d.day}</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--v2-text-base)]">
                    {d.projectedOrders}
                  </p>
                  <p
                    className={`font-mono text-[10px] tabular-nums ${
                      d.needsOvertime ? 'text-[var(--v2-warning-fg)]' : 'text-[var(--v2-success-fg)]'
                    }`}
                  >
                    {d.utilizationPercent}%
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs tabular-nums text-[var(--v2-text-muted)]">
              Puncak: <strong className="text-[var(--v2-text-base)]">{forecast.peakDay?.day}</strong> (
              {forecast.peakDay?.utilizationPercent}%) · {forecast.overtimeDaysCount} hari berpotensi lembur.
            </p>
          </section>
        </div>

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            5. Smart Job Batching (Hemat Ganti Roll)
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {batches.map((g) => (
              <div
                key={g.media}
                className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs"
              >
                <p className="font-semibold text-[var(--v2-text-base)]">{g.media}</p>
                <p className="font-mono tabular-nums text-[var(--v2-text-accent)]">
                  {g.jobCount} order · {g.totalAreaM2} m²
                </p>
                <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                  {g.codes.join(', ')}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="oc-card space-y-3 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
                6. Kirim Digest Harian ke WA Owner (Simulasi)
              </h2>
              <p className="text-[11px] text-[var(--v2-text-faint)]">
                Pratinjau memakai angka simulasi dari input di atas. Masukkan nomor tujuan secara eksplisit sebelum mengirim.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={digestPhone}
                onChange={(e) => setDigestPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                aria-label="Nomor WhatsApp tujuan digest"
                className="oc-input h-10 w-44 rounded-[4px] px-3 font-mono text-xs"
              />
              <button
                type="button"
                disabled={sending || !digestPhone.trim()}
                onClick={() => void sendDigest()}
                className="oc-btn oc-btn-contrast min-h-10 rounded-[4px] px-4 text-xs font-semibold disabled:opacity-50"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {sending ? 'Mengirim…' : 'Kirim via GoWA'}
              </button>
            </div>
          </div>
          <pre className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 font-mono text-xs leading-relaxed text-[var(--v2-text-muted)]">
            {digestText}
          </pre>
          {sentNote && (
            <p
              role={sentNote.ok ? 'status' : 'alert'}
              className={`text-xs font-medium ${
                sentNote.ok ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]'
              }`}
            >
              {sentNote.text}
            </p>
          )}
        </section>
      </div>
    </NextAdminShell>
  );
}
