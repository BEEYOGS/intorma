/**
 * Kumpulan balasan cepat studio in.torma Singkawang untuk admin WhatsApp Inbox.
 */
export interface WaQuickReply {
  id: string;
  label: string;
  text: string;
}

export const WA_QUICK_REPLIES: readonly WaQuickReply[] = [
  {
    id: 'salam',
    label: 'Salam Pembuka',
    text: 'Halo! Terima kasih telah menghubungi in.torma Singkawang. Ada yang bisa kami bantu untuk kebutuhan desain atau cetak Anda hari ini?',
  },
  {
    id: 'file_hd',
    label: 'Minta File Siap Cetak',
    text: 'Untuk hasil cetak tajam, mohon kirim file PDF/CDR/AI atau PNG/JPG resolusi tinggi (minimal 150–300 DPI) melalui link order atau Google Drive ya.',
  },
  {
    id: 'rekening',
    label: 'Info Transfer BCA',
    text: 'Pembayaran dapat dilakukan ke rekening resmi BCA 8171 7002 13 a.n. YOGI (Kode 014) atau QRIS otomatis pada halaman lacak pesanan Anda.',
  },
  {
    id: 'jam_buka',
    label: 'Jam Operasional',
    text: 'Studio in.torma Singkawang buka Senin–Sabtu pukul 08:00–17:00 WIB (Minggu tutup). Pemesanan online tetap buka 24 jam di https://in-torma.vercel.app/order.',
  },
  {
    id: 'siap_ambil',
    label: 'Pesanan Siap Ambil',
    text: 'Kabar baik! Pesanan cetak Anda di in.torma sudah selesai dan siap diambil di studio Singkawang pada jam operasional 08:00–17:00 WIB. Terima kasih!',
  },
];
