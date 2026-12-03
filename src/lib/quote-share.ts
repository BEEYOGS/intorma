import { rupiah } from './format';

export interface QuoteShareLine {
  label: string;
  detail?: string;
  amount: number;
}

export interface QuoteShareInput {
  serviceName: string;
  dimension?: string;
  lines: QuoteShareLine[];
  total: number | null;
  days: number;
}

/** Teks pesan WhatsApp berisi rincian estimasi, siap dikirim ke toko. */
export function buildQuoteShareText(input: QuoteShareInput): string {
  const out: string[] = [
    'Halo in.torma, saya ingin memesan dengan estimasi berikut:',
    '',
    `*${input.serviceName}*`,
  ];
  if (input.dimension) out.push(input.dimension);
  out.push('');
  for (const line of input.lines) {
    const detail = line.detail ? ` (${line.detail})` : '';
    out.push(`- ${line.label}${detail}: ${rupiah(line.amount)}`);
  }
  out.push('');
  out.push(`*Total estimasi: ${rupiah(input.total)}*`);
  if (input.days > 0) out.push(`Perkiraan selesai ± ${input.days} hari.`);
  out.push('');
  out.push('Mohon dibantu konfirmasi. Terima kasih.');
  return out.join('\n');
}
