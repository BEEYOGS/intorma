"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  TerminalSquare,
  X,
} from "lucide-react";
import { toast } from "@/components/Toast";

export type DevContextCard = {
  key: string;
  title: string;
  description: string;
  href: string;
  configured: boolean;
};

type ModelOption = { id: string; label: string; available: boolean };

type StatusState = {
  loading: boolean;
  configured: boolean;
  baseUrlConfigured: boolean;
  reachable: boolean;
  models: ModelOption[];
  version: string;
  error: string;
};

type SessionItem = {
  id: string;
  title: string;
  updatedAt: string;
  model: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
};

const MODEL_OPTIONS = [
  { id: "opencode/big-pickle", label: "Big Pickle" },
  { id: "opencode/beam-free", label: "Beam Free" },
  { id: "opencode/deepseek-v4.1-flash", label: "DeepSeek Flash" },
  { id: "opencode/deepseek-v4-pro", label: "DeepSeek Pro" },
] as const;

const PRESETS = [
  "Cek alur build & typecheck",
  "Audit alur download",
  "Rencanakan perubahan aman",
] as const;

const INITIAL_STATUS: StatusState = {
  loading: true,
  configured: false,
  baseUrlConfigured: false,
  reachable: false,
  models: [],
  version: "",
  error: "",
};

function safeError(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.slice(0, 240) : fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.slice(0, 500) : fallback;
}

function formatTime(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function MessageText({ value }: { value: string }) {
  return (
    <div className="mt-2 min-w-0 space-y-2">
      {value.split(/(```[\s\S]*?```)/g).map((part, index) => {
        if (!part.trim()) return null;
        if (part.startsWith("```")) {
          const code = part.replace(/^```[^\n]*\n?/, "").replace(/```$/, "").trimEnd();
          return (
            <pre
              key={index}
              className="max-w-full overflow-x-auto rounded-tag-sm border border-line bg-black/30 p-3 font-mono text-xs leading-5 text-[var(--text)]"
            >
              {code}
            </pre>
          );
        }
        return (
          <p key={index} className="whitespace-pre-wrap break-words text-[13px] leading-6 text-[var(--text)] sm:text-sm">
            {part}
          </p>
        );
      })}
    </div>
  );
}

function BooleanBadge({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="min-w-0 rounded-tag-sm border border-line bg-white/[0.02] px-2.5 py-2">
      <dt className="truncate text-[10px] uppercase tracking-[0.12em] text-mute">{label}</dt>
      <dd className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--text)]">
        {value ? (
          <Check aria-hidden className="size-3.5 shrink-0 text-accent" strokeWidth={2} />
        ) : (
          <X aria-hidden className="size-3.5 shrink-0 text-mute" strokeWidth={2} />
        )}
        {value ? "Ya" : "Tidak"}
      </dd>
    </div>
  );
}

