/**
 * Fondasi RBAC (Phase 1 roadmap PMS).
 *
 * Role berasal dari server/database. Konstanta ini hanya definisi stabil
 * untuk dipakai UI + server; tidak memberi akses dengan sendirinya.
 */

export const ROLE_KEYS = ['OWNER', 'ADMIN', 'DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export const ROLE_LABELS: Record<RoleKey, string> = {
  OWNER: 'Owner / Pemilik',
  ADMIN: 'Admin',
  DESIGNER: 'Desainer',
  PRODUCTION: 'Produksi',
  INVENTORY_QC: 'Stok & QC',
  FIELD_TEAM: 'Tim Lapangan',
};

export const ROLE_DESCRIPTIONS: Record<RoleKey, string> = {
  OWNER: 'Kontrol keseluruhan, konfigurasi, user, laporan, dan semua tools.',
  ADMIN: 'Administrasi order, nota, pembayaran, pelanggan, dan koordinasi proses.',
  DESIGNER: 'Tools desain, data pelanggan terkait, persiapan file, dan pengajuan SPK.',
  PRODUCTION: 'Antrean produksi, instruksi kerja, pengerjaan, dan hasil cetak.',
  INVENTORY_QC: 'Persediaan bahan, penerimaan hasil, QC, barang siap ambil, dan pengambilan.',
  FIELD_TEAM: 'Tugas antar dan pasang lapangan, catatan lokasi, dan bukti serah terima.',
};

export type PermissionKey =
  | 'dashboard:own'
  | 'dashboard:all'
  | 'tools:creative'
  | 'spk:draft'
  | 'spk:submit'
  | 'order:review'
  | 'payment:confirm'
  | 'design:final_check'
  | 'production:view_queue'
  | 'production:update'
  | 'inventory:manage'
  | 'qc:manage'
  | 'pickup:manage'
  | 'field:view'
  | 'field:update'
  | 'whatsapp:send'
  | 'reviews:manage'
  | 'customers:followup'
  | 'users:manage'
  | 'settings:manage'
  | 'config:view'
  | 'config:draft'
  | 'config:publish'
  | 'config:approve_critical'
  | 'config:rollback'
  | 'billing:collect'
  | 'hr:manage'
  | 'wage_rules:manage'
  | 'payroll:view_own'
  | 'payroll:view_all'
  | 'payroll:manage'
  | 'payroll:approve';

const ALL: readonly PermissionKey[] = [
  'dashboard:own',
  'dashboard:all',
  'tools:creative',
  'spk:draft',
  'spk:submit',
  'order:review',
  'payment:confirm',
  'design:final_check',
  'production:view_queue',
  'production:update',
  'inventory:manage',
  'qc:manage',
  'pickup:manage',
  'field:view',
  'field:update',
  'whatsapp:send',
  'reviews:manage',
  'customers:followup',
  'users:manage',
  'settings:manage',
  'config:view',
  'config:draft',
  'config:publish',
  'config:approve_critical',
  'config:rollback',
  'billing:collect',
  'hr:manage',
  'wage_rules:manage',
  'payroll:view_own',
  'payroll:view_all',
  'payroll:manage',
  'payroll:approve',
];

export const ROLE_PERMISSIONS: Record<RoleKey, readonly PermissionKey[]> = {
  OWNER: ALL,
  ADMIN: [
    'dashboard:own',
    'order:review',
    'payment:confirm',
    'production:view_queue',
    'field:view',
    'field:update',
    'whatsapp:send',
    'reviews:manage',
    'customers:followup',
    'payroll:view_own',
  ],
  DESIGNER: [
    'dashboard:own',
    'tools:creative',
    'spk:draft',
    'spk:submit',
    'design:final_check',
    'production:view_queue',
    'payroll:view_own',
  ],
  PRODUCTION: ['dashboard:own', 'production:view_queue', 'production:update', 'payroll:view_own'],
  INVENTORY_QC: [
    'dashboard:own',
    'production:view_queue',
    'inventory:manage',
    'qc:manage',
    'pickup:manage',
    'whatsapp:send',
    'payroll:view_own',
  ],
  FIELD_TEAM: ['dashboard:own', 'field:view', 'field:update', 'payroll:view_own'],
};

export function isRoleKey(value: unknown): value is RoleKey {
  return typeof value === 'string' && (ROLE_KEYS as readonly string[]).includes(value);
}

export function roleHasPermission(role: RoleKey, permission: PermissionKey): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function rolesHavePermission(roles: readonly RoleKey[], permission: PermissionKey): boolean {
  return roles.some((r) => roleHasPermission(r, permission));
}

export function getPermissionsForRoles(roles: readonly (RoleKey | string)[]): PermissionKey[] {
  const normalized = roles
    .map((r) => normalizeRole(r))
    .filter((r): r is RoleKey => Boolean(r));
  const set = new Set<PermissionKey>();
  for (const role of normalized) {
    for (const p of ROLE_PERMISSIONS[role]) set.add(p);
  }
  return Array.from(set);
}

/** Normalisasi role legacy (admin token lama / string bebas) ke RoleKey. */
export function normalizeRole(value: unknown): RoleKey | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (isRoleKey(upper)) return upper;
  if (upper === 'ADMIN' || upper === 'STAFF') return 'ADMIN';
  if (upper === 'OWNER' || upper === 'PEMILIK') return 'OWNER';
  return null;
}

/** Akses tools kreatif dibatasi Owner + Desainer. */
export function canUseCreativeTools(roles: readonly RoleKey[]): boolean {
  return rolesHavePermission(roles, 'tools:creative');
}
