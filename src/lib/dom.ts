/**
 * Klien jembatan peramban untuk perilaku dekoratif (mis. ClickSpark) yang
 * membutuhkan akses ke elemen akar aplikasi.
 */
export function appRoot(): HTMLElement | null {
  return document.getElementById('app');
}
