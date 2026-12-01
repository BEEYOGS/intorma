"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import {
  Activity,
  ArrowRight,
  Bot,
  Boxes,
  Check,
  ChevronDown,
  Clock3,
  Command,
  Copy,
  MessageSquare,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings2,
  Terminal,
  X,
} from "lucide-react";
import { toast } from "@/components/Toast";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { MOTION_EASE, motionEnabled, setupMotion } from "@/lib/motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Metadata integrasi nonrahasia; status koneksi diuji manual lewat endpoint server. */
export type DevContextCard = {
  key: "repo" | "vercel" | "neon" | "drive" | "wa" | "opencode";
  title: string;
  role: string;
  href: string;
  configured: boolean;
  hint: string;
};

type HealthKey = "opencode" | "repository" | "neon" | "vercel" | "fonnte" | "gdrive";
type IntegrationHealth = { status: "online" | "offline" | "unknown"; detail: string };
type HealthMap = Partial<Record<HealthKey, IntegrationHealth>>;

const HEALTH_KEYS = ["opencode", "repository", "neon", "vercel", "fonnte", "gdrive"] as const;
const HEALTH_KEY_BY_CONTEXT: Record<DevContextCard["key"], HealthKey> = {
  repo: "repository",
  vercel: "vercel",
  neon: "neon",
  drive: "gdrive",
  wa: "fonnte",
  opencode: "opencode",
};
const INTEGRATION_LOGOS: Record<DevContextCard["key"], string> = {
  repo: "/brand/integrations/github.svg",
  vercel: "/brand/integrations/vercel.svg",
  neon: "/brand/integrations/neon.svg",
  drive: "/brand/integrations/google-drive.svg",
  wa: "/brand/integrations/whatsapp.svg",
  opencode: "/brand/opencode.svg",
};

type ModelOption = { id: string; label: string; available: boolean };
type AgentItem = { id: string; name: string; description: string; mode: string; model: string };
type ProviderItem = { id: string; name: string; models: number };
type PluginItem = { id: string; name: string; state: string; version: string };
type LocationItem = { project: string; vcs: string; workspaces: number };
type StatsItem = { sessions: number; messages: number; promptTokens: number; completionTokens: number; cost: number };
type ServerItem = { version: string; hostname: string };

type StatusState = {
  loading: boolean;
  configured: boolean;
  baseUrlConfigured: boolean;
  reachable: boolean;
  models: ModelOption[];
  agents: AgentItem[];
  providers: ProviderItem[];
  plugins: PluginItem[];
  sessions: SessionItem[];
  location: LocationItem;
  stats: StatsItem;
  server: ServerItem;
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

type TabID = "ringkasan" | "sesi" | "agen" | "percakapan";
type PaletteCommand = {
  id: string;
  title: string;
  description: string;
  action: { type: "health" } | { type: "prompt"; prompt: string } | { type: "tab"; tab: TabID };
};

const TABS: Array<{ id: TabID; label: string }> = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "sesi", label: "Sesi" },
  { id: "agen", label: "Agen/Model" },
  { id: "percakapan", label: "Percakapan" },
];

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

const PALETTE_COMMANDS: PaletteCommand[] = [
  {
    id: "health",
    title: "Periksa semua koneksi",
    description: "Jalankan health check untuk OpenCode, repo, Neon, Vercel, WhatsApp, dan Drive.",
    action: { type: "health" },
  },
  ...PRESETS.map((prompt, index) => ({
    id: `preset-${index}`,
    title: prompt,
    description: "Siapkan prompt di percakapan OpenCode; tidak dikirim otomatis.",
    action: { type: "prompt" as const, prompt },
  })),
  {
    id: "sessions",
    title: "Buka daftar sesi",
    description: "Tinjau sesi yang tersimpan di server OpenCode.",
    action: { type: "tab", tab: "sesi" },
  },
  {
    id: "models",
    title: "Buka agen dan model",
    description: "Periksa agen, provider, dan model yang tersedia.",
    action: { type: "tab", tab: "agen" },
  },
];

const EMPTY_LOCATION: LocationItem = { project: "", vcs: "", workspaces: 0 };
const EMPTY_STATS: StatsItem = { sessions: 0, messages: 0, promptTokens: 0, completionTokens: 0, cost: 0 };
const EMPTY_SERVER: ServerItem = { version: "", hostname: "" };

const INITIAL_STATUS: StatusState = {
  loading: true,
  configured: false,
  baseUrlConfigured: false,
  reachable: false,
  models: [],
  agents: [],
  providers: [],
  plugins: [],
  sessions: [],
  location: EMPTY_LOCATION,
  stats: EMPTY_STATS,
  server: EMPTY_SERVER,
  version: "",
  error: "",
};

function safeError(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.slice(0, 240) : fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.slice(0, 500) : fallback;
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
}

function parseHealth(value: unknown): HealthMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const result: HealthMap = {};
  for (const key of HEALTH_KEYS) {
    const item = record[key];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    if (
      (entry.status === "online" || entry.status === "offline" || entry.status === "unknown") &&
      typeof entry.detail === "string"
    ) {
      result[key] = { status: entry.status, detail: entry.detail.slice(0, 240) };
    }
  }
  return result;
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

