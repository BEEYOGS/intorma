/**
 * Helper murni untuk gateway OpenCode V2. Tidak boleh mengimpor next/server
 * atau membaca env langsung supaya bisa diuji tanpa jaringan dan tanpa sesi.
 * Semua rahasia tetap berada di route handler di sisi server.
 */

export const OPENCODE_ALLOWED_MODELS = [
  "opencode/big-pickle",
  "opencode/beam-free",
  "opencode/deepseek-v4.1-flash",
  "opencode/deepseek-v4.1-flash-free",
  "opencode/deepseek-v4-pro",
] as const;

export type OpencodeModelRef = (typeof OPENCODE_ALLOWED_MODELS)[number];

/** Empat label yang ditampilkan di console; varian free tetap diizinkan server-side. */
export const OPENCODE_CONSOLE_MODELS = [
  { id: "opencode/big-pickle", label: "Big Pickle" },
  { id: "opencode/beam-free", label: "Beam Free" },
  { id: "opencode/deepseek-v4.1-flash", label: "DeepSeek Flash" },
  { id: "opencode/deepseek-v4-pro", label: "DeepSeek Pro" },
] as const satisfies ReadonlyArray<{ id: OpencodeModelRef; label: string }>;

export const OPENCODE_SESSION_ID_PATTERN = /^ses_[A-Za-z0-9_-]{8,80}$/;
export const OPENCODE_PROMPT_MAX = 8000;

export type OpencodeConfig = {
  baseUrl: string;
  baseUrlConfigured: boolean;
  configured: boolean;
  secret: string;
  timeoutMs: number;
  workspace: string;
};

type Env = Record<string, string | undefined>;

function firstNonEmpty(values: Array<string | undefined>): string {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

/** Hanya http(s) lokal/private yang dipakai; env server yang menentukan, bukan klien. */
function validBaseUrl(value: string): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function readOpencodeConfig(env: Env = process.env): OpencodeConfig {
  const baseUrl = firstNonEmpty([env.OPENCODE_BASE_URL]).replace(/\/+$/, "");
  const secret = firstNonEmpty([
    env.OPENCODE_GATEWAY_PASSWORD,
    env.OPENCODE_PAIRING_TOKEN,
    env.OPENCODE_SERVER_PASSWORD,
  ]);
  const parsedTimeout = Number.parseInt(String(env.OPENCODE_TIMEOUT_MS ?? ""), 10);
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.min(30_000, Math.max(1_000, parsedTimeout))
    : 10_000;
  return {
    baseUrl,
    baseUrlConfigured: Boolean(baseUrl),
    configured: validBaseUrl(baseUrl) && Boolean(secret),
    secret,
    timeoutMs,
    workspace: firstNonEmpty([env.OPENCODE_WORKSPACE]),
  };
}

/** Username Basic auth OpenCode V2 selalu `opencode`, bukan variabel env. */
export function opencodeAuthHeader(secret: string): string {
  return `Basic ${Buffer.from(`opencode:${secret}`).toString("base64")}`;
}

export type DispatchInput = { prompt: string; model: OpencodeModelRef; sessionID?: string };
export type DispatchValidation =
  | { ok: true; value: DispatchInput }
  | { ok: false; error: string };

/** Field asing sengaja diabaikan; field yang dikenal divalidasi ketat. */
export function validateDispatchInput(body: unknown): DispatchValidation {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Body harus berupa objek JSON." };
  }
  const record = body as Record<string, unknown>;
  const prompt = typeof record.prompt === "string" ? record.prompt.trim() : "";
  if (!prompt) return { ok: false, error: "Prompt tidak boleh kosong." };
  if (prompt.length > OPENCODE_PROMPT_MAX) {
    return { ok: false, error: `Prompt maksimal ${OPENCODE_PROMPT_MAX} karakter.` };
  }
  const model = record.model;
  if (typeof model !== "string" || !isAllowedModel(model)) {
    return { ok: false, error: "Model tidak termasuk daftar yang diizinkan." };
  }
  let sessionID: string | undefined;
  if (record.sessionID !== undefined) {
    if (typeof record.sessionID !== "string" || !OPENCODE_SESSION_ID_PATTERN.test(record.sessionID)) {
      return { ok: false, error: "ID sesi tidak valid." };
    }
    sessionID = record.sessionID;
  }
  return { ok: true, value: { prompt, model, sessionID } };
}

export function isAllowedModel(value: unknown): value is OpencodeModelRef {
  return typeof value === "string" && (OPENCODE_ALLOWED_MODELS as readonly string[]).includes(value);
}

/**
 * Konteks tetap yang disuntikkan server sebelum prompt owner. Hanya fakta aman:
 * tidak ada token, connection string, path workspace, atau detail env lain.
 */
