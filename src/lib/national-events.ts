/**
 * Kalender acara nasional & momen kampanye Indonesia 2026.
 * Tanggal hari raya keagamaan bersifat perkiraan dan dapat bergeser
 * mengikuti keputusan pemerintah; tanggal nasional tetap setiap tahun.
 */
export type NationalEventType = 'libur-nasional' | 'hari-nasional' | 'hari-agama' | 'momen-komersial';

export interface NationalEvent {
  id: string;
  name: string;
  date: string;
  type: NationalEventType;
  lead_days: number;
  angle: string;
  note?: string;
}

export const EVENT_TYPE_META: Record<
  NationalEventType,
  { label: string; className: string }
> = {
  'libur-nasional': {
    label: 'Libur nasional',
    className: 'border-[var(--danger)]/30 bg-[var(--danger)]/10 text-[var(--danger-fg)]',
  },
  'hari-nasional': {
    label: 'Hari nasional',
    className: 'border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]',
  },
  'hari-agama': {
    label: 'Hari besar agama',
    className: 'border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]',
  },
  'momen-komersial': {
    label: 'Momen kampanye',
    className: 'border-[var(--warning)]/30 bg-[var(--warning)]/10 text-[var(--warning-fg)]',
  },
};

export const NATIONAL_EVENTS_2026: NationalEvent[] = [
  { id: 'tahun-baru', name: 'Tahun Baru 2026', date: '2026-01-01', type: 'libur-nasional', lead_days: 21, angle: 'Resolusi bisnis, paket branding awal tahun, diskon renewal.' },
  { id: 'isra-mikraj', name: 'Isra Mikraj', date: '2026-01-16', type: 'hari-agama', lead_days: 14, angle: 'Ucapan brand, konten edukasi, spanduk masjid.' },
  { id: 'imlek', name: 'Tahun Baru Imlek 2577', date: '2026-02-17', type: 'libur-nasional', lead_days: 30, angle: 'Parsel, backdrop merah-emas, banner toko, kartu ucapan.' },
  { id: 'ramadan', name: 'Awal Ramadan 1447 H', date: '2026-02-18', type: 'hari-agama', lead_days: 35, angle: 'Paket Ramadan, menu buka puasa, spanduk masjid, hampers.' },
  { id: 'nyepi', name: 'Hari Raya Nyepi', date: '2026-03-19', type: 'libur-nasional', lead_days: 21, angle: 'Ogoh-ogoh, pesan tenang, konten budaya Bali.' },
  { id: 'idulfitri', name: 'Idulfitri 1447 H', date: '2026-03-20', type: 'libur-nasional', lead_days: 45, angle: 'Kartu ucapan, backdrop keluarga, hampers, banner THR, promo Lebaran.' },
  { id: 'wafat-isa', name: 'Wafat Isa Almasih', date: '2026-04-03', type: 'libur-nasional', lead_days: 14, angle: 'Kartu Paskah, dekorasi gereja, konten refleksi.' },
  { id: 'kartini', name: 'Hari Kartini', date: '2026-04-21', type: 'hari-nasional', lead_days: 21, angle: 'Women-led business, profil karyawan, promo komunitas perempuan.' },
  { id: 'buruh', name: 'Hari Buruh Internasional', date: '2026-05-01', type: 'libur-nasional', lead_days: 14, angle: 'Apresiasi tim, rekrutmen, konten behind the scene.' },
  { id: 'hardiknas', name: 'Hari Pendidikan Nasional', date: '2026-05-02', type: 'hari-nasional', lead_days: 21, angle: 'Sekolah, kampus, seminar, spanduk wisuda.' },
  { id: 'kenaikan-isa', name: 'Kenaikan Isa Almasih', date: '2026-05-14', type: 'libur-nasional', lead_days: 14, angle: 'Kartu gereja, konten ucapan.' },
  { id: 'kebangkitan', name: 'Hari Kebangkitan Nasional', date: '2026-05-20', type: 'hari-nasional', lead_days: 21, angle: 'Semangat usaha lokal, kolaborasi UMKM, promo produk Indonesia.' },
  { id: 'iduladha', name: 'Iduladha 1447 H', date: '2026-05-27', type: 'libur-nasional', lead_days: 30, angle: 'Kartu kurban, banner masjid, paket dokumentasi.' },
  { id: 'waisak', name: 'Hari Raya Waisak', date: '2026-05-31', type: 'libur-nasional', lead_days: 21, angle: 'Konten vihara, ucapan, dekorasi perayaan.' },
  { id: 'pancasila', name: 'Hari Lahir Pancasila', date: '2026-06-01', type: 'libur-nasional', lead_days: 21, angle: 'Kampanye nilai kebangsaan, spanduk upacara, konten edukasi.' },
  { id: 'tahun-baru-islam', name: 'Tahun Baru Islam 1448 H', date: '2026-06-16', type: 'hari-agama', lead_days: 21, angle: 'Ucapan, konten muharram, spanduk masjid.' },
  { id: 'keluarga', name: 'Hari Keluarga Nasional', date: '2026-06-29', type: 'hari-nasional', lead_days: 21, angle: 'Paket foto keluarga, promo reuni, konten parenting.' },
  { id: 'hut-ri', name: 'HUT ke-81 Republik Indonesia', date: '2026-08-17', type: 'libur-nasional', lead_days: 45, angle: 'Spanduk 17-an, kaos komunitas, dekorasi RT/RW, promo kemerdekaan.' },
  { id: 'maulid', name: 'Maulid Nabi Muhammad SAW', date: '2026-08-25', type: 'hari-agama', lead_days: 30, angle: 'Spanduk maulid, kartu ucapan, konten masjid.' },
  { id: 'kesaktian', name: 'Hari Kesaktian Pancasila', date: '2026-10-01', type: 'hari-nasional', lead_days: 14, angle: 'Konten sejarah, spanduk upacara.' },
  { id: 'santri', name: 'Hari Santri Nasional', date: '2026-10-22', type: 'hari-nasional', lead_days: 21, angle: 'Pesantren, banner haflah, merchandise komunitas.' },
  { id: 'sumpah-pemuda', name: 'Hari Sumpah Pemuda', date: '2026-10-28', type: 'hari-nasional', lead_days: 21, angle: 'Konten pemuda, kolaborasi komunitas, promo event kampus.' },
  { id: 'pahlawan', name: 'Hari Pahlawan', date: '2026-11-10', type: 'hari-nasional', lead_days: 21, angle: 'Konten apresiasi, spanduk upacara, edukasi sejarah.' },
  { id: 'guru', name: 'Hari Guru Nasional', date: '2026-11-25', type: 'hari-nasional', lead_days: 21, angle: 'Sekolah, kartu ucapan, seminar pendidikan, merchandise guru.' },
  { id: 'harbolnas', name: 'Harbolnas 12.12', date: '2026-12-12', type: 'momen-komersial', lead_days: 30, angle: 'Diskon online, banner marketplace, paket bundling, countdown.' },
  { id: 'ibu', name: 'Hari Ibu', date: '2026-12-22', type: 'hari-nasional', lead_days: 30, angle: 'Kartu ucapan, hampers, promo keluarga, konten ibu.' },
  { id: 'natal', name: 'Hari Raya Natal', date: '2026-12-25', type: 'libur-nasional', lead_days: 30, angle: 'Kartu Natal, dekorasi gereja, paket akhir tahun.' },
  { id: 'akhir-tahun', name: 'Malam Tahun Baru', date: '2026-12-31', type: 'momen-komersial', lead_days: 30, angle: 'Promo akhir tahun, refleksi bisnis, countdown, paket 2027.' },
];

