/**
 * Validasi pencatatan pengambilan parsial & final.
 *
 * Setiap pengambilan (pickup) mencatat total, diserahkan, sisa. Modul ini
 * memvalidasi konsistensi: diserahkan <= total, sisa = total - diserahkan,
 * dan final bila sisa = 0.
 */

export interface CatatanPickup {
  total: number;
  diserahkan: number;
  sisa: number;
  final: boolean;
}

export interface HasilValidasiPickup {
  ok: boolean;
  errors: string[];
}

export function validasiPickup(c: CatatanPickup): HasilValidasiPickup {
  const errors: string[] = [];
  if (!Number.isFinite(c.total) || c.total < 0) errors.push('total tidak valid');
  if (!Number.isFinite(c.diserahkan) || c.diserahkan < 0) errors.push('diserahkan tidak valid');
  if (!Number.isFinite(c.sisa) || c.sisa < 0) errors.push('sisa tidak valid');
  if (c.diserahkan > c.total) errors.push('diserahkan melebihi total');
  if (Math.abs(c.sisa - (c.total - c.diserahkan)) > 1e-9) errors.push('sisa != total - diserahkan');
  if (c.final !== (c.sisa === 0)) errors.push('flag final tidak konsisten dengan sisa');
  return { ok: errors.length === 0, errors };
}

export function ringkasPickup(c: CatatanPickup): string {
  return `pickup ${c.diserahkan}/${c.total} (sisa ${c.sisa})${c.final ? ' FINAL' : ''}`;
}