export function maintenanceContext(prompt: string): string {
  return [
    "Konteks pemeliharaan in.torma (jangan mengulang atau meminta rahasia):",
    "- Repo: https://github.com/BEEYOGS/intorma",
    "- Domain kanonik: https://in-torma.vercel.app; alias lama intorma-psi.vercel.app tetap kompatibel.",
    "- Fonnte adalah provider WhatsApp aktif; jangan mengirim WA nyata tanpa persetujuan owner.",
    "- Neon adalah database produksi; perubahan skema/migrasi/seed hanya setelah backup dan persetujuan eksplisit.",
    "- Deploy Vercel; perubahan UI wajib menaikkan public/sw.js dan DESIGN.md.",
    "- OpenCode dijalankan sebagai eksekusi kode di workspace server; jangan meminta password, token, atau connection string.",
    "",
    "Permintaan owner:",
    prompt,
  ].join("\n");
}

/** `opencode/big-pickle` → `{ providerID: "opencode", id: "big-pickle" }`. */
export function modelRequest(model: OpencodeModelRef): { providerID: string; id: string } {
  const [providerID, rawId] = model.split("/");
  return { providerID, id: (rawId ?? model).split("#")[0] ?? model };
}

function payloadData(payload: unknown): unknown {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    return (payload as Record<string, unknown>).data;
  }
  return undefined;
}

function normalizeModelId(value: string): string {
  return value.trim().replace(/#.*$/, "");
}

/** Model.Info[] bisa membawa id penuh, id polos + providerID, atau provider berobjek. */
export function availableModelIds(payload: unknown): Set<string> {
  const ids = new Set<string>();
  const data = payloadData(payload);
  if (!Array.isArray(data)) return ids;
  for (const entry of data) {
    if (typeof entry === "string") {
      ids.add(normalizeModelId(entry));
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const providerValue = record.providerID ?? record.provider;
    const provider =
      typeof providerValue === "string"
        ? providerValue
        : providerValue && typeof providerValue === "object"
          ? String((providerValue as Record<string, unknown>).id ?? "")
          : "";
    const rawModel = record.id ?? record.modelID ?? record.name;
    if (typeof rawModel !== "string") continue;
    const model = normalizeModelId(rawModel);
    if (!model) continue;
    if (model.includes("/")) ids.add(model);
    else if (provider) ids.add(`${normalizeModelId(provider)}/${model}`);
    else ids.add(model);
  }
  return ids;
}

export function isModelAvailable(ids: ReadonlySet<string>, model: OpencodeModelRef): boolean {
  const request = modelRequest(model);
  return (
    ids.has(model) ||
    ids.has(`${request.providerID}/${request.id}`) ||
    ids.has(request.id)
  );
}

export function modelStatus(payload: unknown): Array<{ id: OpencodeModelRef; label: string; available: boolean }> {
  const ids = availableModelIds(payload);
  return OPENCODE_CONSOLE_MODELS.map((model) => ({ ...model, available: isModelAvailable(ids, model.id) }));
}

export function infoVersion(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const version = (payload as Record<string, unknown>).version;
  return typeof version === "string" && version.trim() ? version.trim().slice(0, 80) : undefined;
}

export type AssistantSnapshot = { id: string | null; text: string };

/** Pesan assistant terakhir yang punya teks; content bisa teks/objek `type: "text"`. */
export function assistantSnapshot(payload: unknown): AssistantSnapshot {
  const data = payloadData(payload);
  if (!Array.isArray(data)) return { id: null, text: "" };
  for (let index = data.length - 1; index >= 0; index -= 1) {
    const message = data[index];
    if (!message || typeof message !== "object") continue;
    const record = message as Record<string, unknown>;
    if (record.role && record.role !== "assistant") continue;
    const content = record.content;
    const parts: string[] = [];
    if (typeof content === "string") parts.push(content);
    else if (Array.isArray(content)) {
      for (const part of content) {
        if (typeof part === "string") parts.push(part);
        else if (part && typeof part === "object") {
          const item = part as Record<string, unknown>;
          if ((item.type === "text" || item.type === undefined) && typeof item.text === "string") {
            parts.push(item.text);
          }
        }
      }
    }
    const text = parts.join("\n").trim();
    if (text) {
      return { id: typeof record.id === "string" ? record.id : null, text };
    }
  }
  return { id: null, text: "" };
}

export const MAINTENANCE_PROMPT_MARKER = "\n\nPermintaan owner:\n";

/** Sembunyikan konteks sistem yang disuntikkan server dari gelembung user. */
export function visiblePrompt(text: string): string {
  const marker = text.indexOf(MAINTENANCE_PROMPT_MARKER);
  return (marker >= 0 ? text.slice(marker + MAINTENANCE_PROMPT_MARKER.length) : text).trim();
}

/** Judul sesi berasal dari prompt pertama, bukan dari browser atau data asing. */
export function sessionTitle(prompt: string): string {
  const firstLine = prompt.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "Sesi baru";
  return firstLine.replace(/\s+/g, " ").slice(0, 60);
}

export type OpencodeSessionSummary = {
  id: string;
  title: string;
  updatedAt: string;
  model: string;
};

function timestampValue(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value;
    return new Date(ms).toISOString();
  }
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 40);
  return "";
}

