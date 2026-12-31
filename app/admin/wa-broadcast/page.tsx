'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Send } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { sanitizeBroadcastList } from '../../../src/lib/wa-broadcast';
import { WA_QUICK_REPLIES } from '../../../src/lib/wa-quick-replies';

interface BroadcastLog {
  phone: string;
  ok: boolean;
  detail: string;
}

export default function AdminWaBroadcastPage() {
  const [rawNumbers, setRawNumbers] = useState('');
  const [message, setMessage] = useState(WA_QUICK_REPLIES[0].text);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [authError, setAuthError] = useState('');
  const [logs, setLogs] = useState<BroadcastLog[]>([]);

  const sanitized = useMemo(() => sanitizeBroadcastList(rawNumbers, 30), [rawNumbers]);

  const startBroadcast = async () => {
    if (sanitized.validNumbers.length === 0 || !message.trim()) return;
    const token = getNextAdminToken();
    if (!token) {
      setAuthError('Sesi admin belum aktif.');
      return;
    }
    setAuthError('');
    setRunning(true);
    setProgress(0);
    setLogs([]);
    const collected: BroadcastLog[] = [];

    for (let i = 0; i < sanitized.validNumbers.length; i += 1) {
      const phone = sanitized.validNumbers[i];
      try {
        const res = await fetch('/api/admin/wa/gowa/send', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          body: JSON.stringify({ phone, message: message.trim() }),
        });
        const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        collected.push({
          phone,
          ok: Boolean(res.ok && json?.ok),
          detail: res.ok && json?.ok ? 'Terkirim' : json?.error || `HTTP ${res.status}`,
        });
      } catch (err) {
        collected.push({
          phone,
          ok: false,
          detail: err instanceof Error ? err.message : 'Gagal',
        });
      }
      setProgress(i + 1);
      setLogs([...collected]);
      // Jeda aman 1.2 detik antar pesan untuk mengurangi risiko spam filter WhatsApp.
      if (i < sanitized.validNumbers.length - 1) {
        await new Promise((r) => window.setTimeout(r, 1200));
      }
    }
    setRunning(false);
  };

  return (
    <NextAdminShell title="Broadcast WhatsApp">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--v2-text-base)]">
            Broadcast WhatsApp GoWA (Aman)
          </h1>
          <p className="text-xs text-[var(--v2-text-muted)]">
            Normalisasi &amp; deduplikasi otomatis, batas maksimal 30 nomor per batch, dengan jeda aman 1,2 detik antar pesan.
          </p>
        </div>

        {authError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3.5 text-xs"
          >
            <span className="text-[var(--v2-danger-fg)]">{authError}</span>
            <Link href="/admin/login" className="oc-btn oc-btn-primary min-h-9">
              Masuk Admin
            </Link>
          </div>
        )}

        <section className="oc-card grid gap-6 p-5 lg:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Daftar Nomor Tujuan (pisahkan dengan baris baru, koma, atau titik koma)
              <textarea
                rows={6}
                value={rawNumbers}
                onChange={(e) => setRawNumbers(e.target.value)}
                placeholder={'0812xxxxxxxx\n0813xxxxxxxx'}
                className="mt-1 w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 font-mono text-xs text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
            </label>
            <div className="flex flex-wrap gap-3 font-mono text-[11px] tabular-nums">
              <span className="text-[var(--v2-success-fg)]">Valid: {sanitized.validNumbers.length}</span>
              <span className="text-[var(--v2-warning-fg)]">Duplikat: {sanitized.duplicateCount}</span>
              <span className="text-[var(--v2-danger-fg)]">Invalid: {sanitized.invalidCount}</span>
              {sanitized.truncatedCount > 0 && (
                <span className="text-[var(--v2-text-muted)]">Terpotong: {sanitized.truncatedCount}</span>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs text-[var(--v2-text-muted)]">
              Isi Pesan Broadcast
              <textarea
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1 w-full rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] p-3 text-sm text-[var(--v2-text-base)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--v2-border-focus)]"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {WA_QUICK_REPLIES.slice(0, 3).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setMessage(r.text)}
                    className="oc-btn oc-btn-neutral min-h-9 cursor-pointer text-[11px]"
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={running || sanitized.validNumbers.length === 0 || !message.trim()}
                onClick={() => void startBroadcast()}
                className="oc-btn oc-btn-primary min-h-11 cursor-pointer px-4 text-xs disabled:opacity-50"
              >
                <Send className="size-3.5" aria-hidden="true" />
                {running ? `Mengirim ${progress}/${sanitized.validNumbers.length}…` : `Kirim ke ${sanitized.validNumbers.length} Nomor`}
              </button>
            </div>
          </div>
        </section>

        {logs.length > 0 && (
          <div className="oc-chat-scrollbar overflow-x-auto rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]">
            <table className="w-full min-w-[420px] text-left text-xs">
              <thead className="border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--v2-text-faint)]">
                <tr>
                  <th className="px-4 py-2.5">Nomor</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--v2-border-muted)]">
                {logs.map((row) => (
                  <tr key={row.phone}>
                    <td className="px-4 py-2 font-mono tabular-nums text-[var(--v2-text-base)]">{row.phone}</td>
                    <td className={`px-4 py-2 font-mono font-semibold ${row.ok ? 'text-[var(--v2-success-fg)]' : 'text-[var(--v2-danger-fg)]'}`}>
                      {row.ok ? 'OK' : 'GAGAL'}
                    </td>
                    <td className="px-4 py-2 text-[var(--v2-text-muted)]">{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </NextAdminShell>
  );
}
