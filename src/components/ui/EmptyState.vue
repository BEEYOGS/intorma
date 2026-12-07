<script setup lang="ts">
/**
 * Keadaan kosong. Wajib ada di daftar mana pun agar pengguna tahu bahwa
 * "tidak ada data" bukan berarti "halaman rusak".
 */
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <div class="empty">
    <div class="empty-mark" aria-hidden="true">
      <slot name="icon">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </slot>
    </div>
    <div class="empty-copy">
      <h3>{{ title }}</h3>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.action" class="empty-action">
      <slot name="action" />
    </div>
  </div>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.75rem;
  padding: 2.5rem 1.5rem;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-subtle);
}

.empty-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
}

.empty-copy h3 {
  font-size: 0.875rem;
  font-weight: 550;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.empty-copy p {
  margin-top: 0.25rem;
  font-size: 0.8125rem;
  line-height: 1.55;
  color: var(--text-secondary);
  max-width: 34ch;
}

.empty-action {
  margin-top: 0.25rem;
}
</style>
