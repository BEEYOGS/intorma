<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { FAQS } from '../../lib/catalog-data';
import { waHref } from '../../lib/format';
import { ensureBootstrap, useBootstrap } from '../lib/bootstrap';

const { settings } = useBootstrap();

onMounted(() => {
  ensureBootstrap();
});

const query = ref('');
const openKey = ref<string | null>(FAQS[0]?.q ?? null);

const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  if (!keyword) return FAQS;
  return FAQS.filter((item) => `${item.q} ${item.a}`.toLowerCase().includes(keyword));
});

const toggle = (question: string) => {
  openKey.value = openKey.value === question ? null : question;
};

const waLink = computed(() => waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi.'));
</script>

<template>
  <main id="konten" class="page-main">
      <header class="page-head">
        <p class="eyebrow">Informasi &amp; Bantuan</p>
        <h1>Pertanyaan yang sering ditanyakan.</h1>
        <p class="lede">
          Panduan kalkulasi harga, format file siap cetak, pembayaran transfer bank, dan
          pelacakan progres produksi.
        </p>

        <label class="search">
          <span class="sr-only">Cari pertanyaan</span>
          <input v-model="query" type="search" placeholder="Cari pertanyaan…" />
        </label>
      </header>

      <div class="faq-list">
        <div v-for="item in filtered" :key="item.q" class="faq-row">
          <h2 class="faq-heading">
            <button
              type="button"
              class="faq-question"
              :aria-expanded="openKey === item.q"
              :aria-controls="`faq-${FAQS.indexOf(item)}`"
              @click="toggle(item.q)"
            >
              <span>{{ item.q }}</span>
              <span class="faq-mark" aria-hidden="true">{{ openKey === item.q ? '−' : '+' }}</span>
            </button>
          </h2>
          <p v-show="openKey === item.q" :id="`faq-${FAQS.indexOf(item)}`" class="faq-answer">
            {{ item.a }}
          </p>
        </div>
        <p v-if="!filtered.length" class="faq-empty">
          Tidak ada pertanyaan yang cocok. Coba kata kunci lain atau tanyakan langsung lewat WhatsApp.
        </p>
      </div>

      <section class="cta">
        <div>
          <h2>Butuh konsultasi langsung?</h2>
          <p>Hubungi studio melalui WhatsApp {{ settings.waDisplay }} atau langsung buat pesanan.</p>
        </div>
        <div class="cta-actions">
          <a :href="waLink" target="_blank" rel="noopener noreferrer" class="btn-ghost">WhatsApp</a>
          <a href="/order" class="btn-primary">Mulai pesan</a>
        </div>
      </section>
  </main>
</template>

<style scoped>
.page-main { flex: 1; width: min(880px, 100% - 40px); margin: 0 auto; padding-bottom: 64px; }
.page-head { padding: 40px 0 24px; }
.eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.page-head h1 {
  margin: 10px 0;
  font-family: var(--font-display);
  font-size: clamp(1.625rem, 3.6vw, 2.25rem);
  font-weight: 500;
  letter-spacing: -0.035em;
  line-height: 1.1;
}
.lede { margin: 0 0 20px; max-width: 60ch; font-size: 0.875rem; line-height: 1.65; color: var(--text-secondary); }
.search input {
  width: min(360px, 100%);
  height: 38px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.8438rem;
}
.search input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

.faq-list { border-top: 1px solid var(--border); }
.faq-heading { margin: 0; font: inherit; }
.faq-row { border-bottom: 1px solid var(--border); }
.faq-question {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 2px;
  border: 0;
  background: none;
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.faq-question:hover { color: var(--accent); }
.faq-mark { font-family: var(--font-mono); color: var(--text-muted); }
.faq-answer { margin: 0 0 16px; max-width: 68ch; font-size: 0.8438rem; line-height: 1.7; color: var(--text-secondary); }
.faq-empty { padding: 28px 0; font-size: 0.8438rem; color: var(--text-secondary); }

.cta {
  display: grid;
  gap: 16px;
  margin-top: 36px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-subtle);
}
.cta h2 { margin: 0 0 6px; font-family: var(--font-display); font-size: 1.1875rem; font-weight: 500; letter-spacing: -0.02em; }
.cta p { margin: 0; font-size: 0.8438rem; line-height: 1.6; color: var(--text-secondary); }
.cta-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn-primary, .btn-ghost {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: var(--radius-md);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
}
.btn-primary { background: var(--text-primary); color: var(--bg); }
.btn-primary:hover { background: var(--accent); color: #fff; }
.btn-ghost { border: 1px solid var(--border); background: var(--bg); color: var(--text-primary); }
.btn-ghost:hover { border-color: var(--border-strong); }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (min-width: 760px) {
  .cta { grid-template-columns: 1fr auto; align-items: center; }
}
</style>
