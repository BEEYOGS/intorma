export const FAQ_QUICK_KEYWORDS = [
  'revisi',
  'pembayaran',
  'file cetak',
  'estimasi',
  'pengiriman',
  'dp',
] as const;

export function filterFaqsByKeyword<T extends { q: string; a: string }>(
  faqs: ReadonlyArray<T>,
  keyword: string,
): T[] {
  const clean = keyword.trim().toLowerCase();
  if (!clean) return [...faqs];
  const terms = clean.split(/\s+/).filter(Boolean);
  return faqs.filter((item) => {
    const hay = `${item.q} ${item.a}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
