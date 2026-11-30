import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { requireAdminPermission } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clientErrorMessage } from "@/lib/error";
import {
  agentSummaries,
  assistantSnapshot,
  chatMessages,
  infoVersion,
  locationSummary,
  maintenanceContext,
  modelRequest,
  modelStatus,
  opencodeAuthHeader,
  pluginSummaries,
  providerSummaries,
  readOpencodeConfig,
  serverSummary,
  sessionSummaries,
  sessionTitle,
  statsSummary,
  validateDispatchInput,
  OPENCODE_SESSION_ID_PATTERN,
  type OpencodeConfig,
  type OpencodeModelRef,
} from "@/lib/opencode-gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "private, no-store" } as const;
const NOT_CONFIGURED = "Console OpenCode belum dikonfigurasi pada server.";
const UPSTREAM_FAILED = "Gateway OpenCode tidak dapat dihubungi atau merespons.";
const READ_VIEWS = new Set([
  "status",
  "sessions",
  "messages",
  "agents",
  "providers",
  "plugins",
  "location",
  "stats",
  "server",
]);

type ReadView = "status" | "sessions" | "messages" | "agents" | "providers" | "plugins" | "location" | "stats" | "server";

type GatewayResponse = { status: number; data: unknown | null };

async function gatewayRequest(
  config: OpencodeConfig,
  path: string,
  init: { method: "GET" | "POST"; body?: string } = { method: "GET" },
  deadlineMs?: number,
): Promise<GatewayResponse> {
  const timeout = deadlineMs
    ? Math.min(config.timeoutMs, Math.max(500, deadlineMs - Date.now()))
    : config.timeoutMs;
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: init.method,
    headers: {
      Authorization: opencodeAuthHeader(config.secret),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(init.body ? { body: init.body } : {}),
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (response.status === 204) return { status: response.status, data: null };
  // Body mentah tidak pernah diteruskan ke klien; hanya JSON yang diparsing.
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function sessionPath(sessionID: string): string {
  return `/api/session/${encodeURIComponent(sessionID)}`;
}

function waitPath(sessionID: string): string {
  return `/api/experimental/session/${encodeURIComponent(sessionID)}/wait`;
}

export async function GET(req: Request) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: 401, headers: NO_STORE });
  }
  const params = new URL(req.url).searchParams;
  const rawView = params.get("view") ?? "status";
  if (!READ_VIEWS.has(rawView)) {
    return NextResponse.json({ error: "Tampilan tidak dikenal." }, { status: 400, headers: NO_STORE });
  }
  const view = rawView as ReadView;
  const sessionID = view === "messages" ? params.get("sessionID") ?? "" : "";
  if (view === "messages" && !OPENCODE_SESSION_ID_PATTERN.test(sessionID)) {
    return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400, headers: NO_STORE });
  }
  const limited = await guardRate(
    view === "status" ? "admin_opencode_status" : `admin_opencode_${view}`,
    view === "status" ? 20 : 30,
    60_000,
  );
  if (limited) return limited;

  const config = readOpencodeConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        configured: false,
        baseUrlConfigured: config.baseUrlConfigured,
        models: modelStatus(null),
        sessions: [],
        messages: [],
        agents: [],
        providers: [],
        plugins: [],
        location: locationSummary(null),
        stats: statsSummary(null),
        server: serverSummary(null),
        error: NOT_CONFIGURED,
      },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    if (view === "sessions") {
      const upstream = await gatewayRequest(config, "/api/session");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, sessions: sessionSummaries(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "messages") {
      const upstream = await gatewayRequest(config, `${sessionPath(sessionID)}/message`);
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, messages: chatMessages(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "agents") {
      const upstream = await gatewayRequest(config, "/api/agent");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, agents: agentSummaries(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "providers") {
      const upstream = await gatewayRequest(config, "/api/provider");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, providers: providerSummaries(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "plugins") {
      const upstream = await gatewayRequest(config, "/api/plugin");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, plugins: pluginSummaries(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "location") {
      const upstream = await gatewayRequest(config, "/api/location");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, location: locationSummary(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "stats") {
      const upstream = await gatewayRequest(config, "/api/experimental/session/stats");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, stats: statsSummary(upstream.data) },
        { headers: NO_STORE },
      );
    }
    if (view === "server") {
      const upstream = await gatewayRequest(config, "/api/info");
      if (upstream.status >= 400 || !upstream.data) throw new Error(UPSTREAM_FAILED);
      return NextResponse.json(
        { configured: true, server: serverSummary(upstream.data) },
        { headers: NO_STORE },
      );
    }

    const [info, models, sessions, agents, providers, plugins, location, stats] = await Promise.all([
      gatewayRequest(config, "/api/info"),
      gatewayRequest(config, "/api/model"),
      gatewayRequest(config, "/api/session"),
      gatewayRequest(config, "/api/agent"),
      gatewayRequest(config, "/api/provider"),
      gatewayRequest(config, "/api/plugin"),
      gatewayRequest(config, "/api/location"),
      gatewayRequest(config, "/api/experimental/session/stats"),
    ]);
    // Status inti wajib; data tambahan boleh gagal agar UI tetap berguna.
    if (info.status >= 400 || models.status >= 400 || !info.data || !models.data) {
      throw new Error(UPSTREAM_FAILED);
    }
    return NextResponse.json(
      {
        configured: true,
        baseUrlConfigured: true,
        models: modelStatus(models.data),
        info: { version: infoVersion(info.data) ?? "unknown" },
        sessions: sessions.status < 400 && sessions.data ? sessionSummaries(sessions.data) : [],
        agents: agents.status < 400 && agents.data ? agentSummaries(agents.data) : [],
        providers: providers.status < 400 && providers.data ? providerSummaries(providers.data) : [],
        plugins: plugins.status < 400 && plugins.data ? pluginSummaries(plugins.data) : [],
        location: location.status < 400 && location.data ? locationSummary(location.data) : locationSummary(null),
        stats: stats.status < 400 && stats.data ? statsSummary(stats.data) : statsSummary(null),
        server: serverSummary(info.data),
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    return NextResponse.json(
      {
        configured: true,
        baseUrlConfigured: true,
        models: modelStatus(null),
        sessions: [],
        messages: [],
        agents: [],
        providers: [],
        plugins: [],
        location: locationSummary(null),
        stats: statsSummary(null),
        server: serverSummary(null),
        error: clientErrorMessage(error, UPSTREAM_FAILED),
      },
      { status: 502, headers: NO_STORE },
    );
  }
}

export async function POST(req: Request) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) {
    return NextResponse.json({ error: guard.error }, { status: 401, headers: NO_STORE });
  }
  const limited = await guardRate("admin_opencode_dispatch", 8, 60_000);
  if (limited) return limited;

  const started = Date.now();
  let status = 502;
  let ok = false;
  let auditModel = "";
  let auditPromptChars = 0;
  let auditSessionID: string | null = null;
  const writeAudit = async () => {
    // Audit tidak boleh menggagalkan respons ke klien.
    await audit(
      "dispatch",
      "opencode",
      auditSessionID,
      { model: auditModel, promptChars: auditPromptChars, ok, latencyMs: Date.now() - started, status },
      guard.actor.username,
    ).catch(() => undefined);
  };

  let response: NextResponse;
  try {
    const body = await req.json().catch(() => null);
    const validation = validateDispatchInput(body);
    if (!validation.ok) {
      status = 400;
      response = NextResponse.json({ error: validation.error }, { status, headers: NO_STORE });
      return response;
    }

    const { prompt, model, sessionID } = validation.value;
    const config = readOpencodeConfig();
    auditModel = model;
    auditPromptChars = prompt.length;
    auditSessionID = sessionID ?? null;
    if (!config.configured) {
      status = 503;
      response = NextResponse.json({ error: NOT_CONFIGURED }, { status, headers: NO_STORE });
      return response;
    }

    // Seluruh deadline dipegang server; klien tidak bisa menentukan workspace.
    const deadlineMs = Date.now() + Math.min(config.timeoutMs * 2, 20_000);
    let activeSessionID = sessionID;
    if (!activeSessionID) {
      const request = modelRequest(model as OpencodeModelRef);
      const created = await gatewayRequest(
        config,
        "/api/session",
        {
          method: "POST",
          body: JSON.stringify({
            title: sessionTitle(prompt),
            model: request,
            ...(config.workspace ? { location: { directory: config.workspace } } : {}),
          }),
        },
        deadlineMs,
      );
      const createdData =
        created.status < 400 && created.data && typeof created.data === "object"
          ? (created.data as { data?: unknown }).data
          : null;
      const newID =
        createdData && typeof createdData === "object"
          ? (createdData as { id?: unknown }).id
          : null;
      if (typeof newID !== "string" || !OPENCODE_SESSION_ID_PATTERN.test(newID)) {
        throw new Error(UPSTREAM_FAILED);
      }
      activeSessionID = newID;
    }

    const path = sessionPath(activeSessionID);
    // Baseline sebelum prompt mencegah respons lama dari sesi yang dipakai ulang.
    const before = await gatewayRequest(config, `${path}/message?type=assistant`, { method: "GET" }, deadlineMs);
    const baseline = assistantSnapshot(before.data);
    const queued = await gatewayRequest(
      config,
      `${path}/prompt`,
      {
        method: "POST",
        body: JSON.stringify({
          text: maintenanceContext(prompt),
          delivery: "steer",
          resume: true,
        }),
      },
      deadlineMs,
    );
    if (queued.status >= 400) throw new Error(UPSTREAM_FAILED);

    // Endpoint wait bukan standar di semua build. Bila tidak ada, polling
    // dibatasi deadline yang sama dan hanya membaca pesan assistant.
    let waitIdle = false;
    try {
      const waited = await gatewayRequest(config, waitPath(activeSessionID), { method: "POST" }, deadlineMs);
      waitIdle = waited.status === 204 || (waited.status < 400 && waited.status !== 200);
    } catch {
      /* fallback ke polling di bawah */
    }

    let snapshot = baseline;
    let stable = 0;
    while (Date.now() < deadlineMs) {
      const messages = await gatewayRequest(config, `${path}/message?type=assistant`, { method: "GET" }, deadlineMs);
      if (messages.status < 400 && messages.data) {
        const next = assistantSnapshot(messages.data);
        const fresh = Boolean(next.text) && (next.id !== baseline.id || next.text !== baseline.text);
        if (fresh) {
          stable = snapshot.id === next.id && snapshot.text === next.text ? stable + 1 : 0;
          snapshot = next;
          if (waitIdle || stable >= 1) break;
        }
      }
      if (Date.now() >= deadlineMs) break;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    if (snapshot.id === baseline.id && snapshot.text === baseline.text) throw new Error(UPSTREAM_FAILED);

    ok = true;
    status = 200;
    response = NextResponse.json(
      {
        ok: true,
        sessionID: activeSessionID,
        messageID: snapshot.id,
        text: snapshot.text,
        model,
        latencyMs: Date.now() - started,
      },
      { status, headers: NO_STORE },
    );
    return response;
  } catch (error) {
    status = 502;
    response = NextResponse.json(
      { error: clientErrorMessage(error, UPSTREAM_FAILED) },
      { status, headers: NO_STORE },
    );
    return response;
  } finally {
    await writeAudit();
  }
}
