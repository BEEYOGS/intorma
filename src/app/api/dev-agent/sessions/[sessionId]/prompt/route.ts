import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { openCodeFetch, validSessionId } from "@/lib/dev-agent";
import { requiresProductionConfirmation } from "@/lib/dev-agent-guards";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ sessionId: string }> };

function belongsToSession(value: unknown, sessionId: string): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((entry) => belongsToSession(entry, sessionId));
  for (const [key, nested] of Object.entries(value)) {
    if (["sessionid", "session_id"].includes(key.toLowerCase()) && nested === sessionId) return true;
    if (belongsToSession(nested, sessionId)) return true;
  }
  return false;
}

function eventType(value: unknown): string {
  if (!value || typeof value !== "object") return "progress";
  const event = value as { type?: unknown; payload?: { type?: unknown } };
  const candidate = event.payload?.type ?? event.type;
  return typeof candidate === "string" && /^[a-zA-Z0-9._-]{1,80}$/.test(candidate)
    ? candidate
    : "progress";
}

function containsIdleStatus(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(containsIdleStatus);
  return Object.entries(value).some(([key, nested]) => {
    if (key === "status" && nested && typeof nested === "object" && (nested as { type?: unknown }).type === "idle") {
      return true;
    }
    return containsIdleStatus(nested);
  });
}

export async function POST(request: Request, context: RouteContext) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const { sessionId } = await context.params;
  if (!validSessionId(sessionId)) return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
  const rows = await sql.query(
    "select id, status from dev_opencode_sessions where opencode_session_id = $1 limit 1",
    [sessionId],
  );
  if (rows.length === 0) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
  if (rows[0].status === "ARCHIVED") {
    return NextResponse.json({ error: "Sesi arsip hanya dapat dibaca." }, { status: 409 });
  }

  let body: { prompt?: unknown; confirmedProductionAction?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > 12_000) {
    return NextResponse.json({ error: "Perintah wajib diisi (maksimal 12.000 karakter)." }, { status: 400 });
  }

  if (requiresProductionConfirmation(prompt) && body.confirmedProductionAction !== true) {
    return NextResponse.json(
      { error: "Konfirmasi eksplisit diperlukan untuk push atau migrasi destruktif.", requiresConfirmation: true },
      { status: 409 },
    );
  }

  let events: Response;
  try {
    events = await openCodeFetch("/api/event", {
      headers: { accept: "text/event-stream" },
      signal: request.signal,
    });
    if (!events.ok || !events.body) {
      return NextResponse.json({ error: "Stream event OpenCode tidak tersedia." }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: "Tidak dapat membuka stream OpenCode." }, { status: 502 });
  }

  try {
    const accepted = await openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: prompt }),
    });
    if (!accepted.ok) {
      await events.body.cancel();
      return NextResponse.json({ error: "OpenCode menolak perintah." }, { status: 502 });
    }
  } catch {
    await events.body.cancel();
    return NextResponse.json({ error: "Tidak dapat mengirim perintah ke OpenCode." }, { status: 502 });
  }

  const reader = events.body.getReader();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(": connected\n\n"));
      let buffer = "";
      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += new TextDecoder().decode(value, { stream: true });
            const frames = buffer.split(/\r?\n\r?\n/);
            buffer = frames.pop() ?? "";
            for (const frame of frames) {
              const data = frame
                .split(/\r?\n/)
                .filter((line) => line.startsWith("data:"))
                .map((line) => line.slice(5).trim())
                .join("\n");
              if (!data) continue;
              let parsed: unknown;
              try {
                parsed = JSON.parse(data);
                if (typeof parsed === "string") parsed = JSON.parse(parsed);
              } catch {
                continue;
              }
              if (!belongsToSession(parsed, sessionId)) continue;
              const type = eventType(parsed);
              const complete = type === "session.idle" || (type === "session.status" && containsIdleStatus(parsed));
              controller.enqueue(
                encoder.encode(
                  `event: progress\ndata: ${JSON.stringify({
                    type,
                    complete,
                    permissionPending: type === "permission.asked",
                  })}\n\n`,
                ),
              );
              if (complete) {
                await reader.cancel();
                controller.close();
                return;
              }
            }
          }
          controller.close();
        } catch {
          controller.error(new Error("Stream event OpenCode terputus."));
        }
      };
      void pump();
    },
    async cancel() {
      await reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
