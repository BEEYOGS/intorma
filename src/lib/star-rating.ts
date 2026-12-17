/**
 * Logika bintang rating untuk beranda, halaman ulasan, dan varian desain.
 *
 * Rating pecahan ditampilkan dengan setengah bintang: nilai dibulatkan ke
 * kelipatan 0,5 terdekat lalu tiap dari lima bintang diberi isi 0, 0.5, atau 1.
 * Contoh: 4.5 -> [1, 1, 1, 1, 0.5] (4 penuh + 1 setengah).
 */
export function isiBintang(nilai: number): Array<0 | 0.5 | 1> {
  const terbatas = Number.isFinite(nilai) ? Math.max(0, Math.min(5, nilai)) : 0;
  const dibulatkan = Math.round(terbatas * 2) / 2;
  const penuh = Math.floor(dibulatkan);
  const setengah = dibulatkan - penuh >= 0.5;
  return Array.from({ length: 5 }, (_, index) =>
    index < penuh ? 1 : index === penuh && setengah ? 0.5 : 0,
  );
}
