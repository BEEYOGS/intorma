/**
 * Matriks izin admin. Role lama `operator` sengaja tetap diberi izin operasional
 * penuh agar akun produksi yang sudah ada tidak terkunci. Aksi berisiko
 * (akun, pengaturan pembayaran, penghapusan pesanan/layanan) hanya untuk owner.
 */

export const ADMIN_ROLES = [
  "owner",
  "admin",
  "operator",
  "cs",
  "designer",
  "production",
  "finance",
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: "Owner / Super Admin",
  admin: "Admin",
  operator: "Operator (legacy)",
  cs: "Customer Service",
  designer: "Desainer",
  production: "Produksi",
  finance: "Keuangan",
};

export const ADMIN_PERMISSIONS = [
  "accounts.manage",
  "orders.update",
  "orders.delete",
  "catalog.manage",
  "catalog.delete",
  "promos.manage",
  "promos.delete",
  "reviews.moderate",
  "settings.manage",
  "finance.manage",
  "reminders.manage",
  "reports.export",
  // Akses ke console maintenance intorma.dev: owner saja (wildcard owner).
  "dev.console",
] as const;

export type Permission = (typeof ADMIN_PERMISSIONS)[number];

const PERMISSIONS = {
  admin: [
    "orders.update",
    "catalog.manage",
    "promos.manage",
    "promos.delete",
    "reviews.moderate",
    "finance.manage",
    "reminders.manage",
    "reports.export",
  ],
  operator: [
    "orders.update",
    "catalog.manage",
    "promos.manage",
    "promos.delete",
    "reviews.moderate",
    "finance.manage",
    "reminders.manage",
    "reports.export",
  ],
  cs: ["orders.update", "reviews.moderate", "reports.export"],
  designer: ["orders.update"],
  production: ["orders.update"],
  finance: ["finance.manage", "orders.update", "reports.export"],
  // Sengaja tidak ada: dev.console memberi akses eksekusi kode lewat OpenCode.
} satisfies Record<Exclude<AdminRole, "owner">, readonly Permission[]>;

const ROLE_PERMISSIONS: Record<Exclude<AdminRole, "owner">, ReadonlySet<Permission>> = {
  admin: new Set(PERMISSIONS.admin),
  operator: new Set(PERMISSIONS.operator),
  cs: new Set(PERMISSIONS.cs),
  designer: new Set(PERMISSIONS.designer),
  production: new Set(PERMISSIONS.production),
  finance: new Set(PERMISSIONS.finance),
};

/** Role dari database dinormalisasi; nama lama tetap diterima. */
export function normalizeAdminRole(role: string | null | undefined): AdminRole | null {
  const value = role?.trim().toLowerCase() ?? "";
  if (!value) return null;
  if (value === "super_admin" || value === "superadmin" || value === "super-admin") return "owner";
  return (ADMIN_ROLES as readonly string[]).includes(value) ? (value as AdminRole) : null;
}

export function can(role: string | null | undefined, permission: Permission): boolean {
  const normalized = normalizeAdminRole(role);
  if (!normalized) return false;
  if (normalized === "owner") return true;
  return ROLE_PERMISSIONS[normalized].has(permission);
}

export function permissionsFor(role: string | null | undefined): Permission[] {
  const normalized = normalizeAdminRole(role);
  if (!normalized) return [];
  if (normalized === "owner") return [...ADMIN_PERMISSIONS];
  return [...ROLE_PERMISSIONS[normalized]];
}