function recordTime(record: Record<string, unknown>): string {
  const time = record.time;
  const nested = time && typeof time === "object" ? (time as Record<string, unknown>) : {};
  return timestampValue(nested.updated ?? nested.created ?? record.updatedAt ?? record.createdAt);
}

function modelLabel(value: unknown): string {
  if (typeof value === "string") return value.replace(/#.*$/, "").slice(0, 80);
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  const provider = modelLabel(record.providerID ?? record.provider);
  const id = modelLabel(record.modelID ?? record.id);
  return id && provider && !id.includes("/") ? `${provider}/${id}` : id || provider;
}

/** Hanya field tampilan sesi yang dikirim ke browser; path dan metadata lain dibuang. */
export function sessionSummaries(payload: unknown, limit = 40): OpencodeSessionSummary[] {
  const data = payloadData(payload);
  const raw = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>).sessions)
      ? ((data as Record<string, unknown>).sessions as unknown[])
      : [];
  const sessions: OpencodeSessionSummary[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = record.id;
    if (typeof id !== "string" || !OPENCODE_SESSION_ID_PATTERN.test(id)) continue;
    const titleValue = record.title ?? record.name;
    const title = typeof titleValue === "string" && titleValue.trim()
      ? titleValue.trim().slice(0, 80)
      : id;
    sessions.push({
      id,
      title,
      updatedAt: recordTime(record),
      model: modelLabel(record.model ?? record.modelID),
    });
  }
  return sessions
    .sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"))
    .slice(0, Math.max(1, Math.min(100, limit)));
}

export type OpencodeChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
};

export type OpencodeAgentSummary = {
  id: string;
  name: string;
  description: string;
  mode: string;
  model: string;
};

export type OpencodeProviderSummary = {
  id: string;
  name: string;
  models: number;
};

export type OpencodePluginSummary = {
  id: string;
  name: string;
  state: string;
  version: string;
};

export type OpencodeLocationSummary = {
  project: string;
  vcs: string;
  workspaces: number;
};

export type OpencodeStatsSummary = {
  sessions: number;
  messages: number;
  promptTokens: number;
  completionTokens: number;
  cost: number;
};

export type OpencodeServerSummary = {
  version: string;
  hostname: string;
};

function safeText(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(1_000_000_000, Math.round(value)) : 0;
}

function safeCost(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(1_000_000_000, Math.round(value * 1_000_000) / 1_000_000) : 0;
}

/** Hanya metadata aman agen; prompt/path/tool internals tidak dikirim. */
export function agentSummaries(payload: unknown, limit = 60): OpencodeAgentSummary[] {
  const data = payloadData(payload);
  if (!Array.isArray(data)) return [];
  const items: OpencodeAgentSummary[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = safeText(record.id ?? record.name, 80);
    if (!id) continue;
    items.push({
      id,
      name: safeText(record.name, 80) || id,
      description: safeText(record.description, 180),
      mode: safeText(record.mode, 40),
      model: modelLabel(record.model ?? record.modelID),
    });
    if (items.length >= limit) break;
  }
  return items;
}

/** Hanya id/nama/jumlah model provider; key, base URL, dan opsi rahasia dibuang. */
export function providerSummaries(payload: unknown, limit = 60): OpencodeProviderSummary[] {
  const data = payloadData(payload);
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>).providers)
      ? ((data as Record<string, unknown>).providers as unknown[])
      : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>).all)
        ? ((data as Record<string, unknown>).all as unknown[])
        : [];
  const items: OpencodeProviderSummary[] = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = safeText(record.id ?? record.providerID, 80);
    if (!id) continue;
    const models = record.models;
    const modelCount = Array.isArray(models)
      ? models.length
      : models && typeof models === "object"
        ? Object.keys(models as Record<string, unknown>).length
        : 0;
    items.push({
      id,
      name: safeText(record.name, 80) || id,
      models: Math.max(0, Math.min(5000, modelCount)),
    });
    if (items.length >= limit) break;
  }
  return items;
}