function OpenCodeMark() {
  // Official OpenCode logo asset fetched from https://opencode.ai/brand/files/opencode-logo-dark.svg
  // and saved locally. It is not redrawn by hand. If the asset is unavailable at runtime,
  // the neutral terminal glyph below remains understandable.
  return (
    <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-tag-sm border border-line bg-panel-2 sm:size-11">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/opencode.svg"
        alt=""
        aria-hidden="true"
        width={20}
        height={24}
        className="h-6 w-auto opacity-95"
        onError={(e) => {
          e.currentTarget.style.display = "none";
          e.currentTarget.nextElementSibling?.removeAttribute("hidden");
        }}
      />
      <span hidden aria-hidden="true"><Terminal className="size-5 text-accent" strokeWidth={1.8} /></span>
    </span>
  );
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Tidak dapat menyalin kode. Salin teksnya secara manual.", "error");
    }
  }

  return (
    <div className="max-w-full overflow-hidden rounded-tag-sm border border-line bg-black/30">
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-line px-3">
        <span className="mono truncate text-2xs uppercase tracking-[0.1em] text-mute">{language || "Kode"}</span>
        <button
          type="button"
          onClick={() => void copyCode()}
          aria-label={copied ? "Kode tersalin" : "Salin kode"}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-tag-sm px-2 text-xs text-mute transition-colors hover:bg-white/[0.06] hover:text-[var(--text)] focus-visible:text-[var(--text)]"
        >
          {copied ? <Check aria-hidden className="size-3.5 text-accent" /> : <Copy aria-hidden className="size-3.5" />}
          {copied ? "Tersalin" : "Salin"}
        </button>
      </div>
      <pre className="max-w-full overflow-x-auto p-3 font-mono text-xs leading-5 text-[var(--text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MessageText({ value }: { value: string }) {
  return (
    <div className="mt-2 min-w-0 space-y-2">
      {value.split(/(```[\s\S]*?```)/g).map((part, index) => {
        if (!part.trim()) return null;
        if (part.startsWith("```")) {
          const match = part.match(/^```([^\n]*)\n?([\s\S]*?)```$/);
          return <CodeBlock key={index} language={match?.[1].trim() ?? ""} code={(match?.[2] ?? "").trimEnd()} />;
        }
        return (
          <p key={index} className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--text)]">
            {part}
          </p>
        );
      })}
    </div>
  );
}

function StatCard({ label, value, icon: Icon }: { label: string; value: string | number; icon: typeof Activity }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-sharp)] border border-line bg-panel/40 px-3 py-3">
      <div className="flex items-center gap-2 text-mute">
        <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
        <p className="truncate text-2xs uppercase tracking-[0.14em]">{label}</p>
      </div>
      <p className="mt-2 truncate text-lg font-semibold text-[var(--text)]">{value}</p>
    </div>
  );
}

