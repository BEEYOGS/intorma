import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buatGambarKosong,
  hapusLatar,
  isiWarna,
  jarakWarna,
  mockup,
  rentangKecerahan,
  ringkasGambar,
  tingkatkan,
  ubahUkuran,
} from './operasi';

function gambarLatarPutih(w: number, h: number, objek: { x: number; y: number; w: number; h: number; warna: [number, number, number] }) {
  const g = buatGambarKosong(w, h);
  isiWarna(g, [255, 255, 255, 255]);
  for (let y = objek.y; y < objek.y + objek.h; y++) {
    for (let x = objek.x; x < objek.x + objek.w; x++) {
      const i = (y * w + x) * 4;
      g.data[i] = objek.warna[0];
      g.data[i + 1] = objek.warna[1];
      g.data[i + 2] = objek.warna[2];
      g.data[i + 3] = 255;
    }
  }
  return g;
}

test('hapusLatar: latar putih terhubung ke tepi dibuat tembus', () => {
  const g = gambarLatarPutih(10, 10, { x: 3, y: 3, w: 4, h: 4, warna: [200, 50, 50] });
  const { terhapus } = hapusLatar(g, { toleransi: 0.1 });
  assert.ok(terhapus > 0, 'piksel latar terhapus');
  // Piksel objek merah tidak boleh tembus.
  const i = (3 * 10 + 3) * 4;
  assert.equal(g.data[i + 3], 255, 'objek tetap utuh');
  // Piksel latar di sudut harus tembus.
  assert.ok(g.data[3] < 255, 'sudut latar tembus');
});

test('hapusLatar: objek putih di tengah TIDAK ikut terhapus (tidak tersambung tepi)', () => {
  // Latar abu, objek putih di tengah yang tidak menyentuh tepi.
  const g = buatGambarKosong(12, 12);
  isiWarna(g, [120, 120, 120, 255]);
  for (let y = 4; y < 8; y++)
    for (let x = 4; x < 8; x++) {
      const i = (y * 12 + x) * 4;
      g.data[i] = 255; g.data[i + 1] = 255; g.data[i + 2] = 255; g.data[i + 3] = 255;
    }
  const sebelum = g.data[(5 * 12 + 5) * 4 + 3];
  hapusLatar(g, { toleransi: 0.3 });
  const sesudah = g.data[(5 * 12 + 5) * 4 + 3];
  assert.equal(sesudah, sebelum, 'objek putih tengah tidak tersambung ke tepi → tidak terhapus');
});

test('hapusLatar: toleransi 0 tidak menghapus latar yang sedikit beda warna', () => {
  const g = gambarLatarPutih(8, 8, { x: 2, y: 2, w: 4, h: 4, warna: [10, 20, 30] });
  // Tepi latar putih persis, tetapi sedikit noise: buat satu piksel tepi abu muda.
  g.data[(0 * 8 + 1) * 4] = 250;
  g.data[(0 * 8 + 1) * 4 + 1] = 250;
  g.data[(0 * 8 + 1) * 4 + 2] = 250;
  const { terhapus } = hapusLatar(g, { toleransi: 0 });
  // Piksel noise tidak cocok (toleransi 0), tapi wilayah lain tetap terhapus.
  assert.ok(terhapus > 0);
  assert.equal(g.data[(0 * 8 + 1) * 4 + 3], 255, 'piksel noise tidak terhapus karena toleransi 0');
});

test('jarakWarna: identik = 0, maksimum mendekati 1', () => {
  const a = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
  assert.equal(jarakWarna(a, 0, 0), 0);
  assert.ok(jarakWarna(a, 0, 4) > 0.8);
});

test('rentangKecerahan: gambar gelap-terang penuh → min rendah, max tinggi', () => {
  const g = buatGambarKosong(4, 4);
  // Gradien 0..255
  for (let i = 0; i < g.data.length; i += 4) {
    const v = Math.round((i / 4 / (g.data.length / 4 - 1)) * 255);
    g.data[i] = v; g.data[i + 1] = v; g.data[i + 2] = v; g.data[i + 3] = 255;
  }
  const { min, max } = rentangKecerahan(g);
  assert.ok(min < 20, `min=${min}`);
  assert.ok(max > 235, `max=${max}`);
});

test('tingkatkan: piksel gelap jadi lebih gelap, terang jadi lebih terang (rentang melebar)', () => {
  const g = buatGambarKosong(6, 6);
  for (let i = 0; i < g.data.length; i += 4) {
    const v = 100 + (i / 4) % 60;
    g.data[i] = v; g.data[i + 1] = v; g.data[i + 2] = v; g.data[i + 3] = 255;
  }
  const sebelum = new Uint8ClampedArray(g.data);
  tingkatkan(g, { kekuatan: 1, tajam: 0 });
  // Rentang harus melebar: min turun, max naik.
  let minS = 255, maxS = 0, minA = 255, maxA = 0;
  for (let i = 0; i < g.data.length; i += 4) {
    minS = Math.min(minS, g.data[i]); maxS = Math.max(maxS, g.data[i]);
    minA = Math.min(minA, sebelum[i]); maxA = Math.max(maxA, sebelum[i]);
  }
  assert.ok(maxS - minS >= maxA - minA, 'rentang tidak menyempit');
});

