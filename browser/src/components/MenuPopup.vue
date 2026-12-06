<script setup>
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import BitsIcon from './BitsIcon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  anchor: { type: Object, default: null }
});
const emit = defineEmits(['command', 'close']);

const root = ref(null);
const pos = ref({ top: 60, right: 16 });

const groups = [
  [
    { id: 'new-tab', label: 'Tab baru', key: 'Ctrl T', icon: 'plus' },
    { id: 'bookmark', label: 'Bookmark halaman', key: 'Ctrl D', icon: 'star' }
  ],
  [
    { id: 'history', label: 'Riwayat', key: 'Ctrl H', icon: 'clock' },
    { id: 'bookmarks-panel', label: 'Bookmark', key: '', icon: 'star' },
    { id: 'downloads', label: 'Unduhan', key: 'Ctrl J', icon: 'download' }
  ],
  [
    { id: 'zoom-in', label: 'Perbesar', key: 'Ctrl +', icon: 'plus' },
    { id: 'zoom-out', label: 'Perkecil', key: 'Ctrl −', icon: 'x' },
    { id: 'zoom-reset', label: 'Ukuran normal', key: 'Ctrl 0', icon: '' }
  ],
  [
    { id: 'find', label: 'Cari di halaman', key: 'Ctrl F', icon: 'search' },
    { id: 'settings', label: 'Pengaturan', key: '', icon: 'settings' }
  ]
];

function place() {
  const anchor = props.anchor;
  if (!anchor) return;
  const rect = anchor.getBoundingClientRect();
  pos.value = { top: rect.bottom + 8, right: Math.max(12, window.innerWidth - rect.right) };
}

function onDocClick(event) {
  if (!props.open) return;
  if (root.value?.contains(event.target)) return;
  if (props.anchor?.contains(event.target)) return;
  emit('close');
}

watch(() => props.open, (value) => {
  if (value) nextTick(place);
});

onMounted(() => {
  document.addEventListener('pointerdown', onDocClick);
  window.addEventListener('resize', place);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocClick);
  window.removeEventListener('resize', place);
});
</script>

<template>
  <Transition name="menu">
    <div
      v-if="open"
      ref="root"
      class="menu"
      :style="{ top: pos.top + 'px', right: pos.right + 'px' }"
      role="menu"
    >
      <template v-for="(group, index) in groups" :key="index">
        <div v-if="index" class="menu-sep"></div>
        <button
          v-for="item in group"
          :key="item.id"
          class="menu-item"
          role="menuitem"
          @click="emit('command', item.id)"
        >
          <BitsIcon v-if="item.icon" :name="item.icon" :size="15" />
          <span v-else class="menu-blank"></span>
          <span class="menu-label">{{ item.label }}</span>
          <kbd v-if="item.key">{{ item.key }}</kbd>
        </button>
      </template>
    </div>
  </Transition>
</template>


<style scoped>
.menu {
  position: fixed;
  z-index: 60;
  width: 248px;
  padding: 6px;
  border-radius: 12px;
  background: var(--menu-bg);
  border: 1px solid var(--line-strong);
  box-shadow: var(--shadow-pop);
  backdrop-filter: blur(18px);
}
.menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  padding: 0 9px;
  border-radius: 8px;
  color: var(--fg-dim);
  font-size: 12.5px;
  transition: background 130ms ease, color 130ms ease;
}
.menu-item:hover { background: var(--hover); color: var(--fg); }
.menu-label { flex: 1; text-align: left; }
.menu-item kbd {
  font-family: var(--mono);
  font-size: 10.5px;
  color: var(--fg-mute);
  padding: 2px 5px;
  border-radius: 5px;
  background: var(--field);
  border: 1px solid var(--line);
}
.menu-blank { width: 15px; height: 15px; }
.menu-sep { height: 1px; margin: 5px 6px; background: var(--line); }
.menu-enter-active, .menu-leave-active { transition: opacity 140ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }
</style>
