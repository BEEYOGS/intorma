import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { openCodeFetch, validSessionId } from "@/lib/dev-agent";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ sessionId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401 });
  const { sessionId } = await context.params;
  if (!validSessionId(sessionId)) return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
  const sessions = await sql.query(
    "select id from dev_opencode_sessions where opencode_session_id = $1 limit 1",
    [sessionId],
  );
  if (sessions.length === 0) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });

  try {
    const response = await openCodeFetch(`/api/session/${encodeURIComponent(sessionId)}/permission`);
    if (!response.ok) return NextResponse.json({ error: "Permintaan izin OpenCode gagal dimuat." }, { status: 502 });
    const result = (await response.json()) as {
      data?: Array<{
        id?: unknown;
        action?: unknown;
        resources?: unknown;
        message?: unknown;
      }>;
    };
    const requests = Array.isArray(result.data)
      ? result.data.flatMap((item) => {
          if (typeof item.id !== "string" || typeof item.action !== "string") return [];
          return [{
            id: item.id,
            action: item.action.slice(0, 100),
            resources: Array.isArray(item.resources)
              ? item.resources.filter((resource): resource is string => typeof resource === "string").slice(0, 20)
              : [],
            message: typeof item.message === "string" ? item.message.slice(0, 500) : "",
          }];
        })
      : [];
    return NextResponse.json({ requests });
  } catch {
    return NextResponse.json({ error: "Tidak dapat menghubungi server OpenCode." }, { status: 502 });
  }
}
