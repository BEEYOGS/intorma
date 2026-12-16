/**
 * Ukuran fisik kartu BCA di layar.
 *
 * Kartu bank mengikuti ISO/IEC 7810 ID-1 (8,7 x 5,5 cm untuk tampilan
 * landscape). Di CSS, 1 inci = 96 px dan 1 inci = 2,54 cm, sehingga:
 *
 *   lebar  = 8,7 cm / 2,54 * 96 = 328,8189 px
 *   tinggi = 5,5 cm / 2,54 * 96 = 207,8740 px
 *
 * `index.css` menuliskan `width: 8.7cm; height: 5.5cm` pada bingkai kartu.
 * Komponen hanya memakai konstanta ini untuk menghitung skala fallback saat
 * layar lebih sempit daripada kartu (mis. viewport 320px), bukan untuk
 * mengubah ukuran di viewport normal.
 */
export const CSS_PX_PER_INCH = 96;
export const CM_PER_INCH = 2.54;

export function cmToCssPx(cm: number): number {
  return (cm / CM_PER_INCH) * CSS_PX_PER_INCH;
}

export const BCA_CARD_WIDTH_CM = 8.7;
export const BCA_CARD_HEIGHT_CM = 5.5;
export const BCA_CARD_WIDTH_PX = cmToCssPx(BCA_CARD_WIDTH_CM);
export const BCA_CARD_HEIGHT_PX = cmToCssPx(BCA_CARD_HEIGHT_CM);
