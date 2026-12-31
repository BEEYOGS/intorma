'use client';

import { useRef, useState } from 'react';
import { ArrowUp, MessageSquare } from '../../src/components/ui/d2-icons';
import { NextShell } from '../_components/NextShell';
import { messageTime } from '../../src/lib/messages';
import type { ChatConversation, ChatMessage } from '../../src/lib/types';

export default function CustomerPesanPage() {
  const [wa, setWa] = useState('');
  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composer, setComposer] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const openChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = wa.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const headers = {
        'content-type': 'application/json',
        'x-customer-wa': clean,
      };
      const createdRes = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers,
        body: JSON.stringify({}),
      });
      const createdJson = (await createdRes.json().catch(() => ({}))) as {
        conversation?: ChatConversation;
        error?: string;
      };
      if (!createdRes.ok || !createdJson.conversation) {
        throw new Error(createdJson.error || `Gagal (${createdRes.status})`);
      }
      setConversation(createdJson.conversation);
      const msgRes = await fetch(
        `/api/chat/conversations/${createdJson.conversation.id}/messages?limit=50`,
        { headers },
      );
      const msgJson = (await msgRes.json().catch(() => ({}))) as { messages?: ChatMessage[] };
      setMessages(msgJson.messages ?? []);
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka percakapan.');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = composer.trim();
    if (!conversation || !text || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/chat/conversations/${conversation.id}/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-customer-wa': wa.trim(),
        },
        body: JSON.stringify({
          body: text,
          clientMessageId: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: ChatMessage;
        error?: string;
      };
      if (!res.ok || !json.message) {
        throw new Error(json.error || `Gagal (${res.status})`);
      }
      setComposer('');
      setMessages((prev) => [...prev, json.message!]);
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  return (
    <NextShell>
      <section className="shell max-w-3xl space-y-6 py-10 md:py-14">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
            Pesan pelanggan
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--v2-text-base)]">Chat langsung dengan studio</h1>
        </div>

        {!conversation ? (
          <form onSubmit={openChat} className="oc-card space-y-4 p-6">
            <div className="flex items-center gap-2 text-sm text-[var(--v2-text-muted)]">
              <MessageSquare className="size-4 text-[var(--v2-text-accent)]" aria-hidden="true" />
              <span>Masukkan nomor WhatsApp yang pernah digunakan untuk memesan.</span>
            </div>
            <input
              required
              aria-label="Nomor WhatsApp"
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="min-h-11 w-full rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3 font-mono text-sm tabular-nums text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
            />
            {error && <p role="alert" className="text-xs text-[var(--v2-danger-fg)]">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="oc-btn-contrast min-h-11 cursor-pointer rounded-[4px] px-5 text-sm font-semibold disabled:opacity-50"
            >
              {loading ? 'Membuka…' : 'Mulai Percakapan'}
            </button>
          </form>
        ) : (
          <div className="oc-card flex min-h-[480px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--v2-border-muted)] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[var(--v2-text-base)]">Studio in.torma</p>
                <p className="font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                  {conversation.customer_name || wa}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConversation(null);
                  setMessages([]);
                }}
                className="oc-btn-neutral min-h-10 cursor-pointer rounded-[4px] px-3 text-xs"
              >
                Ganti nomor
              </button>
            </div>

            <div ref={scrollRef} className="oc-chat-scrollbar flex-1 max-h-[380px] space-y-2.5 overflow-y-auto p-4">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[var(--v2-text-faint)]">
                  Kirim pesan pertama Anda ke tim studio.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender === 'customer';
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-[6px] border-[0.5px] px-3.5 py-2 text-sm ${
                          mine
                            ? 'border-[var(--v2-info-border)] bg-[#121929] text-[var(--v2-text-base)]'
                            : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-base)]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p className="mt-1 text-right font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                          {messageTime(m.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              {error && <p role="alert" className="text-center text-xs text-[var(--v2-danger-fg)]">{error}</p>}
            </div>

            <form
              onSubmit={(e) => void handleSend(e)}
              className="flex items-end gap-2 border-t border-[var(--v2-border-muted)] p-3"
            >
              <textarea
                rows={1}
                aria-label="Tulis pesan"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Tulis pesan…"
                className="min-h-11 max-h-28 flex-1 resize-none rounded-[4px] border border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-3.5 py-2.5 text-sm text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)]"
              />
              <button
                type="submit"
                disabled={sending || !composer.trim()}
                aria-label="Kirim pesan"
                className="oc-btn-contrast inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[4px] disabled:opacity-50"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}
      </section>
    </NextShell>
  );
}
