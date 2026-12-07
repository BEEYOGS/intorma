import { NextResponse } from "next/server";
import { guardRate } from "@/lib/api-rate-limit";
import { getCustomer } from "@/lib/customer-auth";
import { clientErrorMessage } from "@/lib/error";
import {
  driveCreateShortcut,
  driveEnabled,
  driveUpload,
} from "@/lib/drive";
import { linkFileName, parseGoogleDriveFileId, parseHttpUrl } from "@/lib/drive-links";
import { formatDriveFileName } from "@/lib/upload-rules";
import { readUploadSessionId } from "@/lib/upload-session";
import { verifyUploadToken } from "@/lib/upload-token";

export const runtime = "nodejs";
export const maxDuration = 30;

type Body = { url?: unknown; customerName?: unknown };

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(req: Request) {
  const limited = await guardRate("drive_index_link", 20);
  if (limited) return limited;
  if (!driveEnabled()) {
    return NextResponse.json({ error: "Google Drive belum aktif.", drive: false }, { status: 503 });
  }

  const [customer, sessionId] = await Promise.all([
    getCustomer().catch(() => null),
    readUploadSessionId(),
  ]);
  if (
    !verifyUploadToken(req.headers.get("x-upload-token"), {
      customerId: customer?.id ?? null,
      sessionId,
    }) ||
    !sessionId
  ) {
    return NextResponse.json(
      { error: "Sesi upload kedaluwarsa. Muat ulang halaman lalu coba lagi." },
      { status: 401 },
    );
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Data tautan tidak valid." }, { status: 400 });
  }

  const link = text(body.url, 1000);
  const url = parseHttpUrl(link);
  if (!url) {
    return NextResponse.json(
      { error: "Link harus diawali http:// atau https:// dan maksimal 1.000 karakter." },
      { status: 400 },
    );
  }
  const customerName = text(body.customerName, 100) || customer?.name || "";

  const targetId = parseGoogleDriveFileId(link);
  if (targetId) {
    try {
      const shortcut = await driveCreateShortcut(
        targetId,
        formatDriveFileName({
          orderCode: null,
          customerName: customerName || "Pelanggan",
          originalName: "LINK-GOOGLE-DRIVE",
        }).replace(/\.txt$/i, ""),
      );
      return NextResponse.json(
        {
          indexed: true,
          kind: "shortcut",
          name: shortcut.name,
          driveFileId: shortcut.id,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      // Target bisa jadi milik akun lain. Tetap indeks lewat berkas .txt.
    }
  }

  const content = [
    "in.torma — indeks tautan file siap cetak",
    `Dibuat: ${new Date().toISOString()}`,
    `Pelanggan: ${customerName || "-"}`,
    `Tautan: ${url.toString()}`,
    "",
  ].join("\n");

  const indexName = formatDriveFileName({
    orderCode: null,
    customerName: customerName || "Pelanggan",
    originalName: linkFileName(url.hostname),
  });
  try {
    const file = await driveUpload({
      name: indexName,
      mime: "text/plain",
      data: new TextEncoder().encode(content),
    });
    return NextResponse.json(
      { indexed: true, kind: "link", name: indexName, driveFileId: file.id },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("drive index-link failed", error);
    return NextResponse.json(
      { error: clientErrorMessage(error, "Tautan belum bisa disimpan ke folder Drive. Coba lagi.") },
      { status: 502 },
    );
  }
}
