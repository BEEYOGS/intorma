/**
 * Kalkulator cetak Nota / Kwitansi / Surat Jalan NCR per buku (isi 50 set).
 */
export type NcrSize = 'f4' | 'half_f4' | 'third_f4' | 'quarter_f4';

const NCR_BASE_PER_BOOK: Record<NcrSize, number> = {
  f4: 48000,
  half_f4: 26000,
  third_f4: 19000,
  quarter_f4: 15000,
};

export function estimateNcrBooks(input: {
  size: NcrSize;
  ply: 1 | 2 | 3 | 4;
  books: number;
  withNumerator?: boolean;
}): { pricePerBook: number; discountPercent: number; totalPrice: number } {
  const books = Math.max(10, Math.floor(input.books || 10));
  const plyMult = input.ply === 1 ? 0.6 : input.ply === 2 ? 1.0 : input.ply === 3 ? 1.38 : 1.75;
  const numAdd = input.withNumerator ? 3500 : 0;
  const raw = NCR_BASE_PER_BOOK[input.size] * plyMult + numAdd;
  const discountPercent = books >= 100 ? 22 : books >= 50 ? 15 : books >= 20 ? 8 : 0;
  const pricePerBook = Math.round(raw * (1 - discountPercent / 100));
  return { pricePerBook, discountPercent, totalPrice: pricePerBook * books };
}
