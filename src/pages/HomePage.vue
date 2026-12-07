<script setup lang="ts">
/**
 * Halaman beranda publik.
 *
 * Struktur dari atas ke bawah menjelaskan satu hal pada satu waktu:
 * 1. Hero — apa itu in.torma, berapa layanannya, dan bagaimana pratinjau layanan
 *    berganti tanpa harus membuka halaman lain.
 * 2. Kapabilitas — tiga jalur produksi (desain, cetak, merch) dengan ilustrasi.
 * 3. Daftar harga — enam layanan unggulan dengan harga awal nyata dari server.
 * 4. Alur kerja — empat langkah yang sama untuk semua layanan.
 * 5. Pembayaran & ulasan — bukti sosial yang tervalidasi.
 *
 * Semua harga berasal dari katalog server; tidak ada angka yang ditulis manual.
 */
import { computed, ref } from 'vue';
import { ArrowRight, ArrowUpRight, Sparkles } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';
import Badge from '../components/ui/Badge.vue';
import Stars from '../components/ui/Stars.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import ServiceIllustration from '../components/shop/ServiceIllustration.vue';
import DotGrid from '../vue-bits/DotGrid/DotGrid.vue';
import SpotlightCard from '../vue-bits/SpotlightCard/SpotlightCard.vue';
import { bootstrapData, bootstrapLoading } from '../stores/bootstrap';
import { currentTheme } from '../stores/preferences';
import { priceLabel } from '../lib/pricing';
import { rupiah, waHref } from '../lib/format';

const data = bootstrapData();
const loading = bootstrapLoading;

const HERO_IDS = ['logo', 'spanduk-flexi', 'kaos-dtf'];
const heroIndex = ref(0);

const services = computed(() => data.value.services.filter((service) => service.active).sort((a, b) => a.sort - b.sort));
const showcase = computed(() => HERO_IDS.map((id) => services.value.find((service) => service.id === id)).filter(Boolean));
const activeHero = computed(() => showcase.value[heroIndex.value] ?? showcase.value[0] ?? services.value[0]);
const featured = computed(() => services.value.slice(0, 6));
const reviews = computed(() => data.value.reviews.filter((review) => review.approved).slice(0, 3));
const settings = computed(() => data.value.settings);

const categoryLabel = (category: string) =>
  category === 'design' ? 'Desain' : category === 'print' ? 'Cetak & Produksi' : 'Lainnya';

/** Waktu pengerjaan tercepat dari katalog aktif (bukan angka karangan). */
const fastestDays = computed(() => {
  const days = services.value.map((service) => service.days).filter((value) => value > 0);
  return days.length ? Math.min(...days) : null;
});

/** Harga termurah di antara layanan yang termasuk satu jalur proses. */
function laneStartingPrice(serviceIds: readonly string[]): number | null {
  const prices = serviceIds
    .map((id) => services.value.find((service) => service.id === id))
    .filter((service) => service && service.price_from > 0)
    .map((service) => service!.price_from);
  return prices.length ? Math.min(...prices) : null;
}

const disciplines = computed(() =>
  DISCIPLINES.map((lane) => ({ ...lane, startingPrice: laneStartingPrice(lane.serviceIds) })),
);

/**
 * Tiga jalur proses, bukan kategori katalog. Harganya dihitung dari layanan
 * termurah yang benar-benar ada di jalur tersebut, jadi tidak pernah menebak.
 */
const DISCIPLINES = [
  {
    tag: '01 · Desain & Identitas',
    title: 'Logo, kemasan, feed, dan foto produk',
    copy: 'Pekerjaan desain ditangani dengan paket yang jelas: jumlah konsep, batas revisi, dan file akhir.',
    href: '/katalog?kategori=design',
    artId: 'logo',
    serviceIds: ['logo', 'poster', 'feed', 'kemasan', 'thumbnail', 'foto-produk'],
  },
  {
    tag: '02 · Cetak & Produksi',
    title: 'Per m², per lembar, atau per unit',
    copy: 'Spanduk flexi dihitung per m², sementara poster, kartu nama, dan stiker dihitung per unit cetak.',
    href: '/katalog?kategori=print',
    artId: 'spanduk-flexi',
    serviceIds: ['spanduk-flexi', 'poster-a3', 'poster-a2', 'kartu-nama', 'stiker-vinyl', 'x-banner'],
  },
  {
    tag: '03 · Merchandising',
    title: 'Kaos DTF, ID card, kartu pos, label',
    copy: 'Produk fisik satuan dengan spesifikasi tetap: bahan, ukuran, dan finishing sudah ditentukan sejak awal.',
    href: '/katalog',
    artId: 'kaos-dtf',
    serviceIds: ['kaos-dtf', 'id-card', 'kartu-pos', 'stiker-label'],
  },
];

