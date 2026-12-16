declare module 'opentype.js' {
  export interface Glyph { index: number; name: string; advanceWidth?: number }
  export interface Font {
    numGlyphs: number;
    unitsPerEm: number;
    ascender: number;
    descender: number;
    charToGlyph(c: string): Glyph;
    getPath(text: string, x: number, y: number, size: number): { commands: unknown[]; toPathData(): string };
    getAdvanceWidth(text: string, size: number): number;
    names: { fontFamily?: { en?: string }; fontSubfamily?: { en?: string } };
    tables: { os2?: { sCapHeight?: number; sxHeight?: number; sTypoLineGap?: number } };
  }
  export function parse(buf: ArrayBuffer): Font;
  const opentype: { parse(buf: ArrayBuffer): Font };
  export default opentype;
}
