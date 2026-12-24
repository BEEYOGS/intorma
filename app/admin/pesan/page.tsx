'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, MessageSquare, Plus, RefreshCw, Search } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import { formatWaDisplay } from '../../../src/lib/format';
import { messageTime } from '../../../src/lib/messages';
import type { ChatConversation, ChatMessage } from '../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

export default function AdminPesanPage() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [listError, setListError] = useState('');
  const [threadError, setThreadError] = useState('');
  const [query, setQuery] = useState('');
  const [newWa, setNewWa] = useState('');
  const [opening, setOpening] = useState(false);
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);
  const [mobileThread, setMobileThread] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const filteredConversations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.customer_name} ${c.customer_wa} ${c.last_message}`.toLowerCase().includes(q),
    );
  }, [conversations, query]);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setListError('');
    try {
      const res = await fetch('/api/chat/conversations', { headers: authHeaders() });
      const json = (await res.json().catch(() => ({}))) as {
        conversations?: ChatConversation[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Permintaan gagal (${res.status})`);
      setConversations(json.conversations ?? []);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memuat percakapan.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openConversation = useCallback(async (id: string) => {
    setActiveId(id);
    setMobileThread(true);
    setLoadingThread(true);
    setThreadError('');
    try {
      const res = await fetch(`/api/chat/conversations/${id}/messages?limit=40`, {
        headers: authHeaders(),
      });
      const json = (await res.json().catch(() => ({}))) as {
        messages?: ChatMessage[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Permintaan gagal (${res.status})`);
      setMessages(json.messages ?? []);
      void fetch(`/api/chat/conversations/${id}/read`, {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => undefined);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)),
      );
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } catch (err) {
      setThreadError(err instanceof Error ? err.message : 'Gagal memuat pesan.');
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const handleOpenNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWa.trim() || opening) return;
    setOpening(true);
    setListError('');
    try {
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ customerWa: newWa.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        conversation?: ChatConversation;
        error?: string;
      };
      if (!res.ok || !json.conversation) {
        throw new Error(json.error || `Permintaan gagal (${res.status})`);
      }
      setNewWa('');
      await loadConversations();
      await openConversation(json.conversation.id);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal membuka percakapan.');
    } finally {
      setOpening(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = composer.trim();
    if (!activeId || !text || sending) return;
    setSending(true);
    setThreadError('');
    try {
      const clientMessageId = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch(`/api/chat/conversations/${activeId}/messages`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ body: text, clientMessageId }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: ChatMessage;
        error?: string;
      };
      if (!res.ok || !json.message) {
        throw new Error(json.error || `Permintaan gagal (${res.status})`);
      }
      setComposer('');
      setMessages((prev) => [...prev, json.message!]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId
            ? {
                ...c,
                last_message: json.message!.body,
                last_sender: 'studio',
                last_message_at: json.message!.created_at,
              }
            : c,
        ),
      );
      requestAnimationFrame(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      });
    } catch (err) {
      setThreadError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setSending(false);
    }
  };

  return (
    <NextAdminShell title="Pesan pelanggan">
      <div className="space-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Inbox studio
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Percakapan pelanggan</h1>
      </div>

      <div className="grid min-h-[540px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] md:grid-cols-[320px_1fr]">
        {/* Sidebar list */}
        <div
          className={`flex flex-col border-b border-[var(--border)] md:border-b-0 md:border-r ${
            mobileThread ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="space-y-2.5 border-b border-[var(--border)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Percakapan</span>
              <button
                type="button"
                onClick={() => void loadConversations()}
                aria-label="Muat ulang percakapan"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                <RefreshCw className={`size-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama atau nomor"
                className="min-h-10 w-full rounded-full border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-xs"
              />
            </div>
            <form onSubmit={handleOpenNew} className="flex items-center gap-2">
              <input
                value={newWa}
                onChange={(e) => setNewWa(e.target.value)}
                placeholder="0812... buka chat"
                className="min-h-10 min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
              />
              <button
                type="submit"
                disabled={opening || !newWa.trim()}
                aria-label="Buka percakapan baru"
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-50"
              >
                <Plus className="size-4" />
              </button>
            </form>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loadingList ? (
              <p className="p-4 text-center text-xs text-[var(--text-muted)]">Memuat percakapan…</p>
            ) : listError ? (
              <div className="space-y-2 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-xs">
                <p className="text-[var(--danger-fg)]">{listError}</p>
                <button
                  type="button"
                  onClick={() => void loadConversations()}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                >
                  Coba lagi
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--text-muted)]">
                Belum ada percakapan.
              </p>
            ) : (
              <ul className="space-y-1">
                {filteredConversations.map((c) => {
                  const selected = c.id === activeId;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => void openConversation(c.id)}
                        className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                            : 'hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {c.customer_name || formatWaDisplay(c.customer_wa)}
                          </p>
                          <p className="truncate text-[11px] text-[var(--text-muted)]">
                            {c.last_message || formatWaDisplay(c.customer_wa)}
                          </p>
                        </div>
                        {c.unread_count > 0 && (
                          <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--on-accent)]">
                            {c.unread_count}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Thread view */}
        <div className={`flex flex-col ${mobileThread ? 'flex' : 'hidden md:flex'}`}>
          {!activeConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-[var(--text-muted)]">
              <MessageSquare className="size-8 opacity-40" aria-hidden="true" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Pilih percakapan pelanggan
              </p>
              <p className="max-w-xs text-xs">
                Pilih dari daftar di kiri atau masukkan nomor WhatsApp pelanggan untuk memulai.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setMobileThread(false)}
                  aria-label="Kembali ke daftar"
                  className="inline-flex size-9 items-center justify-center rounded-md border border-[var(--border)] md:hidden cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {activeConversation.customer_name || 'Pelanggan'}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    {formatWaDisplay(activeConversation.customer_wa)}
                  </p>
                </div>
              </div>

              <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-4 max-h-[440px]">
                {loadingThread ? (
                  <p className="text-center text-xs text-[var(--text-muted)]">Memuat pesan…</p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-[var(--text-muted)]">
                    Belum ada pesan dalam percakapan ini.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isStudio = m.sender === 'studio';
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isStudio ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                            isStudio
                              ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                              : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)]'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <p
                            className={`mt-1 font-mono text-[10px] ${
                              isStudio ? 'opacity-80' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {messageTime(m.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                {threadError && (
                  <p className="text-center text-xs text-[var(--danger-fg)]">{threadError}</p>
                )}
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
                  placeholder="Tulis balasan ke pelanggan…"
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
            </>
          )}
        </div>
      </div>
    </NextAdminShell>
  );
}
