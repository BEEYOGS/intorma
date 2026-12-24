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
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Pesan pelanggan
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Chat langsung dengan studio</h1>
        </div>

        {!conversation ? (
          <form onSubmit={openChat} className="card space-y-4 p-6">
            <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <MessageSquare className="size-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Masukkan nomor WhatsApp yang pernah digunakan untuk memesan.</span>
            </div>
            <input
              required
              value={wa}
              onChange={(e) => setWa(e.target.value)}
              placeholder="0812xxxxxxxx"
              className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 text-sm"
            />
            {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="min-h-11 cursor-pointer rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
            >
              {loading ? 'Membuka…' : 'Mulai Percakapan'}
            </button>
          </form>
        ) : (
          <div className="card flex min-h-[480px] flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Studio in.torma</p>
                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                  {conversation.customer_name || wa}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConversation(null);
                  setMessages([]);
                }}
                className="cursor-pointer rounded-md border border-[var(--border)] px-2.5 py-1 text-xs"
              >
                Ganti nomor
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-4 max-h-[380px]">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[var(--text-muted)]">
                  Kirim pesan pertama Anda ke tim studio.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.sender === 'customer';
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                          mine
                            ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                            : 'border border-[var(--border)] bg-[var(--bg)]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        <p
                          className={`mt-1 font-mono text-[10px] ${
                            mine ? 'opacity-80' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {messageTime(m.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              {error && <p className="text-center text-xs text-[var(--danger-fg)]">{error}</p>}
            </div>

            <form
              onSubmit={(e) => void handleSend(e)}
              className="flex items-end gap-2 border-t border-[var(--border)] p-3"
            >
              <textarea
                rows={1}
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Tulis pesan…"
                className="min-h-11 max-h-28 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={sending || !composer.trim()}
                aria-label="Kirim pesan"
                className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-50"
              >
                <ArrowUp className="size-4" />
              </button>
            </form>
          </div>
        )}
      </section>
    </NextShell>
  );
}
