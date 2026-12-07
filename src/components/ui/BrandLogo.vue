<script setup lang="ts">
/**
 * Logo kata "in.torma" dengan titik kursor khas studio.
 *
 * Tanda titik kecil adalah penanda merek: selalu memakai aksen biru, dan
 * berkedip lembut saat halaman sedang memuat data supaya terasa hidup.
 */
withDefaults(defineProps<{ size?: 'sm' | 'md' | 'lg'; withWordmark?: boolean; pulse?: boolean }>(), {
  size: 'md',
  withWordmark: true,
  pulse: false,
});
</script>

<template>
  <span class="brand" :class="['brand-' + size, { pulse }]">
    <img src="/icon.svg" alt="" class="brand-mark" aria-hidden="true" />
    <span v-if="withWordmark" class="brand-word">
      in<span class="brand-dot">.</span>torma
    </span>
  </span>
</template>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-primary);
}

.brand-mark {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}

.brand-word {
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: -0.035em;
}

.brand-dot {
  color: var(--accent);
}

.brand-sm .brand-mark {
  width: 16px;
  height: 16px;
}

.brand-sm .brand-word {
  font-size: 0.875rem;
}

.brand-md .brand-word {
  font-size: 1rem;
}

.brand-lg .brand-mark {
  width: 30px;
  height: 30px;
}

.brand-lg .brand-word {
  font-size: 1.375rem;
}

.brand-dot {
  animation: none;
}

.pulse .brand-dot {
  animation: brand-pulse 1.8s var(--motion-ease) infinite;
}

@keyframes brand-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pulse .brand-dot {
    animation: none;
  }
}
</style>
