/**
 * Metadata SEO per rute.
 *
 * Dipakai oleh `applyRouteMeta` di App agar judul tab, deskripsi, dan
 * arahan robots selalu sesuai halaman yang sedang dibuka. Modul ini murni
 * (tanpa React/DOM) sehingga mudah diuji.
 */

export interface RouteMeta {
  /** Judul tab browser lengkap, termasuk akhiran brand. */
  title: string;
  description: string;
  /** Halaman privat/transaksional: jangan diindeks mesin pencari. */
  noindex?: boolean;
}

export const SITE_NAME = 'in.torma';

export const DEFAULT_DESCRIPTION =
  'Studio desain dan cetak presisi di Indonesia. Hitung spesifikasi otomatis, pesan online, dan pantau progres produksi secara transparan.';

export const NOT_FOUND_META: RouteMeta = {
  title: `Halaman Tidak Ditemukan — ${SITE_NAME}`,
  description: 'Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.',
  noindex: true,
};

const STATIC_ROUTES: Record<string, RouteMeta> = {
  '/': {
    title: `${SITE_NAME} — Studio Desain & Cetak`,
    description: DEFAULT_DESCRIPTION,
  },
  '/katalog': {
    title: `Katalog Layanan — ${SITE_NAME}`,
    description:
      'Jelajahi layanan desain dan cetak in.torma: logo, poster, kemasan, spanduk, stiker, kaos DTF, dan lainnya dengan harga transparan.',
  },
  '/kalkulator': {
    title: `Kalkulator Cetak — ${SITE_NAME}`,
    description:
      'Hitung estimasi biaya cetak secara otomatis berdasarkan layanan, ukuran, jumlah, dan opsi finishing sebelum memesan.',
  },
  '/order': {
    title: `Buat Pesanan — ${SITE_NAME}`,
    description:
      'Susun spesifikasi cetak, pilih layanan, dan buat pesanan online dengan estimasi harga yang jelas sejak awal.',
  },
  '/lacak': {
    title: `Lacak Pesanan — ${SITE_NAME}`,
    description:
      'Pantau progres produksi pesanan Anda secara transparan menggunakan kode pesanan in.torma.',
  },
  '/masuk': {
    title: `Portal Klien — ${SITE_NAME}`,
    description: 'Masuk ke portal klien in.torma untuk melihat riwayat dan status pesanan Anda.',
    noindex: true,
  },
  '/portal': {
    title: `Portal Klien — ${SITE_NAME}`,
    description: 'Masuk ke portal klien in.torma untuk melihat riwayat dan status pesanan Anda.',
    noindex: true,
  },
  '/download': {
    title: `Unduh Aplikasi — ${SITE_NAME}`,
    description: 'Pasang aplikasi in.torma di perangkat Anda untuk akses katalog dan pesanan yang lebih cepat.',
  },
  '/aplikasi': {
    title: `Unduh Aplikasi — ${SITE_NAME}`,
    description: 'Pasang aplikasi in.torma di perangkat Anda untuk akses katalog dan pesanan yang lebih cepat.',
  },
  '/app': {
    title: `Unduh Aplikasi — ${SITE_NAME}`,
    description: 'Pasang aplikasi in.torma di perangkat Anda untuk akses katalog dan pesanan yang lebih cepat.',
  },
  '/faq': {
    title: `Pertanyaan Umum — ${SITE_NAME}`,
    description:
      'Jawaban seputar layanan, pembayaran, produksi, pengiriman, dan cara memesan di in.torma Studio.',
  },
  '/ulasan': {
    title: `Ulasan Klien — ${SITE_NAME}`,
    description:
      'Ulasan terverifikasi dari klien in.torma yang pesanannya sudah selesai dan telah diperiksa admin.',
  },
  '/favorit': {
    title: `Favorit Saya — ${SITE_NAME}`,
    description: 'Layanan in.torma yang Anda simpan untuk dipesan atau dibandingkan nanti.',
    noindex: true,
  },
  '/alat': {
    title: `Hub Alat Cetak — ${SITE_NAME}`,
    description: 'Kumpulan kalkulator, konverter satuan, cek DPI, dan panduan cetak gratis in.torma.',
  },
  '/paket': {
    title: `Paket Bundling UMKM — ${SITE_NAME}`,
    description: 'Paket cetak hemat untuk UMKM, kafe, dan event lengkap dengan tabel perbandingan bahan.',
  },
  '/bandingkan-paket': {
    title: `Bandingkan 3 Pilihan Cetak — ${SITE_NAME}`,
    description: 'Bandingkan estimasi Ekonomis, Standar, dan Premium secara transparan berdasarkan ukuran.',
  },
  '/estimasi-kilat': {
    title: `Estimasi Kilat & Stiker A3+ — ${SITE_NAME}`,
    description: 'Simulasi tambahan biaya ekspres / same-day serta hitung lembar stiker A3+.',
  },
  '/preflight': {
    title: `Cek Resolusi File (DPI) — ${SITE_NAME}`,
    description: 'Pastikan file gambar dan desain Anda tajam sebelum dikirim ke produksi cetak.',
  },
  '/ukuran': {
    title: `Standar Ukuran & Ongkir — ${SITE_NAME}`,
    description: 'Daftar ukuran kertas standar dan estimator ongkir Singkawang & Kalimantan Barat.',
  },
  '/panduan-desain': {
    title: `Panduan Desain & Bleed — ${SITE_NAME}`,
    description: 'Cek rasio spanduk anti-gepeng, tinggi huruf jarak baca, dan ukuran bleed 3 mm.',
  },
  '/promo-musiman': {
    title: `Promo Musiman & Cashback — ${SITE_NAME}`,
    description: 'Simulasi cashback otomatis promo tahunan dan event studio cetak in.torma.',
  },
  '/rekomendasi': {
    title: `Rekomendasi Paket Pelengkap — ${SITE_NAME}`,
    description: 'Temukan produk pelengkap cetak terbaik yang paling cocok dengan pesanan utama Anda.',
  },
  '/merch': {
    title: `Foto, Tote Bag, ID Card & Label Roll — ${SITE_NAME}`,
    description: 'Kalkulator cepat cetak foto bingkai, tote bag custom, pin/ganci, ID card PVC, dan label roll.',
  },
  '/nota-ncr': {
    title: `Nota NCR & Jersey Tim — ${SITE_NAME}`,
    description: 'Simulasi harga buku nota NCR 1–4 ply dan jersey full print sublimasi tim.',
  },
  '/pajak': {
    title: `Simulasi PPN/PPh 23 & vCard — ${SITE_NAME}`,
    description: 'Hitung rincian faktur pajak pengadaan instansi dan buat payload vCard 3.0 kartu nama digital.',
  },
  '/loyalitas': {
    title: `Tier Member & Simulasi DP — ${SITE_NAME}`,
    description: 'Cek poin loyalitas pelanggan dan atur skema pembayaran DP serta pelunasan.',
  },
  '/jam-buka': {
    title: `Jam Buka Studio (WIB) — ${SITE_NAME}`,
    description: 'Status buka live dan jadwal operasional in.torma Singkawang dalam waktu WIB.',
  },
  '/penawaran': {
    title: `Generator Surat Penawaran — ${SITE_NAME}`,
    description: 'Susun surat penawaran harga cetak resmi lengkap dengan PPN opsional dan siap cetak PDF.',
  },
  '/penawaran-cepat': {
    title: `Penawaran Instan Transparan — ${SITE_NAME}`,
    description: 'Smart Quote Engine publik dengan diskon grosir, finishing, prioritas, PPN, dan DP.',
  },
  '/jadwal-ambil': {
    title: `Jadwal Ambil & Antar — ${SITE_NAME}`,
    description: 'Cek ketersediaan slot pengambilan di studio dan pengiriman kurir lokal Singkawang.',
  },
  '/referral': {
    title: `Bonus Referral & FAQ Cepat — ${SITE_NAME}`,
    description: 'Simulasi bonus ajak teman 5% dan pencarian jawaban cepat seputar pemesanan cetak.',
  },
  '/chat': {
    title: `Pesan — ${SITE_NAME}`,
    description: 'Percakapan langsung dengan tim studio in.torma.',
    noindex: true,
  },
  /*
   * `/pesan` adalah rute PELANGGAN (RouteSwitch me-render ChatPage untuk
   * `/chat*` DAN `/pesan`). Sebelumnya entri ini salah tempat di
   * ADMIN_ROUTES, padahal lookup admin hanya berjalan untuk `/admin*` —
   * akibatnya `/pesan` jatuh ke NOT_FOUND_META dan tab browser menampilkan
   * "Halaman Tidak Ditemukan" di halaman yang sebenarnya berfungsi.
   */
  '/pesan': {
    title: `Pesan — ${SITE_NAME}`,
    description: 'Percakapan langsung Anda dengan studio in.torma.',
    noindex: true,
  },
  '/notifikasi': {
    title: `Notifikasi — ${SITE_NAME}`,
    description: 'Kabar pesanan dan balasan studio in.torma.',
    noindex: true,
  },
  '/workspace': {
    title: `Pilih Workspace — ${SITE_NAME}`,
    description: 'Pilih workspace sesuai peran kerja admin in.torma.',
    noindex: true,
  },
};

