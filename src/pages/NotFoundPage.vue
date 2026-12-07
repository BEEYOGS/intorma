<script setup lang="ts">
/** Halaman 404 dengan jalur keluar yang berguna, bukan sekadar pesan galat. */
import { ArrowLeft } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';

const exits = [
  { label: 'Beranda', href: '/' },
  { label: 'Katalog layanan', href: '/katalog' },
  { label: 'Lacak pesanan', href: '/lacak' },
  { label: 'Pertanyaan umum', href: '/faq' },
];
</script>

<template>
  <section class="nf route-enter">
    <div class="container-shell nf-inner">
      <p class="nf-code">404</p>
      <h1 class="nf-title">Halaman ini tidak ada.</h1>
      <p class="nf-copy">
        Mungkin tautannya salah ketik, atau halaman sudah dipindahkan. Coba salah satu jalur di bawah.
      </p>
      <nav class="nf-links" aria-label="Tautan alternatif">
        <AppLink v-for="exit in exits" :key="exit.href" :to="exit.href" class="nf-link">
          {{ exit.label }}
        </AppLink>
      </nav>
      <Button as="a" href="/" variant="primary" :icon-left="ArrowLeft">Kembali ke beranda</Button>
    </div>
  </section>
</template>

<style scoped>
.nf {
  padding-block: 5rem;
}

.nf-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.875rem;
  max-width: 34rem;
}

.nf-code {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  letter-spacing: 0.12em;
  color: var(--text-muted);
}

.nf-title {
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 5vw, 2.5rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  color: var(--text-primary);
}

.nf-copy {
  font-size: 0.875rem;
  line-height: 1.65;
  color: var(--text-secondary);
}

.nf-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.375rem;
  margin-block: 0.25rem;
}

.nf-link {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.75rem;
  text-decoration: none;
}

.nf-link:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}
</style>
