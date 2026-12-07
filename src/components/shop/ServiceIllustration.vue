<script setup lang="ts">
/**
 * Ilustrasi garis per layanan, digambar sendiri dalam satu keluarga bahasa
 * visual (garis 1.4px, siku presisi, satu aksen biru). Tanpa foto produk palsu:
 * ini murni diagram spesifikasi, bukan representasi hasil cetak.
 */
import { computed } from 'vue';

const props = withDefaults(defineProps<{ serviceId: string; accent?: boolean; label?: string }>(), {
  accent: true,
});

type Kind = 'logo' | 'poster' | 'feed' | 'box' | 'banner' | 'card' | 'sticker' | 'shirt' | 'id' | 'xstand' | 'queue' | 'product' | 'generic';

const KINDS: Record<string, Kind> = {
  logo: 'logo',
  poster: 'poster',
  feed: 'feed',
  kemasan: 'box',
  thumbnail: 'feed',
  'spanduk-flexi': 'banner',
  'poster-a3': 'poster',
  'kartu-nama': 'card',
  'stiker-vinyl': 'sticker',
  'kaos-dtf': 'shirt',
  'id-card': 'id',
  'x-banner': 'xstand',
  'kartu-pos': 'card',
  'stiker-label': 'sticker',
  'foto-produk': 'product',
  lain: 'generic',
};

const kind = computed<Kind>(() => KINDS[props.serviceId] ?? 'generic');
</script>

<template>
  <svg viewBox="0 0 120 90" fill="none" class="illu" role="img" :aria-label="label || 'Ilustrasi layanan'">
    <g stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <template v-if="kind === 'logo'">
        <circle cx="60" cy="45" r="24" stroke-dasharray="3 4" opacity="0.45" />
        <path d="M46 58 V32 h13 a7 7 0 0 1 7 7 v19" />
        <path d="M66 45 h9" />
        <circle cx="60" cy="45" r="4" :fill="accent ? 'var(--accent)' : 'currentColor'" stroke="none" />
      </template>

      <template v-else-if="kind === 'poster'">
        <rect x="34" y="12" width="42" height="58" rx="3" />
        <path d="M42 24 h26 M42 32 h18" opacity="0.55" />
        <rect x="42" y="40" width="26" height="16" rx="2" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <path d="M84 12 v58 M80 70 h8" opacity="0.4" />
      </template>

      <template v-else-if="kind === 'feed'">
        <rect x="38" y="16" width="44" height="44" rx="4" />
        <rect x="46" y="24" width="14" height="14" rx="2" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <path d="M46 46 h28 M46 52 h16" opacity="0.55" />
        <path d="M38 66 h44" opacity="0.3" />
      </template>

      <template v-else-if="kind === 'box'">
        <path d="M36 34 l24-14 24 14v30l-24 8-24-8z" />
        <path d="M36 34 l24 10 24-10 M60 44 v30" opacity="0.5" />
        <path d="M48 36 h10" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
      </template>

      <template v-else-if="kind === 'banner'">
        <rect x="22" y="18" width="76" height="40" rx="2" />
        <path d="M30 30 h24 M30 38 h18 M78 30 h12 M78 38 h8" opacity="0.5" />
        <path d="M22 58 v6 M98 58 v6" opacity="0.35" />
        <rect x="30" y="66" width="60" height="4" rx="2" :fill="accent ? 'var(--accent)' : 'currentColor'" stroke="none" />
      </template>

      <template v-else-if="kind === 'card'">
        <rect x="26" y="30" width="52" height="30" rx="2" />
        <rect x="44" y="22" width="52" height="30" rx="2" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <path d="M52 32 h20 M52 39 h12" opacity="0.5" />
      </template>

      <template v-else-if="kind === 'sticker'">
        <circle cx="60" cy="45" r="22" stroke-dasharray="4 5" opacity="0.4" />
        <circle cx="60" cy="45" r="14" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <path d="M60 31 v28" opacity="0.3" />
      </template>

      <template v-else-if="kind === 'shirt'">
        <path d="M44 22 l10 6 h12 l10-6 10 12-8 8 6 30-36 6-4-36-10-6z" />
        <path d="M54 28 a6 6 0 0 1 12 0" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
      </template>

      <template v-else-if="kind === 'id'">
        <rect x="26" y="20" width="68" height="50" rx="4" />
        <circle cx="42" cy="38" r="7" opacity="0.5" />
        <path d="M56 32 h28 M56 40 h20 M56 48 h26" opacity="0.5" />
        <path d="M34 60 h28" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
      </template>

      <template v-else-if="kind === 'xstand'">
        <path d="M40 14 h40 v46 l-20 16-20-16z" />
        <path d="M40 14 l-12 6 M80 14 l12 6" opacity="0.4" />
        <path d="M48 28 h24 M48 36 h14" opacity="0.5" />
      </template>

      <template v-else-if="kind === 'product'">
        <rect x="30" y="26" width="60" height="42" rx="3" />
        <path d="M30 40 h60" opacity="0.4" />
        <circle cx="46" cy="52" r="6" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <path d="M60 48 h20 M60 56 h12" opacity="0.5" />
      </template>

      <template v-else>
        <rect x="32" y="20" width="56" height="50" rx="4" stroke-dasharray="5 5" opacity="0.55" />
        <path d="M60 42 v10 M60 38 v0" :stroke="accent ? 'var(--accent)' : 'currentColor'" />
        <circle cx="60" cy="33" r="3" :fill="accent ? 'var(--accent)' : 'currentColor'" stroke="none" />
      </template>
    </g>
  </svg>
</template>

<style scoped>
.illu {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
