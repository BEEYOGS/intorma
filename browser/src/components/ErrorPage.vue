<script setup>
import { computed } from 'vue';
import BitsIcon from './BitsIcon.vue';

const props = defineProps({
  error: { type: Object, required: true }
});
const emit = defineEmits(['retry', 'home']);

const detail = computed(() => {
  const code = props.error.code;
  const descriptions = {
    '-105': 'Nama situs tidak ditemukan. Periksa alamat atau koneksi internet.',
    '-106': 'Tidak ada koneksi internet.',
    '-118': 'Koneksi ke server habis waktu.',
    '-102': 'Koneksi ditolak oleh server.',
    '-201': 'Sertifikat keamanan situs tidak valid.'
  };
  return descriptions[String(code)] || props.error.message || 'Halaman tidak dapat dimuat.';
});
</script>

<template>
  <div class="error-page" role="alert">
    <div class="error-card">
      <div class="error-icon"><BitsIcon name="globe" :size="22" /></div>
      <p class="eyebrow">gagal memuat</p>
      <h1>Tidak dapat dibuka</h1>
      <p class="error-detail">{{ detail }}</p>
      <code class="error-url">{{ error.url }}</code>
      <div class="error-actions">
        <button class="solid-btn" @click="emit('retry')"><BitsIcon name="reload" :size="14" /> Coba lagi</button>
        <button class="ghost-btn" @click="emit('home')">Kembali ke beranda</button>
      </div>
      <p class="error-code">kode {{ error.code || '—' }}</p>
    </div>
  </div>
</template>


<style scoped>
.error-page { position: absolute; inset: 0; display: grid; place-items: center; background: var(--start-bg); padding: 40px; z-index: 2; }
.error-card { width: min(440px, 100%); text-align: center; display: flex; flex-direction: column; align-items: center; }
.error-icon { width: 46px; height: 46px; border-radius: 13px; display: grid; place-items: center; background: var(--surface-2); border: 1px solid var(--line-strong); color: var(--fg-dim); margin-bottom: 18px; }
.eyebrow { margin: 0; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--fg-mute); }
h1 { margin: 10px 0 8px; font-size: 26px; font-weight: 500; letter-spacing: -0.035em; color: var(--fg); }
.error-detail { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--fg-dim); max-width: 340px; }
.error-url { margin: 16px 0 0; display: block; max-width: 100%; padding: 7px 11px; border-radius: 7px; background: var(--field); border: 1px solid var(--line); font-family: var(--mono); font-size: 10px; color: var(--fg-mute); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.error-actions { display: flex; gap: 8px; margin-top: 22px; }
.solid-btn { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: 8px; background: var(--invert-bg); color: var(--invert-fg); font-size: 12px; font-weight: 500; }
.solid-btn:hover { opacity: 0.88; }
.ghost-btn { height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--line); color: var(--fg-dim); font-size: 12px; }
.ghost-btn:hover { background: var(--hover); color: var(--fg); }
.error-code { margin: 18px 0 0; font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.08em; color: var(--fg-mute); }
</style>