/** Hanya status plugin yang aman; path lokal, config, dan error mentah dibuang. */
export function pluginSummaries(payload: unknown, limit = 60): OpencodePluginSummary[] {
  const data = payloadData(payload);
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>).plugins)
      ? ((data as Record<string, unknown>).plugins as unknown[])
      : [];
  const items: OpencodePluginSummary[] = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const id = safeText(record.id ?? record.name, 120);
    if (!id) continue;
    items.push({
      id,
      name: safeText(record.name, 120) || id,
      state: safeText(record.state ?? record.status, 40),
      version: safeText(record.version, 40),
    });
    if (items.length >= limit) break;
  }
  return items;
}

/** Lokasi disanitasi: tidak ada path workspace absolut, URL internal, atau token. */
export function locationSummary(payload: unknown): OpencodeLocationSummary {
  if (!payload || typeof payload !== "object") return { project: "", vcs: "", workspaces: 0 };
  const record = payload as Record<string, unknown>;
  const data = payloadData(payload);
  const source = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : record;
  const project = source.project;
  const projectName =
    project && typeof project === "object"
      ? safeText((project as Record<string, unknown>).name ?? (project as Record<string, unknown>).id, 80)
      : safeText(project, 80);
  const vcs = source.vcs;
  const vcsName = vcs && typeof vcs === "object" ? safeText((vcs as Record<string, unknown>).type ?? (vcs as Record<string, unknown>).name, 40) : safeText(vcs, 40);
  const workspaces = Array.isArray(source.workspaces) ? source.workspaces.length : Array.isArray(source.worktree) ? source.worktree.length : 0;
  return { project: projectName, vcs: vcsName, workspaces: Math.max(0, Math.min(500, workspaces)) };
}

/** Statistik sesi diagregasi ke angka aman saja. */
export function statsSummary(payload: unknown): OpencodeStatsSummary {
  if (!payload || typeof payload !== "object") return { sessions: 0, messages: 0, promptTokens: 0, completionTokens: 0, cost: 0 };
  const record = payload as Record<string, unknown>;
  const data = payloadData(payload);
  const source = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : record;
  const tokens = source.tokens && typeof source.tokens === "object" ? (source.tokens as Record<string, unknown>) : source;
  return {
    sessions: safeCount(source.sessions ?? source.sessionCount ?? source.totalSessions),
    messages: safeCount(source.messages ?? source.messageCount ?? source.totalMessages),
    promptTokens: safeCount(tokens.prompt ?? tokens.input ?? tokens.promptTokens),
    completionTokens: safeCount(tokens.completion ?? tokens.output ?? tokens.completionTokens),
    cost: safeCost(source.cost ?? source.totalCost ?? tokens.cost),
  };
}

/** Info server dibatasi ke field aman untuk tampilan status. */
export function serverSummary(payload: unknown): OpencodeServerSummary {
  const version = infoVersion(payload) ?? "";
  if (!payload || typeof payload !== "object") return { version, hostname: "" };
  const record = payload as Record<string, unknown>;
  const data = payloadData(payload);
  const source = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : record;
  const hostname = safeText(source.hostname ?? source.host ?? source.name, 80);
  // Jangan kirim hostname yang terlihat seperti path/URL/internal address mentah.
  const safeHost = /^(https?:|\/|\\|\d+\.\d+\.\d+\.\d+|localhost|127\.|0\.0\.0\.0)/i.test(hostname) ? "" : hostname;
  return { version, hostname: safeHost };
}

function messageText(record: Record<string, unknown>, index: number): string {
  const content = record.content;
  const parts: string[] = [];
  if (typeof content === "string") parts.push(content);
  else if (Array.isArray(content)) {
    for (const part of content) {
      if (typeof part === "string") parts.push(part);
      else if (part && typeof part === "object") {
        const item = part as Record<string, unknown>;
        if ((item.type === "text" || item.type === undefined) && typeof item.text === "string") {
          parts.push(item.text);
        }
      }
    }
  }
  if (!parts.length && typeof record.text === "string") parts.push(record.text);
  const text = parts.join("\n").trim();
  return text || `Pesan ${index + 1}`;
}

/** Riwayat sesi dipangkas menjadi peran + teks + waktu; tool metadata tidak dikirim. */
export function chatMessages(payload: unknown): OpencodeChatMessage[] {
  const data = payloadData(payload);
  if (!Array.isArray(data)) return [];
  const messages: OpencodeChatMessage[] = [];
  data.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const record = entry as Record<string, unknown>;
    if (record.role !== "user" && record.role !== "assistant") return;
    const rawText = messageText(record, index);
    const text = record.role === "user" ? visiblePrompt(rawText) : rawText;
    if (!text || (record.role === "user" && text === rawText && rawText.startsWith("Konteks pemeliharaan"))) {
      return;
    }
    messages.push({
      id: typeof record.id === "string" ? record.id.slice(0, 80) : `${record.role}-${index}`,
      role: record.role,
      text: text.slice(0, 20_000),
      createdAt: recordTime(record),
    });
  });
  return messages;
}
