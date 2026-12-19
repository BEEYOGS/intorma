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
 * Prioritas: workspace aktif (jika masih diizinkan) -> role server pertama -> OWNER (compat).
 */
export function getEffectiveWorkspaceRole(): WorkspaceKey {
  const active = getActiveWorkspaceRole();
  const serverRoles = getServerWorkspaceRoles();
  if (active && (serverRoles.length === 0 || serverRoles.includes(active))) return active;
  if (serverRoles.length > 0) return serverRoles[0];
  return 'OWNER';
}

/** Role yang diizinkan server untuk akun ini (fallback OWNER untuk admin lama). */
export function getAllowedWorkspaceRoles(): RoleKey[] {
  const serverRoles = getServerWorkspaceRoles();
  return serverRoles.length > 0 ? serverRoles : ['OWNER'];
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
const OWNER_ONLY_NAV = new Set(['owner', 'settings', 'system', 'vendors', 'procurement', 'promos']);
const CREATIVE_NAV = new Set(['tools', 'stiker', 'gambar', 'data', 'qr', 'physics']);
const ADMINISTRATIVE_NAV = new Set(['orders', 'messages', 'payments', 'inventory', 'customers', 'notifications', 'analytics', 'calendar', 'services', 'promos', 'reviews', 'settings']);

export function canAccessNavKey(role: RoleKey, key: string): boolean {
  if (CREATIVE_NAV.has(key)) return canRoleUseCreativeTools(role);
  if (role === 'OWNER') return true;
  if (OWNER_ONLY_NAV.has(key)) return false;
  if (role === 'ADMIN') return ADMINISTRATIVE_NAV.has(key) || key === 'studio' || key === 'field';
  if (role === 'DESIGNER') return ['studio', 'tools', 'stiker', 'gambar', 'data', 'qr', 'physics', 'orders', 'messages'].includes(key);
  if (role === 'PRODUCTION') return ['orders', 'messages', 'inventory', 'notifications'].includes(key);
  if (role === 'INVENTORY_QC') return ['inventory', 'orders', 'messages', 'notifications', 'payments'].includes(key);
  return false;
}