test('tingkatkan: piksel transparan tidak berubah', () => {
  // Campuran piksel berisi (rentang sempit 100..140) + transparan: tanpa guard,
  // auto-level akan menulis RGB ke piksel transparan karena rentang menyempit.
  const g = buatGambarKosong(4, 4);
  for (let i = 0; i < g.data.length; i += 4) {
    const berisi = (i / 4) % 2 === 0;
    const v = 100 + ((i / 4) % 41);
    g.data[i] = v; g.data[i + 1] = v; g.data[i + 2] = v; g.data[i + 3] = berisi ? 255 : 0;
  }
  const sebelum = new Uint8ClampedArray(g.data);
  // tajam: 0 mengisolasi auto-level; unsharp nanti menimpa kembali piksel
  // transparan sehingga tidak bisa dipakai untuk menguji guard auto-level.
  tingkatkan(g, { kekuatan: 1, tajam: 0 });
  for (let i = 0; i < g.data.length; i += 4) {
    if (sebelum[i + 3] !== 0) continue;
    assert.deepEqual(
      [g.data[i], g.data[i + 1], g.data[i + 2]],
      [sebelum[i], sebelum[i + 1], sebelum[i + 2]],
      `piksel transparan ${i / 4} tidak boleh berubah warna`,
    );
  }
  assert.notDeepEqual(Array.from(g.data), Array.from(sebelum), 'piksel berisi harus berubah');
});

test('ubahUkuran: dimensi baru persis, piksel diambil dari sumber', () => {
  const g = buatGambarKosong(2, 2);
  isiWarna(g, [10, 20, 30, 255]);
  const kecil = ubahUkuran(g, 1, 1);
  assert.equal(kecil.width, 1);
  assert.equal(kecil.height, 1);
  assert.equal(kecil.data[0], 10);
});

test('mockup: kanvas lebih besar dari gambar, gambar di tengah, latar diisi', () => {
  const g = buatGambarKosong(4, 4);
  isiWarna(g, [255, 0, 0, 255]);
  const m = mockup(g, { lebarKanvas: 10, tinggiKanvas: 10, latar: [10, 20, 30, 255], bayangan: false });
  assert.equal(m.width, 10);
  assert.equal(m.height, 10);
  // Sudut kanvas = warna latar (gambar di tengah, tidak menyentuh sudut).
  assert.deepEqual(Array.from(m.data.slice(0, 3)), [10, 20, 30]);
  // Pusat kanvas = warna gambar.
  const pusat = (5 * 10 + 5) * 4;
  assert.equal(m.data[pusat], 255);
  assert.equal(m.data[pusat + 1], 0);
});

test('mockup: bayangan lembut ditambahkan di bawah gambar', () => {
  const g = buatGambarKosong(4, 4);
  isiWarna(g, [200, 200, 200, 255]);
  const tanpa = mockup(g, { lebarKanvas: 12, tinggiKanvas: 12, latar: [255, 255, 255, 255], bayangan: false });
  const dengan = mockup(g, { lebarKanvas: 12, tinggiKanvas: 12, latar: [255, 255, 255, 255], bayangan: true });
  // Dengan bayangan: ada piksel yang lebih gelap dari latar di bawah gambar.
  let lebihGelap = 0;
  for (let i = 0; i < dengan.data.length; i += 4) {
    if (dengan.data[i] < 255 || dengan.data[i + 1] < 255 || dengan.data[i + 2] < 255) lebihGelap++;
  }
  let lebihGelapTanpa = 0;
  for (let i = 0; i < tanpa.data.length; i += 4) {
    if (tanpa.data[i] < 255 || tanpa.data[i + 1] < 255 || tanpa.data[i + 2] < 255) lebihGelapTanpa++;
  }
  assert.ok(lebihGelap > lebihGelapTanpa, 'bayangan menambah piksel gelap');
});

test('ringkasGambar: piksel tembus dihitung, rata warna benar', () => {
  const g = buatGambarKosong(2, 2);
  // 3 piksel merah, 1 transparan
  for (let i = 0; i < 12; i += 4) {
    g.data[i] = 200; g.data[i + 1] = 10; g.data[i + 2] = 10; g.data[i + 3] = 255;
  }
  g.data[12] = 0; g.data[13] = 0; g.data[14] = 0; g.data[15] = 0;
  const r = ringkasGambar(g);
  assert.equal(r.lebar, 2);
  assert.equal(r.tinggi, 2);
  assert.equal(r.pikselTembus, 1);
  assert.equal(r.persenTembus, 25);
  assert.equal(r.rataWarna.r, 200);
  assert.equal(r.rataWarna.g, 10);
});

