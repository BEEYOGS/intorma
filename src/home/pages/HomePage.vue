<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { formatQty, waHref } from '../../lib/format';
import { priceLabel } from '../../lib/pricing';
import CountUp from '../components/vuebits/CountUp.vue';
import DotGrid from '../components/vuebits/DotGrid.vue';
import GradientText from '../components/vuebits/GradientText.vue';
import Magnet from '../components/vuebits/Magnet.vue';
import Noise from '../components/vuebits/Noise.vue';
import SpotlightCard from '../components/vuebits/SpotlightCard.vue';
import StarRating from '../components/ui/StarRating.vue';
import { ensureBootstrap, useBootstrap } from '../lib/bootstrap';
import { usePreferences } from '../lib/preferences';

const { services, reviews, settings } = useBootstrap();
const { isDark, reducedMotion } = usePreferences();

onMounted(() => {
  ensureBootstrap();
});

const FEATURED_LIMIT = 6;
const REVIEW_LIMIT = 3;

const WORKFLOW = [
  {
    num: '01',
    title: 'Pilih & atur spesifikasi',
    desc: 'Tentukan layanan desain atau cetak, lalu pilih ukuran, bahan, dan finishing.',
  },
  {
    num: '02',
    title: 'Lihat total otomatis',
    desc: 'Rincian biaya dan estimasi pengerjaan muncul seketika sebelum kamu memesan.',
  },
  {
    num: '03',
    title: 'Bayar & konfirmasi',
    desc: 'Transfer sesuai nominal tagihan, lalu catat konfirmasi lewat halaman lacak atau WhatsApp.',
  },
  {
    num: '04',
    title: 'Lacak & terima hasil',
    desc: 'Pantau progres produksi dengan kode INT dan unduh nota PDF kapan saja.',
  },
];

const featured = computed(() =>
  [...services]
    .filter((service) => service.active)
    .sort((a, b) => a.sort - b.sort)
    .slice(0, FEATURED_LIMIT),
);

const approvedReviews = computed(() =>
  reviews.filter((review) => review.approved && review.rating > 0),
);

const averageRating = computed(() => {
  const list = approvedReviews.value;
  if (!list.length) return null;
  return list.reduce((sum, review) => sum + review.rating, 0) / list.length;
});

const latestReviews = computed(() =>
  [...approvedReviews.value]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, REVIEW_LIMIT),
);

const fastestDays = computed(() => {
  const days = services
    .filter((service) => service.active)
    .map((service) => service.days)
    .filter((value) => value > 0);
  return days.length ? Math.min(...days) : null;
});

const stats = computed(() => {
  const items = [
    {
      key: 'services',
      to: services.filter((service) => service.active).length,
      decimals: 0,
      label: 'Layanan aktif',
    },
  ];
  if (averageRating.value !== null) {
    items.push({
      key: 'rating',
      to: Number(averageRating.value.toFixed(1)),
      decimals: 1,
      label: `Rating dari ${formatQty(approvedReviews.value.length)} ulasan`,
    });
  }
  if (fastestDays.value !== null) {
    items.push({
      key: 'fastest',
      to: fastestDays.value,
      decimals: 0,
      label: 'Hari kerja tercepat',
    });
  }
  return items;
});

const gradientColors = computed(() =>
  isDark.value
    ? ['#f5f5f5', '#3291ff', '#f5f5f5']
    : ['#171717', '#0070f3', '#171717'],
);

const sparkColor = computed(() => (isDark.value ? '#3291ff' : '#0070f3'));
const waLink = computed(() =>
  waHref(settings.waNumber, 'Halo in.torma, saya ingin bertanya soal layanan desain dan cetak.'),
);

const fadeDuration = computed(() => (reducedMotion.value ? 0.001 : 1.1));
</script>

