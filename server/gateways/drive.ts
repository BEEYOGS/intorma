import crypto from 'node:crypto';
import { getEnv } from '../env';

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Token sesi upload.
 *
 * Token ini SENGAJA membawa identitas pemohon yang sudah diverifikasi
 * (`caller`, di bawah tanda tangan HMAC). Tanpa itu, token yang bocor bisa
 * dipakai siapa pun untuk mengunggah ke folder Drive studio dalam jendela
 * 2 jam. Dengan tanda tangan ini, identitas tidak bisa diubah tanpa memecah
 * `uploadSecret`.
 */
export function createUploadToken(
  sessionId: string,
  caller: UploadTokenCaller = 'customer',
  ownerWa = '',
): string {
  const env = getEnv();
  const expiresAt = Date.now() + 2 * 60 * 60 * 1000;
  const nonce = crypto.randomBytes(8).toString('hex');
  const owner = ownerWa.replace(/[^0-9]/g, '').slice(0, 20);
  const payload = `${sessionId}.${expiresAt}.${nonce}.${caller}.${owner}`;
  const sig = crypto.createHmac('sha256', env.uploadSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export type UploadTokenCaller = 'admin' | 'customer';

export interface UploadTokenData {
  sessionId: string;
  caller: UploadTokenCaller;
  /** Nomor WA pemilik (kosong untuk admin). */
  ownerWa: string;
}

export function verifyUploadToken(token: string | undefined): UploadTokenData | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 6) return null;
  const [sessionId, expStr, nonce, callerRaw, ownerRaw, sig] = parts;
  const expiresAt = Number(expStr);
  if (!sessionId || !Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
  if (callerRaw !== 'admin' && callerRaw !== 'customer') return null;
  if (ownerRaw && !/^\d{6,20}$/.test(ownerRaw)) return null;
  const env = getEnv();
  const payload = `${sessionId}.${expStr}.${nonce}.${callerRaw}.${ownerRaw}`;
  const expected = crypto.createHmac('sha256', env.uploadSecret).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { sessionId, caller: callerRaw, ownerWa: ownerRaw };
}

/**
 * Tautan bertanda tangan untuk membaca satu file upload.
 *
 * Kenapa perlu: kode upload dibuat dari `u` + 6 karakter sesi + timestamp
 * base36 — cukup mudah ditebak dan pernah dibagikan di URL halaman pesanan.
 * Kode itu tidak boleh menjadi satu-satunya kunci akses ke bukti pembayaran
 * pelanggan. Tautan yang dibagikan memakai `kode?t=<tanda tangan>`; tanpa
 * tanda tangan yang sah, hanya admin dan pemilik pesanan yang boleh membaca.
 */
export function uploadFileAccessToken(code: string): string {
  const env = getEnv();
  return crypto.createHmac('sha256', env.uploadSecret).update(`file.${code}`).digest('hex').slice(0, 32);
}

export function verifyFileAccessToken(code: string, token: unknown): boolean {
  const given = String(token ?? '').trim();
  if (!code || !given) return false;
  const expected = uploadFileAccessToken(code);
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webViewLink: string | null;
  parents?: string[];
  createdTime?: string;
  modifiedTime?: string;
  owners?: Array<{ emailAddress?: string; displayName?: string }>;
  md5Checksum?: string;
  version?: string;
}

export async function getDriveFileMeta(fileId: string): Promise<DriveFileMeta> {
  const token = await getDriveAccessToken();
  const fields = [
    'id',
    'name',
    'mimeType',
    'size',
    'webViewLink',
    'parents',
    'createdTime',
    'modifiedTime',
    'owners',
    'md5Checksum',
    'version',
  ].join(',');
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=${fields}&supportsAllDrives=true`,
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
    createdTime?: string;
    modifiedTime?: string;
    owners?: Array<{ emailAddress?: string; displayName?: string }>;
    md5Checksum?: string;
    version?: string;
  };
  if (!data.id) throw new Error('ID file Google Drive tidak ditemukan.');
  return {
    id: data.id,
    name: data.name ?? data.id,
    mimeType: data.mimeType ?? 'application/octet-stream',
    size: Number(data.size ?? 0),
    webViewLink: data.webViewLink ?? null,
    parents: data.parents,
    createdTime: data.createdTime,
    modifiedTime: data.modifiedTime,
    owners: data.owners,
    md5Checksum: data.md5Checksum,
    version: data.version,
  };
}

/**
 * Extract a Google Drive file ID from various URL forms:
 *  - https://drive.google.com/file/d/<ID>/view?usp=sharing
 *  - https://drive.google.com/open?id=<ID>
 *  - https://drive.google.com/uc?id=<ID>&export=download
 *  - https://drive.google.com/uc?export=download&id=<ID>
 *  - https://drive.google.com/drive/folders/<FOLDER_ID>  -> folder, not file
 *  - direct ID (<ID>)
 * Returns null when no ID could be identified.
 */
export function extractDriveFileId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Plain ID (Drive file IDs are alphanumeric with - and _, length 10-200)
  if (/^[A-Za-z0-9_-]{10,200}$/.test(trimmed)) {
    return trimmed;
  }

  let url: URL | null = null;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (
    host !== 'drive.google.com' &&
    host !== 'docs.google.com' &&
    host !== 'www.drive.google.com' &&
    host !== 'www.docs.google.com'
  ) {
    return null;
  }

  // Path-based: /file/d/<ID>/...
  const pathMatch = url.pathname.match(/\/(?:file|document|presentation|spreadsheets|forms)\/d\/([A-Za-z0-9_-]{10,200})/);
  if (pathMatch) return pathMatch[1];

  // Query-based: ?id=<ID>
  const queryId = url.searchParams.get('id');
  if (queryId && /^[A-Za-z0-9_-]{10,200}$/.test(queryId)) return queryId;

  // Path: /uc?export=download&id=<ID>
  const ucMatch = url.pathname.match(/^\/uc$/);
  if (ucMatch && queryId) return queryId;

  return null;
}

/**
 * Return true if the input string looks like a Google Drive URL we can extract an ID from.
 */
export function isDriveUrl(input: string): boolean {
  return extractDriveFileId(input) !== null;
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

export interface DriveProbeResult {
  ok: boolean;
  configured: boolean;
  authMode: 'oauth' | 'service_account' | 'none';
  folderId: string | null;
  folderName: string | null;
  latencyMs: number;
  error?: string;
}

/**
 * Uji baca metadata folder Google Drive secara read-only untuk memastikan
 * token OAuth/Service Account masih valid dan folder bisa diakses.
 */
export async function probeDriveConnection(): Promise<DriveProbeResult> {
  const env = getEnv();
  const startedAt = Date.now();
  if (!env.driveEnabled || !env.driveFolderId) {
    return {
      ok: false,
      configured: false,
      authMode: env.driveAuthMode,
      folderId: env.driveFolderId || null,
      folderName: null,
      latencyMs: 0,
      error: 'Kredensial atau GOOGLE_DRIVE_FOLDER_ID belum lengkap.',
    };
  }
  try {
    const meta = await getDriveFileMeta(env.driveFolderId);
    return {
      ok: true,
      configured: true,
      authMode: env.driveAuthMode,
      folderId: meta.id,
      folderName: meta.name,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      authMode: env.driveAuthMode,
      folderId: env.driveFolderId,
      folderName: null,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Gagal mengakses folder Google Drive.',
    };
  }
}
