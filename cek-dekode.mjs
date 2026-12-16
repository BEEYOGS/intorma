import fs from 'node:fs';
import zlib from 'node:zlib';
import jsQR from './.qrtest/node_modules/jsqr/dist/jsQR.js';

/** Baca PNG sederhana (8-bit RGB/RGBA, non-interlaced) tanpa pustaka. */
function bacaPng(berkas) {
  const buf = fs.readFileSync(berkas);
  let pos = 8;
  let lebar = 0;
  let tinggi = 0;
  let warna = 0;
  let kedalaman = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const tipe = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (tipe === 'IHDR') {
      lebar = data.readUInt32BE(0);
      tinggi = data.readUInt32BE(4);
      kedalaman = data[8];
      warna = data[9];
    } else if (tipe === 'IDAT') idat.push(data);
    else if (tipe === 'IEND') break;
    pos += 12 + len;
  }
  if (kedalaman !== 8 || (warna !== 2 && warna !== 6)) {
    throw new Error('PNG tidak didukung: depth ' + kedalaman + ' warna ' + warna);
  }
  const kanal = warna === 6 ? 4 : 3;
  const mentah = zlib.inflateSync(Buffer.concat(idat));
  const perBaris = lebar * kanal;
  const piksel = Buffer.alloc(lebar * tinggi * 4);
  let prev = Buffer.alloc(perBaris);
  let off = 0;
  for (let y = 0; y < tinggi; y++) {
    const filter = mentah[off++];
    const baris = Buffer.from(mentah.subarray(off, off + perBaris));
    off += perBaris;
    for (let i = 0; i < perBaris; i++) {
      const a = i >= kanal ? baris[i - kanal] : 0;
      const b = prev[i];
      const c = i >= kanal ? prev[i - kanal] : 0;
      let v = baris[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      baris[i] = v & 0xff;
    }
    for (let x = 0; x < lebar; x++) {
      const s = x * kanal;
      const d = (y * lebar + x) * 4;
      piksel[d] = baris[s];
      piksel[d + 1] = baris[s + 1];
      piksel[d + 2] = baris[s + 2];
      piksel[d + 3] = kanal === 4 ? baris[s + 3] : 255;
    }
    prev = baris;
  }
  return { lebar, tinggi, piksel };
}

const HARAP = 'https://in-torma.vercel.app/kartu/BP-TOLE-001';
const img = bacaPng('cek-qr.png');
const hasil = jsQR(new Uint8ClampedArray(img.piksel), img.lebar, img.tinggi);
console.log('gambar     :', img.lebar + 'x' + img.tinggi);
if (!hasil) {
  console.log('HASIL      : TIDAK TERBACA');
  process.exit(1);
}
console.log('HASIL DEKODE:', hasil.data);
console.log('COCOK      :', hasil.data === HARAP ? 'YA' : 'TIDAK');
process.exit(hasil.data === HARAP ? 0 : 1);
