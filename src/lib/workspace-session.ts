import { ROLE_KEYS, ROLE_LABELS, ROLE_DESCRIPTIONS, type RoleKey, canUseCreativeTools, normalizeRole } from './rbac';

const WORKSPACE_KEY = 'intorma-admin-workspace';
const WORKSPACE_ROLES_KEY = 'intorma-admin-roles';

export type WorkspaceKey = RoleKey;

export interface WorkspaceOption {
  key: WorkspaceKey;
  label: string;
  description: string;
  href: string;
}

const WORKSPACE_HOME: Record<RoleKey, string> = {
  OWNER: '/admin/pemilik',
  ADMIN: '/admin',
  DESIGNER: '/admin/studio',
  // Sementara arahkan ke halaman operasional yang relevan sampai dashboard divisi ada.
  PRODUCTION: '/admin',
  INVENTORY_QC: '/admin/inventaris',
  FIELD_TEAM: '/admin/lapangan',
};

export function getWorkspaceHome(role: RoleKey): string {
  return WORKSPACE_HOME[role];
}

export function getActiveWorkspaceRole(): WorkspaceKey | null {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return null;
    const upper = raw.trim().toUpperCase();
    return (ROLE_KEYS as readonly string[]).includes(upper) ? (upper as RoleKey) : null;
  } catch {
    return null;
  }
}

export function setActiveWorkspaceRole(role: WorkspaceKey | null) {
  try {
    if (role) window.localStorage.setItem(WORKSPACE_KEY, role);
    else window.localStorage.removeItem(WORKSPACE_KEY);
  } catch {}
}

export function getServerWorkspaceRoles(): RoleKey[] {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_ROLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeRole).filter((r): r is RoleKey => Boolean(r));
  } catch {
    return [];
  }
}

export function setServerWorkspaceRoles(roles: string[] | null) {
  try {
    if (roles && roles.length > 0) {
      const normalized = roles.map(normalizeRole).filter((r): r is RoleKey => Boolean(r));
      window.localStorage.setItem(WORKSPACE_ROLES_KEY, JSON.stringify(normalized));
    } else {
      window.localStorage.removeItem(WORKSPACE_ROLES_KEY);
    }
  } catch {}
}

/**
 * Role efektif untuk UI.
 * Prioritas: workspace aktif (jika masih diizinkan) -> workspace pertama yang
 * diizinkan -> OWNER (compat).
 */
export function getEffectiveWorkspaceRole(): WorkspaceKey {
  const active = getActiveWorkspaceRole();
  const serverRoles = getServerWorkspaceRoles();
  const allowed = getAllowedWorkspaceRoles(serverRoles);
  if (active && (serverRoles.length === 0 || allowed.includes(active))) return active;
  return allowed[0] ?? 'OWNER';
}

/**
 * Workspace yang boleh dimasuki akun.
 *
 * - OWNER di server boleh membuka semua workspace divisi. Workspace hanya
 *   lensa UI (menu & istilah); izin data tetap berasal dari role server dan
 *   setiap API tetap dijaga server. Ini juga membuat pilihan divisi di
 *   halaman login berfungsi untuk akun admin lama (role server OWNER).
 * - Role lain hanya boleh membuka workspace yang benar-benar dimilikinya.
 *   Memilih "Owner" di UI tidak pernah memberi role OWNER.
 * - Tanpa role server (kompatibilitas admin lama) dianggap OWNER saja sampai
 *   `/api/admin/me` mengisi daftar role.
 */
export function getAllowedWorkspaceRoles(
  serverRoles: readonly RoleKey[] = getServerWorkspaceRoles(),
): RoleKey[] {
  if (serverRoles.length === 0) return ['OWNER'];
  if (serverRoles.includes('OWNER')) return [...ROLE_KEYS];
  const owned = new Set(serverRoles);
  return ROLE_KEYS.filter((role) => owned.has(role));
}

export type LoginWorkspaceDecision =
  | { status: 'enter'; role: WorkspaceKey; href: string }
  | { status: 'choose'; href: '/workspace' }
  | { status: 'denied'; selected: WorkspaceKey; allowed: WorkspaceKey[]; href: '/admin/login' };

