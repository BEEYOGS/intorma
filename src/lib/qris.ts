/**
 * Helper UI/UX & validasi QRIS (paritas `blood/src/ui_features.blood`).
 *
 * - `resolveQrisCheckoutMode`: memastikan mode QRIS-only (1) selalu menang atas
 *   iframe Snap fallback (3).
 * - `resolveQrisUrgencyLevel`: tingkat urgensi hitung mundur (0 normal, 1 <5 mnt, 2 habis).
 * - `crc16Ccitt` & `buildEmvQrisPayload`: checksum CRC16-CCITT-FALSE standar EMVCo.
 */

export type QrisCheckoutMode = 0 | 1 | 2 | 3;
export type QrisUrgencyLevel = 0 | 1 | 2;

export function resolveQrisCheckoutMode(
  hasQr: boolean,
  hasVa: boolean,
  hasRedirect: boolean,
): QrisCheckoutMode {
  if (hasQr) return 1;
  if (hasVa) return 2;
  if (hasRedirect) return 3;
  return 0;
}

export function resolveQrisUrgencyLevel(secondsLeft: number): QrisUrgencyLevel {
  if (!Number.isFinite(secondsLeft) || secondsLeft <= 0) return 2;
  if (secondsLeft < 300) return 1;
  return 0;
}

/**
 * Hitung CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) sesuai spesifikasi EMVCo / QRIS.
 * Vektor uji standar: `crc16Ccitt("123456789") === 0x29b1` (`10673`).
 */
export function crc16Ccitt(payload: string): number {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= (payload.charCodeAt(i) & 0xff) << 8;
    for (let b = 0; b < 8; b++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

function tlv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/**
 * Susun payload QRIS EMVCo dengan CRC16 valid untuk tampilan pratinjau manual.
 * Pembayaran otomatis produksi selalu menggunakan `qr_string` asli dari Midtrans.
 */
export function buildPreviewQrisPayload(input: {
  merchantName: string;
  city?: string;
  amount?: number | null;
  reference?: string;
}): string {
  const name = (input.merchantName || 'INTORMA STUDIO')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, 25)
    .toUpperCase() || 'INTORMA STUDIO';
  const city = (input.city || 'SINGKAWANG')
    .replace(/[^\x20-\x7e]/g, '')
    .trim()
    .slice(0, 15)
    .toUpperCase() || 'SINGKAWANG';
  const amount =
    input.amount != null && Number.isFinite(input.amount) && input.amount > 0
      ? String(Math.round(input.amount))
      : '';
  const ref = (input.reference || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 25);

  const merchantAccount = tlv('00', 'ID.CO.QRIS.WWW') + tlv('02', 'ID2023000000003') + tlv('03', 'UMI');
  const additional = ref ? tlv('62', tlv('05', ref)) : '';

  const body =
    tlv('00', '01') +
    tlv('01', amount ? '12' : '11') +
    tlv('26', merchantAccount) +
    tlv('52', '5999') +
    tlv('53', '360') +
    (amount ? tlv('54', amount) : '') +
    tlv('58', 'ID') +
    tlv('59', name) +
    tlv('60', city) +
    tlv('61', '79111') +
    additional +
    '6304';

  const crcHex = crc16Ccitt(body).toString(16).toUpperCase().padStart(4, '0');
  return `${body}${crcHex}`;
}
