/**
 * Adapter Resend Transactional Email API (`rekomendasi-api-in-torma.md` §2.4).
 *
 * Prinsip jujur & aman:
 * - Tidak pernah memalsukan status pengiriman email bila env belum diisi.
 * - Seluruh input teks pelanggan/order di-escape HTML sebelum masuk template.
 */
const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  unconfigured?: boolean;
  id?: string;
  error?: string;
}

export function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getResendConfig(): { apiKey: string; fromEmail: string; configured: boolean } {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL ?? '').trim();
  return { apiKey, fromEmail, configured: Boolean(apiKey && fromEmail) };
}

export function buildBasicStudioEmailHtml(subject: string, textBody: string): string {
  const safeSubject = escapeEmailHtml(subject);
  const safeBody = escapeEmailHtml(textBody).replace(/\n/g, '<br />');
  return [
    '<!doctype html>',
    '<html lang="id"><body style="margin:0;padding:24px;background:#080808;color:#fafafa;font-family:Inter,Arial,sans-serif;">',
    '<div style="max-width:560px;margin:0 auto;background:#111111;border:1px solid #2a2a2a;border-radius:8px;padding:24px;">',
    '<p style="margin:0 0 8px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#aeaeae;">in.torma studio</p>',
    `<h1 style="margin:0 0 16px;font-size:18px;font-weight:600;color:#fafafa;">${safeSubject}</h1>`,
    `<div style="font-size:14px;line-height:1.6;color:#d4d4d4;">${safeBody}</div>`,
    '<hr style="margin:24px 0;border:0;border-top:1px solid #2a2a2a;" />',
    '<p style="margin:0;font-size:11px;color:#8e8e8e;">Email ini dikirim otomatis oleh sistem in.torma.</p>',
    '</div></body></html>',
  ].join('');
}

export function isValidEmailAddress(email: string): boolean {
  const clean = String(email ?? '').trim();
  return clean.length >= 5 && clean.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export async function sendResendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const cfg = getResendConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      unconfigured: true,
      error: 'RESEND_API_KEY atau RESEND_FROM_EMAIL belum dikonfigurasi di server.',
    };
  }
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((x) => x.trim())
    .filter(isValidEmailAddress);
  if (recipients.length === 0) {
    return { ok: false, error: 'Alamat email penerima tidak valid.' };
  }
  const subject = String(input.subject ?? '').trim().slice(0, 180);
  const text = String(input.text ?? '').trim().slice(0, 20_000);
  if (!subject || !text) {
    return { ok: false, error: 'Subjek dan isi email wajib diisi.' };
  }

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.fromEmail,
        to: recipients,
        subject,
        text,
        html: input.html || buildBasicStudioEmailHtml(subject, text),
        ...(input.replyTo && isValidEmailAddress(input.replyTo) ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(7000),
    });
    const payload = (await response.json().catch(() => null)) as { id?: string; message?: string; error?: { message?: string } } | null;
    if (!response.ok || !payload?.id) {
      return {
        ok: false,
        error:
          payload?.message ||
          payload?.error?.message ||
          `Resend mengembalikan HTTP ${response.status}.`,
      };
    }
    return { ok: true, id: payload.id };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Gagal menghubungi Resend.',
    };
  }
}
