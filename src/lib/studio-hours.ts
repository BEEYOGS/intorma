/**
 * Helper jam operasional studio in.torma Singkawang (WIB / UTC+7).
 * Senin–Sabtu 08:00–17:00 WIB, Minggu tutup.
 */
export interface StudioScheduleDay {
  dayIndex: number; // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  label: string;
  openHour: number | null;
  closeHour: number | null;
}

export const SINGKAWANG_SCHEDULE: readonly StudioScheduleDay[] = [
  { dayIndex: 1, label: 'Senin', openHour: 8, closeHour: 17 },
  { dayIndex: 2, label: 'Selasa', openHour: 8, closeHour: 17 },
  { dayIndex: 3, label: 'Rabu', openHour: 8, closeHour: 17 },
  { dayIndex: 4, label: 'Kamis', openHour: 8, closeHour: 17 },
  { dayIndex: 5, label: 'Jumat', openHour: 8, closeHour: 17 },
  { dayIndex: 6, label: 'Sabtu', openHour: 8, closeHour: 17 },
  { dayIndex: 0, label: 'Minggu', openHour: null, closeHour: null },
];

export interface StudioStatus {
  isOpen: boolean;
  wibTimeLabel: string;
  dayLabel: string;
  statusText: string;
  nextOpenLabel: string;
}

function getWibParts(now: Date): { dayIndex: number; hour: number; minute: number } {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const wib = new Date(utcMs + 7 * 3_600_000);
  return {
    dayIndex: wib.getDay(),
    hour: wib.getHours(),
    minute: wib.getMinutes(),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getStudioStatus(now: Date = new Date()): StudioStatus {
  const { dayIndex, hour, minute } = getWibParts(now);
  const today = SINGKAWANG_SCHEDULE.find((d) => d.dayIndex === dayIndex)!;
  const wibTimeLabel = `${pad2(hour)}:${pad2(minute)} WIB`;
  const isOpen =
    today.openHour !== null &&
    today.closeHour !== null &&
    hour >= today.openHour &&
    hour < today.closeHour;

  if (isOpen) {
    return {
      isOpen: true,
      wibTimeLabel,
      dayLabel: today.label,
      statusText: `Buka sekarang · Tutup ${pad2(today.closeHour!)}:00 WIB`,
      nextOpenLabel: `Sedang beroperasi hingga ${pad2(today.closeHour!)}:00 WIB`,
    };
  }

  // Cari hari buka berikutnya
  if (today.openHour !== null && hour < today.openHour) {
    return {
      isOpen: false,
      wibTimeLabel,
      dayLabel: today.label,
      statusText: `Tutup · Buka hari ini pukul ${pad2(today.openHour)}:00 WIB`,
      nextOpenLabel: `Hari ini, ${pad2(today.openHour)}:00 WIB`,
    };
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const nextIdx = (dayIndex + offset) % 7;
    const nextDay = SINGKAWANG_SCHEDULE.find((d) => d.dayIndex === nextIdx)!;
    if (nextDay.openHour !== null) {
      const prefix = offset === 1 ? 'Besok' : nextDay.label;
      return {
        isOpen: false,
        wibTimeLabel,
        dayLabel: today.label,
        statusText: `Tutup · Buka ${prefix.toLowerCase()} pukul ${pad2(nextDay.openHour)}:00 WIB`,
        nextOpenLabel: `${prefix}, ${pad2(nextDay.openHour)}:00 WIB`,
      };
    }
  }

  return {
    isOpen: false,
    wibTimeLabel,
    dayLabel: today.label,
    statusText: 'Tutup sementara',
    nextOpenLabel: 'Senin, 08:00 WIB',
  };
}
