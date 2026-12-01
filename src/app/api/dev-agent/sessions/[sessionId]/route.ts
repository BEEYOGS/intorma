import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { openCodeFetch, validSessionId } from "@/lib/dev-agent";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ sessionId: string }> };

async function findSession(sessionId: string) {
  const rows = await sql.query(
    `select id, opencode_session_id, title, target_scope, status, created_at, updated_at
     from dev_opencode_sessions where opencode_session_id = $1 limit 1`,
    [sessionId],
  );
  return rows[0] ?? null;
}

export async function GET(_request: Request, context: RouteContext) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const { sessionId } = await context.params;
  if (!validSessionId(sessionId)) return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
  const session = await findSession(sessionId);
  if (!session) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });

  try {
    const [messages, diffs] = await Promise.all([
      openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}/message`),
      openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}/diff`),
    ]);
    if (!messages.ok || !diffs.ok) {
      return NextResponse.json({ error: "Data sesi tidak dapat dimuat dari OpenCode." }, { status: 502 });
    }
    const [messageData, diffData] = await Promise.all([messages.json(), diffs.json()]);
    return NextResponse.json({ session, messages: messageData, diffs: diffData });
  } catch {
    return NextResponse.json({ error: "Tidak dapat menghubungi server OpenCode." }, { status: 502 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const { sessionId } = await context.params;
  if (!validSessionId(sessionId)) return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });

  let body: { status?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  if (!["COMMITTED", "DEPLOYED", "ARCHIVED"].includes(String(body.status))) {
    return NextResponse.json({ error: "Status yang diminta tidak diizinkan." }, { status: 400 });
  }
  const existing = await findSession(sessionId);
  if (!existing) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
  if (existing.status === "ARCHIVED") {
    return NextResponse.json({ error: "Sesi yang sudah diarsipkan tidak dapat diubah." }, { status: 409 });
  }
  if (body.status === "ARCHIVED") {
    try {
      const archived = await openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ archived: true }),
      });
      if (!archived.ok) {
        return NextResponse.json({ error: "Sesi OpenCode gagal diarsipkan." }, { status: 502 });
      }
    } catch {
      return NextResponse.json({ error: "Tidak dapat menghubungi server OpenCode." }, { status: 502 });
    }
  }
  let result: Array<{ id: string }>;
  try {
    result = await sql.query(
      `update dev_opencode_sessions set status = $2, updated_at = now()
       where opencode_session_id = $1 and status <> 'ARCHIVED' returning id`,
      [sessionId, body.status],
    ) as Array<{ id: string }>;
  } catch (error) {
    console.error("Dev Agent session status update failed", error);
    if (body.status === "ARCHIVED") {
      try {
        await openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ archived: false }),
        });
      } catch (rollbackError) {
        console.error("OpenCode archive rollback failed", rollbackError);
      }
    }
    return NextResponse.json({ error: "Status sesi gagal disimpan." }, { status: 500 });
  }
  if (result.length === 0) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
