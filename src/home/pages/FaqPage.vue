<script setup lang="ts">
import { computed, h, onBeforeUnmount, onMounted, ref } from 'vue';
import { FAQS } from '../../lib/catalog-data';
import { waHref } from '../../lib/format';
import { ensureBootstrap, useBootstrap } from '../lib/bootstrap';
import { usePreferences } from '../lib/preferences';
import GeistFrame from '../components/ui/GeistFrame.vue';
import BorderGlow from '../components/vuebits/BorderGlow.vue';
import SwipeRow, { type SwipeAction } from '../components/vuebits/SwipeRow.vue';

const { settings } = useBootstrap();
const { isDark, reducedMotion } = usePreferences();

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

const CopyGlyph = () =>
  h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: 18,
      height: 18,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    [
      h('rect', { x: 8, y: 8, width: 11, height: 11, rx: 2 }),
      h('path', { d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' }),
    ],
  );

const copyState = ref<'idle' | 'done' | 'error'>('idle');
let copyTimer: ReturnType<typeof setTimeout> | undefined;

function legacyCopy(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

async function copyFaqLink(): Promise<void> {
  const url = new URL('/faq', window.location.origin).toString();
  let copied = false;
  if (navigator.clipboard?.writeText) {
    try {
      await Promise.race([
        navigator.clipboard.writeText(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('clipboard timeout')), 1200)),
      ]);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) copied = legacyCopy(url);
  copyState.value = copied ? 'done' : 'error';
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copyState.value = 'idle';
  }, 3200);
}

const copyActions = computed<SwipeAction[]>(() => [
  {
    id: 'copy',
    label: copyState.value === 'done' ? 'Disalin' : 'Salin',
    icon: CopyGlyph,
  },
]);

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<template>
  <main id="konten" class="page-main">
    <GeistFrame class="page-frame">
      <div class="faq-layout">
        <aside class="faq-aside">
          <p class="eyebrow">Informasi &amp; Bantuan</p>
          <h1>Pertanyaan yang sering ditanyakan.</h1>
          <p class="lede">
            Panduan kalkulasi harga, format file siap cetak, pembayaran transfer bank, dan
            pelacakan progres produksi.
          </p>

          <label class="search">
            <span class="sr-only">Cari pertanyaan</span>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input v-model="query" type="search" placeholder="Cari pertanyaan…" />
          </label>

          <BorderGlow
            class="support-card"
            :border-radius="16"
            :glow-color="'211 100% 50%'"
            :background-color="isDark ? '#141614' : '#f8f9f7'"
            :glow-radius="220"
            :glow-intensity="0.75"
            :colors="['#0070f3', '#6aa6ff', '#d7e6ff']"
            :animated="!reducedMotion"
          >
            <div class="support-inner">
              <p class="support-label">Butuh jawaban langsung?</p>
              <p class="support-copy">
                Tim studio membalas lewat WhatsApp pada jam kerja. Sertakan detail bahan dan ukuran
                agar jawabannya lebih cepat.
              </p>
              <a :href="waLink" target="_blank" rel="noopener noreferrer" class="support-link">
                WhatsApp {{ settings.waDisplay }}
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M7 17 17 7M9 7h8v8" />
                </svg>
              </a>
            </div>
          </BorderGlow>

          <div class="faq-share">
            <p class="share-label">Aksi cepat</p>
            <SwipeRow
              label="Bagikan halaman bantuan"
              :actions="copyActions"
              :height="58"
              :radius="12"
              :action-width="86"
              :action-color="'#0070f3'"
              :drawer-color="'#0059c2'"
              :row-color="isDark ? '#1a1d1a' : '#f4f5f3'"
              :text-color="isDark ? '#f4f5f4' : '#161816'"
              @action="copyFaqLink"
            >
              <span class="share-copy">
                <span class="share-title">Salin tautan halaman bantuan</span>
                <span class="share-hint">Geser kiri untuk menyalin</span>
              </span>
            </SwipeRow>
            <p class="share-status" aria-live="polite">
              <template v-if="copyState === 'done'">Tautan halaman bantuan disalin.</template>
              <template v-else-if="copyState === 'error'">Salin manual dari bilah alamat browser.</template>
              <template v-else>Tempel tautan ini saat bertanya ke studio.</template>
            </p>
          </div>
        </aside>

        <div class="faq-content">
          <p class="faq-count" aria-live="polite">
            <span class="mono">{{ String(filtered.length).padStart(2, '0') }}</span>
            pertanyaan {{ query.trim() ? 'cocok dengan pencarian' : 'tersedia' }}
          </p>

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
                  <span class="faq-index" aria-hidden="true">
                    {{ String(FAQS.indexOf(item) + 1).padStart(2, '0') }}
                  </span>
                  <span class="faq-text">{{ item.q }}</span>
                  <span class="faq-mark" aria-hidden="true">{{ openKey === item.q ? '−' : '+' }}</span>
                </button>
              </h2>
              <p v-show="openKey === item.q" :id="`faq-${FAQS.indexOf(item)}`" class="faq-answer">
                {{ item.a }}
              </p>
            </div>
            <p v-if="!filtered.length" class="faq-empty">
              Tidak ada pertanyaan yang cocok. Coba kata kunci lain atau tanyakan langsung lewat
              WhatsApp.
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
        </div>
      </div>
    </GeistFrame>
  </main>
