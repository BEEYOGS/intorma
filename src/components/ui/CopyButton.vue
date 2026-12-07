<script setup lang="ts">
/**
 * Tombol salin nilai (kode pesanan, nomor rekening, tautan lacak).
 * Menampilkan konfirmasi singkat supaya aksi terasa selesai.
 */
import { ref } from 'vue';
import { Check, Copy } from '@lucide/vue';

const props = withDefaults(defineProps<{ value: string; label?: string; size?: 'sm' | 'md' }>(), {
  label: 'Salin',
  size: 'sm',
});

const copied = ref(false);
const failed = ref(false);

async function copy() {
  failed.value = false;
  try {
    await navigator.clipboard.writeText(props.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1_600);
  } catch {
    // Peramban lama tanpa izin clipboard: pakai seleksi manual.
    try {
      const area = document.createElement('textarea');
      area.value = props.value;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      copied.value = true;
      setTimeout(() => (copied.value = false), 1_600);
    } catch {
      failed.value = true;
    }
  }
}
</script>

<template>
  <button
    type="button"
    class="copy-btn"
    :class="['copy-btn-' + size, { copied }]"
    :aria-label="copied ? 'Tersalin' : label"
    :title="failed ? 'Gagal menyalin' : copied ? 'Tersalin' : label"
    @click="copy"
  >
    <Check v-if="copied" class="copy-icon" />
    <Copy v-else class="copy-icon" />
    <span>{{ copied ? 'Tersalin' : label }}</span>
  </button>
</template>

<style scoped>
.copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  font-family: var(--font-sans);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    color 140ms ease,
    border-color 140ms ease,
    background-color 140ms ease;
}

.copy-btn-md {
  height: 28px;
  padding-inline: 0.625rem;
}

.copy-btn-sm {
  height: 24px;
  padding-inline: 0.5rem;
  font-size: 0.6875rem;
}

.copy-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--surface-hover);
}

.copy-btn.copied {
  color: var(--success);
  border-color: color-mix(in oklab, var(--success) 40%, transparent);
}

.copy-icon {
  width: 12px;
  height: 12px;
}
</style>
