'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { copyText } from '../../../src/lib/clipboard';
import { STUDIO_EVENT_REGISTRY } from '../../../src/lib/studio-command-bus';
import { computeNegotiationLadder } from '../../../src/lib/price-negotiation';
import { scoreWaLead } from '../../../src/lib/lead-scoring';
import { evaluatePrintheadMaintenance } from '../../../src/lib/ink-maintenance';
import { buildShiftHandoffNote } from '../../../src/lib/shift-handoff';
import { computeCashflowRunway } from '../../../src/lib/cashflow-runway';
import { digitsOnly, formatIdInput, rupiah } from '../../../src/lib/format';

export default function AdminMilestone200Page() {
  const [nHpp, setNHpp] = useState('450000');
  const [nList, setNList] = useState('850000');
  const [nOffer, setNOffer] = useState('680000');

  const [leadMsg, setLeadMsg] = useState(
    'Halo butuh penawaran spanduk seminar kantor urgent besok ya',
  );
  const [leadRepeat, setLeadRepeat] = useState(true);

  const [nozzleHrs, setNozzleHrs] = useState('14');
  const [deepHrs, setDeepHrs] = useState('72');

  const [reserve, setReserve] = useState('30000000');
  const [burn, setBurn] = useState('18000000');
  const [expRev, setExpRev] = useState('24000000');

  const [copied, setCopied] = useState(false);

  const nego = useMemo(
    () => computeNegotiationLadder(Number(nHpp) || 0, Number(nList) || 0, Number(nOffer) || 0),
    [nHpp, nList, nOffer],
  );
  const lead = useMemo(() => scoreWaLead(leadMsg, leadRepeat), [leadMsg, leadRepeat]);
  const head = useMemo(
    () =>
      evaluatePrintheadMaintenance({
        hoursSinceLastNozzleCheck: Number(nozzleHrs) || 0,
        hoursSinceDeepClean: Number(deepHrs) || 0,
      }),
    [nozzleHrs, deepHrs],
  );
  const runway = useMemo(
    () =>
      computeCashflowRunway({
        cashReserve: Number(reserve) || 0,
        monthlyBurn: Number(burn) || 0,
        expectedMonthlyRevenue: Number(expRev) || 0,
      }),
    [reserve, burn, expRev],
  );
  const handoff = useMemo(
    () =>
      buildShiftHandoffNote({
        outgoingOperator: 'Shift Pagi',
        incomingOperator: 'Shift Sore',
        completedJobs: 9,
        pendingJobs: 4,
        blockers: head.needsNozzleCheck
          ? 'Perlu nozzle check Large Format.'
          : 'Semua mesin aman.',
      }),
    [head.needsNozzleCheck],
  );

  const copyHandoff = async () => {
    const result = await copyText(handoff);
    if (result.ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <NextAdminShell title="Wave 200 Command Hub">
      <div className="space-y-5">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-accent)]">
            High Engine System v3 · Milestone Wave 200
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
            Wave 200 Command Hub
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Event Bus kanonik, negosiasi B2B aman, WA Lead Scoring, perawatan printhead, cashflow runway, &amp; serah terima shift.
          </p>
        </div>

        <section className="oc-card space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
            1. Studio Domain Event Bus Registry
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Object.values(STUDIO_EVENT_REGISTRY).map((ev) => (
              <div
                key={ev.type}
                className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[var(--v2-text-accent)]">
                    {ev.type}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold ${
                      ev.severity === 'CRITICAL'
                        ? 'text-[var(--v2-danger-fg)]'
                        : ev.severity === 'WARN'
                          ? 'text-[var(--v2-warning-fg)]'
                          : 'text-[var(--v2-success-fg)]'
                    }`}
                  >
                    {ev.severity}
                  </span>
                </div>
                <p className="text-[var(--v2-text-muted)]">{ev.label}</p>
                <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">
                  → {ev.channels.join(', ')}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              2. B2B Negotiation Floor Engine
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                HPP (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(nHpp)}
                  onChange={(e) => setNHpp(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Harga List (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(nList)}
                  onChange={(e) => setNList(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Tawaran (Rp)
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(nOffer)}
                  onChange={(e) => setNOffer(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5 text-xs">
              <span className="tabular-nums text-[var(--v2-text-muted)]">
                Floor:{' '}
                <strong className="font-mono text-[var(--v2-text-base)]">
                  {rupiah(nego.floorPrice)}
                </strong>{' '}
                · Tengah:{' '}
                <strong className="font-mono text-[var(--v2-text-base)]">
                  {rupiah(nego.midCounter)}
                </strong>
              </span>
              <span
                className={`font-mono text-sm font-semibold ${
                  nego.decision === 'TERIMA'
                    ? 'text-[var(--v2-success-fg)]'
                    : nego.decision === 'NEGO_ADMIN'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-danger-fg)]'
                }`}
              >
                {nego.decision}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              3. WhatsApp Lead Scoring
            </h2>
            <textarea
              rows={2}
              value={leadMsg}
              onChange={(e) => setLeadMsg(e.target.value)}
              aria-label="Pesan WhatsApp prospek untuk dinilai"
              className="oc-input w-full rounded-[4px] p-2.5 text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setLeadRepeat((v) => !v)}
                className={`min-h-9 cursor-pointer rounded-[4px] border-[0.5px] px-3 text-xs font-medium transition-colors ${
                  leadRepeat
                    ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                    : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-muted)]'
                }`}
              >
                {leadRepeat ? '✓ ' : ''}Repeat Customer
              </button>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  lead.temperature === 'HOT'
                    ? 'text-[var(--v2-danger-fg)]'
                    : lead.temperature === 'WARM'
                      ? 'text-[var(--v2-warning-fg)]'
                      : 'text-[var(--v2-text-muted)]'
                }`}
              >
                {lead.score}/100 · {lead.temperature}
              </span>
            </div>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              4. Perawatan Printhead &amp; Nozzle
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Jam sejak Nozzle Check
                <input
                  type="number"
                  min={0}
                  value={nozzleHrs}
                  onChange={(e) => setNozzleHrs(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Jam sejak Deep Clean
                <input
                  type="number"
                  min={0}
                  value={deepHrs}
                  onChange={(e) => setDeepHrs(e.target.value)}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 text-sm tabular-nums"
                />
              </label>
            </div>
            <p
              className={`font-mono text-xs font-semibold ${
                head.status === 'SEHAT'
                  ? 'text-[var(--v2-success-fg)]'
                  : head.status === 'PERAWATAN'
                    ? 'text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-danger-fg)]'
              }`}
            >
              Status Mesin: {head.status}
            </p>
          </section>

          <section className="oc-card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              5. Cashflow Runway &amp; Cadangan Kas
            </h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--v2-text-muted)]">
                Kas Cadangan
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(reserve)}
                  onChange={(e) => setReserve(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Burn / Bln
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(burn)}
                  onChange={(e) => setBurn(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
              <label className="text-xs text-[var(--v2-text-muted)]">
                Est. Omzet
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatIdInput(expRev)}
                  onChange={(e) => setExpRev(digitsOnly(e.target.value))}
                  className="oc-input mt-1 h-10 w-full rounded-[4px] px-3 font-mono text-xs tabular-nums"
                />
              </label>
            </div>
            <p
              className={`font-mono text-xs font-semibold tabular-nums ${
                runway.status === 'AMAN'
                  ? 'text-[var(--v2-success-fg)]'
                  : runway.status === 'WASPADA'
                    ? 'text-[var(--v2-warning-fg)]'
                    : 'text-[var(--v2-danger-fg)]'
              }`}
            >
              {runway.runwayMonths === null
                ? `SURPLUS (+${rupiah(Math.abs(runway.netMonthlyBurn))}/bln) · AMAN`
                : `Runway ${runway.runwayMonths} bulan · ${runway.status}`}
            </p>
          </section>
        </div>

        <section className="oc-card space-y-3 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--v2-text-base)]">
              6. Catatan Serah Terima Shift
            </h2>
            <button
              type="button"
              onClick={() => void copyHandoff()}
              className="oc-btn oc-btn-contrast min-h-9 rounded-[4px] px-3 text-xs font-semibold"
            >
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? 'Tersalin!' : 'Salin Catatan'}
            </button>
          </div>
          <pre className="oc-chat-scrollbar overflow-x-auto rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-4 font-mono text-xs text-[var(--v2-text-muted)]">
            {handoff}
          </pre>
        </section>
      </div>
    </NextAdminShell>
  );
}