const STEPS = [
  { num: '01', title: 'Pilih layanan & spesifikasi', copy: 'Tentukan ukuran, bahan, jumlah, dan opsi finishing.' },
  { num: '02', title: 'Total muncul seketika', copy: 'Rincian biaya dihitung server, bukan perkiraan.' },
  { num: '03', title: 'Bayar & konfirmasi', copy: 'Transfer sesuai nominal, lalu konfirmasi lewat halaman lacak.' },
  { num: '04', title: 'Pantau sampai selesai', copy: 'Kode INT memuat progres produksi dan nota pesanan.' },
];
</script>

<template>
  <div class="home route-enter">
    <!-- 1. HERO -->
    <section class="hero">
      <div class="container-shell hero-inner">
        <div class="hero-copy">
          <Badge tone="accent" dot>Studio desain &amp; cetak · Indonesia</Badge>
          <h1 class="hero-title">
            Desain yang rapi,<br />
            cetak yang <span class="hero-accent">presisi.</span>
          </h1>
          <p class="hero-lede">
            in.torma menghitung spesifikasi produksi secara terbuka: pilih layanan, atur ukuran dan bahan,
            lalu lihat total yang harus dibayar sebelum memesan. Sesudah itu, pantau progresnya lewat kode pesanan.
          </p>
          <div class="hero-actions">
            <Button as="a" href="/katalog" variant="primary" size="lg" :icon-right="ArrowUpRight">
              Jelajahi katalog
            </Button>
            <Button as="a" href="/kalkulator" variant="secondary" size="lg">
              Hitung estimasi
            </Button>
          </div>
          <dl class="hero-facts">
            <div>
              <dt>Layanan aktif</dt>
              <dd>{{ services.length }}</dd>
            </div>
            <div>
              <dt>Model harga</dt>
              <dd>Paket · m² · unit</dd>
            </div>
            <div>
              <dt>Estimasi produksi</dt>
              <dd>{{ fastestDays ? 'Mulai ' + fastestDays + ' hari' : '—' }}</dd>
            </div>
          </dl>
        </div>

        <div class="hero-preview">
          <div class="preview-head">
            <span class="preview-label">Pratinjau layanan</span>
            <div class="preview-tabs" role="tablist" aria-label="Pilih pratinjau layanan">
              <button
                v-for="(service, index) in showcase"
                :key="service!.id"
                type="button"
                role="tab"
                :aria-selected="index === heroIndex"
                class="preview-tab"
                :class="{ active: index === heroIndex }"
                @click="heroIndex = index"
              >
                {{ service!.name.split(' ')[0] }}
              </button>
            </div>
          </div>

          <div v-if="activeHero" class="preview-stage">
            <DotGrid
              :dot-size="3"
              :gap="22"
              base-color="var(--border)"
              active-color="var(--text-secondary)"
              :proximity="110"
              :strength="0.42"
              :fade="0.55"
              :opacity="0.55"
            />
            <div class="preview-art">
              <ServiceIllustration :service-id="activeHero.id" />
            </div>
            <p class="preview-meta">
              {{ categoryLabel(activeHero.category) }} · ± {{ activeHero.days }} hari kerja
            </p>
          </div>
          <Skeleton v-else :height="180" />

          <div v-if="activeHero" class="preview-foot">
            <div class="preview-info">
              <h2>{{ activeHero.name }}</h2>
              <p>{{ activeHero.blurb }}</p>
            </div>
            <AppLink :to="'/order?layanan=' + activeHero.id" class="preview-cta">
              <span>{{ priceLabel(activeHero) }}</span>
              <ArrowUpRight width="14" height="14" />
            </AppLink>
          </div>
        </div>
      </div>
    </section>

    <!-- 2. KAPABILITAS -->
    <section class="section">
      <div class="container-shell">
        <header class="section-head">
          <div>
            <p class="section-eyebrow">Kapabilitas studio</p>
            <h2 class="section-title">Tiga jalur produksi, satu alur kerja.</h2>
          </div>
          <AppLink to="/katalog" class="section-link">
            <span>Lihat semua {{ services.length }} layanan</span>
            <ArrowRight width="14" height="14" />
          </AppLink>
        </header>

        <div class="discipline-grid">
          <SpotlightCard
            v-for="discipline in disciplines"
            :key="discipline.tag"
            :spotlight-color="'rgba(0, 112, 243, 1)'"
            :intensity="0.07"
            :spotlight-size="300"
            :border-glow="0.35"
            :proximity="60"
            :theme="currentTheme"
            class="discipline-card"
          >
            <div class="discipline-art">
              <ServiceIllustration :service-id="discipline.artId" />
            </div>
            <div class="discipline-copy">
              <p class="discipline-tag">{{ discipline.tag }}</p>
              <h3>{{ discipline.title }}</h3>
              <p>{{ discipline.copy }}</p>
              <div class="discipline-foot">
                <span class="discipline-price">
                  {{ discipline.startingPrice ? 'Mulai ' + rupiah(discipline.startingPrice) : 'Sesuai brief' }}
                </span>
                <AppLink :to="discipline.href" class="discipline-link">
                  Buka <ArrowUpRight width="13" height="13" />
                </AppLink>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>

    <!-- 3. DAFTAR HARGA -->
    <section class="section section-alt">
      <div class="container-shell">
        <header class="section-head">
          <div>
            <p class="section-eyebrow">Layanan &amp; harga awal</p>
            <h2 class="section-title">Harga terbuka sejak sebelum memesan.</h2>
          </div>
          <AppLink to="/kalkulator" class="section-link">
            <span>Buka kalkulator</span>
            <ArrowRight width="14" height="14" />
          </AppLink>
        </header>

        <div v-if="loading" class="price-list">
          <div v-for="n in 4" :key="n" class="price-row"><Skeleton :height="16" :width="'60%'" /></div>
        </div>
        <ul v-else class="price-list">
          <li v-for="service in featured" :key="service.id">
            <AppLink :to="'/layanan/' + service.id" class="price-row">
              <div class="price-main">
                <span class="price-icon"><ServiceIllustration :service-id="service.id" :accent="false" /></span>
                <div>
                  <h3>{{ service.name }}</h3>
                  <p>{{ service.blurb }}</p>
                </div>
              </div>
              <div class="price-side">
                <span class="price-amount">{{ priceLabel(service) }}</span>
                <span class="price-days">± {{ service.days }} hari</span>
              </div>
            </AppLink>
          </li>
        </ul>
      </div>
    </section>

    <!-- 4. ALUR KERJA -->
    <section class="section">
      <div class="container-shell">
        <header class="section-head">
          <div>
            <p class="section-eyebrow">Alur pemesanan</p>
            <h2 class="section-title">Jelas dari spesifikasi sampai serah terima.</h2>
          </div>
        </header>
        <ol class="steps">
          <li v-for="step in STEPS" :key="step.num" class="step">
            <span class="step-num">{{ step.num }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.copy }}</p>
          </li>
        </ol>
      </div>
    </section>

    <!-- 5. PEMBAYARAN + ULASAN -->
    <section class="section section-alt">
      <div class="container-shell pay-grid">
        <div class="pay-card">
          <p class="section-eyebrow">Pembayaran</p>
          <h2 class="section-title-sm">Transfer bank, terverifikasi manual.</h2>
          <p class="pay-copy">{{ settings.note }}</p>
          <dl class="bank-lines">
            <div>
              <dt>Bank</dt>
              <dd>{{ settings.bankName }}</dd>
            </div>
            <div>
              <dt>Nomor rekening</dt>
              <dd class="mono">{{ settings.bankAccount }}</dd>
            </div>
            <div>
              <dt>Atas nama</dt>
              <dd>{{ settings.bankHolder }}</dd>
            </div>
          </dl>
          <div class="pay-actions">
            <Button as="a" href="/lacak" variant="primary" size="sm">Konfirmasi pembayaran</Button>
            <Button as="a" :href="waHref(settings.waNumber)" variant="ghost" size="sm" class="ext">
              Tanya via WhatsApp
            </Button>
          </div>
        </div>

        <div class="review-card">
          <div class="review-head">
            <div>
              <p class="section-eyebrow">Ulasan klien</p>
              <h2 class="section-title-sm">Pengalaman dari pesanan nyata.</h2>
            </div>
            <AppLink to="/ulasan" class="section-link">
              <span>Semua ulasan</span>
              <ArrowRight width="14" height="14" />
            </AppLink>
          </div>

          <div v-if="loading" class="review-list">
            <Skeleton :height="14" :lines="3" />
          </div>
          <ul v-else-if="reviews.length" class="review-list">
            <li v-for="review in reviews" :key="review.id" class="review">
              <div class="review-meta">
                <Stars :value="review.rating" />
                <span v-if="review.order_code" class="mono">{{ review.order_code }}</span>
              </div>
              <p class="review-comment">{{ review.comment }}</p>
              <p class="review-author">
                {{ review.name }}<span v-if="review.role"> · {{ review.role }}</span>
              </p>
              <p v-if="review.reply" class="review-reply">{{ review.reply }}</p>
            </li>
          </ul>
          <p v-else class="review-empty">
            Belum ada ulasan terverifikasi yang tampil. Ulasan akan muncul setelah pesananmu selesai.
          </p>
        </div>
      </div>
    </section>

    <!-- 6. CTA -->
    <section class="closing">
      <div class="container-shell closing-inner">
        <Sparkles width="20" height="20" class="closing-icon" />
        <h2 class="closing-title">Siap menata identitas dan cetakannya?</h2>
        <p class="closing-copy">
          Mulai dari katalog bila belum yakin, atau langsung buat pesanan bila spesifikasinya sudah jelas.
        </p>
        <div class="closing-actions">
          <Button as="a" href="/order" variant="primary" size="lg" :icon-right="ArrowUpRight">Buat pesanan</Button>
          <Button as="a" href="/download" variant="secondary" size="lg">Instal aplikasinya</Button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
}

