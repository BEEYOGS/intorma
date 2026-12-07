<script setup lang="ts">
/**
 * Kerangka konsol admin.
 *
 * - Sidebar kelompok menu dari ADMIN_NAV; di layar sempit menjadi drawer.
 * - Topbar memperlihatkan konteks (judul menu aktif), status server, dan aksi
 *   keluar. Palet perintah tetap tersedia lewat Ctrl/Cmd+K.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  Boxes,
  ChartColumn,
  CircleUser,
  ClipboardList,
  Crown,
  Layers3,
  LogOut,
  MessageSquareQuote,
  Menu,
  Search,
  Settings2,
  ShoppingCart,
  Truck,
  Tag,
  UsersRound,
  Wallet,
  X,
} from '@lucide/vue';
import { ADMIN_NAV, ADMIN_NAV_GROUPS, type AdminNavItem } from '../lib/admin-nav';
import type { IconName } from '../lib/icon-names';
import { push, route } from '../lib/router';
import { adminSession, signOutAdmin } from '../stores/session';
import { notify } from '../stores/toast';
import AppLink from './AppLink.vue';
import RouterView from './AdminRouterView.vue';
import BrandLogo from '../components/ui/BrandLogo.vue';
import ThemeToggle from './ThemeToggle.vue';

const iconMap: Record<IconName, unknown> = {
  crown: Crown,
  chart: ChartColumn,
  clipboard: ClipboardList,
  wallet: Wallet,
  boxes: Boxes,
  cart: ShoppingCart,
  layers: Layers3,
  tag: Tag,
  quote: MessageSquareQuote,
  users: UsersRound,
  settings: Settings2,
  truck: Truck,
  receipt: CircleUser,
  palette: Layers3,
  sparkles: Tag,
};

const drawer = ref(false);

const grouped = computed(() =>
  ADMIN_NAV_GROUPS.map((group) => ({
    group,
    items: ADMIN_NAV.filter((item) => item.group === group),
  })).filter((column) => column.items.length > 0),
);

function isActive(item: AdminNavItem): boolean {
  if (item.href === '/admin/pesanan') return route.path === '/admin' || route.path.startsWith('/admin/pesanan');
  return route.path === item.href || route.path.startsWith(item.href + '/');
}

const currentLabel = computed(() => ADMIN_NAV.find(isActive)?.label ?? 'Konsol');

function go(item: AdminNavItem) {
  drawer.value = false;
  push(item.href);
}

function openPalette() {
  window.dispatchEvent(new CustomEvent('intorma:palette-toggle'));
}

async function handleSignOut() {
  await signOutAdmin();
  notify.success('Berhasil keluar', 'Sesi konsol sudah diakhiri di perangkat ini.');
  push('/admin/login', { replace: true });
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') drawer.value = false;
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div class="admin">
    <aside class="admin-rail no-print" :class="{ open: drawer }">
      <div class="rail-head">
        <AppLink to="/admin/pemilik" class="rail-logo" aria-label="in.torma konsol">
          <BrandLogo size="sm" />
        </AppLink>
        <span class="rail-tag">Konsol</span>
      </div>

      <nav class="rail-nav" aria-label="Menu konsol">
        <template v-for="column in grouped" :key="column.group">
          <p class="rail-group">{{ column.group }}</p>
          <button
            v-for="item in column.items"
            :key="item.key"
            type="button"
            class="rail-item"
            :class="{ active: isActive(item) }"
            :aria-current="isActive(item) ? 'page' : undefined"
            @click="go(item)"
          >
            <component :is="iconMap[item.icon]" class="rail-icon" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </button>
        </template>
      </nav>

      <div class="rail-foot">
        <p class="rail-actor">
          Masuk sebagai <strong>{{ adminSession?.actor ?? 'admin' }}</strong>
        </p>
        <button type="button" class="rail-signout" @click="handleSignOut">
          <LogOut class="rail-icon" aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>
    </aside>

    <div v-if="drawer" class="rail-scrim no-print" @click="drawer = false" />

    <div class="admin-body">
      <header class="admin-top no-print">
        <button type="button" class="top-icon" aria-label="Buka menu" @click="drawer = !drawer">
          <Menu :class="{ hidden: drawer }" />
          <X v-if="drawer" />
        </button>
        <div class="top-context">
          <p class="top-crumb">Konsol / {{ currentLabel }}</p>
        </div>
        <button type="button" class="top-search" @click="openPalette">
          <Search />
          <span>Cari menu</span>
          <kbd>⌘K</kbd>
        </button>
        <ThemeToggle />
      </header>

      <main class="admin-main">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin {
  display: flex;
  min-height: 100dvh;
  background: var(--bg-subtle);
}

.admin-rail {
  position: sticky;
  top: 0;
  z-index: 70;
  display: flex;
  flex-direction: column;
  width: 246px;
  height: 100dvh;
  flex-shrink: 0;
  border-right: 1px solid var(--border);
  background: var(--bg);
}

.rail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1rem 0.75rem;
}

.rail-logo {
  text-decoration: none;
}

.rail-tag {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.rail-nav {
  flex: 1;
  overflow-y: auto;
  padding: 0.25rem 0.625rem 0.75rem;
}

.rail-group {
  padding: 0.75rem 0.375rem 0.25rem;
  font-size: 0.625rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}

.rail-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.4375rem 0.5rem;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8125rem;
  font-weight: 450;
  text-align: left;
  cursor: pointer;
  transition:
    background-color 130ms ease,
    color 130ms ease;
}

.rail-item:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.rail-item.active {
  background: color-mix(in oklab, var(--text-primary) 8%, transparent);
  color: var(--text-primary);
  font-weight: 500;
}

.rail-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  opacity: 0.75;
}

.rail-item.active .rail-icon {
  opacity: 1;
}

.rail-foot {
  padding: 0.75rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rail-actor {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.rail-actor strong {
  color: var(--text-secondary);
  font-weight: 500;
}

.rail-signout {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4375rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
}

.rail-signout:hover {
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 40%, transparent);
}

.admin-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.admin-top {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  height: 56px;
  padding-inline: 0.875rem;
  border-bottom: 1px solid var(--border);
  background: color-mix(in oklab, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px);
}

.top-context {
  flex: 1;
  min-width: 0;
}

.top-crumb {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.top-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-secondary);
  cursor: pointer;
}

.top-icon:deep(svg) {
  width: 16px;
  height: 16px;
}

.top-search {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 34px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  font-size: 0.75rem;
  cursor: pointer;
}

.top-search:deep(svg) {
  width: 13px;
  height: 13px;
}

.top-search kbd {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  padding: 0.0625rem 0.25rem;
  border-radius: 3px;
  border: 1px solid var(--border);
}

.admin-main {
  flex: 1;
  min-width: 0;
  padding: 1rem;
}

@media (min-width: 768px) {
  .admin-main {
    padding: 1.5rem;
  }
}

@media (max-width: 900px) {
  .admin-rail {
    position: fixed;
    left: 0;
    transform: translateX(-102%);
    transition: transform 240ms var(--motion-ease);
    box-shadow: none;
  }

  .admin-rail.open {
    transform: none;
    box-shadow: var(--shadow-pop);
  }

  .rail-scrim {
    position: fixed;
    inset: 0;
    z-index: 65;
    background: color-mix(in oklab, var(--bg) 55%, transparent);
  }
}

@media (min-width: 901px) {
  .top-icon.hidden,
  .admin-top .top-icon {
    display: none;
  }
}
</style>