const ADMIN_ROUTES: Record<string, RouteMeta> = {
  '/admin': { title: `Pesanan Masuk — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  /*
   * Enam rute ini dirender App.tsx tetapi sebelumnya tidak punya metadata,
   * sehingga judulnya jatuh ke ADMIN_FALLBACK "Admin — in.torma". Semua tab
   * admin jadi bernasib sama dan sulit dibedakan saat banyak tab terbuka.
   */
  '/admin/pesanan': { title: `Pesanan Masuk — Admin ${SITE_NAME}`, description: 'Daftar dan status seluruh pesanan in.torma.', noindex: true },
  '/admin/pemilik': { title: `Ringkasan Pemilik — Admin ${SITE_NAME}`, description: 'Ringkasan bisnis, pendapatan, dan kesehatan operasional studio.', noindex: true },
  '/admin/studio': { title: `Studio — Admin ${SITE_NAME}`, description: 'Progres pekerjaan desain dan produksi studio in.torma.', noindex: true },
  '/admin/core-engine': { title: `Core Engine — Admin ${SITE_NAME}`, description: 'Mesin intelijen cetak terpadu: simulasi gamut warna culori (OKLCH/Delta-E), estimator harga otomatis, & skor kesiapan cetak.', noindex: true },
  '/admin/lapangan': { title: `Lapangan — Admin ${SITE_NAME}`, description: 'Tugas lapangan, pemasangan, dan bukti penyelesaian.', noindex: true },
  '/admin/kalender': { title: `Kalender — Admin ${SITE_NAME}`, description: 'Jadwal produksi dan tenggat pesanan in.torma.', noindex: true },
  '/admin/vendor': { title: `Vendor — Admin ${SITE_NAME}`, description: 'Pemasok dan mitra produksi in.torma.', noindex: true },
  '/admin/login': { title: `Masuk Admin — ${SITE_NAME}`, description: 'Masuk ke konsol admin in.torma.', noindex: true },
  '/admin/tools': { title: `Studio Desain — Admin ${SITE_NAME}`, description: 'Kalkulator cetak, imposition, dan alat bantu desainer in.torma.', noindex: true },
  '/admin/stiker': {
    title: `Alat Stiker — Admin ${SITE_NAME}`,
    description: 'Cetak stiker nama dari berkas XLSX/CSV ke PDF vektor berfont tertanam, siap dibuka di CorelDRAW.',
    noindex: true,
  },
  '/admin/gambar': {
    title: `Alat Gambar — Admin ${SITE_NAME}`,
    description: 'Hapus latar, tingkatkan gambar, dan buat mockup otomatis langsung di browser.',
    noindex: true,
  },
  '/admin/qr': {
    title: `Alat QR & Barcode — Admin ${SITE_NAME}`,
    description: 'Cetak banyak QR Code dan barcode Code 128 sebagai SVG vektor, satu kode per baris data, siap CorelDRAW.',
    noindex: true,
  },
  '/admin/konversi-data': {
    title: `Konversi Data — Admin ${SITE_NAME}`,
    description: 'Ubah berkas XLSX/XLS, CSV, JSON, HTML, Markdown, TSV, atau TXT menjadi tabel lalu unduh Excel/CSV langsung di browser.',
    noindex: true,
  },
  '/admin/konversi': {
    title: `Konversi Data — Admin ${SITE_NAME}`,
    description: 'Ubah berkas XLSX/XLS, CSV, JSON, HTML, Markdown, TSV, atau TXT menjadi tabel lalu unduh Excel/CSV langsung di browser.',
    noindex: true,
  },
  '/admin/batch': {
    title: `Batch Jersey & Roster — Admin ${SITE_NAME}`,
    description: 'Generator batch roster Jersey (plugjrsy, toleransi susut press ±2 cm) dan mapping CSV/Excel ID Card atau stiker nama.',
    noindex: true,
  },
  '/admin/fisika': { title: `Lab Fisika Cetak — Admin ${SITE_NAME}`, description: 'Kalkulator fisik bahan, tinta, dan pengeringan untuk produksi cetak.', noindex: true },
  '/admin/integrations': { title: `Integrasi & API — Admin ${SITE_NAME}`, description: 'Pusat integrasi API, status kesehatan gateway, dan pengujian koneksi non-destruktif.', noindex: true },
  '/admin/integrasi': { title: `Integrasi & API — Admin ${SITE_NAME}`, description: 'Pusat integrasi API, status kesehatan gateway, dan pengujian koneksi non-destruktif.', noindex: true },
  '/admin/sistem': { title: `Sistem & Kapasitas — Admin ${SITE_NAME}`, description: 'Status build, database, gateway, PWA, dan beban produksi studio.', noindex: true },
  '/admin/analitik': { title: `Analitik — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/layanan': { title: `Layanan — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/pelanggan': { title: `Pelanggan — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/pembayaran': { title: `Pembayaran — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/inventaris': { title: `Inventaris — Admin ${SITE_NAME}`, description: 'Konsol inventaris in.torma.', noindex: true },
  '/admin/pengadaan': { title: `Pengadaan — Admin ${SITE_NAME}`, description: 'Konsol pengadaan dan pemasok in.torma.', noindex: true },
  '/admin/promo': { title: `Promo — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/ulasan': { title: `Ulasan — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/pengaturan': { title: `Pengaturan — Admin ${SITE_NAME}`, description: 'Konsol admin in.torma.', noindex: true },
  '/admin/pengaturan/control-center': { title: `Pusat Kebijakan & UMK — Admin ${SITE_NAME}`, description: 'Pusat pengaturan kebijakan bisnis berversi dan acuan UMK daerah.', noindex: true },
  '/admin/hr': { title: `HR & Payroll — Admin ${SITE_NAME}`, description: 'Data karyawan, absensi append-only, lembur, dan preview payroll.', noindex: true },
  '/admin/absen': { title: `Absen Saya — Admin ${SITE_NAME}`, description: 'Absensi masuk dan pulang mandiri staf in.torma.', noindex: true },
  '/admin/penagihan': { title: `Piutang & Penagihan — Admin ${SITE_NAME}`, description: 'Aging piutang, janji bayar, dan dispute pause reminder.', noindex: true },
  '/admin/insiden': { title: `Insiden & Masalah — Admin ${SITE_NAME}`, description: 'Pelaporan masalah staf dan manajemen insiden P0–P3.', noindex: true },
  '/admin/aset-training': { title: `Kas, Aset & Training — Admin ${SITE_NAME}`, description: 'Akun kas, mesin, reservasi stok SPK, dan program training.', noindex: true },
  '/admin/rules-spk': { title: `Multi-SPK & Rules — Admin ${SITE_NAME}`, description: 'Order items, multi-SPK, custom fields, dan business rules allowlist.', noindex: true },
  '/admin/kasir': { title: `Tutup Kasir & QC — Admin ${SITE_NAME}`, description: 'Rekonsiliasi laci kasir harian, checklist QC produksi, tracker sisa roll, dan simulasi promo.', noindex: true },
  '/admin/hpp': { title: `Kalkulator HPP — Admin ${SITE_NAME}`, description: 'Hitung harga pokok produksi per unit, saran harga jual, dan proyeksi laba kotor studio.', noindex: true },
  '/admin/grosir': { title: `Kalkulator Grosir — Admin ${SITE_NAME}`, description: 'Diskon kuantitas grosir, finishing, mata ayam spanduk, dan estimasi konsumsi tinta.', noindex: true },
  '/admin/imposisi': { title: `Imposisi & Roll — Admin ${SITE_NAME}`, description: 'Optimasi tata letak lembar A3+/A4, lebar roll banner, dan pemeriksaan risiko warna CMYK.', noindex: true },
  '/admin/sablon-uv': { title: `Sablon, DTF & UV — Admin ${SITE_NAME}`, description: 'Kalkulator standing banner, sablon kaos manual, DTF meteran, UV flatbed, dan skema DP.', noindex: true },
  '/admin/signage-pro': { title: `Signage & Lembur — Admin ${SITE_NAME}`, description: 'Estimasi neon flex, car wrap, plakat, jersey tim, nota NCR, dan lembur operator.', noindex: true },
  '/admin/milestone-200': { title: `Wave 200 Hub — Admin ${SITE_NAME}`, description: 'Event bus studio, negosiasi B2B, lead scoring WA, perawatan printhead, dan cashflow runway.', noindex: true },
  '/admin/autopilot': { title: `Autopilot v2 — Admin ${SITE_NAME}`, description: 'Dynamic SLA promise, elastisitas margin, RFM scoring, proyeksi kapasitas, dan digest WA.', noindex: true },
  '/admin/engine': { title: `High Engine — Admin ${SITE_NAME}`, description: 'Pusat skor dan otomasi analitik operasional in.torma.', noindex: true },
  '/admin/keuangan': { title: `Keuangan & Stok — Admin ${SITE_NAME}`, description: 'Ringkasan kesehatan keuangan, arus kas, dan persediaan bahan.', noindex: true },
  '/admin/target': { title: `Target BEP — Admin ${SITE_NAME}`, description: 'Simulasi break-even point dan target omzet bulanan studio.', noindex: true },
  '/admin/kalkulator-teknis': { title: `Kalkulator Teknis — Admin ${SITE_NAME}`, description: 'Kalkulator teknis cetak, gramatur, resolusi, dan skala.', noindex: true },
  '/admin/katalog-cetak': { title: `Produk & Pajak — Admin ${SITE_NAME}`, description: 'Katalog produk komersial cetak beserta simulasi PPN/PPh.', noindex: true },
  '/admin/kertas': { title: `Offset & Merch — Admin ${SITE_NAME}`, description: 'Kalkulator plano offset, potong kertas, dan merchandise.', noindex: true },
  '/admin/mesin': { title: `Biaya Mesin — Admin ${SITE_NAME}`, description: 'Perhitungan biaya operasi mesin, penyusutan, dan prioritas.', noindex: true },
  '/admin/plotter': { title: `Plotter & ICC — Admin ${SITE_NAME}`, description: 'Utilitas plotter, profil ICC warna, dan tag SPK.', noindex: true },
  '/admin/shift': { title: `Checklist Shift — Admin ${SITE_NAME}`, description: 'Checklist buka/tutup shift harian operasional studio.', noindex: true },
  '/admin/template-wa': { title: `Template WA — Admin ${SITE_NAME}`, description: 'Template balasan cepat WhatsApp untuk tim admin dan produksi.', noindex: true },
  '/admin/wa-parser': { title: `Parser Order WA — Admin ${SITE_NAME}`, description: 'Ekstrak draft pesanan terstruktur dari pesan WhatsApp.', noindex: true },
  '/admin/deadline': { title: `Radar Deadline — Admin ${SITE_NAME}`, description: 'Prioritas otomatis pesanan aktif berdasarkan sisa waktu menuju deadline.', noindex: true },
  '/admin/wa-broadcast': { title: `Broadcast WA — Admin ${SITE_NAME}`, description: 'Kirim pesan WhatsApp terjadwal dan terdeduplikasi lewat GoWA.', noindex: true },
  '/admin/wa-inbox': { title: `WA GoWA Live — Admin ${SITE_NAME}`, description: 'Inbox dan kirim pesan langsung melalui gateway WhatsApp GoWA.', noindex: true },
  '/admin/pesan': { title: `Pesan Pelanggan — Admin ${SITE_NAME}`, description: 'Kotak masuk dan percakapan pelanggan in.torma.', noindex: true },
  '/admin/notifikasi': { title: `Notifikasi — Admin ${SITE_NAME}`, description: 'Notifikasi operasional in.torma.', noindex: true },
};

const ADMIN_FALLBACK: RouteMeta = {
  title: `Admin — ${SITE_NAME}`,
  description: 'Konsol admin in.torma.',
  noindex: true,
};

function normalizePath(pathname: string): string {
  let path = (pathname || '/').split('?')[0].split('#')[0];
  if (!path.startsWith('/')) path = '/' + path;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path;
}

function cleanParam(raw: string): string {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Biarkan nilai mentah bila encoding tidak valid.
  }
  return value.trim().slice(0, 32).toUpperCase();
}

/**
 * Ambil metadata untuk pathname tertentu.
 * Rute dinamis (`/lacak/...`, `/nota/...`) dan halaman admin selalu noindex.
 */
export function getRouteMeta(pathname: string): RouteMeta {
  const path = normalizePath(pathname);

  if (path.startsWith('/lacak/')) {
    const code = cleanParam(path.slice('/lacak/'.length));
    return {
      title: `Lacak ${code || 'Pesanan'} — ${SITE_NAME}`,
      description: 'Pantau progres produksi pesanan in.torma Anda.',
      noindex: true,
    };
  }

  if (path.startsWith('/track/')) {
    return {
      title: `Status Pesanan — ${SITE_NAME}`,
      description: 'Pantau timeline produksi pesanan in.torma secara real-time melalui tautan tracking pribadi.',
      noindex: true,
    };
  }

  if (path.startsWith('/acc/')) {
    return {
      title: `Persetujuan Desain (ACC) — ${SITE_NAME}`,
      description: 'Tinjau mockup desain final, setujui cetak, atau ajukan revisi.',
      noindex: true,
    };
  }

  if (path.startsWith('/chat/')) {
    return {
      title: `Percakapan — ${SITE_NAME}`,
      description: 'Percakapan langsung dengan tim studio in.torma.',
      noindex: true,
    };
  }

  if (path.startsWith('/nota/')) {
    const code = cleanParam(path.slice('/nota/'.length));
    return {
      title: `Nota ${code || 'Pesanan'} — ${SITE_NAME}`,
      description: 'Nota pesanan in.torma.',
      noindex: true,
    };
  }

  const staticMeta = STATIC_ROUTES[path];
  if (staticMeta) return staticMeta;

  if (path === '/admin' || path.startsWith('/admin/')) {
    return ADMIN_ROUTES[path] ?? ADMIN_FALLBACK;
  }

  return NOT_FOUND_META;
}
