export type PaymentMethod = 'bca' | 'qris' | 'tunai';

export interface StructuredPaymentProof {
  method: PaymentMethod;
  methodLabel: string;
  senderName: string;
  amount: number;
  refCode?: string;
  note?: string;
}

export interface ParsedPaymentProof {
  isStructured: boolean;
  method?: string;
  sender?: string;
  nominal?: string;
  ref?: string;
  note?: string;
  raw: string;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  if (method === 'qris') return 'QRIS Studio';
  if (method === 'tunai') return 'Tunai Studio';
  return 'Transfer BCA';
}

export function formatPaymentProofNote(input: {
  method: PaymentMethod;
  senderName: string;
  amount: number;
  refCode?: string;
  note?: string;
}): string {
  const cleanSender = input.senderName.trim();
  const methodLabel = paymentMethodLabel(input.method);
  const formattedNominal = `Rp${Math.max(0, Math.round(input.amount)).toLocaleString('id-ID')}`;
  const parts = [`[${methodLabel}]`, `a.n. ${cleanSender}`, formattedNominal];

  const cleanRef = input.refCode?.trim();
  if (cleanRef) {
    parts.push(`Ref:${cleanRef}`);
  }

  const cleanNote = input.note?.trim();
  if (cleanNote) {
    parts.push(`Catatan:${cleanNote}`);
  }

  return parts.join(' · ');
}

export function parsePaymentProofNote(raw?: string | null): ParsedPaymentProof {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { isStructured: false, raw: '' };
  }

  const methodMatch = trimmed.match(/^\[([^\]]+)\]\s*·\s*(.+)$/);
  if (!methodMatch) {
    return { isStructured: false, raw: trimmed };
  }

  const method = methodMatch[1].trim();
  const segments = methodMatch[2].split('·').map((s) => s.trim()).filter(Boolean);

  let sender: string | undefined;
  let nominal: string | undefined;
  let ref: string | undefined;
  let note: string | undefined;

  for (const seg of segments) {
    if (seg.toLowerCase().startsWith('a.n.')) {
      sender = seg.replace(/^a\.n\.\s*/i, '').trim();
    } else if (/^rp[\d.,]+$/i.test(seg)) {
      nominal = seg;
    } else if (seg.startsWith('Ref:')) {
      ref = seg.slice(4).trim();
    } else if (seg.startsWith('Catatan:')) {
      note = seg.slice(8).trim();
    }
  }

  return {
    isStructured: Boolean(sender || nominal),
    method,
    sender,
    nominal,
    ref,
    note,
    raw: trimmed,
  };
}
