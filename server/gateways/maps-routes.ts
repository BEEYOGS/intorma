/**
 * Adapter Google Maps Routes API (`rekomendasi-api-in-torma.md` §3).
 *
 * Prinsip jujur:
 * - Menghitung jarak garis lurus Haversine lokal untuk referensi awal (selalu bertanda `estimateOnly: true`).
 * - Memanggil Google Routes API `computeRoutes` sungguhan hanya saat `GOOGLE_MAPS_API_KEY` tersedia.
 * - Tidak pernah menganggap estimasi rute sebagai jaminan waktu tiba.
 */
const ROUTES_API_ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RouteEstimateResult {
  ok: boolean;
  unconfigured?: boolean;
  estimateOnly: boolean;
  distanceKm: number;
  durationMinutes: number | null;
  straightLineKm: number;
  provider: 'google_maps_routes' | 'haversine-local';
  note: string;
  error?: string;
}

export function isValidLatLng(p: LatLngPoint): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lng >= -180 &&
    p.lng <= 180
  );
}

/** Jarak garis lurus bumi (km) menggunakan rumus Haversine. */
export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))) * 100) / 100;
}

export async function computeFieldRoute(
  origin: LatLngPoint,
  destination: LatLngPoint,
): Promise<RouteEstimateResult> {
  if (!isValidLatLng(origin) || !isValidLatLng(destination)) {
    return {
      ok: false,
      estimateOnly: true,
      distanceKm: 0,
      durationMinutes: null,
      straightLineKm: 0,
      provider: 'haversine-local',
      note: 'Koordinat asal atau tujuan tidak valid.',
      error: 'Koordinat asal atau tujuan tidak valid.',
    };
  }
  const straightLineKm = haversineDistanceKm(origin, destination);
  const apiKey = (process.env.GOOGLE_MAPS_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      unconfigured: true,
      estimateOnly: true,
      distanceKm: straightLineKm,
      durationMinutes: null,
      straightLineKm,
      provider: 'haversine-local',
      note: 'Jarak garis lurus (estimasi lokal). Isi GOOGLE_MAPS_API_KEY untuk jarak jalan & ETA Google Routes.',
      error: 'GOOGLE_MAPS_API_KEY belum dikonfigurasi di server.',
    };
  }

  try {
    const response = await fetch(ROUTES_API_ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
        destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
        travelMode: 'DRIVE',
      }),
      signal: AbortSignal.timeout(6000),
    });
    const payload = (await response.json().catch(() => null)) as {
      routes?: Array<{ distanceMeters?: number; duration?: string }>;
      error?: { message?: string };
    } | null;
    const route = payload?.routes?.[0];
    if (!response.ok || !route) {
      return {
        ok: false,
        estimateOnly: true,
        distanceKm: straightLineKm,
        durationMinutes: null,
        straightLineKm,
        provider: 'google_maps_routes',
        note: 'Google Routes gagal; gunakan jarak garis lurus hanya sebagai perkiraan.',
        error: payload?.error?.message || `Google Routes HTTP ${response.status}.`,
      };
    }
    const distanceKm = Math.round(((Number(route.distanceMeters ?? 0) || 0) / 1000) * 100) / 100;
    const durationSec = Number(String(route.duration ?? '').replace(/s$/i, '')) || 0;
    return {
      ok: true,
      estimateOnly: true,
      distanceKm,
      durationMinutes: durationSec > 0 ? Math.max(1, Math.round(durationSec / 60)) : null,
      straightLineKm,
      provider: 'google_maps_routes',
      note: 'Estimasi rute berkendara (bukan jaminan waktu tiba).',
    };
  } catch (error) {
    return {
      ok: false,
      estimateOnly: true,
      distanceKm: straightLineKm,
      durationMinutes: null,
      straightLineKm,
      provider: 'google_maps_routes',
      note: 'Gagal menghubungi Google Routes.',
      error: error instanceof Error ? error.message : 'Gagal menghubungi Google Routes.',
    };
  }
}
