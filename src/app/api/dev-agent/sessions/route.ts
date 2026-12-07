import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { isDevAgentScope, openCodeFetch, openCodeWorkspace, validSessionId } from "@/lib/dev-agent";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const sessions = await sql.query(
    `select id, opencode_session_id, title, target_scope, status, created_at, updated_at
     from dev_opencode_sessions order by updated_at desc limit 100`,
  );
  return NextResponse.json({ sessions });
}

export async function POST(request: Request) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });

  let body: { title?: unknown; target_scope?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  if (!title || !isDevAgentScope(body.target_scope)) {
    return NextResponse.json({ error: "Judul dan kategori tugas wajib diisi." }, { status: 400 });
  }

  const workspace = openCodeWorkspace();
  let upstream: Response;
  try {
    upstream = await openCodeFetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        agent: "in-torma-maintainer",
        ...(workspace ? { location: { directory: workspace } } : {}),
      }),
    });
  } catch {
    return NextResponse.json({ error: "Tidak dapat menghubungi server OpenCode." }, { status: 502 });
  }
  if (!upstream.ok) {
    return NextResponse.json({ error: "Server OpenCode gagal membuat sesi." }, { status: 502 });
  }

  let created: { data?: { id?: unknown } };
  try {
    created = (await upstream.json()) as typeof created;
  } catch {
    return NextResponse.json({ error: "Server OpenCode mengirim respons yang tidak valid." }, { status: 502 });
  }
  const sessionId = created.data?.id;
  if (typeof sessionId !== "string" || !validSessionId(sessionId)) {
    return NextResponse.json({ error: "Server OpenCode mengembalikan ID sesi yang tidak valid." }, { status: 502 });
  }

  try {
    await sql.query(
      `insert into dev_opencode_sessions (opencode_session_id, title, target_scope)
       values ($1, $2, $3)`,
      [sessionId, title, body.target_scope],
    );
  } catch (error) {
    console.error("OpenCode session metadata insert failed", error);
    try {
      await openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    } catch (cleanupError) {
      console.error("OpenCode orphan session cleanup failed", cleanupError);
    }
    return NextResponse.json({ error: "Sesi dibuat tetapi metadata gagal disimpan." }, { status: 500 });
  }

  return NextResponse.json({ session: { opencode_session_id: sessionId, title, target_scope: body.target_scope } }, { status: 201 });
}
