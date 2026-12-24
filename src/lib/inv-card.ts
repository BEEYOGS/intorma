/**
 * Kalkulator cetak Undangan & Sertifikat.
 */
export function estimateInvitationOrCert(input: {
  kind: 'undangan' | 'sertifikat';
  qty: number;
  withGoldFoil?: boolean;
  withEnvelope?: boolean;
}): { unitPrice: number; totalPrice: number } {
  const qty = Math.max(10, Math.floor(input.qty || 10));
  let base = input.kind === 'undangan' ? 4500 : 6000;
  if (input.withGoldFoil) base += 2000;
  if (input.withEnvelope) base += 1800;
  const disc = qty >= 500 ? 0.2 : qty >= 200 ? 0.12 : qty >= 100 ? 0.06 : 0;
  const unitPrice = Math.round(base * (1 - disc));
  return { unitPrice, totalPrice: unitPrice * qty };
}