/* Hero -------------------------------------------------------------------- */
.hero {
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, var(--bg) 0%, var(--bg-subtle) 100%);
}

.hero-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2.5rem;
  padding-block: 3rem;
}

@media (min-width: 980px) {
  .hero-inner {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
    align-items: center;
    gap: 3rem;
    padding-block: 4.5rem;
  }
}

.hero-copy {
  display: flex;
  flex-direction: column;
  gap: 1.125rem;
  max-width: 34rem;
}

.hero-title {
  font-family: var(--font-display);
  font-size: clamp(2.25rem, 6vw, 3.6rem);
  font-weight: 600;
  line-height: 1.03;
  letter-spacing: -0.045em;
  color: var(--text-primary);
}

.hero-accent {
  color: var(--accent);
}

.hero-lede {
  font-size: 0.9375rem;
  line-height: 1.65;
  color: var(--text-secondary);
  max-width: 46ch;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.hero-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border);
}

.hero-facts dt {
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.hero-facts dd {
  margin-top: 0.125rem;
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  color: var(--text-primary);
}

/* Pratinjau layanan */
.hero-preview {
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.preview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.625rem 0.875rem;
  border-bottom: 1px solid var(--border);
}

.preview-label {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.preview-tabs {
  display: flex;
  gap: 0.25rem;
}

.preview-tab {
  height: 26px;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  cursor: pointer;
}

.preview-tab:hover {
  color: var(--text-primary);
  background: var(--surface-hover);
}

.preview-tab.active {
  background: var(--text-primary);
  border-color: var(--text-primary);
  color: var(--bg);
}

.preview-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  min-height: 230px;
  padding: 1rem;
  background: var(--bg-subtle);
}

.preview-art {
  position: relative;
  width: 190px;
  height: 130px;
  color: var(--text-primary);
}

.preview-meta {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.preview-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.875rem;
  border-top: 1px solid var(--border);
}

.preview-info h2 {
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.preview-info p {
  margin-top: 0.125rem;
  font-size: 0.75rem;
  color: var(--text-secondary);
  max-width: 32ch;
}

.preview-cta {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 32px;
  padding-inline: 0.625rem;
  border-radius: 9999px;
  border: 1px solid color-mix(in oklab, var(--accent) 32%, transparent);
  background: color-mix(in oklab, var(--accent) 9%, transparent);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.preview-cta:hover {
  background: var(--accent);
  color: #fff;
}

/* Section standar --------------------------------------------------------- */
.section {
  padding-block: 3rem;
  border-bottom: 1px solid var(--border);
}

@media (min-width: 768px) {
  .section {
    padding-block: 4rem;
  }
}

.section-alt {
  background: var(--bg-subtle);
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.75rem;
}

.section-eyebrow {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--text-muted);
}

.section-title {
  margin-top: 0.375rem;
  font-family: var(--font-display);
  font-size: clamp(1.5rem, 3.2vw, 2.125rem);
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.1;
  color: var(--text-primary);
}

.section-title-sm {
  margin-top: 0.375rem;
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.section-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-secondary);
  text-decoration: none;
  transition: color 150ms ease;
}

.section-link:hover {
  color: var(--accent);
}

/* Kapabilitas ------------------------------------------------------------- */
.discipline-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.875rem;
}

