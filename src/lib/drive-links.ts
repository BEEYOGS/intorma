// Tautan file yang ditempel pelanggan tetap menjadi satu entri di folder Drive
// studio. Link Google Drive dibuatkan shortcut bila akun studio bisa membacanya;
// link lain dicatat sebagai berkas .txt berisi URL tersebut.

const DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);
const FILE_ID = /^[A-Za-z0-9_-]{10,200}$/;

export function driveFileViewUrl(fileId: string): string | null {
  const id = fileId.trim();
  return FILE_ID.test(id) ? `https://drive.google.com/file/d/${id}/view` : null;
}

export function parseHttpUrl(value: string, maxLength = 1000): URL | null {
  const raw = value.trim();
  if (!raw || raw.length > maxLength) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname || url.hostname.length > 253) return null;
  if (url.username || url.password) return null;
  return url;
}

/** Ambil ID file (bukan folder) dari URL share Google Drive yang umum dipakai. */
export function parseGoogleDriveFileId(value: string): string | null {
  const url = parseHttpUrl(value);
  if (!url || !DRIVE_HOSTS.has(url.hostname.toLowerCase())) return null;
  const fromPath =
    url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/i)?.[1] ??
    url.pathname.match(/\/d\/([A-Za-z0-9_-]+)/i)?.[1] ??
    "";
  const candidate = fromPath || url.searchParams.get("id") || "";
  return FILE_ID.test(candidate) ? candidate : null;
}

export function linkFileName(host: string): string {
  return `${host.replace(/[^A-Za-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "tautan"}-link.txt`;
}