function BooleanBadge({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="min-w-0 rounded-tag-sm border border-line bg-white/[0.02] px-2.5 py-2">
      <dt className="truncate text-2xs uppercase tracking-[0.12em] text-mute">{label}</dt>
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

export function DevConsole({ cards = [] }: { cards?: DevContextCard[] }) {
  const [tab, setTab] = useState<TabID>("percakapan");
  const [status, setStatus] = useState<StatusState>(INITIAL_STATUS);
  const [health, setHealth] = useState<HealthMap>({});
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState("");
  const [healthCheckedAt, setHealthCheckedAt] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionQuery, setSessionQuery] = useState("");
  const [model, setModel] = useState<string>(MODEL_OPTIONS[0].id);
  const [prompt, setPrompt] = useState("");
  const [sessionID, setSessionID] = useState("");
  const [error, setError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [sending, setSending] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const panelWrapRef = useRef<HTMLDivElement>(null);
  const panelFlipState = useRef<Flip.FlipState | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const commandDialogRef = useRef<HTMLDialogElement>(null);
  const commandInputRef = useRef<HTMLInputElement>(null);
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
  const activeSession = status.sessions.find((session) => session.id === sessionID);
  const filteredSessions = status.sessions.filter((session) =>
    `${session.title} ${session.model} ${session.id}`
      .toLocaleLowerCase("id-ID")
      .includes(sessionQuery.trim().toLocaleLowerCase("id-ID")),
  );
  const configuredContexts = cards.filter((c) => c.configured).length;
  const onlineContexts = cards.filter((context) => health[HEALTH_KEY_BY_CONTEXT[context.key]]?.status === "online").length;
  const connectionSummary = healthCheckedAt
    ? `${onlineContexts}/${cards.length} online`
    : `${configuredContexts}/${cards.length} dikonfigurasi`;
  const matchingCommands = PALETTE_COMMANDS.filter((command) =>
    `${command.title} ${command.description}`
      .toLocaleLowerCase("id-ID")
      .includes(commandQuery.trim().toLocaleLowerCase("id-ID")),
  );

  function parseSessions(value: unknown): SessionItem[] {
    const rows = Array.isArray(value) ? value : [];
    return rows.flatMap((item): SessionItem[] => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.id !== "string" || !row.id.startsWith("ses_")) return [];
      return [{
        id: row.id.slice(0, 80),
        title: text(row.title, row.id).slice(0, 80),
        updatedAt: text(row.updatedAt),
        model: text(row.model).slice(0, 80),
      }];
    });
  }

  function parseAgents(value: unknown): AgentItem[] {
    return Array.isArray(value) ? value.flatMap((item): AgentItem[] => {
      if (!item || typeof item !== "object") return [];
      const r = item as Record<string, unknown>;
      const id = text(r.id, text(r.name));
      if (!id) return [];
      return [{ id, name: text(r.name, id), description: text(r.description), mode: text(r.mode), model: text(r.model) }];
    }) : [];
  }

  function parseProviders(value: unknown): ProviderItem[] {
    return Array.isArray(value) ? value.flatMap((item): ProviderItem[] => {
      if (!item || typeof item !== "object") return [];
      const r = item as Record<string, unknown>;
      const id = text(r.id);
      if (!id) return [];
      return [{ id, name: text(r.name, id), models: num(r.models) }];
    }) : [];
  }

  function parsePlugins(value: unknown): PluginItem[] {
    return Array.isArray(value) ? value.flatMap((item): PluginItem[] => {
      if (!item || typeof item !== "object") return [];
      const r = item as Record<string, unknown>;
      const id = text(r.id, text(r.name));
      if (!id) return [];
      return [{ id, name: text(r.name, id), state: text(r.state), version: text(r.version) }];
    }) : [];
  }

  async function loadStatus() {
    setStatus((current) => ({ ...current, loading: true, error: "" }));
    try {
      const result = await fetch("/api/admin/opencode?view=status", { cache: "no-store" });
      const data = (await result.json().catch(() => ({}))) as Record<string, unknown>;
      const info = data.info && typeof data.info === "object" ? (data.info as Record<string, unknown>) : {};
      const location = data.location && typeof data.location === "object" ? (data.location as Record<string, unknown>) : {};
      const stats = data.stats && typeof data.stats === "object" ? (data.stats as Record<string, unknown>) : {};
      const server = data.server && typeof data.server === "object" ? (data.server as Record<string, unknown>) : {};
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
        agents: parseAgents(data.agents),
        providers: parseProviders(data.providers),
        plugins: parsePlugins(data.plugins),
        sessions: parseSessions(data.sessions),
        location: { project: text(location.project), vcs: text(location.vcs), workspaces: num(location.workspaces) },
        stats: {
          sessions: num(stats.sessions),
          messages: num(stats.messages),
          promptTokens: num(stats.promptTokens),
          completionTokens: num(stats.completionTokens),
          cost: typeof stats.cost === "number" && Number.isFinite(stats.cost) ? stats.cost : 0,
        },
        server: { version: text(server.version), hostname: text(server.hostname) },
        version: text(info.version).slice(0, 80) || text(server.version).slice(0, 80),
        error: message,
      });
      if (message && result.status !== 503) toast(message, "error");
    } catch {
      setStatus({ ...INITIAL_STATUS, loading: false, error: "Status OpenCode tidak dapat dibaca." });
      toast("Status OpenCode tidak dapat dibaca.", "error");
    }
  }

  async function checkConnections() {
    if (healthLoading) return;
    setHealthLoading(true);
    setHealthError("");
    try {
      const result = await fetch("/api/dev-agent/actions/quick-check", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await result.json().catch(() => ({}))) as Record<string, unknown>;
      if (!result.ok) throw new Error(safeError(data.error, "Pemeriksaan koneksi gagal."));
      const nextHealth = parseHealth(data);
      if (!HEALTH_KEYS.every((key) => nextHealth[key])) {
        throw new Error("Hasil pemeriksaan koneksi tidak lengkap.");
      }
      setHealth(nextHealth);
      setHealthCheckedAt(new Date().toISOString());
    } catch (reason) {
      setHealthError(reason instanceof Error ? reason.message : "Pemeriksaan koneksi gagal.");
    } finally {
      setHealthLoading(false);
    }
  }

  function openCommandPalette() {
    setCommandQuery("");
    setCommandOpen(true);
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
      setStatus((current) => ({ ...current, sessions: parseSessions(data.sessions) }));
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
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCommandPalette();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const dialog = commandDialogRef.current;
    if (!dialog) return;
    if (commandOpen) {
      if (!dialog.open) dialog.showModal();
      commandInputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [commandOpen]);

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
  }, [messages, sending, tab]);

  useIsoLayoutEffect(() => {
    setupMotion();
    const state = panelFlipState.current;
    const wrap = panelWrapRef.current;
    if (!state || !wrap || !motionEnabled()) return;
    panelFlipState.current = null;

    const flip = Flip.from(state, {
      duration: 0.42,
      ease: MOTION_EASE,
      props: "height",
      overwrite: true,
      onComplete: () => gsap.set(wrap, { clearProps: "height,width,transform" }),
    });
    const active = wrap.querySelector<HTMLElement>("[role='tabpanel']:not([hidden])");
    const fade = active
      ? gsap.fromTo(
          active,
          { autoAlpha: 0, y: 8 },
          { autoAlpha: 1, y: 0, duration: 0.3, ease: MOTION_EASE },
        )
      : null;

    return () => {
      flip.kill();
      fade?.kill();
      gsap.set(wrap, { clearProps: "height,width,transform" });
      gsap.set(active ?? [], { clearProps: "opacity,visibility,transform" });
    };
  }, [tab]);

  function activateTab(next: TabID) {
    if (next === tab) return;
    if (panelWrapRef.current && motionEnabled()) {
      setupMotion();
      panelFlipState.current = Flip.getState(panelWrapRef.current);
    } else {
      panelFlipState.current = null;
    }
    setTab(next);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const current = TABS.findIndex((item) => item.id === tab);
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % TABS.length;
    if (event.key === "ArrowLeft") next = (current - 1 + TABS.length) % TABS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = TABS.length - 1;
    const nextTab = TABS[next];
    activateTab(nextTab.id);
    tabRefs.current[next]?.focus();
  }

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
    activateTab("percakapan");
    textareaRef.current?.focus();
  }

  function usePreset(value: string) {
    if (sending || !backendReady) return;
    setPrompt(value);
    activateTab("percakapan");
    textareaRef.current?.focus();
  }

  function runCommand(command: PaletteCommand) {
    setCommandOpen(false);
    setCommandQuery("");
    if (command.action.type === "health") {
      void checkConnections();
      return;
    }
    if (command.action.type === "prompt") {
      usePreset(command.action.prompt);
      return;
    }
    setTab(command.action.tab);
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
    ? "Memeriksa gateway OpenCode…"
    : status.error
      ? status.error
      : backendReady
        ? `Terhubung · ${status.version ? `v${status.version} · ` : ""}${availableCount} model siap`
        : status.configured
          ? "Server terkonfigurasi, tetapi model belum tersedia."
          : "OpenCode belum dikonfigurasi pada server.";

  const setupNeeded = !status.loading && !status.configured;

  return (
    <div className="dev-console mt-3 space-y-2 pb-[env(safe-area-inset-bottom)]">
      <section id="gateway" className="card overflow-hidden rounded-[var(--radius-sharp)] border-line bg-panel/50 p-3 sm:px-4 sm:py-3" aria-label="Status workspace OpenCode">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-3">
              <OpenCodeMark />
              <div className="min-w-0 flex-1">
                <p className="eyebrow text-accent">Owner console · OpenCode</p>
                <h2 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-[var(--text)]">Developer workspace</h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className={`inline-flex items-center gap-1.5 font-medium ${backendReady ? "text-accent" : "text-[var(--text-2)]"}`}>
                    <span className={`size-1.5 rounded-full ${backendReady ? "bg-accent" : "bg-[var(--text-3)]"}`} aria-hidden />
                    {backendReady ? "Gateway online" : "Gateway belum siap"}
                  </span>
                  <span className="text-[var(--text-3)]" aria-live="polite">{statusText}</span>
                  {setupNeeded ? (
                    <button type="button" onClick={() => setTab("ringkasan")} className="font-semibold text-accent underline underline-offset-2">
                      Panduan setup
                    </button>
                  ) : null}
                </div>
              </div>
          </div>
          <div className="flex flex-wrap gap-2 md:shrink-0 md:flex-nowrap">
            <button
              type="button"
              onClick={openCommandPalette}
              aria-label="Buka command palette"
              aria-keyshortcuts="Control+K Meta+K"
              className="btn btn-outline min-h-11 gap-2 px-3 text-xs sm:min-h-11"
            >
              <Command aria-hidden className="size-3.5" />
              Perintah
              <kbd className="mono hidden rounded border border-line px-1.5 py-0.5 text-2xs text-[var(--text-3)] xl:inline">Ctrl/⌘ K</kbd>
            </button>
            <button
              type="button"
              onClick={() => { void loadStatus(); void loadSessions(); }}
              disabled={status.loading}
              className="btn btn-outline min-h-11 gap-2 px-3 text-xs sm:min-h-11"
            >
              <RefreshCw aria-hidden className={`size-3.5 ${status.loading ? "animate-spin" : ""}`} />
              Muat ulang
            </button>
            <button type="button" onClick={newSession} disabled={!backendReady || sending} className="btn min-h-11 gap-2 bg-accent px-3 text-xs text-white hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-11">
              <Plus aria-hidden className="size-3.5" />
              Sesi baru
            </button>
          </div>
        </div>
      </section>

      <section className="card rounded-[var(--radius-sharp)] p-2 sm:p-3" aria-label="Console OpenCode">
        <div
          role="tablist"
          aria-label="Bagian console OpenCode"
          className="chip-scroll flex gap-2 overflow-x-auto pb-1"
          onKeyDown={onTabKeyDown}
        >
          {TABS.map((item, index) => {
            const active = item.id === tab;
            return (
              <button
                key={item.id}
                ref={(node) => { tabRefs.current[index] = node; }}
                id={`dev-tab-${item.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                aria-controls={`dev-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => activateTab(item.id)}
                className={`min-h-12 shrink-0 rounded-tag-sm border px-4 text-sm font-medium transition-colors sm:min-h-12 ${
                  active ? "border-accent bg-accent/[0.08] text-[var(--text)]" : "border-line text-mute hover:border-accent/50 hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div ref={panelWrapRef} className="mt-4">
          <div id="dev-panel-ringkasan" role="tabpanel" aria-labelledby="dev-tab-ringkasan" hidden={tab !== "ringkasan"} className="space-y-4">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
              <StatCard label="Sesi" value={status.sessions.length || status.stats.sessions} icon={MessageSquare} />
              <StatCard label="Model siap" value={availableCount} icon={Boxes} />
              <StatCard label="Agen" value={status.agents.length} icon={Bot} />
              <StatCard label="Plugin" value={status.plugins.length} icon={Plug} />
              <StatCard label="Provider" value={status.providers.length} icon={Server} />
              <StatCard label="Pesan" value={status.stats.messages} icon={Activity} />
            </dl>
            {setupNeeded ? (
              <section className="card rounded-[var(--radius-sharp)] border-accent/30 bg-accent/[0.04] p-4 sm:p-5" aria-label="Panduan setup OpenCode">
                <p className="eyebrow text-accent">Setup dibutuhkan</p>
                <h2 className="mt-2 text-lg font-semibold text-[var(--text)]">Hubungkan OpenCode gateway</h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-mute">
                  Atur environment server saja; browser tidak pernah menerima secret. Jika memakai Vercel, URL harus HTTPS dan dapat dijangkau dari runtime server—bukan localhost.
                </p>
                <ul className="mt-3 grid gap-2 text-sm text-[var(--text)] sm:grid-cols-3">
                  <li className="rounded-tag-sm border border-line bg-panel/40 px-3 py-2"><span className="mono text-2xs text-accent-strong">1</span><p className="mt-1">Jalankan OpenCode pada host persisten; <span className="mono">opencode.json</span> otomatis memilih agent maintenance.</p></li>
                  <li className="rounded-tag-sm border border-line bg-panel/40 px-3 py-2"><span className="mono text-2xs text-accent-strong">2</span><p className="mt-1">Simpan secret autentikasi di host OpenCode dan secret server Vercel dengan nilai sama; jangan pernah masukkan ke browser.</p></li>
                  <li className="rounded-tag-sm border border-line bg-panel/40 px-3 py-2"><span className="mono text-2xs text-accent-strong">3</span><p className="mt-1">Isi <span className="mono">OPENCODE_BASE_URL</span> dengan URL HTTPS yang terjangkau Vercel, lalu cek ulang status.</p></li>
                </ul>
              </section>
            ) : null}
            <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Status gateway</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <BooleanBadge label="Dikonfigurasi" value={status.configured} />
                  <BooleanBadge label="URL server" value={status.baseUrlConfigured} />
                  <BooleanBadge label="Dapat dihubungi" value={status.reachable} />
                  <BooleanBadge label="Model siap" value={availableCount > 0} />
                </dl>
                <div className="mt-4 grid gap-2 text-xs text-mute sm:grid-cols-2">
                  <div className="rounded-tag-sm border border-line px-3 py-2"><span className="text-2xs uppercase tracking-[0.12em]">Server</span><p className="mt-1 text-sm text-[var(--text)]">{status.server.version ? `v${status.server.version}` : status.version ? `v${status.version}` : "—"}</p></div>
                  <div className="rounded-tag-sm border border-line px-3 py-2"><span className="text-2xs uppercase tracking-[0.12em]">Lokasi</span><p className="mt-1 truncate text-sm text-[var(--text)]">{status.location.project || status.location.vcs || "—"}</p></div>
                </div>
              </div>
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Aksi cepat</p>
                <div className="mt-3 grid gap-2">
                  {PRESETS.map((preset) => (
                    <button key={preset} type="button" disabled={!backendReady || sending} onClick={() => usePreset(preset)} className="btn btn-outline min-h-12 justify-start px-4 text-left text-sm sm:min-h-12">
                      <Terminal aria-hidden className="size-4 text-accent" />
                      <span className="truncate">{preset}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {cards.length > 0 ? (
              <div id="koneksi" className="scroll-mt-24 rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow">Peta koneksi</p>
                    <h3 className="mt-1 text-base font-semibold text-[var(--text)]">Integrasi aplikasi</h3>
                    <p className="mt-1 text-xs text-mute">
                      Status awal menunjukkan konfigurasi. Jalankan pemeriksaan untuk menguji koneksi sebenarnya.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="mono rounded-tag-sm border border-line px-3 py-1.5 text-xs text-mute" aria-live="polite">
                      {connectionSummary}
                    </p>
                    <button
                      type="button"
                      onClick={() => void checkConnections()}
                      disabled={healthLoading}
                      className="btn btn-outline min-h-11 px-3 text-xs sm:min-h-11"
                    >
                      <RefreshCw aria-hidden className={`size-3.5 ${healthLoading ? "animate-spin" : ""}`} />
                      {healthLoading ? "Memeriksa…" : "Cek semua koneksi"}
                    </button>
                  </div>
                </div>
                {healthCheckedAt ? (
                  <p className="mt-2 text-2xs text-mute" role="status">
                    Diperiksa <time dateTime={healthCheckedAt}>{formatTime(healthCheckedAt)}</time>
                  </p>
                ) : null}
                {healthError ? (
                  <p role="alert" className="mt-3 rounded-tag-sm border border-[var(--red)]/40 bg-[var(--red)]/5 px-3 py-2 text-xs text-[var(--text)]">
                    {healthError}
                  </p>
                ) : null}
                <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <li className="hidden"><a href="#koneksi">Koneksi</a></li>
                  {cards.map((context) => {
                    const check = health[HEALTH_KEY_BY_CONTEXT[context.key]];
                    const label = check
                      ? check.status === "online"
                        ? "Online"
                        : check.status === "offline"
                          ? "Offline"
                          : "Belum diketahui"
                      : context.configured
                        ? "Terkonfigurasi"
                        : "Belum diatur";
                    const configuredUntested = !check && context.configured;
                    const statusClass =
                      check?.status === "online"
                        ? "border-accent/40 text-accent"
                        : check?.status === "offline"
                          ? "border-[var(--red)]/40 text-[var(--red)]"
                          : "border-line text-[var(--text-3)]";
                    return (
                      <li key={context.key}>
                        <a
                          href={context.href}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex min-h-28 flex-col justify-between rounded-[var(--radius-sharp)] border border-line bg-panel/40 p-3 transition-colors hover:border-accent/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Image
                              src={INTEGRATION_LOGOS[context.key]}
                              alt={context.title}
                              width={32}
                              height={32}
                              className="size-8 shrink-0 rounded-tag-sm bg-black p-1.5 object-contain"
                            />
                            <span
                              className={`mono rounded-tag-sm border px-2 py-0.5 text-2xs ${statusClass}`}
                              role={configuredUntested ? "img" : undefined}
                              aria-label={configuredUntested ? label : undefined}
                              title={configuredUntested ? label : undefined}
                            >
                              {configuredUntested ? <Settings2 aria-hidden className="size-3.5" /> : label}
                            </span>
                          </div>
                          <span className="mt-2 text-xs leading-5 text-mute">{context.role}</span>
                          <span className="mt-2 text-2xs leading-4 text-[var(--text-3)]">
                            {check?.detail ?? (context.configured ? "Konfigurasi tersedia; belum diuji." : context.hint)}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>

          <div id="dev-panel-sesi" role="tabpanel" aria-labelledby="dev-tab-sesi" hidden={tab !== "sesi"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Sesi OpenCode</p>
                <p className="mt-1 text-sm text-mute">{status.sessions.length} percakapan terakhir dari server.</p>
              </div>
              <button type="button" onClick={() => void loadSessions()} className="btn btn-outline min-h-12 px-4 text-sm sm:min-h-12">
                <RefreshCw aria-hidden className="size-4" />Muat sesi
              </button>
            </div>
            {sessionError ? <p role="alert" className="mt-3 rounded-tag-sm border border-[var(--red)]/40 p-3 text-sm text-[var(--text)]">{sessionError}</p> : null}
            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {status.sessions.length ? status.sessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => { setSessionID(session.id); setError(""); setTab("percakapan"); }}
                  className={`min-h-14 rounded-[var(--radius-sharp)] border p-3 text-left transition-colors ${session.id === sessionID ? "border-accent bg-accent/[0.06]" : "border-line bg-panel/30 hover:border-accent/40"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="block truncate text-sm font-semibold text-[var(--text)]">{session.title}</span>
                    <span className="mono shrink-0 text-2xs text-mute">{formatTime(session.updatedAt)}</span>
                  </div>
                  <span className="mono mt-1 block truncate text-2xs text-mute">{session.model || session.id}</span>
                </button>
              )) : (
                <p className="rounded-[var(--radius-sharp)] border border-dashed border-line p-4 text-sm text-mute">Belum ada sesi. Sesi dibuat otomatis saat perintah pertama dikirim.</p>
              )}
            </div>
          </div>

          <div id="dev-panel-agen" role="tabpanel" aria-labelledby="dev-tab-agen" hidden={tab !== "agen"} className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Model</p>
                <ul className="mt-3 space-y-2">
                  {options.map((option) => (
                    <li key={option.id} className="flex min-h-12 items-center justify-between gap-3 rounded-tag-sm border border-line px-3 py-2">
                      <div className="min-w-0"><p className="truncate text-sm font-medium text-[var(--text)]">{option.label}</p><p className="mono truncate text-2xs text-mute">{option.id}</p></div>
                      <span className={`mono rounded-tag-sm border px-2 py-1 text-2xs ${option.available ? "border-accent/40 text-accent-strong" : "border-line text-[var(--text-3)]"}`}>{option.available ? "Siap" : "Off"}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Agen</p>
                <ul className="mt-3 space-y-2">
                  {status.agents.length ? status.agents.map((agent) => (
                    <li key={agent.id} className="rounded-tag-sm border border-line px-3 py-2">
                      <div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-medium text-[var(--text)]">{agent.name}</p>{agent.mode ? <span className="mono text-2xs text-mute">{agent.mode}</span> : null}</div>
                      {agent.description ? <p className="mt-1 text-xs leading-5 text-mute">{agent.description}</p> : null}
                    </li>
                  )) : <li className="rounded-tag-sm border border-dashed border-line px-3 py-3 text-sm text-mute">Data agen belum tersedia.</li>}
                </ul>
              </div>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Provider</p>
                <ul className="mt-3 space-y-2">
                  {status.providers.length ? status.providers.map((provider) => (
                    <li key={provider.id} className="flex min-h-12 items-center justify-between gap-3 rounded-tag-sm border border-line px-3 py-2">
                      <span className="truncate text-sm text-[var(--text)]">{provider.name}</span>
                      <span className="mono shrink-0 text-2xs text-mute">{provider.models} model</span>
                    </li>
                  )) : <li className="rounded-tag-sm border border-dashed border-line px-3 py-3 text-sm text-mute">Data provider belum tersedia.</li>}
                </ul>
              </div>
              <div className="rounded-[var(--radius-sharp)] border border-line bg-panel/30 p-4">
                <p className="eyebrow">Plugin</p>
                <ul className="mt-3 space-y-2">
                  {status.plugins.length ? status.plugins.map((plugin) => (
                    <li key={plugin.id} className="flex min-h-12 items-center justify-between gap-3 rounded-tag-sm border border-line px-3 py-2">
                      <div className="min-w-0"><p className="truncate text-sm text-[var(--text)]">{plugin.name}</p>{plugin.version ? <p className="mono text-2xs text-mute">v{plugin.version}</p> : null}</div>
                      <span className="mono shrink-0 text-2xs text-mute">{plugin.state || "aktif"}</span>
                    </li>
                  )) : <li className="rounded-tag-sm border border-dashed border-line px-3 py-3 text-sm text-mute">Data plugin belum tersedia.</li>}
                </ul>
              </div>
            </div>
          </div>

          <div id="dev-panel-percakapan" role="tabpanel" aria-labelledby="dev-tab-percakapan" hidden={tab !== "percakapan"}>
            <div className="grid gap-3 md:grid-cols-[13rem_minmax(0,1fr)]">
              <aside className="card flex min-h-0 flex-col rounded-[var(--radius-sharp)] p-3 md:overflow-hidden" aria-label="Sesi OpenCode">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="eyebrow">Sesi</p>
                    <p className="mt-1 text-xs text-mute">{filteredSessions.length} dari {status.sessions.length}</p>
                  </div>
                  <button type="button" onClick={newSession} disabled={!backendReady || sending} className="btn btn-outline min-h-10 shrink-0 gap-1.5 px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10">
                    <Plus aria-hidden className="size-3.5" />Baru
                  </button>
                </div>
                {sessionError ? <p role="alert" className="mt-3 rounded-tag-sm border border-[var(--red)]/40 p-2.5 text-xs text-[var(--text)]">{sessionError}</p> : null}
                {status.sessions.length > 0 ? (
                  <label className="field mt-3 flex min-h-10 items-center gap-2 px-3">
                    <Search aria-hidden className="size-3.5 shrink-0 text-mute" />
                    <span className="sr-only">Cari sesi</span>
                    <input
                      type="search"
                      value={sessionQuery}
                      onChange={(event) => setSessionQuery(event.target.value)}
                      placeholder="Cari sesi"
                      className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)]"
                    />
                  </label>
                ) : null}
                <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-2 md:mx-0 md:min-h-0 md:flex-1 md:flex-col md:overflow-y-auto md:px-0 md:pb-0">
                  {filteredSessions.length ? filteredSessions.map((session) => (
                    <button
                      key={session.id}
                      type="button"
                      aria-current={session.id === sessionID ? "true" : undefined}
                      onClick={() => { setSessionID(session.id); setError(""); }}
                      className={`min-h-12 w-56 shrink-0 rounded-tag-sm border px-3 py-2 text-left transition-colors md:w-full ${session.id === sessionID ? "border-accent bg-white/[0.05]" : "border-line bg-white/[0.02] hover:border-accent/60"}`}
                    >
                      <span className="block truncate text-xs font-semibold text-[var(--text)]">{session.title}</span>
                      <span className="mono mt-1 block truncate text-2xs text-mute">{session.model || formatTime(session.updatedAt) || session.id}</span>
                    </button>
                  )) : (
                    <p className="w-full rounded-tag-sm border border-dashed border-line p-3 text-xs leading-5 text-mute">
                      {status.sessions.length ? "Tidak ada sesi yang cocok." : "Belum ada sesi. Sesi dibuat saat perintah pertama dikirim."}
                    </p>
                  )}
                </div>
              </aside>

              <section className="card flex min-h-[28rem] flex-col overflow-hidden rounded-[var(--radius-sharp)] md:h-[calc(100dvh-18rem)] md:min-h-[26rem] md:max-h-[52rem]" aria-label="Percakapan OpenCode">
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-3 py-3 sm:px-4">
                  <div className="min-w-0">
                    <p className="eyebrow">Percakapan</p>
                    <h2 className="mt-1 truncate text-base font-semibold text-[var(--text)]">{activeSession?.title ?? "Sesi baru"}</h2>
                    <p className="mono mt-0.5 truncate text-2xs text-mute">{sessionID || "Belum disimpan · akan dibuat saat kirim pertama"}</p>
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
                      className="field flex min-h-12 items-center justify-between gap-3 px-3 text-xs disabled:opacity-50 sm:min-h-12"
                    >
                      <span id="dev-model-value" className="min-w-0 truncate">
                        {selected.label}
                        <span className="ml-2 text-2xs text-mute">{selected.available ? "Siap" : "Off"}</span>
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
                        className="absolute right-0 z-30 mt-2 max-h-64 w-56 overflow-auto rounded-tag border border-line bg-panel p-1.5 shadow-lg"
                      >
                        {options.map((option, index) => (
                          <li
                            key={option.id}
                            id={`dev-model-option-${index}`}
                            role="option"
                            aria-selected={option.id === model}
                            aria-disabled={!option.available}
                            onClick={() => selectOption(option)}
                            className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-tag-sm px-3 text-xs ${index === activeIndex ? "bg-panel-2 text-[var(--text)]" : "text-mute"} ${option.available ? "" : "opacity-50"}`}
                          >
                            <span className="min-w-0 truncate">{option.label}</span>
                            <span className="shrink-0 font-mono text-2xs uppercase">{option.available ? "Siap" : "Off"}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </header>

                <div
                  ref={scrollRef}
                  tabIndex={0}
                  aria-label="Riwayat percakapan"
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4"
                  aria-live="polite"
                >
                  {messages.length ? (
                    messages.map((message) => (
                      <article key={message.id} className={`flex gap-2.5 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
                        <span aria-hidden className={`mt-1 grid size-7 shrink-0 place-items-center rounded-tag-sm border text-2xs font-semibold ${message.role === "user" ? "border-accent/50 text-accent-strong" : "border-line text-mute"}`}>
                          {message.role === "user" ? "OWNER" : "OC"}
                        </span>
                        <div className={`min-w-0 max-w-full rounded-tag border px-3.5 py-3 sm:max-w-[85%] ${message.role === "user" ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-panel/50"}`}>
                          <div className="flex items-center justify-between gap-3 text-2xs uppercase tracking-[0.12em] text-mute">
                            <span>{message.role === "user" ? "Owner" : "OpenCode"}</span>
                            {formatTime(message.createdAt) ? <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time> : null}
                          </div>
                          <MessageText value={message.text} />
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="flex min-h-full flex-col justify-center gap-6 py-8">
                      <div className="mx-auto max-w-xl text-center">
                        <div className="mx-auto grid size-32 place-items-center sm:size-36">
                          <div
                            aria-hidden
                            className="h-auto w-full max-w-32 sm:max-w-36"
                            style={{
                              aspectRatio: "1811 / 1182",
                              backgroundColor: "var(--accent)",
                              maskImage: "url('/brand/agent-bot.png')",
                              maskPosition: "center",
                              maskRepeat: "no-repeat",
                              maskSize: "contain",
                              WebkitMaskImage: "url('/brand/agent-bot.png')",
                              WebkitMaskPosition: "center",
                              WebkitMaskRepeat: "no-repeat",
                              WebkitMaskSize: "contain",
                            }}
                          />
                        </div>
                        <h3 className="display mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                          Hey, Can I Help You Today?
                        </h3>
                        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-mute">
                          Minta saya menganalisis bug, merencanakan fitur, atau mengecek alur maintenance.
                        </p>
                        <p className="mx-auto mt-1.5 max-w-lg text-xs leading-5 text-[var(--text-3)]">
                          Sesi tersimpan di server OpenCode. Jangan kirim password, token, atau connection string.
                        </p>
                      </div>
                      <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2">
                        {PRESETS.map((preset) => (
                          <button key={preset} type="button" disabled={!backendReady || sending} onClick={() => usePreset(preset)} className="btn btn-outline min-h-12 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-12">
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

                <footer className="border-t border-line bg-panel/30 px-3 py-3 sm:px-4">
                  {error ? <p role="alert" className="mb-2 rounded-tag-sm border border-[var(--red)]/40 p-2.5 text-xs text-[var(--text)]">{error}</p> : null}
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
                    <p className="text-2xs leading-4 text-mute"><Clock3 aria-hidden className="mr-1 inline size-3 align-[-2px]" />Maksimal 8.000 karakter · jangan masukkan secret.</p>
                    <button type="button" onClick={() => void send()} disabled={!backendReady || sending || !prompt.trim()} className="btn min-h-12 gap-2 bg-accent px-5 text-sm text-white hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-12">
                      <Send aria-hidden className="size-4" />{sending ? "Mengirim…" : "Kirim"}
                    </button>
                  </div>
                </footer>
              </section>
            </div>
          </div>
        </div>
      </section>

      <dialog
        ref={commandDialogRef}
        aria-labelledby="dev-command-title"
        onClose={() => {
          setCommandOpen(false);
          setCommandQuery("");
        }}
        onCancel={(event) => {
          event.preventDefault();
          setCommandOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setCommandOpen(false);
        }}
        className="fixed inset-0 m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-tag-lg border border-accent/30 bg-panel p-0 text-[var(--text)] shadow-2xl backdrop:bg-black/70"
      >
          <div className="border-b border-line p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="eyebrow text-accent">Operator tools</p>
                <h2 id="dev-command-title" className="mt-1 text-lg font-semibold">Command palette</h2>
              </div>
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                aria-label="Tutup command palette"
                className="grid size-10 shrink-0 place-items-center rounded-tag-sm border border-line text-mute hover:text-[var(--text)]"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <label className="sr-only" htmlFor="dev-command-search">Cari perintah</label>
            <div className="field mt-4 flex min-h-12 items-center gap-2 px-3">
              <Search aria-hidden className="size-4 shrink-0 text-mute" />
              <input
                ref={commandInputRef}
                id="dev-command-search"
                type="search"
                value={commandQuery}
                onChange={(event) => setCommandQuery(event.target.value)}
                placeholder="Cari aksi, sesi, atau layanan…"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-3)]"
              />
              <kbd className="mono rounded border border-line px-1.5 py-0.5 text-2xs text-[var(--text-3)]">ESC</kbd>
            </div>
          </div>
          <ul aria-label="Perintah console" className="max-h-[55vh] space-y-1 overflow-y-auto p-2">
            {matchingCommands.length ? matchingCommands.map((command) => {
              const disabled =
                (command.action.type === "prompt" && (!backendReady || sending)) ||
                (command.action.type === "health" && healthLoading);
              return (
                <li key={command.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => runCommand(command)}
                    className="group flex min-h-14 w-full items-center gap-3 rounded-tag-sm px-3 py-2 text-left transition-colors hover:bg-panel-2 focus-visible:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-tag-sm border border-line bg-[var(--bg)] text-accent">
                      {command.action.type === "health" ? (
                        <Activity aria-hidden className="size-4" />
                      ) : command.action.type === "prompt" ? (
                        <Terminal aria-hidden className="size-4" />
                      ) : (
                        <ArrowRight aria-hidden className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[var(--text)]">{command.title}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-mute">{command.description}</span>
                    </span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-[var(--text-3)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                  </button>
                </li>
              );
            }) : (
              <li className="px-3 py-8 text-center text-sm text-mute">Tidak ada perintah yang cocok.</li>
            )}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-2xs text-mute">
            <span>Prompt hanya disiapkan; tidak dikirim sebelum Anda menekan Kirim.</span>
            <span className="mono">CTRL / ⌘ K</span>
          </div>
      </dialog>
    </div>
  );
}
