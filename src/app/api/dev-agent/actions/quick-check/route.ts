import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { requireAdminPermission } from "@/lib/auth";
import { checkGoogleDrive, openCodeFetch } from "@/lib/dev-agent";
import { sql } from "@/lib/db";
import { waDiagnostics } from "@/lib/wa";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "private, no-store" } as const;

type CheckResult = { status: "online" | "offline" | "unknown"; detail: string };

async function check(run: () => Promise<string>): Promise<CheckResult> {
  try {
    return { status: "online", detail: await run() };
  } catch {
    return { status: "offline", detail: "Tidak dapat terhubung atau kredensial belum dikonfigurasi." };
  }
}

export async function POST() {
  const guard = await requireAdminPermission("dev.console");
  if ("error" in guard) return NextResponse.json({ error: guard.error }, { status: 401, headers: NO_STORE });
  const limited = await guardRate("dev_agent_quick_check", 8, 60_000);
  if (limited) return limited;

  const checks = await Promise.all([
    check(async () => {
      const response = await openCodeFetch("/api/info");
      if (!response.ok) throw new Error("OpenCode health check failed");
      return "Server merespons.";
    }),
    check(async () => {
      const result = await sql`select 1 as ok`;
      if (Number(result[0]?.ok) !== 1) throw new Error("Neon ping failed");
      return "Neon PostgreSQL merespons.";
    }),
    check(async () => {
      const response = await fetch("https://api.github.com/repos/BEEYOGS/intorma", {
        headers: { accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("GitHub repository unavailable");
      return "Repository publik dapat dijangkau.";
    }),
    check(async () => {
      const token = process.env.VERCEL_TOKEN;
      const projectId = process.env.VERCEL_PROJECT_ID;
      if (!token || !projectId) throw new Error("Vercel belum dikonfigurasi");
      const query = new URLSearchParams({ projectId, limit: "1", target: "production" });
      if (process.env.VERCEL_TEAM_ID) query.set("teamId", process.env.VERCEL_TEAM_ID);
      const response = await fetch(`https://api.vercel.com/v6/deployments?${query}`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Vercel API unavailable");
      const data = (await response.json()) as { deployments?: Array<{ state?: string }> };
      const state = data.deployments?.[0]?.state;
      if (!state) throw new Error("No deployment");
      return `Deployment terbaru: ${state}.`;
    }),
    check(async () => {
      const diagnostic = await waDiagnostics();
      if (!diagnostic.configured || !diagnostic.gatewayReachable || diagnostic.sessionStatus !== "ready") {
        throw new Error("WhatsApp gateway belum siap.");
      }
      return `Gateway ${diagnostic.provider} aktif.`;
    }),
    check(async () => {
      await checkGoogleDrive();
      return "Folder Google Drive dapat diakses.";
    }),
  ]);
  const [opencode, neon, repository, vercel, fonnte, gdrive] = checks;
  return NextResponse.json({ opencode, neon, repository, vercel, fonnte, gdrive }, { headers: NO_STORE });
}
