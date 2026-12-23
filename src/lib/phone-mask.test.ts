import test from 'node:test';
import assert from 'node:assert/strict';
import { maskPhone, maskPhonesInText, containsPhone } from './phone-mask';

test('maskPhone menyisakan 4 digit terakhir', () => {
  assert.equal(maskPhone('628123456789'), '***6789');
});

test('maskPhone pendek', () => {
  assert.equal(maskPhone('123'), '****');
});

test('maskPhonesInText', () => {
  const out = maskPhonesInText('hubungi 628123456789 sekarang');
  assert.ok(!out.includes('628123456789'));
  assert.match(out, /\*\*\*6789/);
});

test('containsPhone', () => {
  assert.equal(containsPhone('no hp 628123456789'), true);
  assert.equal(containsPhone('tanpa nomor'), false);
});

test('maskPhonesInText menyamarkan variasi penulisan nomor Indonesia', () => {
  for (const nomor of ['081234567890', '0812-3456-7890', '+62 812 3456 7890', '6281234567890']) {
    const out = maskPhonesInText(`wa pelanggan ${nomor} ya`);
    assert.ok(!out.includes(nomor), `nomor ${nomor} masih utuh: ${out}`);
    assert.match(out, /\*\*\*7890/, `nomor ${nomor} tidak tersamar: ${out}`);
  }
});

test('maskPhonesInText TIDAK merusak kode pesanan dan angka biasa', () => {
  for (const aman of ['INT-0812260012', 'INT-231226001', 'SPK-081226001', 'total Rp1500000', 'tahun 2026']) {
    assert.equal(maskPhonesInText(`catatan ${aman} selesai`), `catatan ${aman} selesai`);
  }
});

test('maskPhonesInText mempertahankan deret angka panjang yang bukan nomor seluler', () => {
  // Nomor rekening/resi/invoice juga deret angka panjang; bukan nomor HP, jangan dirusak.
  for (const aman of ['1234567890123456', '202612230001', '987654321012']) {
    assert.equal(maskPhonesInText(`ref ${aman} ok`), `ref ${aman} ok`);
    assert.equal(containsPhone(`ref ${aman} ok`), false);
  }
});

test('maskPhonesInText hanya menyamarkan nomor di teks campuran', () => {
  const out = maskPhonesInText('Pesanan INT-0812260012 untuk 0812-3456-7890 sudah lunas');
  assert.match(out, /INT-0812260012/);
  assert.match(out, /\*\*\*7890/);
  assert.ok(!out.includes('3456-7890'));
});

test('containsPhone stabil saat dipanggil berulang (regex global tidak ber-state)', () => {
  for (let i = 0; i < 4; i++) {
    assert.equal(containsPhone('no hp 628123456789'), true, `panggilan ke-${i + 1}`);
    assert.equal(containsPhone('tanpa nomor'), false, `panggilan ke-${i + 1} tanpa nomor`);
  }
});
