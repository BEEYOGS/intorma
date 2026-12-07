<script setup lang="ts">
/**
 * Dialog modal dengan fokus terkunci.
 *
 * - Tombol Escape & klik latar menutup kecuali `persistent`.
 * - Fokus dipindah ke panel saat dibuka dan dikembalikan setelah ditutup.
 * - Konten di belakang diberi `inert` secara visual lewat overlay gelap.
 */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    description?: string;
    size?: 'sm' | 'md' | 'lg';
    persistent?: boolean;
  }>(),
  { size: 'md' },
);

const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
let restoreFocus: HTMLElement | null = null;

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !props.persistent) emit('close');
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      restoreFocus = document.activeElement as HTMLElement | null;
      document.addEventListener('keydown', onKeydown);
      document.body.style.overflow = 'hidden';
      await nextTick();
      panel.value?.focus();
    } else {
      document.removeEventListener('keydown', onKeydown);
      document.body.style.overflow = '';
      restoreFocus?.focus?.();
      restoreFocus = null;
    }
  },
);

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown);
  document.body.style.overflow = '';
});
</script>

<template>
  <Transition name="modal">
    <div v-if="open" class="modal-root" role="presentation">
      <div class="modal-scrim" @click="!persistent && $emit('close')" />
      <div
        ref="panel"
        class="modal-panel"
        :class="'size-' + size"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
      >
        <header v-if="title || $slots.header" class="modal-head">
          <slot name="header">
            <div>
              <h2 class="modal-title">{{ title }}</h2>
              <p v-if="description" class="modal-description">{{ description }}</p>
            </div>
          </slot>
          <button v-if="!persistent" type="button" class="modal-close" aria-label="Tutup" @click="$emit('close')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </header>
        <div class="modal-body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="modal-foot">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.modal-root {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0.75rem;
}

@media (min-width: 640px) {
  .modal-root {
    align-items: center;
    padding: 1.5rem;
  }
}

.modal-scrim {
  position: absolute;
  inset: 0;
  background: color-mix(in oklab, var(--bg) 62%, transparent);
  backdrop-filter: blur(6px);
}

.modal-panel {
  position: relative;
  width: 100%;
  max-height: min(88dvh, 900px);
  overflow-y: auto;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  box-shadow: var(--shadow-pop);
  display: flex;
  flex-direction: column;
}

.size-sm {
  max-width: 26rem;
}

.size-md {
  max-width: 34rem;
}

.size-lg {
  max-width: 52rem;
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.25rem 1.25rem 0.75rem;
}

.modal-title {
  font-size: 1rem;
  font-weight: 550;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.modal-description {
  margin-top: 0.25rem;
  font-size: 0.8125rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}

.modal-close:hover {
  color: var(--text-primary);
  background: var(--surface-hover);
}

.modal-body {
  padding: 0 1.25rem 1.25rem;
  overflow-y: auto;
}

.modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.875rem 1.25rem;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}

.modal-enter-active,
.modal-leave-active {
  transition: opacity 180ms ease;
}

.modal-enter-active .modal-panel {
  transition: transform 260ms var(--motion-ease), opacity 200ms ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .modal-panel {
  transform: translateY(12px) scale(0.985);
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .modal-enter-active .modal-panel {
    transition: none;
  }
}
</style>
