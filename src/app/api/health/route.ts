import { NextResponse } from "next/server";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function safeQuery<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

export async function GET() {
  const started = Date.now();
  let dbOk = false;
  let migrationsApplied: number | null = null;
  let outboxPending: number | null = null;
  let outboxFailed: number | null = null;

  try {
    await sql`select 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  if (dbOk) {
    migrationsApplied = await safeQuery(async () => {
      const rows = (await sql`select count(*)::int as n from schema_migrations where success = true`) as Array<{
        n: number;
      }>;
      return Number(rows[0]?.n ?? 0);
    }, null);

    outboxPending = await safeQuery(async () => {
      const rows = (await sql`select count(*)::int as n from wa_outbox where status in ('pending','sending')`) as Array<{
        n: number;
      }>;
      return Number(rows[0]?.n ?? 0);
    }, null);

    outboxFailed = await safeQuery(async () => {
      const rows = (await sql`select count(*)::int as n from wa_outbox where status = 'failed'`) as Array<{
        n: number;
      }>;
      return Number(rows[0]?.n ?? 0);
    }, null);
  }

  const ok = dbOk;
  return NextResponse.json(
    {
      ok,
      db: dbOk ? "up" : "down",
      migrationsApplied,
      outbox: { pending: outboxPending, failed: outboxFailed },
      time: new Date().toISOString(),
      latencyMs: Date.now() - started,
    },
    { status: ok ? 200 : 503 },
  );
}
