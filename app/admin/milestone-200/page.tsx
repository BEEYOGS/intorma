'use client';

import { useMemo, useState } from 'react';
import { Copy } from '../../../src/components/ui/d2-icons';
import { NextAdminShell } from '../../_components/NextAdminShell';
import { STUDIO_EVENT_REGISTRY } from '../../../src/lib/studio-command-bus';
import { computeNegotiationLadder } from '../../../src/lib/price-negotiation';
import { scoreWaLead } from '../../../src/lib/lead-scoring';
import { evaluatePrintheadMaintenance } from '../../../src/lib/ink-maintenance';
import { buildShiftHandoffNote } from '../../../src/lib/shift-handoff';
import { computeCashflowRunway } from '../../../src/lib/cashflow-runway';
import { rupiah } from '../../../src/lib/format';

export default function AdminMilestone200Page() {
  const [nHpp, setNHpp] = useState('450000');
  const [nList, setNList] = useState('850000');
  const [nOffer, setNOffer] = useState('680000');

  const [leadMsg, setLeadMsg] = useState('Halo butuh penawaran spanduk seminar kantor urgent besok ya');
  const [leadRepeat, setLeadRepeat] = useState(true);

  const [nozzleHrs, setNozzleHrs] = useState('14');
  const [deepHrs, setDeepHrs] = useState('72');

  const [reserve, setReserve] = useState('30000000');
  const [burn, setBurn] = useState('18000000');
  const [expRev, setExpRev] = useState('24000000');

  const [copied, setCopied] = useState(false);

  const nego = useMemo(() => computeNegotiationLadder(Number(nHpp) || 0, Number(nList) || 0, Number(nOffer) || 0), [nHpp, nList, nOffer]);
  const lead = useMemo(() => scoreWaLead(leadMsg, leadRepeat), [leadMsg, leadRepeat]);
  const head = useMemo(() => evaluatePrintheadMaintenance({ hoursSinceLastNozzleCheck: Number(nozzleHrs) || 0, hoursSinceDeepClean: Number(deepHrs) || 0 }), [nozzleHrs, deepHrs]);
  const runway = useMemo(() => computeCashflowRunway({ cashReserve: Number(reserve) || 0, monthlyBurn: Number(burn) || 0, expectedMonthlyRevenue: Number(expRev) || 0 }), [reserve, burn, expRev]);
  const handoff = useMemo(
    () => buildShiftHandoffNote({ outgoingOperator: 'Shift Pagi', incomingOperator: 'Shift Sore', completedJobs: 9, pendingJobs: 4, blockers: head.needsNozzleCheck ? 'Perlu nozzle check Large Format.' : 'Semua mesin aman.' }),
    [head.needsNozzleCheck],
  );

  const copyHandoff = async () => {
    try {
      await navigator.clipboard.writeText(handoff);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <NextAdminShell title="Wave 200 Command Hub">
      <div className="space-y-6">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--accent)]">
            High Engine System v3 · Milestone Wave 200
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Wave 200 Command Hub</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Event Bus kanonik, negosiasi B2B aman, WA Lead Scoring, perawatan printhead, cashflow runway, &amp; serah terima shift.
          </p>
        </div>

        {/* Event Bus Registry */}
        <section className="card space-y-3 p-6">
          <h2 className="text-base font-semibold">1. Studio Domain Event Bus Registry</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.values(STUDIO_EVENT_REGISTRY).map((ev) => (
              <div key={ev.type} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[var(--accent)]">{ev.type}</span>
                  <span className={`font-mono text-[10px] font-semibold ${ev.severity === 'CRITICAL' ? 'text-[var(--danger-fg)]' : ev.severity === 'WARN' ? 'text-[var(--warning-fg)]' : 'text-[var(--success-fg)]'}`}>{ev.severity}</span>
                </div>
                <p className="text-[var(--text-secondary)]">{ev.label}</p>
                <p className="font-mono text-[10px] text-[var(--text-muted)]">→ {ev.channels.join(', ')}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* B2B Negotiation */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">2. B2B Negotiation Floor Engine</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">HPP<input type="number" value={nHpp} onChange={(e) => setNHpp(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Harga List<input type="number" value={nList} onChange={(e) => setNList(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Tawaran<input type="number" value={nOffer} onChange={(e) => setNOffer(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <span>Floor: <strong className="font-mono">{rupiah(nego.floorPrice)}</strong> · Tengah: <strong className="font-mono">{rupiah(nego.midCounter)}</strong></span>
              <span className={`font-mono text-sm font-semibold ${nego.decision === 'TERIMA' ? 'text-[var(--success-fg)]' : nego.decision === 'NEGO_ADMIN' ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`}>{nego.decision}</span>
            </div>
          </section>

          {/* WA Lead Scoring */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">3. WhatsApp Lead Scoring</h2>
            <textarea rows={2} value={leadMsg} onChange={(e) => setLeadMsg(e.target.value)} className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--text-primary)]" />
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setLeadRepeat((v) => !v)} className={`min-h-10 cursor-pointer rounded-md border px-3 text-xs font-medium ${leadRepeat ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>{leadRepeat ? '✓ ' : ''}Repeat Customer</button>
              <span className={`font-mono text-sm font-semibold ${lead.temperature === 'HOT' ? 'text-[var(--danger-fg)]' : lead.temperature === 'WARM' ? 'text-[var(--warning-fg)]' : 'text-[var(--text-muted)]'}`}>
                {lead.score}/100 · {lead.temperature}
              </span>
            </div>
          </section>

          {/* Printhead Maintenance */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">4. Perawatan Printhead &amp; Nozzle</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Jam sejak Nozzle Check<input type="number" min={0} value={nozzleHrs} onChange={(e) => setNozzleHrs(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Jam sejak Deep Clean<input type="number" min={0} value={deepHrs} onChange={(e) => setDeepHrs(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <p className={`font-mono text-sm font-semibold ${head.status === 'SEHAT' ? 'text-[var(--success-fg)]' : head.status === 'PERAWATAN' ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`}>
              Status Mesin: {head.status}
            </p>
          </section>

          {/* Cashflow Runway */}
          <section className="card space-y-4 p-6">
            <h2 className="text-base font-semibold">5. Cashflow Runway &amp; Cadangan Kas</h2>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-[var(--text-muted)]">Kas Cadangan<input type="number" value={reserve} onChange={(e) => setReserve(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Burn / Bln<input type="number" value={burn} onChange={(e) => setBurn(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
              <label className="text-xs text-[var(--text-muted)]">Est. Omzet<input type="number" value={expRev} onChange={(e) => setExpRev(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)]" /></label>
            </div>
            <p className={`font-mono text-sm font-semibold ${runway.status === 'AMAN' ? 'text-[var(--success-fg)]' : runway.status === 'WASPADA' ? 'text-[var(--warning-fg)]' : 'text-[var(--danger-fg)]'}`}>
              {runway.runwayMonths === null ? `SURPLUS (+${rupiah(Math.abs(runway.netMonthlyBurn))}/bln) · AMAN` : `Runway ${runway.runwayMonths} bulan · ${runway.status}`}
            </p>
          </section>
        </div>

        {/* Shift Handoff */}
        <section className="card space-y-3 p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">6. Catatan Serah Terima Shift</h2>
            <button type="button" onClick={() => void copyHandoff()} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)]">
              <Copy className="size-3.5" aria-hidden="true" />
              {copied ? 'Tersalin!' : 'Salin Catatan'}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-xs text-[var(--text-secondary)]">{handoff}</pre>
        </section>
      </div>
    </NextAdminShell>
  );
}