test('hapusLatar tepiLunak: alfa latar berkurang bertahap, bukan nol', () => {
  const g = gambarLatarPutih(8, 8, { x: 3, y: 3, w: 2, h: 2, warna: [0, 0, 0] });
  hapusLatar(g, { toleransi: 0.1, tepiLunak: true });
  const alfaSudut = g.data[3];
  assert.ok(alfaSudut > 0 && alfaSudut < 255, `alfa tepi lunak harus di antara, didapat ${alfaSudut}`);

  const keras = gambarLatarPutih(8, 8, { x: 3, y: 3, w: 2, h: 2, warna: [0, 0, 0] });
  hapusLatar(keras, { toleransi: 0.1, tepiLunak: false });
  assert.equal(keras.data[3], 0, 'tanpa tepi lunak alfa = 0');
});

test('tingkatkan: kontras benar-benar naik (nilai gelap turun, terang naik)', () => {
  // Gambar dengan rentang sempit 100..140: auto-level harus melebarkannya.
  const g = buatGambarKosong(8, 8);
  for (let i = 0; i < g.data.length; i += 4) {
    const v = 100 + ((i / 4) % 41);
    g.data[i] = v; g.data[i + 1] = v; g.data[i + 2] = v; g.data[i + 3] = 255;
  }
  const minSebelum = Math.min(...Array.from({ length: 64 }, (_, k) => g.data[k * 4]));
  const maxSebelum = Math.max(...Array.from({ length: 64 }, (_, k) => g.data[k * 4]));
  tingkatkan(g, { kekuatan: 1, tajam: 0 });
  const minSesudah = Math.min(...Array.from({ length: 64 }, (_, k) => g.data[k * 4]));
  const maxSesudah = Math.max(...Array.from({ length: 64 }, (_, k) => g.data[k * 4]));
  assert.ok(minSesudah <= minSebelum, `gelap harus turun/ sama: ${minSesudah} vs ${minSebelum}`);
  assert.ok(maxSesudah >= maxSebelum, `terang harus naik/ sama: ${maxSesudah} vs ${maxSebelum}`);
  assert.ok(maxSesudah - minSesudah > maxSebelum - minSebelum, 'rentang harus melebar');
});

test('tingkatkan: tajam tidak membocorkan warna ke piksel transparan', () => {
  const g = buatGambarKosong(5, 5);
  // Kotak 3x3 berisi warna, sisanya transparan.
  for (let y = 1; y < 4; y++)
    for (let x = 1; x < 4; x++) {
      const i = (y * 5 + x) * 4;
      g.data[i] = 50; g.data[i + 1] = 60; g.data[i + 2] = 70; g.data[i + 3] = 255;
    }
  tingkatkan(g, { kekuatan: 1, tajam: 1 });
  const dalamKotak = new Set([6, 7, 8, 11, 12, 13, 16, 17, 18]);
  for (let k = 0; k < 25; k++) {
    if (dalamKotak.has(k)) continue;
    assert.equal(g.data[k * 4 + 3], 0, `piksel ${k} harus tetap transparan`);
    // RGB piksel transparan tidak boleh terisi warna tetangga lewat unsharp.
    assert.deepEqual(
      [g.data[k * 4], g.data[k * 4 + 1], g.data[k * 4 + 2]],
      [0, 0, 0],
      `RGB piksel transparan ${k} tidak boleh berubah`,
    );
  }
});

test('mockup: gambar tepat di tengah (offset simetris)', () => {
  const g = buatGambarKosong(4, 2);
  isiWarna(g, [255, 0, 0, 255]);
  const m = mockup(g, { lebarKanvas: 10, tinggiKanvas: 8, latar: [0, 0, 0, 255], bayangan: false });
  // offsetX = (10-4)/2 = 3, offsetY = (8-2)/2 = 3
  const i = (3 * 10 + 3) * 4;
  assert.equal(m.data[i], 255, 'pojok kiri-atas gambar di (3,3)');
  const luar = (3 * 10 + 2) * 4;
  assert.equal(m.data[luar], 0, 'di luar gambar tetap latar');
});

test('mockup: bayangan hanya di bawah piksel yang tidak transparan', () => {
  // Gambar setengah transparan: separuh kiri berisi, kanan transparan.
  const g = buatGambarKosong(4, 4);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 2; x++) {
      const i = (y * 4 + x) * 4;
      g.data[i] = 200; g.data[i + 1] = 200; g.data[i + 2] = 200; g.data[i + 3] = 255;
    }
  const m = mockup(g, { lebarKanvas: 12, tinggiKanvas: 12, latar: [255, 255, 255, 255], bayangan: true });
  // Di bawah wilayah transparan tidak boleh ada bayangan.
  const xTransparan = 3 + 3; // offset 4 + x=3 (transparan)
  const yBawah = 4 + 4 + 1;
  const i = (yBawah * 12 + xTransparan) * 4;
  assert.equal(m.data[i], 255, 'tidak ada bayangan di bawah area transparan');
});
