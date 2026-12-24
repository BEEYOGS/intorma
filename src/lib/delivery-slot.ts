/**
 * Generator slot jadwal ambil di studio / antar kurir Singkawang (WIB).
 */
export interface DeliverySlot {
  id: string;
  label: string;
  window: string;
  available: boolean;
}

export function getDeliverySlotsForHour(currentWibHour: number): DeliverySlot[] {
  return [
    { id: 'pagi', label: 'Sesi Pagi', window: '08:30 – 11:30 WIB', available: currentWibHour < 10 },
    { id: 'siang', label: 'Sesi Siang', window: '12:00 – 14:30 WIB', available: currentWibHour < 13 },
    { id: 'sore', label: 'Sesi Sore', window: '15:00 – 17:00 WIB', available: currentWibHour < 16 },
  ];
}
