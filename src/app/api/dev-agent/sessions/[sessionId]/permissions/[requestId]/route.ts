import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { openCodeFetch, validPermissionRequestId, validSessionId } from "@/lib/dev-agent";
import { requiresProductionConfirmation } from "@/lib/dev-agent-guards";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ sessionId: string; requestId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const { sessionId, requestId } = await context.params;
  if (!validSessionId(sessionId) || !validPermissionRequestId(requestId)) {
    return NextResponse.json({ error: "ID sesi atau permintaan izin tidak valid." }, { status: 400 });
  }
  const sessions = await sql.query(
    "select status from dev_opencode_sessions where opencode_session_id = $1 limit 1",
    [sessionId],
  );
  if (sessions.length === 0) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
  if (sessions[0].status === "ARCHIVED") {
    return NextResponse.json({ error: "Sesi arsip tidak dapat menjalankan tindakan." }, { status: 409 });
  }

  let body: { decision?: unknown; confirmedProductionAction?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  if (body.decision !== "once" && body.decision !== "reject") {
    return NextResponse.json({ error: "Keputusan izin tidak diizinkan." }, { status: 400 });
  }

  try {
    const permissionResponse = await openCodeFetch(
      `/api/session/${encodeURIComponent(sessionId)}/permission/${encodeURIComponent(requestId)}`,
    );
    if (!permissionResponse.ok) {
      return NextResponse.json({ error: "Permintaan izin tidak ditemukan di OpenCode." }, { status: 404 });
    }
    const permission = (await permissionResponse.json()) as {
      data?: { action?: unknown; resources?: unknown; message?: unknown };
    };
    const details = permission.data;
    const summary = [
      details?.action,
      ...(Array.isArray(details?.resources) ? details.resources : []),
      details?.message,
    ].filter((value): value is string => typeof value === "string").join("\n");
    const guarded = requiresProductionConfirmation(summary);
    if (body.decision === "once" && guarded && body.confirmedProductionAction !== true) {
      return NextResponse.json(
        { error: "Konfirmasi eksplisit diperlukan untuk tindakan produksi.", requiresConfirmation: true },
        { status: 409 },
      );
    }

    const response = await openCodeFetch(
      `/api/session/${encodeURIComponent(sessionId)}/permission/${encodeURIComponent(requestId)}/reply`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision: body.decision }),
      },
    );
    if (!response.ok) return NextResponse.json({ error: "OpenCode gagal menerima keputusan izin." }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Tidak dapat menghubungi server OpenCode." }, { status: 502 });
  }
}
