/**
 * Structured SPK / Job Ticket text formatter for print operators.
 */
export interface JobTicketInput {
  code: string;
  client: string;
  product: string;
  sizeLabel: string;
  qty: number;
  finishing: string;
  dpi: number;
  deadlineLabel: string;
  paidStatus: 'LUNAS' | 'DP' | 'BELUM';
}

export function formatJobTicketText(t: JobTicketInput): string {
  return [
    `[SPK IN.TORMA] ${t.code}`,
    `Klien     : ${t.client}`,
    `Produk    : ${t.product}`,
    `Ukuran    : ${t.sizeLabel} (${t.qty} pcs)`,
    `Finishing : ${t.finishing}`,
    `Resolusi  : ${t.dpi} DPI`,
    `Deadline  : ${t.deadlineLabel}`,
    `Bayar     : ${t.paidStatus}`,
    `Status    : [ ] Desain  [ ] Proof ACC  [ ] Cetak  [ ] QC`,
  ].join('\n');
}
