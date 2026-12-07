<script setup>
import { shell } from '../lib/store.js';
import BitsIcon from './BitsIcon.vue';
</script>

<template>
  <Transition name="toast">
    <div v-if="shell.toast" class="toast" role="status">
      <BitsIcon name="check" :size="14" />
      <span>{{ shell.toast }}</span>
    </div>
  </Transition>
</template>


<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 10px 16px 10px 13px;
  border-radius: 999px;
  background: var(--toast-bg);
  color: var(--toast-fg);
  border: 1px solid var(--line-strong);
  font-size: 13px;
  letter-spacing: -0.01em;
  box-shadow: var(--shadow-pop);
  z-index: 90;
  backdrop-filter: blur(14px);
}
.toast-enter-active, .toast-leave-active { transition: opacity 180ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 10px) scale(0.97); }
</style>
