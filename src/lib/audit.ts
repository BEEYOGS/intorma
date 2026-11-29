import { sql } from "./db";

/** Actor eksplisit untuk aksi tanpa sesi admin (webhook, cron, auth, pelanggan). */
export const AUDIT_ACTORS = {
  admin: "admin",
  auth: "system:auth",
  gateway: "system:gateway",
  midtrans: "system:midtrans",
  cron: "system:cron",
  unknown: "anonymous",
} as const;

export function customerActor(id: number | string): string {
  return `customer:${id}`;
}

export async function audit(
  action: string,
  entity: string,
  entityId?: string | number | null,
  meta?: Record<string, unknown>,
  actor: string = AUDIT_ACTORS.admin,
): Promise<void> {
  try {
    await sql`
      insert into audit_log (actor, action, entity, entity_id, meta)
      values (${actor}, ${action}, ${entity}, ${entityId == null ? null : String(entityId)}, ${meta ? JSON.stringify(meta) : null}::jsonb)
    `;
  } catch (error) {
    console.warn("[audit] gagal mencatat:", error);
  }
}
