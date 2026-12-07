import { getDriveAccessToken, driveFolderId } from "@/lib/drive";
import {
  opencodeAuthHeader,
  OPENCODE_SESSION_ID_PATTERN,
  readOpencodeConfig,
} from "@/lib/opencode-gateway";

export const DEV_AGENT_SCOPES = [
  "FRONTEND",
  "API_BACKEND",
  "NEON_DB",
  "FONNTE",
  "GDRIVE",
  "VERCEL_DEPLOY",
] as const;

export type DevAgentScope = (typeof DEV_AGENT_SCOPES)[number];
export type DevAgentStatus = "ACTIVE" | "COMMITTED" | "DEPLOYED" | "ARCHIVED";

export function isDevAgentScope(value: unknown): value is DevAgentScope {
  return typeof value === "string" && DEV_AGENT_SCOPES.includes(value as DevAgentScope);
}

export function validSessionId(value: string): boolean {
  return OPENCODE_SESSION_ID_PATTERN.test(value);
}

export function validPermissionRequestId(value: string): boolean {
  return /^per[A-Za-z0-9_-]{1,160}$/.test(value);
}

function openCodeConfig() {
  const config = readOpencodeConfig();
  if (!config.configured) throw new Error("OpenCode server belum dikonfigurasi.");
  const base = new URL(config.baseUrl);
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (base.protocol !== "https:" && !(base.protocol === "http:" && localHost)) {
    throw new Error("OpenCode server harus menggunakan HTTPS.");
  }
  return { config, base };
}

export function openCodeWorkspace(): string | undefined {
  const workspace = readOpencodeConfig().workspace;
  return workspace || undefined;
}

export function openCodeFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const { config, base } = openCodeConfig();
  const headers = new Headers(init.headers);
  headers.set("authorization", opencodeAuthHeader(config.secret));
  const basePath = base.pathname.replace(/\/+$/, "");
  const endpoint = `${basePath}/${path.replace(/^\/+/, "")}`;
  return fetch(new URL(`${base.origin}${endpoint}`), {
    ...init,
    headers,
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(config.timeoutMs),
  });
}

export async function checkGoogleDrive(): Promise<void> {
  const folderId = driveFolderId();
  if (!folderId) throw new Error("Folder Google Drive belum dikonfigurasi.");
  const accessToken = await getDriveAccessToken();
  const folder = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,mimeType`,
    {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    },
  );
  if (!folder.ok) throw new Error("Folder Google Drive tidak dapat diakses.");
}