<template>
  <main id="konten" class="home-main">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-backdrop" aria-hidden="true">
          <DotGrid
            :dot-size="1.6"
            :gap="24"
            :base-color="isDark ? '#3a3a3a' : '#d4d4d4'"
            :active-color="sparkColor"
            :proximity="120"
            :strength="0.7"
            :opacity="0.9"
            :shape="'circle'"
            :fade="0.12"
            :shock-strength="2"
            :shock-radius="220"
            :mouse-interaction="!reducedMotion"
            :paused="reducedMotion"
            :dpr="1.5"
            class="fill"
          />
          <Noise :opacity="isDark ? 0.012 : 0.014" :size="1.1" blend-mode="overlay" class="fill" />
        </div>

        <div class="hero-inner">
          <p class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span> Studio Desain &amp; Cetak</p>

          <h1 id="hero-title" class="hero-title">
            <span>Ide kamu,</span>
            <span class="hero-line">dibikin <GradientText
              :colors="gradientColors"
              :animation-speed="reducedMotion ? 0.2 : 6"
              variant="linear"
              direction="horizontal"
              :glow="0"
              :follow-pointer="!reducedMotion"
              :paused="reducedMotion"
            >kelihatan.</GradientText></span>
          </h1>

          <p class="hero-sub">
            Spesifikasi jelas, harga dihitung otomatis, dan progres produksi bisa dilacak.
          </p>

          <div class="hero-ctas">
            <Magnet :magnet-strength="6" :max-offset="5" :padding="90" :scale="1.03" :disabled="reducedMotion">
              <a href="/order" class="cta-primary">
                <span>Mulai Pesan</span>
                <span class="cta-arrow" aria-hidden="true">→</span>
              </a>
            </Magnet>
            <Magnet :magnet-strength="4" :max-offset="4" :padding="80" :scale="1.02" :disabled="reducedMotion">
              <a href="/kalkulator" class="cta-secondary">Hitung Harga</a>
            </Magnet>
          </div>

          <ul class="hero-stats" aria-label="Ringkasan studio">
            <li v-for="stat in stats" :key="stat.key">
              <b>
                <CountUp
                  :to="stat.to"
                  :decimals="stat.decimals"
                  :duration="fadeDuration"
                  mode="roll"
                  trigger="view"
                  :replay-on-hover="!reducedMotion"
                />
              </b>
              <span>{{ stat.label }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="section" aria-labelledby="layanan-title">
        <header class="section-head">
          <p class="eyebrow">Katalog</p>
          <h2 id="layanan-title">Layanan yang bisa langsung dipesan</h2>
          <a href="/katalog" class="section-link">Lihat semua layanan →</a>
        </header>

        <div v-if="featured.length" class="service-grid">
          <SpotlightCard
            v-for="service in featured"
            :key="service.id"
            class="service-card"
            :theme="isDark ? 'dark' : 'light'"
            :intensity="reducedMotion ? 0 : 0.2"
            :spotlight-size="280"
            :softness="0.72"
            :border-glow="reducedMotion ? 0 : 0.45"
            :proximity="85"
            :grain="0.05"
          >
            <div class="card-body">
              <p class="card-meta">
                <span class="pill">{{ service.category === 'design' ? 'Desain' : service.category === 'print' ? 'Cetak' : 'Lainnya' }}</span>
                <span class="card-days">± {{ service.days }} hari kerja</span>
              </p>
              <h3>{{ service.name }}</h3>
              <p class="card-blurb">{{ service.blurb }}</p>
              <p class="card-price">{{ priceLabel(service) }}</p>
              <a :href="`/order?layanan=${service.id}`" class="card-link">Pesan layanan ini →</a>
            </div>
          </SpotlightCard>
        </div>
        <p v-else class="empty">Katalog belum tersedia. Hubungi studio lewat WhatsApp untuk spesifikasi custom.</p>
      </section>

      <section class="section section-plain" aria-labelledby="alur-title">
        <header class="section-head">
          <p class="eyebrow">Alur Pemesanan</p>
          <h2 id="alur-title">Jelas dari spesifikasi sampai serah terima.</h2>
        </header>
        <ol class="workflow">
          <li v-for="step in WORKFLOW" :key="step.num">
            <span class="step-num">{{ step.num }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.desc }}</p>
          </li>
        </ol>
      </section>

      <section v-if="latestReviews.length" class="section section-plain" aria-labelledby="ulasan-title">
        <header class="section-head">
          <p class="eyebrow">Ulasan terverifikasi</p>
          <h2 id="ulasan-title">Kata klien yang sudah mencetak</h2>
          <a href="/ulasan" class="section-link">Baca semua ulasan →</a>
        </header>

        <div class="review-grid">
          <article v-for="review in latestReviews" :key="review.id" class="review-card">
            <StarRating :rating="review.rating" />
            <blockquote>“{{ review.comment }}”</blockquote>
            <footer>
              <strong>{{ review.name }}</strong>
              <span>{{ review.role }}</span>
            </footer>
          </article>
        </div>
      </section>

      <section class="section payment" aria-labelledby="bayar-title">
        <div class="payment-copy">
          <p class="eyebrow">Pembayaran Langsung</p>
          <h2 id="bayar-title">Transfer bank, terverifikasi.</h2>
          <p>
            Transfer sesuai nominal tagihan, lalu kirim konfirmasi lewat halaman lacak atau
            WhatsApp. Admin menandai pesanan lunas setelah dana masuk.
          </p>
          <a href="/lacak" class="section-link">Konfirmasi pembayaran →</a>
        </div>
        <dl class="bank-card">
          <div><dt>Bank</dt><dd>{{ settings.bankName }}</dd></div>
          <div><dt>Nomor rekening</dt><dd class="mono">{{ settings.bankAccount }}</dd></div>
          <div><dt>Atas nama</dt><dd>{{ settings.bankHolder }}</dd></div>
        </dl>
      </section>

      <section class="section closing">
        <div class="closing-inner">
          <h2>Belum yakin spesifikasinya?</h2>
          <p>
            Kirim ukuran, bahan, dan tenggat lewat WhatsApp. Studio akan mengonfirmasi estimasi
            biaya sebelum produksi berjalan.
          </p>
          <div class="hero-ctas">
            <a :href="waLink" target="_blank" rel="noopener noreferrer" class="cta-primary">
              <span>Konsultasi WhatsApp</span>
            </a>
            <a href="/lacak" class="cta-secondary">Lacak Pesanan</a>
          </div>
        </div>
      </section>
  </main>
