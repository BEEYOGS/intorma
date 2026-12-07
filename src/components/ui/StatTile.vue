<script setup lang="ts">
/**
 * Kotak metrik tunggal untuk dashboard. Nilai utama memakai font monospaced
 * agar angka rata dan mudah dibandingkan antar kotak.
 *
 * Angka dianimasikan saat komponen dipasang (trigger="load"), bukan saat
 * tergulir ke layar: metrik konsol harus langsung benar, dan pemicu berbasis
 * IntersectionObserver sempat tidak menyala sehingga kotak tertinggal di 0.
 * Pemisah ribuan memakai titik mengikuti format Indonesia.
 */
import { computed } from 'vue';
import CountUp from '../../vue-bits/CountUp/CountUp.vue';

const props = withDefaults(
  defineProps<{
    label: string;
    value: number | string;
    /** Awalan/satuan, mis. "Rp" atau "%". */
    prefix?: string;
    suffix?: string;
    hint?: string;
    tone?: 'neutral' | 'success' | 'danger' | 'accent';
    /** Animasi angka saat nilai berupa Angka. */
    animate?: boolean;
  }>(),
  { tone: 'neutral', animate: true },
);

const numeric = computed(() => (typeof props.value === 'number' ? props.value : null));
</script>

<template>
  <div class="stat" :class="'tone-' + tone">
    <p class="stat-label">{{ label }}</p>
    <p class="stat-value">
      <span v-if="prefix" class="stat-affix">{{ prefix }}</span>
      <CountUp
        v-if="numeric !== null && animate"
        :to="numeric"
        :from="0"
        :duration="0.9"
        direction="up"
        mode="count"
        separator="."
        trigger="load"
      />
      <span v-else class="stat-number">{{ numeric !== null ? numeric.toLocaleString('id-ID') : value }}</span>
      <span v-if="suffix" class="stat-affix">{{ suffix }}</span>
    </p>
    <p v-if="hint" class="stat-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  padding: 1rem 1.125rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  min-width: 0;
}

.stat-label {
  font-size: 0.6875rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.stat-value {
  display: flex;
  align-items: baseline;
  gap: 0.25rem;
  font-family: var(--font-mono);
  font-size: 1.375rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  color: var(--text-primary);
  line-height: 1.2;
}

.stat-affix {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.stat-hint {
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.tone-success .stat-value {
  color: color-mix(in oklab, var(--success) 80%, var(--text-primary));
}

.tone-danger .stat-value {
  color: var(--danger);
}

.tone-accent .stat-value {
  color: var(--accent);
}
</style>