@media (min-width: 860px) {
  .discipline-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.discipline-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.discipline-art {
  height: 150px;
  padding: 17px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.discipline-copy {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1rem;
}

.discipline-tag {
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--accent);
}

.discipline-copy h3 {
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
  line-height: 1.35;
}

.discipline-copy p {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.discipline-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.discipline-price {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--text-primary);
}

.discipline-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary);
  text-decoration: none;
}

.discipline-link:hover {
  color: var(--accent);
}

/* Daftar harga ------------------------------------------------------------ */
.price-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.price-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1rem;
  border-bottom: 1px solid var(--border);
  text-decoration: none;
  transition: background-color 140ms ease;
}

.price-list li:last-child .price-row {
  border-bottom: none;
}

.price-row:hover {
  background: var(--surface-hover);
}

.price-main {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.price-icon {
  display: none;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  padding: 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-primary);
}

@media (min-width: 640px) {
  .price-icon {
    display: block;
  }
}

.price-main h3 {
  font-size: 0.875rem;
  font-weight: 550;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.price-main p {
  font-size: 0.75rem;
  color: var(--text-secondary);
  max-width: 52ch;
}

.price-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.125rem;
  white-space: nowrap;
}

.price-amount {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}

.price-days {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

/* Alur kerja -------------------------------------------------------------- */
.steps {
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.875rem;
}

@media (min-width: 700px) {
  .steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 1060px) {
  .steps {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.step {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 1.125rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.step-num {
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--accent);
}

.step h3 {
  font-size: 0.875rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}

.step p {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

/* Pembayaran & ulasan ---------------------------------------------------- */
.pay-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

@media (min-width: 940px) {
  .pay-grid {
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
  }
}

.pay-card,
.review-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
}

.pay-copy {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.bank-lines {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-subtle);
}

.bank-lines div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
}

.bank-lines dt {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.bank-lines dd {
  font-size: 0.8125rem;
  color: var(--text-primary);
  text-align: right;
}

.mono {
  font-family: var(--font-mono);
}

.pay-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.review-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.review-list {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.review {
  padding-block: 0.875rem;
  border-top: 1px solid var(--border);
}

.review-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.review-meta .mono {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.review-comment {
  margin-top: 0.375rem;
  font-size: 0.8125rem;
  line-height: 1.65;
  color: var(--text-secondary);
}

.review-author {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.review-reply {
  margin-top: 0.5rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  background: var(--bg-subtle);
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
}

.review-empty {
  font-size: 0.8125rem;
  color: var(--text-muted);
  padding-block: 1rem;
}

/* CTA penutup ------------------------------------------------------------- */
.closing {
  padding-block: 3.5rem;
  background: var(--bg);
}

.closing-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.75rem;
}

.closing-icon {
  color: var(--accent);
}

.closing-title {
  font-family: var(--font-display);
  font-size: clamp(1.5rem, 4vw, 2.25rem);
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.closing-copy {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-secondary);
  max-width: 48ch;
}

.closing-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
</style>