</template>

<style scoped>
.home-main { flex: 1; }

.hero { position: relative; isolation: isolate; padding: 92px 0 76px; overflow: clip; }
.hero-backdrop { position: absolute; inset: 0; z-index: -1; overflow: hidden; }
.fill { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.hero-inner { position: relative; width: min(1100px, 100% - 40px); margin: 0 auto; }

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.eyebrow-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.hero-title {
  margin: 20px 0 20px;
  font-family: var(--font-display);
  font-size: clamp(2.375rem, 6.2vw, 4.75rem);
  line-height: 0.98;
  letter-spacing: -0.045em;
  font-weight: 500;
}
.hero-title > span { display: block; }
.hero-sub {
  margin: 0 0 32px;
  max-width: 46ch;
  font-size: 0.9688rem;
  line-height: 1.6;
  color: var(--text-secondary);
}
.hero-ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.cta-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  transition: background 160ms ease, color 160ms ease;
}
.cta-primary:hover { background: var(--accent); color: #fff; }
.cta-arrow { transition: transform 160ms ease; }
.cta-primary:hover .cta-arrow { transform: translateX(3px); }
.cta-secondary {
  display: inline-flex;
  align-items: center;
  height: 40px;
  padding: 0 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  transition: border-color 160ms ease, background 160ms ease;
}
.cta-secondary:hover { border-color: var(--border-strong); background: var(--surface-hover); }

.hero-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 48px;
  margin: 44px 0 0;
  padding: 0;
  list-style: none;
}
.hero-stats li { display: grid; gap: 2px; }
.hero-stats b {
  font-family: var(--font-mono);
  font-size: 1.625rem;
  font-weight: 500;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}
.hero-stats > li > span { font-size: 0.75rem; color: var(--text-muted); }

@media (max-width: 559px) {
  .hero-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(82px, 1fr));
    gap: 14px 16px;
  }
}

