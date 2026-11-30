// Warna status sengaja dibedakan supaya tahap pesanan mudah dibaca sekilas.
// Merah hanya dipakai untuk "batal"; warna lain memakai padanan yang lebih tenang.
export const STATUSES = ["menunggu", "dikerjakan", "revisi", "selesai", "batal"] as const;
export type Status = (typeof STATUSES)[number];
export type StatusIconName = "clock" | "brush" | "rotate" | "check" | "ban";

export const STATUS_META: Record<
  Status,
  {
    label: string;
    short: string;
    color: string;
    /** Warna teks di atas kertas putih (nota HTML dan PDF). */
    printColor: string;
    soft: string;
    icon: StatusIconName;
    wa: (code: string, name: string) => string;
  }
> = {
  menunggu: {
    label: "Menunggu konfirmasi",
    short: "Menunggu",
    color: "#a1a1aa",
    printColor: "#52525b",
    soft: "rgba(161, 161, 170, 0.13)",
    icon: "clock",
    wa: (c, n) => `Halo ${n}, pesananmu ${c} sudah kami terima. Kami cek brief-nya dulu, lalu kabari soal harga dan jadwal.`,
  },
  dikerjakan: {
    label: "Sedang dikerjakan",
    short: "Dikerjakan",
    color: "#3291ff",
    printColor: "#1d4ed8",
    soft: "rgba(0, 112, 243, 0.14)",
    icon: "brush",
    wa: (c, n) => `Halo ${n}, pesanan ${c} sekarang sedang dikerjakan.`,
  },
  revisi: {
    label: "Revisi",
    short: "Revisi",
    color: "#c7c7c7",
    printColor: "#3f3f46",
    soft: "rgba(199, 199, 199, 0.14)",
    icon: "rotate",
    wa: (c, n) => `Halo ${n}, pesanan ${c} masuk tahap revisi. Kami lanjutkan sesuai catatanmu.`,
  },
  selesai: {
    label: "Selesai",
    short: "Selesai",
    color: "#ffffff",
    printColor: "#171717",
    soft: "rgba(255, 255, 255, 0.10)",
    icon: "check",
    wa: (c, n) => `Halo ${n}, pesanan ${c} sudah selesai. File final dikirim lewat chat ini.`,
  },
  batal: {
    label: "Dibatalkan",
    short: "Batal",
    color: "#ef4444",
    printColor: "#b91c1c",
    soft: "rgba(239, 68, 68, 0.14)",
    icon: "ban",
    wa: (c, n) => `Halo ${n}, pesanan ${c} dibatalkan. Kalau ini keliru, balas chat ini.`,
  },
};

export const isStatus = (s: string): s is Status => (STATUSES as readonly string[]).includes(s);

export const asStatus = (s: string): Status => (isStatus(s) ? s : "menunggu");

/** Transisi lanjutan yang diizinkan. Sumber tunggal untuk UI dan server action. */
export const NEXT_STATUS: Record<Status, readonly Status[]> = {
  menunggu: ["dikerjakan", "batal"],
  dikerjakan: ["selesai", "revisi"],
  revisi: ["dikerjakan", "selesai"],
  selesai: ["dikerjakan"],
  batal: ["menunggu"],
};

/**
 * Validasi transisi dipakai ulang oleh aksi cepat, editor penuh, bulk update,
 * dan board. Status yang tidak berubah sengaja diizinkan supaya edit catatan,
 * harga, atau pembayaran tidak tertolak.
 */
export function canTransition(from: string, to: string): boolean {
  if (!isStatus(from) || !isStatus(to)) return false;
  return from === to || NEXT_STATUS[from].includes(to);
}

/** Opsi yang boleh dipilih untuk suatu status saat ini (termasuk status itu sendiri). */
export function allowedStatuses(current: string): readonly Status[] {
  if (!isStatus(current)) return STATUSES;
  return [current, ...NEXT_STATUS[current].filter((status) => status !== current)];
}
