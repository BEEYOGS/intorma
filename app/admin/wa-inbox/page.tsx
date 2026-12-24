'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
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
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <NextAdminShell title="WhatsApp Inbox (GoWA)">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Inbox WhatsApp GoWA Live</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Daftar percakapan terbaru dari perangkat GoWA {data?.status?.device ?? '089617607952'} ({data?.total ?? 0} total chat).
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
                data?.status?.sessionStatus === 'ready' ? 'bg-emerald-400' : 'bg-amber-400'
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

        {/* Balasan Cepat */}
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Balasan Cepat Studio</h2>
          <div className="flex flex-wrap gap-2">
            {WA_QUICK_REPLIES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void copyReply(r.id, r.text)}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium hover:border-[var(--accent)]"
              >
                <Copy className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                {copiedId === r.id ? 'Tersalin!' : r.label}
              </button>
            ))}
          </div>
        </section>

        {/* Tabel Chat Masuk */}
        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-[var(--border)] font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">JID / Nomor</th>
                <th className="px-4 py-3 text-right">Aktivitas Terakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {!data || data.chats.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                    {loading ? 'Memuat percakapan dari GoWA…' : 'Belum ada data percakapan yang ditampilkan.'}
                  </td>
                </tr>
              ) : (
                data.chats.map((chat) => (
                  <tr key={chat.jid}>
                    <td className="px-4 py-3 font-medium">{chat.name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                      {chat.jid.replace(/@.+$/, '')}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[var(--text-secondary)]">
                      {chat.lastMessageTime ? tanggalJam(chat.lastMessageTime) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </NextAdminShell>
  );
}