</template>

<style scoped>
.page-main { flex: 1; }
.page-frame { padding: 0 32px 72px; }
.faq-layout {
  display: grid;
  grid-template-columns: 330px minmax(0, 1fr);
  gap: 64px;
  padding-top: 48px;
}
.faq-aside { align-self: start; }
.eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.faq-aside h1 {
  margin: 12px 0 12px;
  max-width: 15ch;
  font-family: var(--font-display);
  font-size: clamp(1.875rem, 3.2vw, 2.5rem);
  font-weight: 500;
  letter-spacing: -0.04em;
  line-height: 1.04;
}
.lede { margin: 0 0 22px; max-width: 46ch; font-size: 0.875rem; line-height: 1.65; color: var(--text-secondary); }
.search {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  transition: border-color 160ms ease;
}
.search:focus-within { border-color: var(--border-strong); }
.search svg { flex-shrink: 0; width: 15px; height: 15px; color: var(--text-muted); }
.search input {
  width: 100%;
  min-width: 0;
  height: 100%;
  border: 0;
  background: transparent;
  color: var(--text-primary);
  font-size: 0.8438rem;
  outline: none;
}

.support-card { margin-top: 26px; }
.support-inner { padding: 18px 18px 20px; }
.support-label {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6563rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.support-copy { margin: 7px 0 14px; font-size: 0.75rem; line-height: 1.6; color: var(--text-secondary); }
.support-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: none;
}
.support-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.support-link svg { width: 13px; height: 13px; }

.faq-share { margin-top: 14px; }
.share-label {
  margin: 0 0 8px;
  font-family: var(--font-mono);
  font-size: 0.6563rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.share-copy { display: flex; min-width: 0; flex-direction: column; gap: 3px; }
.share-title { font-size: 0.75rem; font-weight: 500; color: var(--text-primary); }
.share-hint { font-size: 0.6875rem; color: var(--text-muted); }
.share-status { margin: 7px 2px 0; font-size: 0.6875rem; line-height: 1.5; color: var(--text-muted); }

.faq-content { min-width: 0; border-top: 1px solid var(--border); }
.faq-count {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 14px 2px;
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 0.7188rem;
}
.mono { font-family: var(--font-mono); color: var(--text-primary); }
.faq-heading { margin: 0; font: inherit; }
.faq-row { border-bottom: 1px solid var(--border); }
.faq-question {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) 20px;
  align-items: start;
  gap: 12px;
  width: 100%;
  padding: 19px 2px;
  border: 0;
  background: none;
  color: var(--text-primary);
  font-size: 0.9063rem;
  font-weight: 500;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}
.faq-question:hover .faq-text { color: var(--accent); }
.faq-index { padding-top: 2px; font-family: var(--font-mono); font-size: 0.6875rem; color: var(--text-muted); }
.faq-text { transition: color 150ms ease; }
.faq-mark { justify-self: end; font-family: var(--font-mono); font-size: 0.9375rem; line-height: 1.3; color: var(--text-muted); }
.faq-answer { margin: -4px 0 20px 38px; max-width: 68ch; font-size: 0.8438rem; line-height: 1.72; color: var(--text-secondary); }
.faq-empty { padding: 32px 0; font-size: 0.8438rem; line-height: 1.6; color: var(--text-secondary); }

.cta {
  display: grid;
  gap: 16px;
  margin-top: 36px;
  padding: 22px;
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

@media (max-width: 980px) {
  .faq-layout { grid-template-columns: 1fr; gap: 32px; padding-top: 36px; }
  .faq-aside h1 { max-width: 22ch; }
  .support-inner {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 4px 18px;
  }
  .support-copy { margin: 0; grid-column: 1; }
  .support-link { grid-column: 2; grid-row: 1 / span 2; }
}
@media (max-width: 640px) {
  .page-frame { padding: 0 20px 48px; }
  .faq-layout { padding-top: 30px; gap: 26px; }
  .faq-aside h1 { font-size: 2rem; }
  .support-inner { display: block; }
  .support-copy { margin: 7px 0 13px; }
  .faq-question { padding: 16px 2px; font-size: 0.875rem; }
  .faq-answer { margin-left: 0; }
  .cta { margin-top: 28px; }
}
@media (min-width: 760px) {
  .cta { grid-template-columns: 1fr auto; align-items: center; }
}
</style>
