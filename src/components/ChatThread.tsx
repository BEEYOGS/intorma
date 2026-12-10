"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCheck, Clock, RotateCcw, Send } from "lucide-react";
import { MESSAGE_MAX_LENGTH, linkifyMessage, messageStatus, type ParticipantKey } from "@/lib/chat";
import type { ChatMessage } from "@/lib/chat-store";

/**
 * Utas percakapan. Pesan diambil lewat polling yang berhenti saat tab tidak
 * terlihat, sehingga tidak ada koneksi persisten yang membebani database.
 */

type PendingMessage = {
  clientRequestId: string;
  body: string;
  createdAt: string;
  state: "pending" | "failed";
  error?: string;
};

const POLL_ACTIVE_MS = 4000;
const POLL_IDLE_MS = 15000;
const IDLE_AFTER_MS = 60_000;

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDay(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  if (sameDay) return "Hari ini";
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long" });
}

export function ChatThread({
  conversationId,
  actor,
  partnerName,
  backHref,
  initialMessages,
  hasTopBar = true,
}: {
  conversationId: number;
  actor: ParticipantKey;
  partnerName: string;
  backHref: string;
  initialMessages: ChatMessage[];
  /** Pelanggan membuka utas tanpa TopBar, jadi tinggi topbar tidak boleh dikurangi. */
  hasTopBar?: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [offline, setOffline] = useState(false);
  const [announce, setAnnounce] = useState("");
  const lastIdRef = useRef(initialMessages.at(-1)?.id ?? 0);
  const lastActivityRef = useRef(Date.now());
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const pinnedRef = useRef(true);

  const scrollToBottom = useCallback((smooth = true) => {
    const node = scrollerRef.current;
    if (!node) return;
    // `behavior: "smooth"` diabaikan oleh aturan CSS prefers-reduced-motion, jadi
    // preferensi pengguna harus dibaca langsung di sini.
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollTo({ top: node.scrollHeight, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [scrollToBottom]);

  const mergeMessages = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const seen = new Set(current.map((message) => message.id));
      const fresh = incoming.filter((message) => !seen.has(message.id));
      if (!fresh.length) return current;
      lastActivityRef.current = Date.now();
      lastIdRef.current = Math.max(lastIdRef.current, ...fresh.map((message) => message.id));
      return [...current, ...fresh].sort((a, b) => a.id - b.id);
    });
    // Klien melihat balasan yang bukan dari dirinya: beri tahu pembaca layar.
    const fromPartner = incoming.some(
      (message) => !(message.senderKind === actor.kind && message.senderId === actor.id),
    );
    if (fromPartner) setAnnounce("Pesan baru masuk");
  }, [actor.id, actor.kind]);

  // Polling adaptif: cepat saat aktif, melambat saat diam, berhenti saat tab
  // tidak terlihat atau browser offline.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      const idle = Date.now() - lastActivityRef.current > IDLE_AFTER_MS;
      const delay = idle ? POLL_IDLE_MS : POLL_ACTIVE_MS;
      timer = setTimeout(tick, delay);
    };

    const tick = async () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        schedule();
        return;
      }
      try {
        const response = await fetch(`/api/chat?conversation=${conversationId}&after=${lastIdRef.current}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (response.status === 401) {
          setOffline(true);
          setAnnounce("Sesi berakhir. Masuk lagi untuk melanjutkan.");
          return;
        }
        if (!response.ok) throw new Error("poll failed");
        const payload = (await response.json()) as { messages?: ChatMessage[] };
        if (cancelled) return;
        setOffline(false);
        mergeMessages(payload.messages ?? []);
      } catch {
        if (!cancelled) setOffline(true);
      } finally {
        if (!cancelled) schedule();
      }
    };

    schedule();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        lastActivityRef.current = Date.now();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [conversationId, mergeMessages]);

  useEffect(() => {
    if (pinnedRef.current) scrollToBottom();
  }, [messages.length, pending.length, scrollToBottom]);

  const send = useCallback(async (body: string, clientRequestId: string) => {
    const trimmed = body.trim();
    if (!trimmed) return;
    lastActivityRef.current = Date.now();
    setPending((current) => {
      const withoutRetry = current.filter((item) => item.clientRequestId !== clientRequestId);
      const already = withoutRetry.some((item) => item.clientRequestId === clientRequestId);
      return already
        ? withoutRetry
        : [
            ...withoutRetry,
            { clientRequestId, body: trimmed, createdAt: new Date().toISOString(), state: "pending" },
          ];
    });

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", conversationId, body: trimmed, clientRequestId }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        message?: ChatMessage;
        error?: string;
      };
      if (!response.ok || !payload.message) {
        setPending((current) =>
          current.map((item) =>
            item.clientRequestId === clientRequestId
              ? { ...item, state: "failed", error: payload.error ?? "Pesan gagal dikirim." }
              : item,
          ),
        );
        return;
      }
      setPending((current) => current.filter((item) => item.clientRequestId !== clientRequestId));
      mergeMessages([payload.message]);
    } catch {
      setPending((current) =>
        current.map((item) =>
          item.clientRequestId === clientRequestId
            ? { ...item, state: "failed", error: "Tidak ada koneksi. Coba lagi." }
            : item,
        ),
      );
    }
  }, [conversationId, mergeMessages]);

  const submit = useCallback(() => {
    const body = draft.trim();
    if (!body) return;
    const clientRequestId =
      typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    setDraft("");
    void send(body, clientRequestId);
    inputRef.current?.focus();
  }, [draft, send]);

  const ordered = useMemo(() => messages, [messages]);

  return (
    <div
      className={`flex flex-col ${
        hasTopBar
          ? "h-[calc(100dvh-var(--topbar-offset))] md:h-[calc(100dvh-var(--topbar-offset)-2rem)]"
          : "h-dvh"
      }`}
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2 sm:px-4">
        <Link href={backHref} className="btn btn-ghost h-9 w-9 px-0" aria-label="Kembali ke daftar percakapan">
          <ArrowLeft aria-hidden className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{partnerName}</p>
          <p className="text-2xs text-[var(--text-3)]">
            {offline ? "Menghubungkan ulang…" : "Percakapan langsung"}
          </p>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      <div
        ref={scrollerRef}
        onScroll={(event) => {
          const node = event.currentTarget;
          pinnedRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 96;
        }}
        className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4"
        role="log"
        aria-label={`Percakapan dengan ${partnerName}`}
        aria-live="polite"
      >
        {ordered.length === 0 && pending.length === 0 && (
          <p className="mx-auto max-w-xs py-10 text-center text-xs leading-5 text-[var(--text-3)]">
            Belum ada pesan. Tulis pertanyaanmu tentang pesanan, bahan, atau waktu pengerjaan.
          </p>
        )}

        {ordered.map((message, index) => {
          const mine = message.senderKind === actor.kind && message.senderId === actor.id;
          const previous = ordered[index - 1];
          const newDay = !previous || formatDay(previous.createdAt) !== formatDay(message.createdAt);
          const status = messageStatus(message);
          return (
            <div key={message.id}>
              {newDay && (
                <p className="my-3 text-center text-2xs uppercase tracking-wider text-[var(--text-3)]">
                  {formatDay(message.createdAt)}
                </p>
              )}
              <div className={`mb-1.5 flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-[var(--radius-sharp)] border px-3 py-2 text-sm leading-6 sm:max-w-[70%] ${
                    mine
                      ? "border-[var(--accent-deep)] bg-[var(--accent)] text-white"
                      : "border-[var(--border)] bg-[var(--panel-2)] text-[var(--text)]"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">
                    {linkifyMessage(message.body).map((part, partIndex) =>
                      part.href ? (
                        <a
                          key={partIndex}
                          href={part.href}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="underline underline-offset-2"
                        >
                          {part.text}
                        </a>
                      ) : (
                        <span key={partIndex}>{part.text}</span>
                      ),
                    )}
                  </p>
                  <p
                    className={`mt-1 flex items-center justify-end gap-1 text-2xs ${
                      mine ? "text-white/70" : "text-[var(--text-3)]"
                    }`}
                  >
                    <span>{formatTime(message.createdAt)}</span>
                    {mine && (
                      <span aria-label={status === "read" ? "Sudah dibaca" : "Terkirim"}>
                        {status === "sent" ? (
                          <Check aria-hidden className="h-3 w-3" />
                        ) : (
                          <CheckCheck aria-hidden className="h-3 w-3" />
                        )}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>
          );
        })}

        {pending.map((item) => (
          <div key={item.clientRequestId} className="mb-1.5 flex justify-end">
            <div className="max-w-[85%] rounded-[var(--radius-sharp)] border border-[var(--accent-deep)] bg-[var(--accent)]/70 px-3 py-2 text-sm leading-6 text-white sm:max-w-[70%]">
              <p className="whitespace-pre-wrap break-words">{item.body}</p>
              <div className="mt-1 flex items-center justify-end gap-2 text-2xs text-white/80">
                {item.state === "pending" ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock aria-hidden className="h-3 w-3" /> Mengirim…
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1" role="alert">
                    <span>{item.error}</span>
                    <button
                      type="button"
                      onClick={() => void send(item.body, item.clientRequestId)}
                      className="inline-flex min-h-6 items-center gap-1 rounded px-1 underline underline-offset-2"
                    >
                      <RotateCcw aria-hidden className="h-3 w-3" /> Coba lagi
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="border-t border-[var(--border)] bg-[var(--bg)] p-2 sm:p-3"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor="chat-draft">
            Tulis pesan
          </label>
          <textarea
            id="chat-draft"
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, MESSAGE_MAX_LENGTH))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={MESSAGE_MAX_LENGTH}
            placeholder="Tulis pesan…"
            aria-describedby="chat-counter"
            className="input max-h-32 min-h-11 flex-1 resize-none py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="btn btn-primary h-11 w-11 shrink-0 px-0"
            aria-label="Kirim pesan"
          >
            <Send aria-hidden className="h-4 w-4" />
          </button>
        </div>
        <p id="chat-counter" className="mt-1 text-right text-2xs text-[var(--text-3)]">
          {draft.length > MESSAGE_MAX_LENGTH - 200 ? `${draft.length}/${MESSAGE_MAX_LENGTH}` : "Enter mengirim, Shift+Enter baris baru"}
        </p>
      </form>
    </div>
  );
}
