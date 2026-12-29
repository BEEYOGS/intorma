'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw, Send } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { WA_QUICK_REPLIES } from '../../../src/lib/wa-quick-replies';
import { tanggalJam } from '../../../src/lib/format';

interface GowaChatRow {
  jid: string;
  name: string;
  lastMessageTime: string;
  archived: boolean;
}

interface GowaInboxResponse {
  ok: boolean;
  total: number;
  chats: GowaChatRow[];
  error?: string;
  status?: {
    provider: string;
    reachable: boolean;
    sessionStatus: string | null;
    device: string | null;
  };
}

export default function AdminWaInboxPage() {
  const [data, setData] = useState<GowaInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState('');
  const [targetPhone, setTargetPhone] = useState('6289617607952');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/wa/gowa/chats?limit=30', {
        headers: { authorization: `Bearer ${getNextAdminToken()}` },
      });
      if (res.ok) setData((await res.json()) as GowaInboxResponse);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const copyReply = async (id: string, text: string) => {
    setDraft(text);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const sendMessage = async () => {
    if (!targetPhone.trim() || !draft.trim()) return;
    setSending(true);
    setSendFeedback(null);
    try {
      const res = await fetch('/api/admin/wa/gowa/send', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${getNextAdminToken()}`,
        },
        body: JSON.stringify({ phone: targetPhone.trim(), message: draft.trim() }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (res.ok && json?.ok) {
        setSendFeedback({ ok: true, text: `Pesan berhasil dikirim ke ${targetPhone.trim()}!` });
        setDraft('');
        void load();
      } else {
        setSendFeedback({ ok: false, text: json?.error || `Gagal mengirim (HTTP ${res.status}).` });
      }
    } catch (err) {
      setSendFeedback({ ok: false, text: err instanceof Error ? err.message : 'Gagal menghubungi server.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <NextAdminShell title="WhatsApp Inbox (GoWA)">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Inbox &amp; Kirim WhatsApp GoWA Live</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Perangkat GoWA {data?.status?.device ?? '089617607952'} ({data?.total ?? 0} total chat tersinkron).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-hover)]"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {/* Status Bar */}
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <div className="inline-flex items-center gap-2">
            <span
              className={`inline-block size-2.5 rounded-full ${
                data?.status?.sessionStatus === 'ready' ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
              }`}
            />
            <span className="font-mono uppercase">
              {data?.status?.provider ?? 'gowa'} · {data?.status?.sessionStatus ?? 'memeriksa'}
            </span>
          </div>
          <span className="text-[var(--text-muted)]">
            {data?.error ? data.error : `Tersinkron ${data?.chats.length ?? 0} percakapan terbaru`}
          </span>
        </div>

        {/* Composer Kirim WA Langsung */}
        <section className="card space-y-4 p-5">
          <h2 className="text-sm font-semibold">Kirim Pesan WhatsApp Langsung</h2>
          <div className="grid gap-3 md:grid-cols-[220px_1fr]">
            <label className="text-xs text-[var(--text-muted)]">
              Nomor Tujuan
              <input
                value={targetPhone}
                onChange={(e) => setTargetPhone(e.target.value)}
                placeholder="0896xxxxxxxx"
                className="mt-1 min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs text-[var(--text-muted)]">
              Isi Pesan
              <textarea
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan atau klik template balasan cepat di bawah…"
                className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {WA_QUICK_REPLIES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void copyReply(r.id, r.text)}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium hover:border-[var(--accent)]"
                >
                  <Copy className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                  {copiedId === r.id ? 'Terisi & Tersalin!' : r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={sending || !targetPhone.trim() || !draft.trim()}
              onClick={() => void sendMessage()}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-60"
            >
              <Send className="size-3.5" aria-hidden="true" />
              {sending ? 'Mengirim…' : 'Kirim WA'}
            </button>
          </div>
          {sendFeedback && (
            <p className={`text-xs font-medium ${sendFeedback.ok ? 'text-[var(--success-fg)]' : 'text-[var(--danger-fg)]'}`}>
              {sendFeedback.text}
            </p>
          )}
        </section>

        {/* Tabel Chat Masuk */}
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">Nomor / JID</th>
                <th className="px-4 py-3 text-right">Aktivitas Terakhir</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {!data || data.chats.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                    {loading ? 'Memuat percakapan dari GoWA…' : 'Belum ada data percakapan yang ditampilkan.'}
                  </td>
                </tr>
              ) : (
                data.chats.map((chat) => {
                  const rawNum = chat.jid.replace(/@.+$/, '');
                  return (
                    <tr key={chat.jid}>
                      <td className="px-4 py-3 font-medium">{chat.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">{rawNum}</td>
                      <td className="px-4 py-3 text-right text-xs text-[var(--text-secondary)]">
                        {chat.lastMessageTime ? tanggalJam(chat.lastMessageTime) : '-'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setTargetPhone(rawNum)}
                          className="min-h-9 cursor-pointer rounded-md border border-[var(--border)] px-2.5 text-xs hover:border-[var(--accent)]"
                        >
                          Balas
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </NextAdminShell>
  );
}
