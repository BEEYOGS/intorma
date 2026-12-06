<script setup>
import { ref, watch, nextTick } from 'vue';
import BitsIcon from './BitsIcon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  count: { type: String, default: '0/0' }
});
const emit = defineEmits(['find', 'close']);

const input = ref(null);
const query = ref('');

watch(() => props.open, async (value) => {
  if (!value) {
    query.value = '';
    return;
  }
  await nextTick();
  input.value?.focus();
  input.value?.select();
});

function run(forward, findNext) {
  if (!query.value) { emit('find', { query: '', forward, findNext }); return; }
  emit('find', { query: query.value, forward, findNext });
}

function onInput() {
  run(true, false);
}

function onKey(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    run(!event.shiftKey, true);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}
</script>

<template>
  <Transition name="find">
    <div v-if="open" class="findbar" role="search" aria-label="Cari di halaman">
      <BitsIcon name="search" :size="14" class="find-icon" />
      <input
        ref="input"
        v-model="query"
        type="text"
        placeholder="Cari di halaman"
        spellcheck="false"
        @input="onInput"
        @keydown="onKey"
      >
      <span class="find-count">{{ count }}</span>
      <button class="find-btn" title="Sebelumnya — Shift+Enter" aria-label="Sebelumnya" @click="run(false, true)"><BitsIcon name="arrowUp" :size="13" /></button>
      <button class="find-btn" title="Berikutnya — Enter" aria-label="Berikutnya" @click="run(true, true)"><BitsIcon name="arrowDown" :size="13" /></button>
      <span class="find-sep"></span>
      <button class="find-btn" title="Tutup — Esc" aria-label="Tutup pencarian" @click="emit('close')"><BitsIcon name="x" :size="13" /></button>
    </div>
  </Transition>
</template>


<style scoped>
.findbar {
  position: absolute;
  top: 12px;
  right: 16px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 38px;
  padding: 0 6px 0 12px;
  border-radius: 10px;
  background: var(--menu-bg);
  border: 1px solid var(--line-strong);
  box-shadow: var(--shadow-pop);
  backdrop-filter: blur(18px);
  transform: translateZ(0);
}
.find-icon { color: var(--fg-mute); }
.findbar input { width: 190px; background: none; border: 0; outline: none; color: var(--fg); font-size: 12.5px; }
.findbar input::placeholder { color: var(--fg-mute); }
.find-count { font-family: var(--mono); font-size: 10px; color: var(--fg-mute); min-width: 30px; text-align: right; }
.find-btn { width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; color: var(--fg-mute); }
.find-btn:hover { background: var(--hover); color: var(--fg); }
.find-sep { width: 1px; height: 16px; background: var(--line); margin: 0 2px; }
.find-enter-active, .find-leave-active { transition: opacity 160ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.find-enter-from, .find-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }
</style>
