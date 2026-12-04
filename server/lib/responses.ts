/**
 * Response helpers untuk konsistensi error JSON di seluruh endpoint API.
 * Tujuan: mengurangi repetisi `return res.status(4xx).json({ error: '...' })`.
 */
import type { Response } from 'express';

type ErrBody = { ok?: false; error: string; [key: string]: unknown };

export function badRequest(res: Response, error: string, extra?: Record<string, unknown>): Response {
  return res.status(400).json({ error, ...extra } as ErrBody);
}

export function unauthorized(res: Response, error = 'Tidak terautentikasi.'): Response {
  return res.status(401).json({ ok: false, error } as ErrBody);
}

export function forbidden(res: Response, error = 'Akses ditolak.'): Response {
  return res.status(403).json({ ok: false, error } as ErrBody);
}

export function notFound(res: Response, error = 'Sumber tidak ditemukan.'): Response {
  return res.status(404).json({ ok: false, error } as ErrBody);
}

export function conflict(res: Response, error: string, extra?: Record<string, unknown>): Response {
  return res.status(409).json({ error, ...extra } as ErrBody);
}

export function unprocessable(res: Response, error: string, extra?: Record<string, unknown>): Response {
  return res.status(422).json({ ok: false, error, ...extra } as ErrBody);
}

export function tooManyRequests(res: Response, error = 'Terlalu banyak permintaan.'): Response {
  return res.status(429).json({ ok: false, error } as ErrBody);
}

export function serviceUnavailable(res: Response, error: string, extra?: Record<string, unknown>): Response {
  return res.status(503).json({ error, ...extra } as ErrBody);
}

export function badGateway(res: Response, error: string): Response {
  return res.status(502).json({ error } as ErrBody);
}
