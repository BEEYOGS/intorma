"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, ExternalLink, RefreshCw, Send, TerminalSquare, X } from "lucide-react";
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
  error: string;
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
  error: "",
};

function safeError(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.slice(0, 240) : fallback;
}

function BooleanBadge({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="min-w-0 rounded-tag-sm border border-line bg-white/[0.02] px-3 py-2.5">
      <dt className="truncate text-[11px] uppercase tracking-[0.12em] text-mute">{label}</dt>
      <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
        {value ? (
          <Check aria-hidden className="size-4 shrink-0 text-accent" strokeWidth={2} />
        ) : (
          <X aria-hidden className="size-4 shrink-0 text-mute" strokeWidth={2} />
        )}
        {value ? "Ya" : "Tidak"}
      </dd>
    </div>
  );
}

export function DevConsole({ contexts }: { contexts: DevContextCard[] }) {
  const [status, setStatus] = useState<StatusState>(INITIAL_STATUS);
  const [model, setModel] = useState<string>(MODEL_OPTIONS[0].id);
  const [prompt, setPrompt] = useState("");
  const [sessionID, setSessionID] = useState("");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const options: ModelOption[] = MODEL_OPTIONS.map((option) => {
    const reported = status.models.find((item) => item.id === option.id);
    return { ...option, available: reported?.available ?? false };
  });
  const availableCount = options.filter((option) => option.available).length;
  const backendReady = !status.loading && status.configured && availableCount > 0;
  const selected = options.find((option) => option.id === model) ?? options[0];

  async function loadStatus() {
    setStatus((current) => ({ ...current, loading: true, error: "" }));
    try {
      const result = await fetch("/api/admin/opencode", { cache: "no-store" });
      const data = (await result.json().catch(() => ({}))) as {
        configured?: unknown;
        baseUrlConfigured?: unknown;
        models?: unknown;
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
        error: message,
      });
      if (message) toast(message, "error");
    } catch {
      setStatus({ ...INITIAL_STATUS, loading: false, error: "Status OpenCode tidak dapat dibaca." });
      toast("Status OpenCode tidak dapat dibaca.", "error");
    }
  }

  useEffect(() => {
    void loadStatus();
  }, []);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!listRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function openList() {
    if (!backendReady || sending) return;
    const current = Math.max(
      0,
      options.findIndex((option) => option.id === model),
    );
    setActiveIndex(current);
    setOpen(true);
  }

  function selectOption(option: ModelOption) {
    if (!option.available) return;
    setModel(option.id);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onListKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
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

  async function send() {
    const text = prompt.trim();
    if (!text || !backendReady || sending) return;
    setSending(true);
    setError("");
    setResponse("");
    try {
      const result = await fetch("/api/admin/opencode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          prompt: text,
          model,
          ...(sessionID ? { sessionID } : {}),
        }),
      });
      const data = (await result.json().catch(() => ({}))) as {
        text?: unknown;
        sessionID?: unknown;
        error?: unknown;
        latencyMs?: unknown;
      };
      if (!result.ok) {
        const message = safeError(data.error, "Perintah gagal dikirim.");
        setError(message);
        toast(message, "error");
        return;
      }
      setResponse(typeof data.text === "string" ? data.text : "");
      if (typeof data.sessionID === "string") setSessionID(data.sessionID);
      setPrompt("");
      toast("Respons OpenCode diterima.", "ok");
    } catch {
      const message = "Perintah gagal dikirim. Periksa koneksi lalu coba lagi.";
      setError(message);
      toast(message, "error");
    } finally {
      setSending(false);
    }
  }

  const statusText = status.loading
    ? "Memeriksa koneksi gateway…"
    : status.error
      ? status.error
      : backendReady
        ? `Terhubung. ${availableCount} dari ${options.length} model tersedia.`
        : status.configured
          ? "Server terkonfigurasi, tetapi belum ada model yang tersedia."
          : "OpenCode belum dikonfigurasi pada server.";

  return (
    <div className="mt-6 space-y-6">
      <section className="card rounded-tag-lg p-4 sm:p-6" aria-labelledby="dev-status-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Gateway status</p>
            <h2 id="dev-status-title" className="display mt-2 text-2xl">Koneksi OpenCode</h2>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={status.loading}
            className="btn btn-outline min-h-12 px-4 text-sm sm:min-h-10"
          >
            <RefreshCw aria-hidden className={`size-4 ${status.loading ? "animate-spin" : ""}`} />
            Muat ulang
          </button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <BooleanBadge label="Dikonfigurasi" value={status.configured} />
          <BooleanBadge label="URL server" value={status.baseUrlConfigured} />
          <BooleanBadge label="Dapat dihubungi" value={status.reachable} />
          <BooleanBadge label="Model tersedia" value={availableCount > 0} />
        </dl>
        <p className="mt-3 text-sm text-mute" aria-live="polite">{statusText}</p>
      </section>

      <section aria-labelledby="dev-context-title">
        <p className="eyebrow">Konteks</p>
        <h2 id="dev-context-title" className="display mt-2 text-2xl">Lingkungan kerja</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {contexts.map((context) => (
            <a
              key={context.key}
              href={context.href}
              target="_blank"
              rel="noreferrer noopener"
              className="card card-lift flex min-h-12 flex-col rounded-tag p-4 transition-colors hover:border-accent"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text)]">{context.title}</span>
                <ExternalLink aria-hidden className="size-4 shrink-0 text-mute" />
              </div>
              <p className="mt-2 flex-1 text-xs leading-relaxed text-mute">{context.description}</p>
              <span className={`tag mt-3 w-fit ${context.configured ? "border-accent/40 text-[var(--text)]" : ""}`}>
                {context.configured ? "Terkonfigurasi" : "Belum tersedia"}
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="card rounded-tag-lg p-4 sm:p-6" aria-labelledby="dev-console-title">
        <div className="flex items-center gap-2">
          <TerminalSquare aria-hidden className="size-5 text-accent" strokeWidth={1.8} />
          <div>
            <p className="eyebrow">Perintah</p>
            <h2 id="dev-console-title" className="display mt-1 text-2xl">Console</h2>
          </div>
        </div>

        <div className="mt-5">
          <p id="dev-model-label" className="label">Model</p>
          <button
            ref={triggerRef}
            type="button"
            disabled={!backendReady || sending}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? "dev-model-listbox" : undefined}
            aria-labelledby="dev-model-label dev-model-value"
            onClick={() => (open ? setOpen(false) : openList())}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                openList();
              }
            }}
            className="field flex min-h-12 items-center justify-between gap-3 px-3 text-left text-sm disabled:opacity-50"
          >
            <span id="dev-model-value" className="min-w-0 truncate">
              {selected.label}
              <span className="ml-2 text-xs text-mute">{selected.available ? "Tersedia" : "Tidak tersedia"}</span>
            </span>
            <ChevronDown aria-hidden className={`size-4 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <ul
              ref={listRef}
              id="dev-model-listbox"
              role="listbox"
              tabIndex={0}
              aria-labelledby="dev-model-label"
              aria-activedescendant={`dev-model-option-${activeIndex}`}
              onKeyDown={onListKeyDown}
              className="mt-2 max-h-64 overflow-auto rounded-tag border border-line bg-panel p-1.5"
            >
              {options.map((option, index) => (
                <li
                  key={option.id}
                  id={`dev-model-option-${index}`}
                  role="option"
                  aria-selected={option.id === model}
                  aria-disabled={!option.available}
                  onClick={() => selectOption(option)}
                  className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-tag-sm px-3 py-2 text-sm ${
                    index === activeIndex ? "bg-panel-2 text-[var(--text)]" : "text-mute"
                  } ${option.available ? "" : "opacity-50"}`}
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  <span className="shrink-0 font-mono text-[11px] uppercase tracking-wide">
                    {option.available ? "Ready" : "Off"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5">
          <p className="label">Prompt cepat</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={sending}
                onClick={() => {
                  setPrompt(preset);
                  textareaRef.current?.focus();
                }}
                className="btn btn-outline min-h-12 px-3 text-xs sm:min-h-10"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <label className="label" htmlFor="dev-prompt">Prompt</label>
          <textarea
            ref={textareaRef}
            id="dev-prompt"
            value={prompt}
            maxLength={8000}
            rows={6}
            disabled={!backendReady || sending}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Tulis permintaan pemeliharaan. Jangan memasukkan secret atau kredensial."
            className="field min-h-32 resize-y p-3 text-base leading-relaxed sm:text-sm disabled:opacity-50"
          />
          <p className="mt-1 text-xs text-mute">Maksimal 8.000 karakter. Tidak ada secret yang dikirim dari browser.</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void send()}
            disabled={!backendReady || sending || !prompt.trim()}
            className="btn min-h-12 bg-accent px-5 text-sm text-white hover:bg-accent-strong sm:min-h-10"
          >
            <Send aria-hidden className="size-4" />
            {sending ? "Mengirim…" : "Kirim perintah"}
          </button>
          {sessionID && (
            <span className="tag mono min-w-0 max-w-full truncate">
              Sesi {sessionID}
            </span>
          )}
        </div>

        <div className="mt-5" aria-live="polite">
          {error ? (
            <p role="alert" className="rounded-tag-sm border border-[var(--red)]/40 bg-white/[0.02] p-3 text-sm text-[var(--text)]">
              {error}
            </p>
          ) : response ? (
            <div className="rounded-tag border border-line bg-sand/60 p-4">
              <p className="eyebrow">Respons</p>
              <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-[var(--text)]">
                {response}
              </pre>
            </div>
          ) : (
            <p className="rounded-tag-sm border border-dashed border-line p-4 text-sm text-mute">
              Belum ada respons. Pilih model, tulis prompt, lalu kirim perintah.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
