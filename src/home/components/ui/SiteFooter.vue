<script setup lang="ts">
import { computed } from 'vue';
import { waHref } from '../../../lib/format';
import { useBootstrap } from '../../lib/bootstrap';
import { useStudioPush } from '../../lib/push';
import { navigate } from '../../lib/router';
import { toggleComfort, toggleTheme, usePreferences } from '../../lib/preferences';
import BellToggle from '../vuebits/BellToggle.vue';
import BranchedMenu from '../vuebits/BranchedMenu.vue';
import BrandMark from './BrandMark.vue';

const { settings } = useBootstrap();
const { isDark, isComfort } = usePreferences();
const { subscribed, blocked, busy, note, toggle } = useStudioPush();

const waLink = computed(() =>
  waHref(settings.waNumber, 'Halo in.torma, saya ingin berkonsultasi mengenai layanan desain dan cetak.'),
);
const year = new Date().getFullYear();

const SITEMAP = [
  {
    label: 'Produksi',
    children: [
      { value: '/katalog', label: 'Katalog lengkap' },
      { value: '/kalkulator', label: 'Kalkulator cetak' },
      { value: '/order', label: 'Buat pesanan' },
      { value: '/lacak', label: 'Lacak pesanan' },
    ],
  },
  {
    label: 'Studio',
    children: [
      { value: '/ulasan', label: 'Ulasan klien' },
      { value: '/faq', label: 'Pertanyaan umum' },
      { value: '/favorit', label: 'Favorit saya' },
      { value: '/download', label: 'Unduh aplikasi' },
    ],
  },
  {
    label: 'Akses',
    children: [
      { value: '/masuk', label: 'Portal klien' },
      { value: '/admin', label: 'Konsol admin' },
    ],
  },
];

const bellTheme = computed(() =>
  isDark.value
    ? { color: '#f4f5f4', background: '#242725', onColor: '#ffffff', onBackground: '#0070f3' }
    : { color: '#161816', background: '#f4f4f5', onColor: '#ffffff', onBackground: '#0070f3' },
);

function onSelect(value: string): void {
  navigate(value);
}
</script>

<template>
  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="footer-grid">
        <div class="footer-brand">
          <a href="/" aria-label="in.torma beranda"><BrandMark :size="18" /></a>
          <p>
            Studio desain grafis dan produksi cetak di Indonesia. Spesifikasi jelas, kalkulasi
            harga terbuka sebelum memesan, dan pelacakan progres dalam satu alur.
          </p>
          <dl class="footer-bank">
            <div>
              <dt>Bank</dt>
              <dd>{{ settings.bankName }}</dd>
            </div>
            <div>
              <dt>Rekening</dt>
              <dd class="mono">{{ settings.bankAccount }}</dd>
            </div>
            <div>
              <dt>a.n.</dt>
              <dd>{{ settings.bankHolder }}</dd>
            </div>
          </dl>
        </div>

        <nav class="footer-sitemap" aria-label="Peta situs">
          <h2>Peta situs</h2>
          <BranchedMenu
            :items="SITEMAP"
            :default-open="[0]"
            :color="isDark ? '#f4f5f4' : '#161816'"
            accent-color="#0070f3"
            :line-color="isDark ? '#333633' : '#e4e4e7'"
            :width="270"
            :row-height="32"
            :indent="30"
            :font-size="13"
            @select="onSelect"
          />
        </nav>

        <div class="footer-contact">
          <h2>Hubungi studio</h2>
          <a :href="waLink" target="_blank" rel="noopener noreferrer" class="footer-wa">
            WhatsApp {{ settings.waDisplay }}
          </a>
          <p>{{ settings.note }}</p>

          <div class="footer-kabar">
            <BellToggle
              :off-label="'Kabar studio'"
              :on-label="'Kabar aktif'"
              label="Notifikasi kabar studio"
              size="sm"
              :pressed="subscribed"
              :disabled="busy || blocked"
              :color="bellTheme.color"
              :background="bellTheme.background"
              :on-color="bellTheme.onColor"
              :on-background="bellTheme.onBackground"
              :badge="false"
              @change="toggle"
            />
            <p class="footer-kabar__note" aria-live="polite">{{ note }}</p>
          </div>

          <div class="footer-toggles">
            <button
              type="button"
              class="footer-toggle"
              :aria-label="isDark ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'"
              @click="toggleTheme"
            >
              Tema {{ isDark ? 'Terang' : 'Gelap' }}
            </button>
            <button type="button" class="footer-toggle" :aria-pressed="isComfort" @click="toggleComfort">
              {{ isComfort ? 'Teks besar aktif' : 'Teks besar' }}
            </button>
          </div>
        </div>
      </div>

      <div class="footer-legal">
        <p>© {{ year }} in.torma Studio. Seluruh hak cipta dilindungi.</p>
        <p class="mono">Studio desain &amp; cetak · Indonesia</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}
.site-footer-inner {
  width: min(1180px, 100% - 40px);
  margin: 0 auto;
  padding: 44px 0 28px;
}
.footer-grid {
  display: grid;
  gap: 32px;
  grid-template-columns: 1fr;
}
.footer-brand { display: grid; gap: 12px; align-content: start; }
.footer-brand a { text-decoration: none; }
.footer-brand p, .footer-contact p {
  margin: 0;
  max-width: 34ch;
  color: var(--text-secondary);
  font-size: 0.8438rem;
  line-height: 1.65;
}
.footer-bank {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
  margin: 4px 0 0;
  font-size: 0.7813rem;
}
.footer-bank div { display: flex; gap: 6px; align-items: baseline; }
.footer-bank dt { color: var(--text-muted); }
.footer-bank dd { margin: 0; color: var(--text-primary); }
.footer-sitemap h2, .footer-contact h2 {
  margin: 0 0 12px;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-primary);
}
.footer-sitemap { min-width: 0; }
.footer-contact { display: grid; gap: 12px; align-content: start; }
.footer-wa {
  color: var(--text-primary);
  font-size: 0.8438rem;
  text-decoration: underline;
  text-decoration-color: var(--border-strong);
  text-underline-offset: 4px;
}
.footer-kabar {
  display: grid;
  gap: 7px;
  margin: 2px 0 4px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
}
.footer-kabar__note { max-width: 30ch; color: var(--text-muted) !important; font-size: 0.72rem !important; }
.footer-toggles { display: flex; flex-wrap: wrap; gap: 8px; }
.footer-toggle {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  cursor: pointer;
  transition: color 160ms ease, border-color 160ms ease;
}
.footer-toggle:hover { color: var(--text-primary); border-color: var(--border-strong); }
.footer-toggle[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
.footer-legal {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  justify-content: space-between;
  margin-top: 32px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 0.75rem;
}
.footer-legal p { margin: 0; }
.mono { font-family: var(--font-mono); }

@media (min-width: 860px) {
  .footer-grid { grid-template-columns: 1.35fr 1fr 1.25fr; }
}
</style>
