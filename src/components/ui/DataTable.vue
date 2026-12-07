<script setup lang="ts">
/**
 * Tabel data responsif.
 *
 * Di layar sempit tabel tetap bisa digeser horizontal dan kolom pertama
 * menempel supaya nama baris selalu terbaca. Dipakai konsol admin supaya
 * setiap halaman memakai ritme dan padding yang sama.
 */
export interface Column {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  width?: string;
  /** Sembunyikan di layar kecil. */
  hideOnMobile?: boolean;
}

defineProps<{ columns: Column[]; dense?: boolean; loading?: boolean }>();
</script>

<template>
  <div class="table-wrap" :class="{ dense }">
    <table class="table">
      <thead>
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            :style="{ width: column.width, textAlign: column.align || 'left' }"
            :class="{ 'hide-mobile': column.hideOnMobile }"
          >
            {{ column.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading" class="state-row">
          <td :colspan="columns.length">
            <span class="state-copy">Memuat data…</span>
          </td>
        </tr>
        <slot v-else />
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.table-wrap {
  overflow-x: auto;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
  text-align: left;
}

.table th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 0.625rem 0.75rem;
  background: var(--bg-subtle);
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 0.6875rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.table :deep(td) {
  padding: 0.6875rem 0.75rem;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
  vertical-align: middle;
}

.dense .table th,
.dense .table :deep(td) {
  padding-block: 0.5rem;
}

.table :deep(tbody tr:last-child td) {
  border-bottom: none;
}

.table :deep(tbody tr.clickable) {
  cursor: pointer;
}

.table :deep(tbody tr:hover) {
  background: var(--surface-hover);
}

.state-row td {
  padding: 1.5rem 0.75rem !important;
  text-align: center;
}

.state-copy {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

@media (max-width: 767px) {
  .hide-mobile {
    display: none;
  }
}
</style>
