/**
 * Production Load Scheduler — deteksi utilisasi & bottleneck per stasiun mesin studio.
 */
export type MachineStation = 'large_format' | 'laser_a3' | 'plotter' | 'heat_press' | 'finishing';

export interface StationLoadInput {
  station: MachineStation;
  queuedMinutes: number;
  dailyCapacityMinutes: number;
}

export interface StationLoadResult {
  station: MachineStation;
  label: string;
  queuedMinutes: number;
  dailyCapacityMinutes: number;
  utilizationPercent: number;
  daysBacklog: number;
  status: 'LANCAR' | 'PADAT' | 'BOTTLENECK';
}

const STATION_LABELS: Record<MachineStation, string> = {
  large_format: 'Large Format (Flexi/Outdoor)',
  laser_a3: 'Digital Press A3+ (Kertas/Stiker)',
  plotter: 'Cutting Plotter (Kiss/Die Cut)',
  heat_press: 'Heat Press (Sublim/DTF/Mug)',
  finishing: 'Finishing & Packing',
};

export function scheduleProductionLoad(loads: StationLoadInput[]): {
  stations: StationLoadResult[];
  bottleneck: StationLoadResult | null;
  avgUtilizationPercent: number;
} {
  const stations: StationLoadResult[] = loads.map((item) => {
    const cap = Math.max(30, Number(item.dailyCapacityMinutes) || 480);
    const queued = Math.max(0, Number(item.queuedMinutes) || 0);
    const utilizationPercent = Math.round((queued / cap) * 100);
    const daysBacklog = Number((queued / cap).toFixed(2));
    const status = utilizationPercent >= 120 ? 'BOTTLENECK' : utilizationPercent >= 80 ? 'PADAT' : 'LANCAR';
    return {
      station: item.station,
      label: STATION_LABELS[item.station],
      queuedMinutes: queued,
      dailyCapacityMinutes: cap,
      utilizationPercent,
      daysBacklog,
      status,
    };
  });

  const sorted = [...stations].sort((a, b) => b.utilizationPercent - a.utilizationPercent);
  const bottleneck = sorted[0]?.status === 'BOTTLENECK' ? sorted[0] : null;
  const avgUtilizationPercent = stations.length
    ? Math.round(stations.reduce((s, r) => s + r.utilizationPercent, 0) / stations.length)
    : 0;

  return { stations, bottleneck, avgUtilizationPercent };
}
