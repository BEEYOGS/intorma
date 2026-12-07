<script setup lang="ts">
/**
 * Palet perintah (Ctrl/Cmd + K).
 *
 * Sumber perintah: seluruh rute publik + seluruh menu konsol (hasil filter saat
 * mengetik). Tanpa data palsu; setiap hasil benar-benar bisa dibuka.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Search } from '@lucide/vue';
import { push } from '../lib/router';
import { ADMIN_NAV } from '../lib/admin-nav';
import { adminSession } from '../stores/session';

interface Command {
  label: string;
  group: string;
  href: string;
}

const PUBLIC_COMMANDS: Command[] = [
  { label: 'Beranda', group: 'Toko', href: '/' },
  { label: 'Katalog layanan', group: 'Toko', href: '/katalog' },
  { label: 'Kalkulator cetak', group: 'Toko', href: '/kalkulator' },
  { label: 'Buat pesanan', group: 'Toko', href: '/order' },
  { label: 'Lacak pesanan', group: 'Toko', href: '/lacak' },
  { label: 'Pertanyaan umum', group: 'Toko', href: '/faq' },
  { label: 'Ulasan klien', group: 'Toko', href: '/ulasan' },
  { label: 'Favorit saya', group: 'Toko', href: '/favorit' },
  { label: 'Unduh aplikasi', group: 'Toko', href: '/download' },
  { label: 'Portal klien', group: 'Akun', href: '/portal' },
];

const open = ref(false);
const query = ref('');
const active = ref(0);
const input = ref<HTMLInputElement | null>(null);

const commands = computed<Command[]>(() => {
  const list: Command[] = [...PUBLIC_COMMANDS];
  if (adminSession.value) {
    for (const item of ADMIN_NAV) list.push({ label: item.label, group: 'Konsol', href: item.href });
  } else {
    list.push({ label: 'Masuk konsol', group: 'Konsol', href: '/admin' });
  }
  return list;
});

const results = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return commands.value;
  return commands.value.filter(
    (command) =>
      command.label.toLowerCase().includes(q) ||
      command.group.toLowerCase().includes(q) ||
      command.href.toLowerCase().includes(q),
  );
});

watch(active, () => undefined);

function toggle() {
  open.value = !open.value;
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    query.value = '';
    active.value = 0;
    return;
  }
  active.value = 0;
  await nextTick();
  input.value?.focus();
});

function run(command: Command) {
  open.value = false;
  push(command.href);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    open.value = false;
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    active.value = Math.min(active.value + 1, results.value.length - 1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    active.value = Math.max(active.value - 1, 0);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const target = results.value[active.value];
    if (target) run(target);
  }
}

function onExternalToggle() {
  toggle();
}

onMounted(() => window.addEventListener('intorma:palette-toggle', onExternalToggle));
onBeforeUnmount(() => window.removeEventListener('intorma:palette-toggle', onExternalToggle));
</script>

<template>
  <Transition name="palette">
    <div v-if="open" class="palette-root" role="presentation" @click.self="open = false">
      <div class="palette-scrim" />
      <div class="palette" role="dialog" aria-modal="true" aria-label="Palet perintah">
        <div class="palette-input">
          <Search width="15" height="15" />
          <input
            ref="input"
            v-model="query"
            type="text"
            placeholder="Cari halaman, layanan, atau menu konsol…"
            aria-label="Cari perintah"
            @keydown="onKeydown"
          />
          <kbd>Esc</kbd>
        </div>
        <ul class="palette-list">
          <li v-if="results.length === 0" class="palette-empty">Tidak ada hasil untuk "{{ query }}".</li>
          <li
            v-for="(command, index) in results"
            :key="command.href + command.label"
            class="palette-row"
            :class="{ active: index === active }"
            @pointerenter="active = index"
            @click="run(command)"
          >
            <span class="palette-group">{{ command.group }}</span>
            <span class="palette-label">{{ command.label }}</span>
            <span class="palette-href">{{ command.href }}</span>
          </li>
        </ul>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.palette-root {
  position: fixed;
  inset: 0;
  z-index: 150;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 12dvh;
}

.palette-scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in oklab, var(--bg) 58%, transparent);
  backdrop-filter: blur(5px);
}

.palette {
  position: relative;
  width: min(100% - 2rem, 560px);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  box-shadow: var(--shadow-pop);
  overflow: hidden;
}

.palette-input {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0.875rem;
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
}

.palette-input input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 0.875rem;
  outline: none;
}

.palette-input kbd {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.palette-list {
  max-height: min(52dvh, 380px);
  overflow-y: auto;
  padding: 0.375rem;
}

.palette-row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.palette-row.active {
  background: var(--surface-hover);
}

.palette-group {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  min-width: 3.25rem;
}

.palette-label {
  font-size: 0.8125rem;
  color: var(--text-primary);
}

.palette-href {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.palette-empty {
  padding: 1.25rem 0.625rem;
  font-size: 0.8125rem;
  color: var(--text-muted);
  text-align: center;
}

.palette-enter-active,
.palette-leave-active {
  transition: opacity 150ms ease;
}

.palette-enter-from,
.palette-leave-to {
  opacity: 0;
}
</style>