export const EVENT_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

function dayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function eventDate(event: NationalEvent): Date {
  return new Date(event.date + 'T00:00:00');
}

export function eventCampaignStart(event: NationalEvent): Date {
  const date = eventDate(event);
  date.setDate(date.getDate() - event.lead_days);
  return date;
}

export function daysUntil(event: NationalEvent, now = new Date()): number {
  return Math.round((dayStart(eventDate(event)) - dayStart(now)) / 86_400_000);
}

export function eventCampaignStatus(
  event: NationalEvent,
  now = new Date(),
): 'panas' | 'siapkan' | 'jauh' | 'selesai' {
  const days = daysUntil(event, now);
  if (days < 0) return 'selesai';
  if (days <= 14) return 'panas';
  if (days <= event.lead_days) return 'siapkan';
  return 'jauh';
}

export function upcomingEvents(now = new Date(), windowDays = 60): NationalEvent[] {
  return NATIONAL_EVENTS_2026.filter((event) => {
    const days = daysUntil(event, now);
    return days >= 0 && days <= windowDays;
  }).sort((a, b) => eventDate(a).getTime() - eventDate(b).getTime());
}

export function eventPreparationAlerts(now = new Date()): NationalEvent[] {
  return NATIONAL_EVENTS_2026.filter((event) => {
    const days = daysUntil(event, now);
    return days >= 0 && days <= event.lead_days;
  }).sort((a, b) => daysUntil(a, now) - daysUntil(b, now));
}

export function eventsForMonth(month: number): NationalEvent[] {
  return NATIONAL_EVENTS_2026.filter((event) => eventDate(event).getMonth() === month).sort(
    (a, b) => eventDate(a).getTime() - eventDate(b).getTime(),
  );
}

export function formatEventDate(event: NationalEvent): string {
  return eventDate(event).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
