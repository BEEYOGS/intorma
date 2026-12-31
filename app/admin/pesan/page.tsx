'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUp, Plus, RefreshCw, Search } from '../../../src/components/ui/d2-icons';
import { NextAdminShell, getNextAdminToken } from '../../_components/NextAdminShell';
import {
  fileFormatBadge,
  flattenPreview,
  formatFileSize,
  parseForwardedMarker,
  parseViewOnceMarker,
  parseWaText,
} from '../../../src/lib/chat-inbox';
import { formatWaDisplay } from '../../../src/lib/format';
import { messageTime } from '../../../src/lib/messages';
import type { ChatConversation, ChatMessage } from '../../../src/lib/types';

function authHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${getNextAdminToken()}`,
  };
}

function FormattedWaText({ text }: { text: string }) {
  const segments = useMemo(() => parseWaText(text), [text]);
  if (segments.length === 0) return null;
  return (
    <p className="whitespace-pre-wrap break-words">
      {segments.map((seg, idx) => {
        const cls = [
          seg.bold ? 'font-semibold' : '',
          seg.italic ? 'italic' : '',
          seg.strike ? 'line-through opacity-80' : '',
          seg.mono
            ? 'rounded-[3px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-deep)] px-1 py-0.5 font-mono text-[11.5px]'
            : '',
        ]
          .filter(Boolean)
          .join(' ');
        if (seg.href) {
          return (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`text-[var(--v2-text-accent)] underline decoration-[var(--v2-text-accent)]/50 underline-offset-2 hover:decoration-[var(--v2-text-accent)] ${cls}`}
            >
              {seg.text}
            </a>
          );
        }
        return cls ? (
          <span key={idx} className={cls}>
            {seg.text}
          </span>
        ) : (
          <span key={idx}>{seg.text}</span>
        );
      })}
    </p>
  );
}

export default function AdminPesanPage() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [listError, setListError] = useState('');
  const [threadError, setThreadError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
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
    setUnauthorized(false);
    try {
      const res = await fetch('/api/chat/conversations', { headers: authHeaders() });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin belum aktif. Masuk terlebih dahulu.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        conversations?: ChatConversation[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Permintaan gagal (${res.status})`);
      if (!Array.isArray(json.conversations)) {
        throw new Error('Respons daftar percakapan tidak valid.');
      }
      setConversations(json.conversations);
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
      const res = await fetch(`/api/chat/conversations/${encodeURIComponent(id)}/messages?limit=40`, {
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk membuka pesan.');
      }
      const json = (await res.json().catch(() => ({}))) as {
        messages?: ChatMessage[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Permintaan gagal (${res.status})`);
      if (!Array.isArray(json.messages)) {
        throw new Error('Respons pesan tidak valid.');
      }
      setMessages(json.messages);
      void fetch(`/api/chat/conversations/${encodeURIComponent(id)}/read`, {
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
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk membuka chat.');
      }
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
      const res = await fetch(`/api/chat/conversations/${encodeURIComponent(activeId)}/messages`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ body: text, clientMessageId }),
      });
      if (res.status === 401 || res.status === 403) {
        setUnauthorized(true);
        throw new Error('Sesi admin berakhir. Masuk ulang untuk mengirim pesan.');
      }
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
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--v2-text-faint)]">
          Inbox studio
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--v2-text-base)]">
          Percakapan pelanggan
        </h1>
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
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] tabular-nums text-[var(--v2-text-base)]">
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
              <p className="p-4 text-center text-xs text-[var(--v2-text-muted)]">
                Memuat percakapan…
              </p>
            ) : listError ? (
              <div
                role="alert"
                className="space-y-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-3 text-xs"
              >
                <p className="text-[var(--v2-danger-fg)]">{listError}</p>
                <div className="flex flex-wrap gap-2">
                  {unauthorized && (
                    <Link
                      href="/admin/login"
                      className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
                    >
                      Masuk Admin
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadConversations()}
                    className="oc-btn oc-btn-neutral min-h-7 rounded-[4px] px-2.5 text-[11px]"
                  >
                    Coba lagi
                  </button>
                </div>
              </div>
            ) : filteredConversations.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--v2-text-faint)]">
                Belum ada percakapan.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {filteredConversations.map((c) => {
                  const selected = c.id === activeId;
                  const cleanPreview = flattenPreview(
                    parseForwardedMarker(c.last_message || '').body,
                    80,
                  );
                  return (
                    <li key={c.id} className="relative">
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 z-10 w-[2px] rounded-[2px] bg-[var(--v2-bg-accent)]"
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
                            {cleanPreview || formatWaDisplay(c.customer_wa)}
                          </p>
                        </div>
                        {c.unread_count > 0 && (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[4px] bg-[var(--v2-success-fg)] px-1.5 font-mono text-[10px] font-bold tabular-nums text-[#080808]">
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
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] md:hidden"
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

              <div
                ref={scrollRef}
                className="oc-chat-wallpaper oc-chat-scrollbar max-h-[440px] flex-1 space-y-2 overflow-y-auto p-4"
              >
                {loadingThread ? (
                  <p className="text-center text-xs text-[var(--v2-text-muted)]">Memuat pesan…</p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-[var(--v2-text-faint)]">
                    Belum ada pesan dalam percakapan ini.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isStudio = m.sender === 'studio';
                    const parsedFwd = parseForwardedMarker(m.body || '');
                    const parsedVo = parseViewOnceMarker(parsedFwd.body, m.attachment);
                    const badge = m.attachment
                      ? fileFormatBadge(m.attachment.name, m.attachment.mime)
                      : null;
                    const displayBody = parsedVo ? parsedVo.caption : parsedFwd.body;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isStudio ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] space-y-1.5 rounded-[8px] border-[0.5px] px-3 py-2 text-[13px] leading-[1.45] ${
                            isStudio
                              ? 'border-[var(--v2-info-border)] bg-[#17233b] text-[var(--v2-text-base)]'
                              : 'border-[var(--v2-border-muted)] bg-[#191919] text-[var(--v2-text-base)]'
                          }`}
                        >
                          {parsedFwd.forwarded && (
                            <p className="text-[11px] italic text-[var(--v2-text-faint)]">
                              Diteruskan
                            </p>
                          )}
                          {parsedVo ? (
                            <div className="space-y-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 py-2">
                              <p className="font-mono text-[11px] font-medium text-[var(--v2-text-base)]">
                                1× {parsedVo.label}
                              </p>
                              <p className="text-[11px] leading-snug text-[var(--v2-text-muted)]">
                                {m.attachment?.url
                                  ? 'Media sekali lihat tersedia — buka lewat Inbox Studio lengkap.'
                                  : 'WhatsApp membatasi unduhan media ini di perangkat tertaut. Buka dari HP WhatsApp utama.'}
                              </p>
                            </div>
                          ) : m.attachment && badge ? (
                            <div className="flex items-center gap-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-deep)] px-2.5 py-2">
                              <span
                                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] font-mono text-[10px] font-bold ${badge.boxClass}`}
                              >
                                {badge.ext.slice(0, 4)}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[12px] font-medium text-[var(--v2-text-base)]">
                                  {m.attachment.name}
                                </p>
                                <p className="font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                                  {badge.label} · {formatFileSize(m.attachment.size)}
                                </p>
                              </div>
                              {m.attachment.url && (
                                <a
                                  href={m.attachment.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] px-2 py-1 text-[10.5px] font-medium text-[var(--v2-text-base)] hover:border-[var(--v2-border-strong)]"
                                >
                                  Unduh
                                </a>
                              )}
                            </div>
                          ) : null}
                          {displayBody && <FormattedWaText text={displayBody} />}
                          <p className="text-right font-mono text-[9.5px] tabular-nums text-[var(--v2-text-faint)]">
                            {messageTime(m.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                {threadError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-center gap-2 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] px-3 py-2 text-xs text-[var(--v2-danger-fg)]"
                  >
                    <span>{threadError}</span>
                    {unauthorized && (
                      <Link
                        href="/admin/login"
                        className="rounded-[4px] bg-[var(--v2-bg-button-contrast)] px-2.5 py-1 text-[11px] font-semibold text-[var(--v2-text-inverse)]"
                      >
                        Masuk Admin
                      </Link>
                    )}
                  </div>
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
                  className="max-h-28 min-h-11 flex-1 resize-none rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] px-3.5 py-2.5 text-[13px] text-[var(--v2-text-base)] placeholder:text-[var(--v2-text-faint)] focus-visible:border-[var(--v2-border-focus)] focus-visible:outline-2 focus-visible:outline-[var(--v2-border-focus)]"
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