export function DevConsole({ contexts }: { contexts: DevContextCard[] }) {
  const [status, setStatus] = useState<StatusState>(INITIAL_STATUS);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [model, setModel] = useState<string>(MODEL_OPTIONS[0].id);
  const [prompt, setPrompt] = useState("");
  const [sessionID, setSessionID] = useState("");
  const [error, setError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [sending, setSending] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const skipHistory = useRef<string | null>(null);
  const messageRequest = useRef(0);

  const options: ModelOption[] = MODEL_OPTIONS.map((option) => {
    const reported = status.models.find((item) => item.id === option.id);
    return { ...option, available: reported?.available ?? false };
  });
  const availableCount = options.filter((option) => option.available).length;
  const backendReady = !status.loading && status.configured && availableCount > 0;
  const selected = options.find((option) => option.id === model) ?? options[0];
  const activeSession = sessions.find((session) => session.id === sessionID);

  async function loadStatus() {
    setStatus((current) => ({ ...current, loading: true, error: "" }));
    try {
      const result = await fetch("/api/admin/opencode", { cache: "no-store" });
      const data = (await result.json().catch(() => ({}))) as {
        configured?: unknown;
        baseUrlConfigured?: unknown;
        models?: unknown;
        info?: { version?: unknown };
        error?: unknown;
      };
      const models = Array.isArray(data.models)
        ? data.models.flatMap((item): ModelOption[] => {
            if (!item || typeof item !== "object") return [];
            const entry = item as Record<string, unknown>;
            if (typeof entry.id !== "string" || typeof entry.label !== "string") return [];
            return [{ id: entry.id, label: entry.label.slice(0, 60), available: entry.available === true }];
          })
        : [];
      const message = result.ok ? "" : safeError(data.error, "Status OpenCode tidak dapat dibaca.");
      setStatus({
        loading: false,
        configured: data.configured === true,
        baseUrlConfigured: data.baseUrlConfigured === true,
        reachable: result.ok,
        models,
        version: text(data.info?.version).slice(0, 80),
        error: message,
      });
      if (message) toast(message, "error");
    } catch {
      setStatus({ ...INITIAL_STATUS, loading: false, error: "Status OpenCode tidak dapat dibaca." });
      toast("Status OpenCode tidak dapat dibaca.", "error");
    }
  }

  async function loadSessions() {
    setSessionError("");
    try {
      const result = await fetch("/api/admin/opencode?view=sessions", { cache: "no-store" });
      const data = (await result.json().catch(() => ({}))) as { sessions?: unknown; error?: unknown };
      if (!result.ok) {
        setSessionError(safeError(data.error, "Daftar sesi tidak dapat dibaca."));
        return;
      }
      const rows = Array.isArray(data.sessions) ? data.sessions : [];
      setSessions(
        rows.flatMap((item): SessionItem[] => {
          if (!item || typeof item !== "object") return [];
          const row = item as Record<string, unknown>;
          if (typeof row.id !== "string" || !row.id.startsWith("ses_")) return [];
          return [{
            id: row.id.slice(0, 80),
            title: text(row.title, row.id).slice(0, 80),
            updatedAt: text(row.updatedAt),
            model: text(row.model).slice(0, 80),
          }];
        }),
      );
    } catch {
      setSessionError("Daftar sesi tidak dapat dibaca.");
    }
  }

  async function loadMessages(id: string) {
    const request = ++messageRequest.current;
    setSessionError("");
    try {
      const result = await fetch(`/api/admin/opencode?view=messages&sessionID=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      const data = (await result.json().catch(() => ({}))) as { messages?: unknown; error?: unknown };
      if (request !== messageRequest.current) return;
      if (!result.ok) {
        setSessionError(safeError(data.error, "Riwayat sesi tidak dapat dibaca."));
        return;
      }
      const rows = Array.isArray(data.messages) ? data.messages : [];
      setMessages(
        rows.flatMap((item): ChatMessage[] => {
          if (!item || typeof item !== "object") return [];
          const row = item as Record<string, unknown>;
          if (row.role !== "user" && row.role !== "assistant") return [];
          const body = text(row.text);
          if (!body) return [];
          return [{
            id: text(row.id, `${row.role}-${Math.random()}`).slice(0, 80),
            role: row.role,
            text: body,
            createdAt: text(row.createdAt),
          }];
        }),
      );
    } catch {
      if (request === messageRequest.current) setSessionError("Riwayat sesi tidak dapat dibaca.");
    }
  }

  useEffect(() => {
    void loadStatus();
    void loadSessions();
  }, []);

  useEffect(() => {
    if (!modelOpen) return;
    listRef.current?.focus();
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!listRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setModelOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [modelOpen]);

  useEffect(() => {
    const id = sessionID;
    if (skipHistory.current === id) {
      skipHistory.current = null;
      return;
    }
    if (!id) {
      messageRequest.current += 1;
      setMessages([]);
      return;
    }
    void loadMessages(id);
  }, [sessionID]);

  useEffect(() => {
    const area = textareaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight, 220)}px`;
  }, [prompt]);

  useEffect(() => {
    const area = scrollRef.current;
    if (!area) return;
    area.scrollTo({ top: area.scrollHeight });
  }, [messages, sending]);

  function openList() {
    if (!backendReady || sending) return;
    const current = Math.max(0, options.findIndex((option) => option.id === model));
    setActiveIndex(current);
    setModelOpen(true);
  }

  function selectOption(option: ModelOption) {
    if (!option.available) return;
    setModel(option.id);
    setModelOpen(false);
    triggerRef.current?.focus();
  }

  function onListKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setModelOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      setModelOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) selectOption(option);
      return;
    }
    let next = activeIndex;
    if (event.key === "ArrowDown") next = Math.min(options.length - 1, activeIndex + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, activeIndex - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else return;
    event.preventDefault();
    setActiveIndex(next);
  }

  function newSession() {
    if (sending) return;
    skipHistory.current = null;
    messageRequest.current += 1;
    setSessionID("");
    setMessages([]);
    setPrompt("");
    setError("");
    textareaRef.current?.focus();
  }

  function usePreset(value: string) {
    if (sending || !backendReady) return;
    setPrompt(value);
    textareaRef.current?.focus();
  }

  async function send() {
    const value = prompt.trim();
    if (!value || !backendReady || sending) return;
    const previousSession = sessionID;
    const localID = `local-${Date.now()}`;
    setSending(true);
    setError("");
    setMessages((current) => [
      ...current,
      { id: localID, role: "user", text: value, createdAt: new Date().toISOString() },
    ]);
    try {
      const result = await fetch("/api/admin/opencode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          prompt: value,
          model,
          ...(previousSession ? { sessionID: previousSession } : {}),
        }),
      });
      const data = (await result.json().catch(() => ({}))) as {
        text?: unknown;
        sessionID?: unknown;
        messageID?: unknown;
        error?: unknown;
      };
      if (!result.ok) {
        setMessages((current) => current.filter((item) => item.id !== localID));
        const message = safeError(data.error, "Perintah gagal dikirim.");
        setError(message);
        toast(message, "error");
        return;
      }
      const reply: ChatMessage = {
        id: text(data.messageID, `reply-${Date.now()}`).slice(0, 80),
        role: "assistant",
        text: text(data.text),
        createdAt: new Date().toISOString(),
      };
      setMessages((current) => [...current.filter((item) => item.id !== localID), reply]);
      const nextSession = typeof data.sessionID === "string" ? data.sessionID : "";
      if (!previousSession && nextSession) {
        skipHistory.current = nextSession;
        setSessionID(nextSession);
      }
      setPrompt("");
      void loadSessions();
    } catch {
      setMessages((current) => current.filter((item) => item.id !== localID));
      const message = "Perintah gagal dikirim. Periksa koneksi lalu coba lagi.";
      setError(message);
      toast(message, "error");
    } finally {
      setSending(false);
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  const statusText = status.loading
    ? "Memeriksa koneksi gateway…"
    : status.error
      ? status.error
      : backendReady
        ? `Terhubung · ${status.version ? `v${status.version} · ` : ""}${availableCount} model siap`
        : status.configured
          ? "Server terkonfigurasi, tetapi belum ada model yang tersedia."
          : "OpenCode belum dikonfigurasi pada server.";

  return (
    <div className="mt-6 space-y-4">
      <section className="card rounded-tag-lg p-4" aria-label="Status gateway OpenCode">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="eyebrow">Gateway</span>
            <p className="text-sm text-[var(--text)]" aria-live="polite">{statusText}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadStatus();
              void loadSessions();
            }}
            disabled={status.loading}
            className="btn btn-outline min-h-12 px-3 text-xs sm:min-h-10"
          >
            <RefreshCw aria-hidden className={`size-4 ${status.loading ? "animate-spin" : ""}`} />
            Muat ulang
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <BooleanBadge label="Dikonfigurasi" value={status.configured} />
          <BooleanBadge label="URL server" value={status.baseUrlConfigured} />
          <BooleanBadge label="Dapat dihubungi" value={status.reachable} />
          <BooleanBadge label="Model tersedia" value={availableCount > 0} />
        </dl>
      </section>

      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="card flex min-h-0 flex-col rounded-tag-lg p-4" aria-label="Sesi OpenCode">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="eyebrow">Sesi</p>
              <p className="mt-1 text-xs text-mute">{sessions.length} percakapan terakhir</p>
            </div>
            <button
              type="button"
              onClick={newSession}
              disabled={sending}
              className="btn btn-outline min-h-12 shrink-0 px-3 text-xs sm:min-h-10"
            >
              <Plus aria-hidden className="size-4" />
              Baru
            </button>
          </div>

          {sessionError ? (
            <p role="alert" className="mt-3 rounded-tag-sm border border-[var(--red)]/40 p-2.5 text-xs text-[var(--text)]">
              {sessionError}
            </p>
          ) : null}

          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2 lg:mx-0 lg:max-h-[26rem] lg:flex-col lg:overflow-y-auto lg:px-0 lg:pb-0">
            {sessions.length ? (
              sessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  aria-current={session.id === sessionID ? "true" : undefined}
                  onClick={() => {
                    setSessionID(session.id);
                    setError("");
                  }}
                  className={`min-h-12 w-56 shrink-0 rounded-tag-sm border px-3 py-2 text-left transition-colors lg:w-full ${
                    session.id === sessionID
                      ? "border-accent bg-white/[0.05]"
                      : "border-line bg-white/[0.02] hover:border-accent/60"
                  }`}
                >
                  <span className="block truncate text-xs font-semibold text-[var(--text)]">{session.title}</span>
                  <span className="mono mt-1 block truncate text-[10px] text-mute">
                    {session.model || formatTime(session.updatedAt) || session.id}
                  </span>
                </button>
              ))
            ) : (
              <p className="w-full rounded-tag-sm border border-dashed border-line p-3 text-xs leading-5 text-mute">
                Belum ada sesi. Sesi dibuat otomatis saat perintah pertama dikirim.
              </p>
            )}
          </div>

          <details className="mt-4 hidden border-t border-line pt-3 lg:block">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <TerminalSquare aria-hidden className="size-4 text-accent" strokeWidth={1.8} />
              Lingkungan kerja
            </summary>
            <div className="mt-2 space-y-1.5">
              {contexts.map((context) => (
                <a
                  key={context.key}
                  href={context.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex min-h-11 items-center justify-between gap-2 rounded-tag-sm px-2 text-xs text-mute hover:bg-white/[0.04] hover:text-[var(--text)]"
                >
                  <span className="truncate">{context.title}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className={context.configured ? "text-accent" : ""}>
                      {context.configured ? "Siap" : "Kosong"}
                    </span>
                    <ExternalLink aria-hidden className="size-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </details>
        </aside>

        <section className="card flex min-h-[34rem] flex-col overflow-hidden rounded-tag-lg lg:min-h-[calc(100vh-15rem)]" aria-label="Percakapan OpenCode">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="eyebrow">Percakapan</p>
              <h2 className="mt-1 truncate text-base font-semibold text-[var(--text)]">
                {activeSession?.title ?? "Sesi baru"}
              </h2>
              <p className="mono mt-0.5 truncate text-[10px] text-mute">
                {sessionID || "Belum disimpan · akan dibuat saat kirim pertama"}
              </p>
            </div>
            <div className="relative">
              <p id="dev-model-label" className="sr-only">Model OpenCode</p>
              <button
                ref={triggerRef}
                type="button"
                disabled={!backendReady || sending}
                aria-haspopup="listbox"
                aria-expanded={modelOpen}
                aria-controls={modelOpen ? "dev-model-listbox" : undefined}
                aria-labelledby="dev-model-label dev-model-value"
                onClick={() => (modelOpen ? setModelOpen(false) : openList())}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    openList();
                  }
                }}
                className="field flex min-h-12 items-center justify-between gap-3 px-3 text-xs disabled:opacity-50 sm:min-h-10"
              >
                <span id="dev-model-value" className="min-w-0 truncate">
                  {selected.label}
                  <span className="ml-2 text-[10px] text-mute">
                    {selected.available ? "Siap" : "Off"}
                  </span>
                </span>
                <ChevronDown aria-hidden className={`size-4 shrink-0 text-mute transition-transform ${modelOpen ? "rotate-180" : ""}`} />
              </button>
              {modelOpen && (
                <ul
                  ref={listRef}
                  id="dev-model-listbox"
                  role="listbox"
                  tabIndex={0}
                  aria-labelledby="dev-model-label"
                  aria-activedescendant={`dev-model-option-${activeIndex}`}
                  onKeyDown={onListKeyDown}
                  className="absolute right-0 z-30 mt-2 w-56 max-h-64 overflow-auto rounded-tag border border-line bg-panel p-1.5 shadow-lg"
                >
                  {options.map((option, index) => (
                    <li
                      key={option.id}
                      id={`dev-model-option-${index}`}
                      role="option"
                      aria-selected={option.id === model}
                      aria-disabled={!option.available}
                      onClick={() => selectOption(option)}
                      className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-tag-sm px-3 text-xs ${
                        index === activeIndex ? "bg-panel-2 text-[var(--text)]" : "text-mute"
                      } ${option.available ? "" : "opacity-50"}`}
                    >
                      <span className="min-w-0 truncate">{option.label}</span>
                      <span className="shrink-0 font-mono text-[10px] uppercase">
                        {option.available ? "Siap" : "Off"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5" aria-live="polite">
            {messages.length ? (
              messages.map((message) => (
                <article
                  key={message.id}
                  className={`flex gap-2.5 ${message.role === "user" ? "flex-row-reverse" : ""}`}
                >
                  <span
                    aria-hidden
                    className={`mt-1 grid size-7 shrink-0 place-items-center rounded-tag-sm border text-[10px] font-semibold ${
                      message.role === "user" ? "border-accent/50 text-accent" : "border-line text-mute"
                    }`}
                  >
                    {message.role === "user" ? "OWNER" : "OC"}
                  </span>
                  <div
                    className={`min-w-0 max-w-full rounded-tag border px-3.5 py-3 sm:max-w-[85%] ${
                      message.role === "user" ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-panel/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] uppercase tracking-[0.12em] text-mute">
                      <span>{message.role === "user" ? "Owner" : "OpenCode"}</span>
                      {formatTime(message.createdAt) ? (
                        <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                      ) : null}
                    </div>
                    <MessageText value={message.text} />
                  </div>
                </article>
              ))
            ) : (
              <div className="flex min-h-full flex-col justify-center gap-5 py-8">
                <div className="mx-auto max-w-lg text-center">
                  <MessageSquare aria-hidden className="mx-auto size-7 text-accent" strokeWidth={1.6} />
                  <p className="display mt-3 text-xl">Minta OpenCode mengerjakan sesuatu</p>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-mute">
                    Sesi tersimpan di server OpenCode. Jangan kirim password, token, atau connection string.
                  </p>
                </div>
                <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!backendReady || sending}
                      onClick={() => usePreset(preset)}
                      className="btn btn-outline min-h-12 px-3 text-xs sm:min-h-10"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {sending ? (
              <div className="flex items-center gap-2 text-xs text-mute" aria-live="polite">
                <RefreshCw aria-hidden className="size-3.5 animate-spin" />
                OpenCode sedang memproses…
              </div>
            ) : null}
          </div>

          <footer className="border-t border-line bg-panel/30 px-4 py-3 sm:px-5">
            {error ? (
              <p role="alert" className="mb-2 rounded-tag-sm border border-[var(--red)]/40 p-2.5 text-xs text-[var(--text)]">
                {error}
              </p>
            ) : null}
            <label className="sr-only" htmlFor="dev-prompt">Prompt OpenCode</label>
            <textarea
              ref={textareaRef}
              id="dev-prompt"
              value={prompt}
              maxLength={8000}
              rows={2}
              disabled={!backendReady || sending}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={onComposerKeyDown}
              placeholder={backendReady ? "Tulis perintah… Enter untuk kirim, Shift+Enter untuk baris baru" : "Gateway belum siap"}
              className="field min-h-12 w-full resize-none p-3 text-base leading-relaxed sm:text-sm disabled:opacity-50"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] leading-4 text-mute">Maksimal 8.000 karakter · jangan masukkan secret.</p>
              <button
                type="button"
                onClick={() => void send()}
                disabled={!backendReady || sending || !prompt.trim()}
                className="btn min-h-12 bg-accent px-5 text-sm text-white hover:bg-accent-strong sm:min-h-10"
              >
                <Send aria-hidden className="size-4" />
                {sending ? "Mengirim…" : "Kirim"}
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}
