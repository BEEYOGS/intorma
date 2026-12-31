'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Plus, RefreshCw, Search } from '../../../src/components/ui/d2-icons';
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

      <div className="grid min-h-[540px] overflow-hidden rounded-[8px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] md:grid-cols-[312px_1fr]">
        {/* Sidebar list */}
        <div
          className={`flex flex-col border-b-[0.5px] border-[var(--v2-border-muted)] md:border-b-0 md:border-r-[0.5px] ${
            mobileThread ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="space-y-2.5 border-b-[0.5px] border-[var(--v2-border-muted)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--v2-text-base)]">
                Utas · {conversations.length}
              </span>
              <button
                type="button"
                onClick={() => void loadConversations()}
                aria-label="Muat ulang percakapan"
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[#080808] text-[var(--v2-text-muted)] hover:bg-[var(--v2-bg-layer-02)] hover:text-[var(--v2-text-base)]"
              >
                <RefreshCw className={`size-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--v2-text-faint)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama atau nomor"
                className="oc-input h-8 rounded-[4px] bg-[#080808] pl-8 pr-3 text-xs"
              />
            </div>
            <form onSubmit={handleOpenNew} className="flex items-center gap-1.5">
              <input
                value={newWa}
                onChange={(e) => setNewWa(e.target.value)}
                placeholder="0812… buka chat baru"
                className="oc-input h-8 min-w-0 flex-1 rounded-[4px] bg-[#080808] px-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={opening || !newWa.trim()}
                aria-label="Buka percakapan baru"
                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:opacity-40"
              >
                <Plus className="size-4" />
              </button>
            </form>
          </div>

          <div className="oc-chat-scrollbar flex-1 overflow-y-auto p-1.5">
            {loadingList ? (
              <p className="p-4 text-center text-xs text-[var(--v2-text-muted)]">Memuat percakapan…</p>
            ) : listError ? (
              <div className="space-y-2 rounded-[8px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)]/60 p-3 text-xs">
                <p className="text-[var(--v2-danger-fg)]">{listError}</p>
                <button
                  type="button"
                  onClick={() => void loadConversations()}
                  className="oc-btn oc-btn-neutral min-h-8 text-[11px]"
                >
                  Coba lagi
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--v2-text-faint)]">
                Belum ada percakapan.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {filteredConversations.map((c) => {
                  const selected = c.id === activeId;
                  return (
                    <li key={c.id} className="relative">
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 z-10 w-[2px] rounded-r-full bg-[var(--v2-bg-accent)]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => void openConversation(c.id)}
                        className={`flex w-full cursor-pointer items-start justify-between gap-2 rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-base)]'
                            : 'hover:bg-[var(--v2-row-hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[var(--v2-text-base)]">
                            {c.customer_name || formatWaDisplay(c.customer_wa)}
                          </p>
                          <p className="mt-0.5 truncate text-[11.5px] text-[var(--v2-text-muted)]">
                            {c.last_message || formatWaDisplay(c.customer_wa)}
                          </p>
                        </div>
                        {c.unread_count > 0 && (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--v2-success-fg)] px-1.5 font-mono text-[10px] font-bold tabular-nums text-[#080808]">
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
            <div className="oc-chat-wallpaper flex flex-1 flex-col justify-between p-8">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#8e8e8e]">
                Ruang pesan · in.torma
              </span>
              <div className="max-w-sm space-y-2">
                <p className="text-[22px] font-semibold tracking-[-0.03em] text-[#fafafa]">
                  Pilih satu percakapan.
                </p>
                <p className="text-[12.5px] leading-relaxed text-[#aeaeae]">
                  Pilih utas di panel kiri atau buka nomor WhatsApp pelanggan untuk mulai membalas.
                </p>
              </div>
              <span className="font-mono text-[10px] text-[#8e8e8e]">
                Enter kirim · Shift+Enter baris baru
              </span>
            </div>
          ) : (
            <>
              <div className="flex h-12 items-center gap-3 border-b-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] px-4">
                <button
                  type="button"
                  onClick={() => setMobileThread(false)}
                  aria-label="Kembali ke daftar"
                  className="inline-flex size-9 items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] md:hidden cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[var(--v2-text-base)]">
                    {activeConversation.customer_name || 'Pelanggan'}
                  </p>
                  <p className="font-mono text-[10.5px] tabular-nums text-[var(--v2-text-faint)]">
                    {formatWaDisplay(activeConversation.customer_wa)}
                  </p>
                </div>
              </div>

              <div ref={scrollRef} className="oc-chat-wallpaper oc-chat-scrollbar flex-1 space-y-2 overflow-y-auto p-4 max-h-[440px]">
                {loadingThread ? (
                  <p className="text-center text-xs text-[var(--v2-text-muted)]">Memuat pesan…</p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-[var(--v2-text-faint)]">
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
                          className={`max-w-[78%] rounded-[8px] border-[0.5px] px-3 py-2 text-[13px] leading-[1.45] ${
                            isStudio
                              ? 'border-[var(--v2-info-border)] bg-[#121929] text-[var(--v2-text-base)]'
                              : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] text-[var(--v2-text-base)]'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <p className="mt-1 text-right font-mono text-[9.5px] tabular-nums text-[var(--v2-text-faint)]">
                            {messageTime(m.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                {threadError && (
                  <p className="text-center text-xs text-[var(--v2-danger-fg)]">{threadError}</p>
                )}
              </div>

              <form
                onSubmit={(e) => void handleSend(e)}
                className="flex items-end gap-2 border-t-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3"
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
                  className="max-h-28 min-h-11 flex-1 resize-none rounded-[8px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3.5 py-2.5 text-[13px] text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus:border-[var(--v2-border-focus)] focus-visible:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !composer.trim()}
                  aria-label="Kirim pesan"
                  className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[4px] bg-[var(--v2-bg-button-contrast)] text-[var(--v2-text-inverse)] hover:bg-[var(--v2-bg-button-contrast-hover)] disabled:opacity-40"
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
