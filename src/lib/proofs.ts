/** Aturan persetujuan proof desain, dipakai server dan UI agar konsisten. */
import type { OrderProof, ProofStatus } from './types';

export const PROOF_LINK_MAX = 2048;
export const PROOF_NOTE_MAX = 1200;
export const PROOF_FEEDBACK_MIN = 3;
export const PROOF_FEEDBACK_MAX = 1000;

export type ProofViewer = 'customer' | 'studio';

/** Rapikan URL proof: buang spasi/karakter kontrol dan tanda kurung pembungkus. */
export function normalizeProofLink(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/^<|>$/g, '')
    .trim();
}

export function proofLinkError(value: unknown): string | null {
  const link = normalizeProofLink(value);
  if (!link) return 'Tempel link file proof desain (Google Drive atau URL file lainnya).';
  if (link.length > PROOF_LINK_MAX) return `Link proof maksimal ${PROOF_LINK_MAX.toLocaleString('id-ID')} karakter.`;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return 'Link proof tidak valid. Sertakan alamat lengkap, misalnya https://drive.google.com/…';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return 'Link proof harus diawali http:// atau https://.';
  }
  if (!url.hostname.includes('.')) return 'Alamat link proof tidak valid.';
  return null;
}

export function normalizeProofNote(value: unknown): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function proofNoteError(value: unknown): string | null {
  const note = normalizeProofNote(value);
  if (note.length > PROOF_NOTE_MAX) return `Catatan proof maksimal ${PROOF_NOTE_MAX.toLocaleString('id-ID')} karakter.`;
  return null;
}

export function normalizeProofFeedback(value: unknown): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function proofFeedbackError(value: unknown): string | null {
  const feedback = normalizeProofFeedback(value);
  if (feedback.length < PROOF_FEEDBACK_MIN) return 'Tulis alasan revisi minimal 3 karakter agar studio paham.';
  if (feedback.length > PROOF_FEEDBACK_MAX) return `Catatan revisi maksimal ${PROOF_FEEDBACK_MAX.toLocaleString('id-ID')} karakter.`;
  return null;
}

export const PROOF_STATUS_META: Record<
  ProofStatus,
  { label: string; description: string; tone: 'wait' | 'ok' | 'revise' }
> = {
  menunggu: {
    label: 'Menunggu persetujuan',
    description: 'Pelanggan perlu meninjau proof ini sebelum produksi dilanjutkan.',
    tone: 'wait',
  },
  disetujui: {
    label: 'Disetujui',
    description: 'Proof sudah disetujui pelanggan dan siap masuk produksi.',
    tone: 'ok',
  },
  revisi: {
    label: 'Minta revisi',
    description: 'Pelanggan meminta perubahan. Kirim versi proof berikutnya setelah diperbaiki.',
    tone: 'revise',
  },
};

export function nextProofVersion(proofs: readonly Pick<OrderProof, 'version'>[]): number {
  return proofs.reduce((max, proof) => Math.max(max, Number(proof.version) || 0), 0) + 1;
}

export function latestProof(proofs: readonly OrderProof[]): OrderProof | null {
  return proofs.reduce<OrderProof | null>((latest, proof) => {
    if (!latest) return proof;
    return Number(proof.version) > Number(latest.version) ? proof : latest;
  }, null);
}

export function proofTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  });
}

export function formatProofPublishedWhatsApp(input: {
  code: string;
  name: string;
  version: number;
  link: string;
  note?: string;
  siteUrl: string;
}): string {
  const note = String(input.note ?? '').replace(/\s+/g, ' ').trim();
  return [
    `Halo ${input.name}, proof desain v${input.version} untuk pesanan ${input.code} sudah siap ditinjau.`,
    note ? `Catatan studio: ${note.slice(0, 240)}` : '',
    `File proof: ${input.link}`,
    `Setujui atau minta revisi di ${input.siteUrl}/lacak/${input.code}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function formatProofDecisionWhatsApp(input: {
  code: string;
  name: string;
  version: number;
  decision: 'approve' | 'revisi';
  feedback?: string;
  siteUrl: string;
}): string {
  const feedback = String(input.feedback ?? '').replace(/\s+/g, ' ').trim();
  const headline =
    input.decision === 'approve'
      ? `Proof v${input.version} pesanan ${input.code} DISETUJUI ${input.name}.`
      : `Pelanggan ${input.name} meminta revisi proof v${input.version} pesanan ${input.code}.`;
  return [headline, feedback ? `Catatan pelanggan: ${feedback.slice(0, 400)}` : '', `Buka panel admin: ${input.siteUrl}/admin`]
    .filter(Boolean)
    .join('\n');
}