.section { width: min(1100px, 100% - 40px); margin: 0 auto; padding: 20px 0 72px; }
.section-plain { padding-bottom: 72px; }
.section-head { display: grid; gap: 8px; margin-bottom: 26px; }
.section-head h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.5rem, 3vw, 2.125rem);
  font-weight: 500;
  letter-spacing: -0.035em;
}
.section-link {
  color: var(--text-secondary);
  font-size: 0.8125rem;
  text-decoration: none;
  transition: color 160ms ease;
}
.section-link:hover { color: var(--accent); }

.service-grid { display: grid; gap: 16px; grid-template-columns: 1fr; }
.service-card { display: flex; flex-direction: column; height: 100%; padding: 0; border-radius: var(--radius-lg); }
.card-body { display: flex; flex: 1; flex-direction: column; gap: 10px; padding: 22px; }
.card-meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0; }
.pill {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 0.6563rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
}
.card-days { font-size: 0.75rem; color: var(--text-muted); }
.card-body h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.0625rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.card-blurb { margin: 0; font-size: 0.8438rem; line-height: 1.55; color: var(--text-secondary); }
.card-price { margin: 0; font-family: var(--font-mono); font-size: 0.8125rem; color: var(--text-primary); }
.card-link {
  margin-top: auto;
  padding-top: 4px;
  color: var(--accent);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
}
.card-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.empty { margin: 0; color: var(--text-secondary); font-size: 0.875rem; }

.workflow {
  display: grid;
  gap: 1px;
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--border);
  overflow: hidden;
}
.workflow li { display: grid; gap: 6px; padding: 20px; background: var(--bg); }
.step-num { font-family: var(--font-mono); font-size: 0.6875rem; font-weight: 600; color: var(--accent); }
.workflow h3 { margin: 8px 0 0; font-family: var(--font-display); font-size: 0.9375rem; font-weight: 600; letter-spacing: -0.015em; }
.workflow p { margin: 0; font-size: 0.8125rem; line-height: 1.6; color: var(--text-secondary); }

.payment {
  display: grid;
  gap: 24px;
  padding-top: 28px;
  border-top: 1px solid var(--border);
}
.payment-copy { display: grid; gap: 10px; align-content: start; }
.payment-copy h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.375rem, 2.6vw, 1.75rem);
  font-weight: 500;
  letter-spacing: -0.03em;
}
.payment-copy p { margin: 0; max-width: 52ch; font-size: 0.8438rem; line-height: 1.65; color: var(--text-secondary); }
.payment-copy .section-link { margin-top: 4px; }
.bank-card {
  display: grid;
  gap: 1px;
  align-self: start;
  margin: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--border);
  overflow: hidden;
}
.bank-card div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; padding: 14px 16px; background: var(--surface); }
.bank-card dt { font-size: 0.75rem; color: var(--text-muted); }
.bank-card dd { margin: 0; font-size: 0.8438rem; font-weight: 500; color: var(--text-primary); text-align: right; }
.mono { font-family: var(--font-mono); letter-spacing: 0.01em; }

.review-grid { display: grid; gap: 16px; grid-template-columns: 1fr; }
.review-card {
  display: grid;
  gap: 10px;
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--surface);
}
.review-card blockquote { margin: 0; font-size: 0.8438rem; line-height: 1.6; color: var(--text-primary); }
.review-card footer { display: grid; gap: 1px; font-size: 0.75rem; color: var(--text-muted); }
.review-card strong { font-size: 0.8125rem; font-weight: 600; color: var(--text-primary); }

.closing { padding-bottom: 84px; }
.closing-inner {
  display: grid;
  gap: 14px;
  padding: 32px 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-subtle);
}
.closing-inner h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(1.375rem, 2.6vw, 1.875rem);
  font-weight: 500;
  letter-spacing: -0.03em;
}
.closing-inner p { margin: 0; max-width: 56ch; font-size: 0.875rem; line-height: 1.6; color: var(--text-secondary); }

@media (min-width: 720px) {
  .service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .review-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .closing-inner { padding: 40px 36px; }
  .workflow { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .payment { grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr); align-items: start; }
}
@media (min-width: 1040px) {
  .service-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
