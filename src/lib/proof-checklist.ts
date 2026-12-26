/**
 * Product-specific pre-press proof checklist generator.
 */
export type ProofProductType = 'spanduk' | 'stiker' | 'kaos' | 'kartu_nama' | 'paper_bag';

const BASE_ITEMS = ['Mode warna CMYK siap cetak', 'Ejaan teks & nomor WA terverifikasi', 'Font sudah Convert Curves'];

const EXTRA_BY_PRODUCT: Record<ProofProductType, string[]> = {
  spanduk: ['Resolusi minimal 72–120 DPI', 'Lebihan lipat/bleed 4 cm + posisi mata ayam'],
  stiker: ['Resolusi 300 DPI', 'Layer garis potong kiss-cut/die-cut terpisah'],
  kaos: ['Ukuran desain proporsional terhadap size S–XXL', 'Area aman dari jahitan kerah'],
  kartu_nama: ['Ukuran 9×5.5 cm + bleed 3 mm', 'Margin teks aman ≥ 4 mm dari tepi potong'],
  paper_bag: ['Garis lipat (creasing) & lubang tali terpetakan', 'Logo depan & belakang tidak terbalik'],
};

export function getProofChecklist(product: ProofProductType): string[] {
  return [...BASE_ITEMS, ...(EXTRA_BY_PRODUCT[product] ?? [])];
}