/**
 * Tentukan tujuan setelah login berdasarkan divisi yang dipilih pengguna dan
 * role yang dikembalikan server.
 *
 * Pilihan divisi tidak pernah menjadi bukti akses: bila tidak cocok dengan
 * role akun, hasilnya `denied` agar halaman login menampilkan pesan jelas —
 * bukan diam-diam mengarahkan ke halaman Owner.
 */
export function resolveLoginWorkspace(
  selectedRole: WorkspaceKey | null,
  rawServerRoles: readonly (string | null | undefined)[],
): LoginWorkspaceDecision {
  const serverRoles = rawServerRoles
    .map((role) => normalizeRole(role))
    .filter((role): role is RoleKey => Boolean(role));
  const allowed = getAllowedWorkspaceRoles(serverRoles);
  if (selectedRole) {
    if (!allowed.includes(selectedRole)) {
      return { status: 'denied', selected: selectedRole, allowed, href: '/admin/login' };
    }
    return { status: 'enter', role: selectedRole, href: getWorkspaceHome(selectedRole) };
  }
  // Setup awal/bootstrap tidak menampilkan pilihan divisi.
  if (serverRoles.length === 1) {
    return { status: 'enter', role: serverRoles[0], href: getWorkspaceHome(serverRoles[0]) };
  }
  if (serverRoles.length > 1) {
    return { status: 'choose', href: '/workspace' };
  }
  return { status: 'enter', role: 'OWNER', href: getWorkspaceHome('OWNER') };
}

export function getAvailableWorkspaces(roles?: readonly RoleKey[]): WorkspaceOption[] {
  const source = roles && roles.length > 0 ? roles : getAllowedWorkspaceRoles();
  const unique = ROLE_KEYS.filter((r) => source.includes(r));
  return unique.map((key) => ({
    key,
    label: ROLE_LABELS[key],
    description: ROLE_DESCRIPTIONS[key],
    href: getWorkspaceHome(key),
  }));
}

export function canRoleUseCreativeTools(role: RoleKey): boolean {
  return canUseCreativeTools([role]);
}

/**
 * Akses menu tingkat UI per role. Server tetap sumber kebenaran untuk API.
 * Tujuannya menyembunyikan modul yang jelas tidak relevan, bukan memberi izin baru.
 */
const OWNER_ONLY_NAV = new Set(['owner', 'settings', 'system', 'vendors', 'procurement', 'promos', 'milestone-200', 'autopilot', 'engine', 'keuangan', 'target', 'wa-broadcast', 'wa-inbox']);
const CREATIVE_NAV = new Set(['core-engine', 'tools', 'stiker', 'batch', 'gambar', 'data', 'qr', 'physics']);
const ADMINISTRATIVE_NAV = new Set(['orders', 'messages', 'payments', 'inventory', 'customers', 'notifications', 'analytics', 'calendar', 'services', 'promos', 'reviews', 'settings', 'kasir', 'hpp', 'grosir', 'imposisi', 'sablon-uv', 'signage-pro', 'kalkulator-teknis', 'katalog-cetak', 'kertas', 'mesin', 'plotter', 'shift', 'template-wa', 'wa-parser', 'deadline']);

export function canAccessNavKey(role: RoleKey, key: string): boolean {
  if (key === 'absen') return true;
  if (CREATIVE_NAV.has(key)) return canRoleUseCreativeTools(role);
  if (role === 'OWNER') return true;
  if (OWNER_ONLY_NAV.has(key)) return false;
  if (role === 'ADMIN') return ADMINISTRATIVE_NAV.has(key) || key === 'studio' || key === 'field';
  if (role === 'DESIGNER') return ['studio', 'core-engine', 'tools', 'stiker', 'batch', 'gambar', 'data', 'qr', 'physics', 'orders', 'messages'].includes(key);
  if (role === 'PRODUCTION') return ['orders', 'messages', 'inventory', 'notifications', 'kasir', 'imposisi', 'sablon-uv', 'signage-pro', 'kalkulator-teknis', 'kertas', 'mesin', 'plotter', 'shift', 'deadline'].includes(key);
  if (role === 'INVENTORY_QC') return ['inventory', 'orders', 'messages', 'notifications', 'payments', 'kasir', 'shift'].includes(key);
  if (role === 'FIELD_TEAM') return ['field', 'messages', 'notifications'].includes(key);
  return false;
}
