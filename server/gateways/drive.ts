import crypto from 'node:crypto';
import { getEnv } from '../env';

let cachedToken: { value: string; expiresAt: number } | null = null;

export function createUploadToken(sessionId: string): string {
  const env = getEnv();
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${sessionId}.${expiresAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', env.uploadSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyUploadToken(token: string | undefined): { sessionId: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [sessionId, expStr, nonce, sig] = parts;
  const expiresAt = Number(expStr);
  if (!sessionId || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
  const env = getEnv();
  const payload = `${sessionId}.${expStr}.${nonce}`;
  const expected = crypto.createHmac('sha256', env.uploadSecret).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { sessionId };
}

function parseServiceAccountCredentials(raw: string): { client_email: string; private_key: string } {
  const trimmed = raw.trim();
  const jsonText = trimmed.startsWith('{')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');
  const parsed = JSON.parse(jsonText) as { client_email?: string; private_key?: string };
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('Format JSON service account Google Drive tidak lengkap.');
  }
  return {
    client_email: parsed.client_email,
    private_key: parsed.private_key.replace(/\\n/g, '\n'),
  };
}

export async function getDriveAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.value;
  }

  const env = getEnv();
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const saRaw = (
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON ||
    process.env.GDRIVE_SERVICE_ACCOUNT ||
    ''
  ).trim();

  if (env.driveAuthMode === 'oauth' && clientId && clientSecret && refreshToken) {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`Gagal refresh token Google OAuth (HTTP ${response.status})`);
    }
    const data = (await response.json()) as { access_token: string; expires_in?: number };
    cachedToken = {
      value: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  }

  if (!saRaw) {
    throw new Error('Kredensial Google Drive belum dikonfigurasi.');
  }
  const creds = parseServiceAccountCredentials(saRaw);
  const now = Math.floor(Date.now() / 1000);
  const encode = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
    iss: creds.client_email,
    scope: 'https://www.googleapis.com/auth/drive.file',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  })}`;
  const sig = crypto
    .sign('RSA-SHA256', Buffer.from(unsigned), crypto.createPrivateKey(creds.private_key))
    .toString('base64url');

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${sig}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Gagal autentikasi service account Google (HTTP ${response.status})`);
  }
  const data = (await response.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
  };
  return data.access_token;
}

export async function initDriveResumableUpload(input: {
  name: string;
  mime: string;
  size: number;
  origin?: string;
}): Promise<{ uploadUrl: string; name: string }> {
  const env = getEnv();
  if (!env.driveEnabled || !env.driveFolderId) {
    throw new Error('Google Drive belum dikonfigurasi.');
  }
  const token = await getDriveAccessToken();
  const mime = input.mime || 'application/octet-stream';
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    'content-type': 'application/json; charset=UTF-8',
    'x-upload-content-type': mime,
    'x-upload-content-length': String(input.size),
  };
  if (input.origin) headers.origin = input.origin;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: input.name,
        mimeType: mime,
        parents: [env.driveFolderId],
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Google Drive menolak sesi upload (HTTP ${response.status})`);
  }
  const uploadUrl = response.headers.get('location');
  if (!uploadUrl) {
    throw new Error('Google Drive tidak mengembalikan URL sesi upload.');
  }
  return { uploadUrl, name: input.name };
}

export async function getDriveFileMeta(fileId: string): Promise<{
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webViewLink: string | null;
  parents?: string[];
}> {
  const token = await getDriveAccessToken();
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,webViewLink,parents&supportsAllDrives=true`,
    {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Gagal membaca metadata Drive (HTTP ${response.status})`);
  }
  const data = (await response.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
    parents?: string[];
  };
  if (!data.id) throw new Error('ID file Google Drive tidak ditemukan.');
  return {
    id: data.id,
    name: data.name ?? data.id,
    mimeType: data.mimeType ?? 'application/octet-stream',
    size: Number(data.size ?? 0),
    webViewLink: data.webViewLink ?? null,
    parents: data.parents,
  };
}

export async function streamDriveFile(fileId: string, range?: string): Promise<Response> {
  const token = await getDriveAccessToken();
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (range) headers.range = range;
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers,
      signal: AbortSignal.timeout(120_000),
    },
  );
  if (!response.ok && response.status !== 206) {
    throw new Error(`Gagal mengambil file dari Google Drive (HTTP ${response.status})`);
  }
  return response;
}
