<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue';
import { api } from '../../lib/api';
import type { StudioCapacity } from '../../lib/capacity';
import { FAQS } from '../../lib/catalog-data';
import { formatQty, waHref } from '../../lib/format';
import { priceLabel } from '../../lib/pricing';
import AnimatedList from '../components/vuebits/AnimatedList.vue';
import BorderGlow from '../components/vuebits/BorderGlow.vue';
import CodeSlots from '../components/vuebits/CodeSlots.vue';
import CountUp from '../components/vuebits/CountUp.vue';
import DecryptedText from '../components/vuebits/DecryptedText.vue';
import DotGrid from '../components/vuebits/DotGrid.vue';
import GradientText from '../components/vuebits/GradientText.vue';
import MagicBento from '../components/vuebits/MagicBento.vue';
import Magnet from '../components/vuebits/Magnet.vue';
import Noise from '../components/vuebits/Noise.vue';
import PixelCard from '../components/vuebits/PixelCard.vue';
import SlideCommit from '../components/vuebits/SlideCommit.vue';
import SpecularButton from '../components/vuebits/SpecularButton.vue';
import StatusMark from '../components/vuebits/StatusMark.vue';
import Stepper, { Step } from '../components/vuebits/Stepper.vue';
import TiltedCard from '../components/vuebits/TiltedCard.vue';
import BankCard from '../components/ui/BankCard.vue';
import BrandMark from '../components/ui/BrandMark.vue';
import DisciplineArt from '../components/ui/DisciplineArt.vue';
import GeistFrame from '../components/ui/GeistFrame.vue';
import ServiceIllustration from '../components/ui/ServiceIllustration.vue';
import StarRating from '../components/ui/StarRating.vue';
import { ensureBootstrap, useBootstrap } from '../lib/bootstrap';
import { usePreferences } from '../lib/preferences';
import { navigate } from '../lib/router';

const { services, reviews, settings } = useBootstrap();
const { isDark, reducedMotion } = usePreferences();

const capacity = ref<StudioCapacity | null>(null);
const quickCode = ref('');
const quickError = ref(false);

async function loadCapacity(): Promise<void> {
  try {
    const result = await api.studioCapacity();
    capacity.value = result.capacity;
  } catch {
    capacity.value = null;
  }
}

onMounted(() => {
  ensureBootstrap();
  void loadCapacity();
});

const studioStatus = computed(() => {
  const value = capacity.value;
  if (!value) return null;
  if (value.loadPercent > 100) {
    return { status: 'running' as const, progress: 1, label: 'Antrean penuh' };
  }
  if (value.loadPercent >= 80) {
    return { status: 'running' as const, progress: value.loadPercent / 100, label: 'Hampir penuh' };
  }
  return { status: 'done' as const, progress: 1, label: 'Menerima pesanan' };
});

function openQuickTrack(): void {
  if (!/^\d{9}$/.test(quickCode.value)) {
    quickError.value = true;
    return;
  }
  quickError.value = false;
  navigate(`/lacak/INT-${quickCode.value}`);
}

function quickStatus() {
  if (quickError.value) return 'error' as const;
  return quickCode.value.length === 9 ? ('success' as const) : ('idle' as const);
}

function onQuickChange(value: string): void {
  quickError.value = false;
  quickCode.value = value;
}

const FEATURED_LIMIT = 4;
const REVIEW_LIMIT = 3;
const CATALOG_PREVIEW = 6;
const FAQ_PREVIEW = 5;

const HERO_SHOWCASE_IDS = ['logo', 'spanduk-flexi', 'kaos-dtf'] as const;
const FEATURED_IDS = ['logo', 'kemasan', 'spanduk-flexi', 'kaos-dtf'] as const;
const HERO_SHORT_LABELS: Record<string, string> = {
  logo: 'Logo',
  'spanduk-flexi': 'Spanduk',
  'kaos-dtf': 'Kaos DTF',
};

const DISCIPLINES = [
  {
    key: 'design',
    kind: 'design' as const,
    num: '01',
    title: 'Desain & Identitas',
    heading: 'Identitas brand, UI web & materi kampanye',
    desc: 'Logo, panduan warna, feed media sosial, fotografi produk, hingga desain landing page.',
    meta: 'Logo & Brand · UI Web · Feed & Foto',
    href: '/katalog?kategori=design',
  },
  {
    key: 'print',
    kind: 'print' as const,
    num: '02',
    title: 'Cetak Presisi',
    heading: 'Spanduk, poster & kartu nama',
    desc: 'Hitung otomatis per m² atau per unit lengkap dengan laminasi dan finishing.',
    meta: 'CMYK 300 DPI · Hitung / m² · Laminasi',
    href: '/katalog?kategori=print',
  },
  {
    key: 'merch',
    kind: 'merch' as const,
    num: '03',
    title: 'Kemasan & Merch',
    heading: 'Label produk, vinyl & kaos DTF',
    desc: 'Potong kiss cut/die cut presisi serta sablon DTF mulai satu pcs.',
    meta: 'Kiss Cut · Cotton 24s · DTF 1 Pcs',
    href: '/katalog?kategori=other',
  },
];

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

const activeServices = computed(() =>
  [...services].filter((service) => service.active).sort((a, b) => a.sort - b.sort),
);

const featured = computed(() => {
  const byId = new Map(activeServices.value.map((service) => [service.id, service]));
  const picks = FEATURED_IDS.map((id) => byId.get(id)).filter(
    (service): service is NonNullable<typeof service> => Boolean(service),
  );
  const rest = activeServices.value.filter(
    (service) => !FEATURED_IDS.some((id) => id === service.id),
  );
  return [...picks, ...rest].slice(0, FEATURED_LIMIT);
});

const catalogPreview = computed(() => activeServices.value.slice(0, CATALOG_PREVIEW));

const showcaseServices = computed(() =>
  HERO_SHOWCASE_IDS.map((id) => activeServices.value.find((service) => service.id === id)).filter(
    (service): service is NonNullable<typeof service> => Boolean(service),
  ),
);

const heroIndex = ref(0);
const heroService = computed(
  () => showcaseServices.value[heroIndex.value] ?? showcaseServices.value[0] ?? null,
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
  const days = activeServices.value.map((service) => service.days).filter((value) => value > 0);
  return days.length ? Math.min(...days) : null;
});

const stats = computed(() => {
  const items = [
    { key: 'services', to: activeServices.value.length, decimals: 0, label: 'Layanan aktif' },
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
    items.push({ key: 'fastest', to: fastestDays.value, decimals: 0, label: 'Hari kerja tercepat' });
  }
  return items;
});

const categoryLabel = (category: string) =>
  category === 'design' ? 'Desain' : category === 'print' ? 'Cetak' : 'Lainnya';

const bentoItems = computed(() => [
  {
    id: 'design',
    label: '01 · Desain',
    title: DISCIPLINES[0].heading,
    description: DISCIPLINES[0].desc,
    href: DISCIPLINES[0].href,
    colSpan: 2,
    rowSpan: 2,
    visual: h(DisciplineArt, { kind: 'design' }),
  },
  {
    id: 'print',
    label: '02 · Cetak',
    title: DISCIPLINES[1].heading,
    description: DISCIPLINES[1].desc,
    href: DISCIPLINES[1].href,
    colSpan: 1,
    rowSpan: 1,
    visual: h(DisciplineArt, { kind: 'print' }),
  },
  {
    id: 'merch',
    label: '03 · Merch',
    title: DISCIPLINES[2].heading,
    description: DISCIPLINES[2].desc,
    href: DISCIPLINES[2].href,
    colSpan: 1,
    rowSpan: 1,
    visual: h(DisciplineArt, { kind: 'merch' }),
  },
  {
    id: 'custom',
    label: '04 · Custom',
    title: 'Brief belum ada di katalog?',
    description: 'Kirim ukuran, bahan, dan tenggat lewat WhatsApp. Studio menyiapkan spesifikasi khusus.',
    href: waLink.value,
    target: '_blank',
    rel: 'noopener noreferrer',
    colSpan: 2,
    rowSpan: 1,
    visual: h(BrandMark, { size: 30 }),
  },
]);

const serviceEntries = computed(() =>
  catalogPreview.value.map((service) => ({
    id: service.id,
    icon: h('span', { class: 'service-glyph' }, service.name.slice(0, 1)),
    title: service.name,
    description: service.blurb,
    meta: `${priceLabel(service)} · ${service.unit_label}`,
  })),
);

function onCatalogSelect(_item: unknown, index: number): void {
  const service = catalogPreview.value[index];
  if (service) navigate(`/order?layanan=${service.id}`);
}

const gradientColors = computed(() =>
  isDark.value ? ['#f5f5f5', '#3291ff', '#f5f5f5'] : ['#171717', '#0070f3', '#171717'],
);

const sparkColor = computed(() => (isDark.value ? '#3291ff' : '#0070f3'));
const waLink = computed(() =>
  waHref(settings.waNumber, 'Halo in.torma, saya ingin bertanya soal layanan desain dan cetak.'),
);

const fadeDuration = computed(() => (reducedMotion.value ? 0.001 : 1.1));

const openFaq = ref<number | null>(0);
const faqItems = computed(() => FAQS.slice(0, FAQ_PREVIEW));
function toggleFaq(index: number) {
  openFaq.value = openFaq.value === index ? null : index;
}
</script>

<template>
  <main id="konten" class="home-main">
    <GeistFrame class="hero-frame">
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
            shape="circle"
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

        <div class="hero-grid">
          <div class="hero-copy">
            <p class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span> Studio Desain &amp; Cetak</p>

            <h1 id="hero-title" class="hero-title">
              <span>Ide kamu,</span>
              <span class="hero-line">
                dibikin
                <GradientText
                  :colors="gradientColors"
                  :animation-speed="reducedMotion ? 0.2 : 6"
                  variant="linear"
                  direction="horizontal"
                  :glow="0"
                  :follow-pointer="!reducedMotion"
                  :paused="reducedMotion"
                >kelihatan.</GradientText>
              </span>
            </h1>

            <p class="hero-sub">
              Spesifikasi jelas, harga dihitung otomatis, dan progres produksi bisa dilacak.
            </p>

            <div v-if="studioStatus" class="hero-status">
              <StatusMark
                :status="studioStatus.status"
                :progress="studioStatus.progress"
                :label="studioStatus.label"
                :size="18"
                :font-size="12"
                :strike="false"
                :done-color="'#22c55e'"
              />
              <span class="mono">·</span>
              <span class="mono">Diperbarui dari antrean studio</span>
            </div>

            <div class="hero-ctas">
              <SpecularButton
                href="/order"
                size="md"
                :radius="10"
                :tint="isDark ? '#ffffff' : '#161816'"
                :tint-opacity="isDark ? 0.06 : 1"
                :text-color="isDark ? '#f5f5f5' : '#ffffff'"
                :line-color="isDark ? '#ffffff' : '#ffffff'"
                :base-color="sparkColor"
                :intensity="reducedMotion ? 0.4 : 1"
                :idle-intensity="0.3"
                :glow="reducedMotion ? 0 : 1"
                :follow-mouse="!reducedMotion"
              >
                <span>Mulai pesan</span>
                <span aria-hidden="true">→</span>
              </SpecularButton>
              <Magnet :magnet-strength="4" :max-offset="4" :padding="80" :scale="1.02" :disabled="reducedMotion">
                <a href="/kalkulator" class="cta-secondary">Hitung harga</a>
              </Magnet>
            </div>

            <ul v-if="activeServices.length" class="hero-stats" aria-label="Ringkasan studio">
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

          <div v-if="heroService" class="hero-preview" data-testid="hero-preview">
            <div class="preview-bar">
              <DecryptedText
                class="preview-label"
                text="Pratinjau layanan"
                :speed="reducedMotion ? 0 : 22"
                :max-iterations="6"
                sequential
                reveal-direction="start"
                use-original-chars-only
                animate-on="hover"
                effect="scramble"
                :scramble-color="sparkColor"
              />
              <div class="preview-tabs" role="tablist" aria-label="Pilih pratinjau layanan">
                <button
                  v-for="(service, index) in showcaseServices"
                  :key="service.id"
                  type="button"
                  role="tab"
                  :aria-selected="heroIndex === index"
                  :class="['preview-tab', { 'is-active': heroIndex === index }]"
                  @click="heroIndex = index"
                >
                  {{ HERO_SHORT_LABELS[service.id] ?? service.name }}
                </button>
              </div>
            </div>

            <div class="preview-stage">
              <TiltedCard
                :key="heroService.id"
                class="preview-tilt"
                :container-height="300"
                :container-width="'100%'"
                :image-height="230"
                :image-width="'min(230px, 86%)'"
                :show-tooltip="false"
                :flip-on-click="false"
                :rotate-amplitude="reducedMotion ? 0 : 7"
                :scale-on-hover="1.12"
                :intro="false"
                :glare="0.5"
                :shadow="0.35"
                :radius="18"
              >
                <div class="preview-cardface">
                  <ServiceIllustration :service="heroService" class="preview-art" />
                </div>
              </TiltedCard>
            </div>

            <div class="preview-info">
              <div>
                <p class="preview-name">{{ heroService.name }}</p>
                <p class="preview-blurb">{{ heroService.blurb }}</p>
              </div>
              <a :href="`/order?layanan=${heroService.id}`" class="preview-cta">
                <span class="mono">{{ priceLabel(heroService) }}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </GeistFrame>

    <GeistFrame>
      <section class="quick-track-section" aria-labelledby="quick-track-title">
        <BorderGlow
          class="quick-track-glow"
          :glow-color="isDark ? 'hsl(211 100% 58%)' : 'hsl(211 100% 42%)'"
          :background-color="isDark ? '#111311' : '#ffffff'"
          :border-radius="20"
          :glow-radius="32"
          :glow-intensity="reducedMotion ? 0.35 : 0.8"
          :edge-sensitivity="34"
          :cone-spread="26"
          :animated="!reducedMotion"
          :colors="['#0070f3']"
          :fill-opacity="0.1"
        >
          <div class="quick-track">
            <div class="quick-track-copy">
              <p class="eyebrow">Lacak cepat</p>
              <h2 id="quick-track-title">Sembilan digit, langsung ke pesananmu.</h2>
              <p>
                Kode pesanan berformat <span class="mono">INT-DDMMYY###</span>. Masukkan sembilan
                digit setelah <span class="mono">INT-</span>, lalu buka pelacakan. Nomor WhatsApp
                pemesan tetap diminta untuk membuka rincian.
              </p>
              <p class="quick-track-example mono">Contoh: INT-011226001 → ketik 011226001</p>
            </div>

            <div class="quick-track-form">
              <span class="quick-track-label">Kode pesanan</span>
              <div class="quick-track-code" :class="{ 'is-error': quickError }">
                <span class="quick-track-prefix mono" aria-hidden="true">INT-</span>
                <CodeSlots
                  id="quick-track-code"
                  :length="9"
                  :value="quickCode"
                  :status="quickStatus()"
                  :slot-size="30"
                  :gap="4"
                  :radius="7"
                  :accent-color="sparkColor"
                  :ink-color="isDark ? '#f4f5f4' : '#161816'"
                  :slot-color="isDark ? '#1d201e' : '#f4f4f5'"
                  :digit-color="'#ffffff'"
                  :danger-color="'#ef4444'"
                  aria-label="Sembilan digit kode pesanan setelah INT-"
                  @change="onQuickChange"
                  @complete="openQuickTrack"
                />
              </div>
              <p v-if="quickError" class="quick-track-error" role="alert">
                Kode harus tepat 9 digit. Periksa kembali nota atau pesan konfirmasi.
              </p>
              <div class="quick-track-actions">
                <button type="button" class="cta-secondary quick-track-submit" @click="openQuickTrack">
                  Buka pelacakan
                </button>
                <a href="/lacak" class="quick-track-help">Punya kode lengkap? Lacak di sini →</a>
              </div>
            </div>
          </div>
        </BorderGlow>
      </section>
    </GeistFrame>

    <GeistFrame subtle>
      <section aria-labelledby="kapabilitas-title">
        <header class="section-head">
          <div>
            <p class="eyebrow">Kapabilitas Studio</p>
            <h2 id="kapabilitas-title">Tiga jalur produksi terintegrasi.</h2>
          </div>
          <a href="/kalkulator" class="section-link">Buka kalkulator cetak →</a>
        </header>

        <MagicBento
          class="home-bento"
          :items="bentoItems"
          :columns="4"
          :row-height="164"
          :gap="12"
          :radius="18"
          :theme="isDark ? 'dark' : 'light'"
          :glow-color="'#0070f3'"
          :text-auto-hide="false"
          :enable-border-glow="!reducedMotion"
          :enable-spotlight="!reducedMotion"
          :spotlight-radius="320"
          :enable-stars="!reducedMotion"
          :particle-count="7"
          :enable-tilt="!reducedMotion"
          :enable-magnetism="!reducedMotion"
          :click-effect="!reducedMotion"
          :intro="false"
          :disable-animations="reducedMotion"
        />
      </section>
    </GeistFrame>

    <GeistFrame>
      <section aria-labelledby="layanan-title">
        <header class="section-head">
          <div>
            <p class="eyebrow">Katalog</p>
            <h2 id="layanan-title">Layanan yang bisa langsung dipesan</h2>
          </div>
          <a href="/katalog" class="section-link">Lihat semua layanan →</a>
        </header>

        <div v-if="featured.length" class="pixel-grid">
          <PixelCard
            v-for="service in featured"
            :key="service.id"
            class="pixel-service"
            variant="blue"
            :theme="isDark ? 'dark' : 'light'"
            :gap="7"
            :pixel-size="4"
            :speed="reducedMotion ? 100 : 28"
            :trigger="reducedMotion ? 'click' : 'hover'"
            :click-pulse="!reducedMotion"
            :intro="false"
            :radius="18"
          >
            <div class="pixel-inner">
              <div class="card-art">
                <ServiceIllustration :service="service" />
              </div>
              <div class="card-body">
                <p class="card-meta">
                  <span class="pill">{{ categoryLabel(service.category) }}</span>
                  <span class="card-days">± {{ service.days }} hari kerja</span>
                </p>
                <h3>{{ service.name }}</h3>
                <p class="card-blurb">{{ service.blurb }}</p>
                <p class="card-price mono">{{ priceLabel(service) }}</p>
                <a :href="`/order?layanan=${service.id}`" class="card-link">Pesan layanan ini →</a>
              </div>
            </div>
          </PixelCard>
        </div>
        <p v-else class="empty">Katalog belum tersedia. Hubungi studio lewat WhatsApp untuk spesifikasi custom.</p>

        <div v-if="serviceEntries.length" class="catalog-index">
          <div class="catalog-index-head">
            <p class="mono muted">Indeks cepat · {{ services.length }} layanan aktif</p>
            <p>Pilih baris untuk membuka formulir dengan layanan tersebut.</p>
          </div>
          <AnimatedList
            class="catalog-animated-list"
            :items="serviceEntries"
            :initial-selected-index="0"
            :theme="isDark ? 'dark' : 'light'"
            :accent-color="sparkColor"
            :select-on-hover="!reducedMotion"
            :enable-arrow-navigation="!reducedMotion"
            :animation="reducedMotion ? 'none' : 'slide'"
            :animate-once="false"
            :stagger="40"
            :show-gradients="!reducedMotion"
            :frame="true"
            :radius="14"
            :gap="5"
            :max-height="330"
            :width="'100%'"
            :on-item-select="onCatalogSelect"
          />
        </div>
      </section>
    </GeistFrame>

    <GeistFrame subtle>
      <section aria-labelledby="alur-title">
        <header class="section-head">
          <div>
            <p class="eyebrow">Alur Pemesanan</p>
            <h2 id="alur-title">Jelas dari spesifikasi sampai serah terima.</h2>
          </div>
        </header>
        <Stepper
          class="workflow-stepper"
          :initial-step="1"
          :theme="isDark ? 'dark' : 'light'"
          :accent-color="sparkColor"
          :width="'100%'"
          :frame="true"
          :radius="18"
          indicator="numbers"
          :transition="reducedMotion ? 'none' : 'slide'"
          :linear="false"
          :back-button-text="'Kembali'"
          :next-button-text="'Lanjut'"
          :complete-button-text="'Buka kalkulator'"
          :on-final-step-completed="() => navigate('/kalkulator')"
        >
          <Step
            v-for="step in WORKFLOW"
            :key="step.num"
            :title="step.title"
            :description="step.desc"
          >
            <div class="workflow-step">
              <p>{{ step.desc }}</p>
              <span class="mono muted">Langkah {{ step.num }} dari {{ WORKFLOW.length }}</span>
            </div>
          </Step>
        </Stepper>
      </section>
    </GeistFrame>

    <GeistFrame>
      <section id="pembayaran" class="payment" aria-labelledby="bayar-title">
        <div class="payment-copy">
          <p class="eyebrow">Pembayaran Langsung</p>
          <h2 id="bayar-title">Transfer bank, terverifikasi.</h2>
          <p>{{ settings.note }}</p>
          <p class="payment-hint">
            Ketuk kartu untuk membalik sisi belakang, menyalin nomor rekening, atau langsung
            membuka konfirmasi di halaman lacak.
          </p>
          <a href="/lacak" class="section-link">Buka halaman lacak →</a>
        </div>
        <div class="payment-card">
          <BankCard
            :bank-name="settings.bankName"
            :bank-account="settings.bankAccount"
            :bank-holder="settings.bankHolder"
            :note="settings.note"
          />
        </div>
      </section>
    </GeistFrame>

    <GeistFrame subtle>
      <section v-if="latestReviews.length" aria-labelledby="ulasan-title">
        <header class="section-head">
          <div>
            <p class="eyebrow">Ulasan terverifikasi</p>
            <h2 id="ulasan-title">Kata klien yang sudah mencetak</h2>
          </div>
          <a href="/ulasan" class="section-link">Baca semua ulasan →</a>
        </header>

        <div class="review-grid">
          <article v-for="review in latestReviews" :key="review.id" class="review-card">
            <div class="review-top">
              <StarRating :rating="review.rating" />
              <span class="mono muted">{{ formatQty(review.rating) }}/5</span>
            </div>
            <blockquote>“{{ review.comment }}”</blockquote>
            <div v-if="review.reply" class="studio-reply">
              <p class="mono accent">Balasan studio</p>
              <p>{{ review.reply }}</p>
            </div>
            <footer>
              <strong>{{ review.name }}</strong>
              <span>{{ review.role }}</span>
            </footer>
          </article>
        </div>
      </section>
    </GeistFrame>

    <GeistFrame subtle>
      <section class="app-band" aria-labelledby="app-band-title">
        <div class="app-band-copy">
          <img
            class="app-band-icon"
            src="/icon.svg"
            alt="Ikon aplikasi in.torma"
            width="48"
            height="48"
          />
          <div>
            <p class="app-band-meta">
              <BrandMark :size="15" />
              <span>· Android · iOS · Desktop</span>
            </p>
            <h2 id="app-band-title">Pasang aplikasi in.torma di layar utama.</h2>
            <p>
              Lacak pesanan, hitung kalkulator cetak, dan buka nota A4 lebih cepat tanpa lewat
              toko aplikasi.
            </p>
          </div>
        </div>
        <a href="/download" class="cta-secondary app-band-cta">Halaman unduh app →</a>
      </section>
    </GeistFrame>

    <GeistFrame>
      <section class="faq-section" aria-labelledby="faq-title">
        <header class="section-head">
          <div>
            <p class="eyebrow">Pertanyaan Umum</p>
            <h2 id="faq-title">Sebelum kamu pesan.</h2>
          </div>
          <a href="/faq" class="section-link">Semua pertanyaan →</a>
        </header>
        <div class="home-faq">
          <div v-for="(item, index) in faqItems" :key="item.q" class="faq-row">
            <h3>
              <button
                type="button"
                :aria-expanded="openFaq === index"
                :aria-controls="`home-faq-${index}`"
                @click="toggleFaq(index)"
              >
                <span>{{ item.q }}</span>
                <span class="faq-toggle mono" aria-hidden="true">{{ openFaq === index ? '−' : '+' }}</span>
              </button>
            </h3>
            <div v-show="openFaq === index" :id="`home-faq-${index}`" class="faq-panel">
              <p>{{ item.a }}</p>
            </div>
          </div>
        </div>
      </section>
    </GeistFrame>

    <GeistFrame class="closing-frame">
      <section class="closing" aria-labelledby="tanya-title">
        <h2 id="tanya-title">Belum yakin spesifikasinya?</h2>
        <p>
          Kirim ukuran, bahan, dan tenggat lewat WhatsApp. Studio akan mengonfirmasi estimasi
          biaya sebelum produksi berjalan.
        </p>
        <div class="closing-actions">
          <div class="hero-ctas">
            <SpecularButton
              :href="waLink"
              target="_blank"
              rel="noopener noreferrer"
              size="md"
              :radius="10"
              :tint="isDark ? '#ffffff' : '#161816'"
              :tint-opacity="isDark ? 0.06 : 1"
              :text-color="isDark ? '#f5f5f5' : '#ffffff'"
              :line-color="'#ffffff'"
              :base-color="sparkColor"
              :intensity="reducedMotion ? 0.4 : 1"
              :follow-mouse="!reducedMotion"
            >
              <span>Konsultasi WhatsApp</span>
            </SpecularButton>
            <a href="/lacak" class="cta-secondary">Lacak pesanan</a>
          </div>
          <div class="closing-slide">
            <p class="mono muted">Atau mulai sendiri lewat formulir pesanan.</p>
            <SlideCommit
              :width="296"
              :height="54"
              :radius="27"
              label="Geser untuk mulai pesan"
              done-label="Membuka formulir"
              :track-color="isDark ? '#262826' : '#e8e8e8'"
              :handle-color="isDark ? '#f5f5f5' : '#161816'"
              :success-color="sparkColor"
              :on-confirm="() => navigate('/order')"
              :disabled="false"
            />
          </div>
        </div>
      </section>
    </GeistFrame>
  </main>
</template>

<style scoped>
.home-main { flex: 1; display: flex; flex-direction: column; gap: 26px; padding-bottom: 56px; }

/* ---------- Hero ---------- */
.hero { position: relative; overflow: hidden; }
.hero-backdrop { position: absolute; inset: 0; z-index: 0; pointer-events: none; }
.hero-backdrop :deep(.fill) { position: absolute; inset: 0; width: 100%; height: 100%; }
.hero-grid { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr); }
.hero-copy { display: flex; flex-direction: column; gap: 18px; padding: 52px 24px 44px; }
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.eyebrow-dot { width: 6px; height: 6px; border-radius: 2px; background: var(--accent); }
.hero-title {
  display: flex;
  flex-direction: column;
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2.1rem, 6vw, 3.4rem);
  font-weight: 600;
  line-height: 1.04;
  letter-spacing: -0.035em;
}
.hero-line { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.34em; }
.hero-sub { display: block; margin: 0; max-width: 46ch; color: var(--text-secondary); font-size: 1rem; line-height: 1.65; }
.hero-ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.cta-primary, .cta-secondary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border-radius: var(--radius-md);
  padding: 12px 18px;
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}
.cta-primary { background: var(--text-primary); color: var(--bg); }
.cta-primary:hover { background: var(--accent); color: #ffffff; }
.cta-arrow { transition: transform 200ms var(--motion-ease); }
.cta-primary:hover .cta-arrow { transform: translateX(3px); }
.cta-secondary { border: 1px solid var(--border); background: var(--bg); color: var(--text-primary); }
.cta-secondary:hover { border-color: var(--border-strong); background: var(--surface-hover); }
.hero-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 14px;
  margin: 6px 0 0;
  padding: 18px 0 0;
  border-top: 1px solid var(--border);
  list-style: none;
}
.hero-stats li { display: flex; flex-direction: column; gap: 3px; }
.hero-stats b {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
.hero-stats > li > span { color: var(--text-muted); font-size: 0.75rem; line-height: 1.4; }

/* Hero preview */
.hero-preview {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--border);
  background: var(--bg-subtle);
}
.preview-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  padding: 12px 16px;
}
.preview-label { font-family: var(--font-mono); font-size: 0.6875rem; color: var(--text-muted); }
.preview-tabs { display: flex; align-items: center; gap: 4px; overflow-x: auto; }
.preview-tab {
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  padding: 5px 9px;
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  white-space: nowrap;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
}
.preview-tab:hover { color: var(--text-primary); background: var(--surface-hover); }
.preview-tab.is-active { border-color: var(--accent-soft); background: var(--accent-soft); color: var(--accent); }
.preview-stage { position: relative; display: flex; flex: 1; min-height: 240px; padding: 18px; }
.preview-art { flex: 1; border: 0; background: transparent; }
.preview-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-top: 1px solid var(--border);
  background: var(--bg);
  padding: 16px;
}
.preview-name { margin: 0; font-family: var(--font-display); font-size: 1rem; font-weight: 600; letter-spacing: -0.02em; }
.preview-blurb { margin: 4px 0 0; max-width: 42ch; color: var(--text-secondary); font-size: 0.8125rem; line-height: 1.55; }
.preview-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  border-radius: var(--radius-md);
  padding: 7px 12px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: none;
  transition: background 160ms ease, color 160ms ease;
}
.preview-cta:hover { background: var(--accent); color: #ffffff; }

/* ---------- Sections ---------- */
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  padding: 30px 24px;
}
.section-head h2 {
  margin: 6px 0 0;
  font-family: var(--font-display);
  font-size: clamp(1.3rem, 3.2vw, 1.75rem);
  font-weight: 600;
  letter-spacing: -0.028em;
}
.section-link {
  flex-shrink: 0;
  color: var(--accent);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
.section-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.mono { font-family: var(--font-mono); }
.accent { color: var(--accent); }
.muted { color: var(--text-muted); }

/* Disciplines */
.discipline-grid { display: grid; grid-template-columns: minmax(0, 1fr); }
.discipline-card {
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: inherit;
  text-decoration: none;
  transition: background 180ms ease;
  border-bottom: 1px solid var(--border);
}
.discipline-card:last-child { border-bottom: 0; }
.discipline-card:hover { background: var(--surface-hover); }
.bento-art { height: 176px; overflow: hidden; border-bottom: 1px solid var(--border); }
.discipline-body { display: flex; flex-direction: column; gap: 6px; padding: 20px 24px 24px; }
.discipline-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 0.75rem; }
.discipline-arrow { color: var(--text-muted); transition: color 160ms ease, transform 200ms var(--motion-ease); }
.discipline-card:hover .discipline-arrow { color: var(--text-primary); transform: translate(2px, -2px); }
.discipline-body h3 { margin: 0; font-family: var(--font-display); font-size: 1.0625rem; font-weight: 600; letter-spacing: -0.02em; }
.discipline-body p { margin: 0; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.6; }
.discipline-body .muted { margin-top: 10px; font-size: 0.6875rem; }

.preview-stage :deep(svg) { width: 100%; height: 244px; }
.card-art :deep(svg) { width: 100%; height: 100%; }

/* Service cards */
.service-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; }
.service-card { padding: 0 !important; border-radius: 0; border: 0; border-bottom: 1px solid var(--border); background: var(--bg); }
.service-card:last-child { border-bottom: 0; }
.card-art { height: 150px; border-bottom: 1px solid var(--border); overflow: hidden; }
.card-body { display: flex; flex-direction: column; gap: 8px; padding: 20px 22px 22px; }
.card-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0; }
.pill {
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 2px 9px;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.625rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.card-days { color: var(--text-muted); font-family: var(--font-mono); font-size: 0.6875rem; }
.card-body h3 { margin: 0; font-family: var(--font-display); font-size: 1.0625rem; font-weight: 600; letter-spacing: -0.02em; }
.card-blurb { margin: 0; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.6; }
.card-price { margin: 6px 0 0; color: var(--text-primary); font-size: 0.8125rem; font-weight: 600; }
.card-link {
  margin-top: 4px;
  color: var(--accent);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
}
.card-link:hover { text-decoration: underline; text-underline-offset: 4px; }
.empty { margin: 0; padding: 28px 24px; color: var(--text-secondary); font-size: 0.875rem; }

/* Catalog rows */
.catalog-rows { margin: 0; padding: 0; list-style: none; border-top: 1px solid var(--border); background: var(--bg); }
.catalog-rows li {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 12px;
  border-bottom: 1px solid var(--border);
  padding: 10px 24px;
}
.catalog-rows li:last-child { border-bottom: 0; }
.row-art { display: flex; width: 56px; height: 40px; overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-subtle); }
.row-name { font-size: 0.875rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-cat, .row-unit { display: none; font-family: var(--font-mono); font-size: 0.6875rem; }
.row-price { font-size: 0.75rem; color: var(--text-secondary); grid-column: 2; }
.row-link {
  grid-row: 1 / span 2;
  grid-column: 3;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 5px 10px;
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  text-decoration: none;
  transition: border-color 160ms ease, color 160ms ease;
}
.row-link:hover { border-color: var(--accent); color: var(--accent); }

/* Workflow */
.workflow { display: grid; grid-template-columns: minmax(0, 1fr); margin: 0; padding: 0; list-style: none; }
.workflow li {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  padding: 22px 24px;
}
.workflow li:last-child { border-bottom: 0; }
.step-num { font-size: 0.75rem; font-weight: 600; }
.workflow h3 { margin: 0; font-family: var(--font-display); font-size: 1rem; font-weight: 600; letter-spacing: -0.02em; }
.workflow p { margin: 0; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.6; }

/* Payment */
.payment { display: grid; grid-template-columns: minmax(0, 1fr); }
.payment-copy { display: flex; flex-direction: column; gap: 10px; padding: 32px 24px; }
.payment-copy h2 { margin: 0; font-family: var(--font-display); font-size: clamp(1.3rem, 3.2vw, 1.75rem); font-weight: 600; letter-spacing: -0.028em; }
.payment-copy p { margin: 0; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.65; }
.payment-hint { color: var(--text-muted); font-size: 0.8125rem; }
.payment-card { border-top: 1px solid var(--border); background: var(--bg-subtle); padding: 24px; }

/* Reviews */
.review-grid { display: grid; grid-template-columns: minmax(0, 1fr); }
.review-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  padding: 24px;
}
.review-card:last-child { border-bottom: 0; }
.review-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 0.6875rem; }
.review-card blockquote { margin: 0; font-size: 0.9375rem; line-height: 1.7; color: var(--text-primary); }
.studio-reply {
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-left: 2px solid var(--accent);
  padding-left: 12px;
}
.studio-reply p { margin: 0; font-size: 0.8125rem; line-height: 1.6; color: var(--text-secondary); }
.studio-reply .accent { font-size: 0.625rem; letter-spacing: 0.08em; text-transform: uppercase; }
.review-card footer { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; font-size: 0.8125rem; }
.review-card footer strong { font-weight: 600; }
.review-card footer span { color: var(--text-muted); }

/* ---------- PWA band ---------- */
.app-band {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 24px;
}
.app-band-copy { display: flex; align-items: center; gap: 16px; min-width: 0; }
.app-band-icon {
  width: 48px;
  height: 48px;
  flex: none;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
}
.app-band-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: var(--text-muted);
}
.app-band h2 {
  margin: 6px 0 4px;
  font-family: var(--font-display);
  font-size: 1.125rem;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.app-band p:last-child { margin: 0; max-width: 62ch; color: var(--text-secondary); font-size: 0.8125rem; line-height: 1.6; }
.app-band-cta { flex: none; }

/* FAQ */
.home-faq { background: var(--bg); }
.faq-row { border-bottom: 1px solid var(--border); }
.faq-row:last-child { border-bottom: 0; }
.faq-row h3 { margin: 0; font-size: 1rem; }
.faq-row button {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border: 0;
  padding: 18px 24px;
  background: transparent;
  color: var(--text-primary);
  text-align: left;
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  transition: background 150ms ease;
}
.faq-row button:hover { background: var(--surface-hover); }
.faq-toggle { color: var(--text-muted); font-size: 1rem; }
.faq-panel { padding: 0 24px 20px; }
.faq-panel p { margin: 0; max-width: 70ch; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.7; }

/* Closing */
.closing { display: flex; flex-direction: column; gap: 12px; padding: 40px 24px; }
.closing h2 { margin: 0; font-family: var(--font-display); font-size: clamp(1.4rem, 3.6vw, 2rem); font-weight: 600; letter-spacing: -0.03em; }
.closing p { margin: 0; max-width: 60ch; color: var(--text-secondary); font-size: 0.9375rem; line-height: 1.65; }
.closing .hero-ctas { margin-top: 4px; }

@media (min-width: 720px) {
  .hero-grid { grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); }
  .app-band { flex-direction: row; align-items: center; gap: 32px; padding: 30px 40px; }
  .hero-copy { padding: 64px 40px 52px; }
  .hero-preview { border-top: 0; border-left: 1px solid var(--border); }
  .section-head { padding: 34px 40px; }
  .discipline-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .discipline-card { border-right: 1px solid var(--border); }
  .discipline-card:last-child { border-right: 0; }
  .discipline-card.is-wide { grid-column: 1 / -1; border-right: 0; }
  .discipline-card.is-wide .bento-art { height: 220px; }
  .service-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .service-card { border-right: 1px solid var(--border); }
  .service-card:nth-child(2n) { border-right: 0; }
  .service-card:nth-last-child(-n + 2) { border-bottom: 0; }
  .catalog-rows li { grid-template-columns: 56px minmax(0, 1fr) 72px 88px 132px 56px; padding: 10px 40px; }
  .row-cat, .row-unit { display: block; }
  .row-price { grid-column: 5; }
  .row-link { grid-row: auto; grid-column: 6; }
  .workflow { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .workflow li { border-right: 1px solid var(--border); }
  .workflow li:nth-child(2n) { border-right: 0; }
  .payment { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); }
  .payment-copy { padding: 40px; }
  .payment-card { border-top: 0; border-left: 1px solid var(--border); padding: 40px; }
  .review-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .review-card { border-right: 1px solid var(--border); border-bottom: 0; }
  .review-card:last-child { border-right: 0; }
  .closing { padding: 56px 40px; }
}

@media (min-width: 1024px) {
  .discipline-grid { grid-template-columns: minmax(0, 6fr) minmax(0, 3fr) minmax(0, 3fr); }
  .discipline-card.is-wide .bento-art { height: 240px; }
  .service-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .service-card:nth-child(2n) { border-right: 1px solid var(--border); }
  .service-card:nth-child(4n) { border-right: 0; }
  .service-card { border-bottom: 0; }
  .workflow { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .workflow li:nth-child(2n) { border-right: 1px solid var(--border); }
  .workflow li:last-child { border-right: 0; }
}

/* ---------- Vue Bits integrations ---------- */
.hero-status { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: -4px; color: var(--text-muted); font-size: 0.75rem; }
.hero-status .mono { font-size: 0.6875rem; }

.preview-tilt { width: 100%; }
.preview-tilt :deep(.tilted-card-figure) { cursor: default; }
.preview-cardface { display: flex; align-items: stretch; justify-content: center; width: 100%; height: 100%; padding: 6px; border-radius: 14px; background: var(--bg-subtle); }
.preview-cardface .preview-art { width: 100%; }

.quick-track-section { padding: 0; }
.quick-track-glow { margin: 24px; width: auto; }
.quick-track { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; padding: 28px 24px; }
.quick-track-copy { display: flex; flex-direction: column; gap: 10px; }
.quick-track-copy h2 { margin: 0; font-family: var(--font-display); font-size: clamp(1.3rem, 3.2vw, 1.8rem); font-weight: 600; letter-spacing: -0.03em; }
.quick-track-copy p { margin: 0; max-width: 56ch; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.65; }
.quick-track-example { margin-top: 2px; color: var(--text-muted); font-size: 0.6875rem; }
.quick-track-form { display: flex; flex-direction: column; gap: 10px; justify-content: center; }
.quick-track-label { color: var(--text-secondary); font-family: var(--font-mono); font-size: 0.6875rem; letter-spacing: 0.05em; text-transform: uppercase; }
.quick-track-code { display: flex; align-items: center; gap: 8px; max-width: 100%; padding-bottom: 4px; overflow-x: auto; }
.quick-track-prefix { flex-shrink: 0; color: var(--text-muted); font-size: 1rem; letter-spacing: 0.02em; }
.quick-track-error { margin: 0; color: var(--danger); font-size: 0.75rem; line-height: 1.5; }
.quick-track-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.quick-track-submit { cursor: pointer; }
.quick-track-help { color: var(--accent); font-size: 0.75rem; text-decoration: none; }
.quick-track-help:hover { text-decoration: underline; text-underline-offset: 4px; }

.home-bento { padding: 18px 24px 26px; }
.home-bento :deep(.magic-bento__title) { font-family: var(--font-display); font-weight: 600; letter-spacing: -0.025em; }
.home-bento :deep(.magic-bento__description) { font-size: 0.8125rem; line-height: 1.6; }
.home-bento :deep(.magic-bento__visual) { min-height: 0; }
.home-bento :deep(.magic-bento__visual svg) { width: 100%; height: 100%; }

.pixel-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px 24px 24px; background: var(--bg); }
.pixel-service { display: block; width: 100% !important; height: 100% !important; min-height: 392px; }
.pixel-inner { position: relative; z-index: 1; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 390px; text-align: left; }
.pixel-inner .card-art { flex-shrink: 0; height: 148px; }
.pixel-inner .card-body { flex: 1; justify-content: flex-start; }
.pixel-inner .card-link { margin-top: auto; padding-top: 6px; }

.catalog-index { padding: 10px 24px 24px; background: var(--bg); border-top: 1px solid var(--border); }
.catalog-index-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; padding: 6px 0 14px; }
.catalog-index-head p { margin: 0; color: var(--text-secondary); font-size: 0.75rem; }
.catalog-index-head .mono { color: var(--text-muted); font-size: 0.6875rem; letter-spacing: 0.04em; text-transform: uppercase; }
.catalog-animated-list { width: 100%; }
.catalog-index :deep(.service-glyph) { display: inline-flex; align-items: center; justify-content: center; width: 100%; height: 100%; color: var(--accent); font-family: var(--font-display); font-size: 0.9375rem; font-weight: 600; }

.workflow-stepper { display: block; }
.workflow-step { display: flex; flex-direction: column; gap: 6px; padding: 2px 0; }
.workflow-step p { margin: 0; color: var(--text-secondary); font-size: 0.875rem; line-height: 1.65; }
.workflow-step .mono { font-size: 0.6875rem; }

.closing-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 22px; }
.closing-slide { display: flex; flex-direction: column; gap: 8px; }
.closing-slide .mono { margin: 0; font-size: 0.6875rem; }
.closing-actions .hero-ctas { margin-top: 0; }

@media (min-width: 760px) {
  .quick-track { grid-template-columns: minmax(0, 1.15fr) minmax(260px, 0.85fr); padding: 34px 32px; gap: 32px; }
  .pixel-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .quick-track-glow { margin: 28px; }
}

@media (min-width: 1120px) {
  .pixel-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .quick-track { padding: 38px 40px; }
  .quick-track-glow { margin: 34px; }
  .home-bento { padding: 20px 40px 30px; }
  .catalog-index { padding: 14px 40px 28px; }
  .pixel-grid { padding: 20px 40px 30px; }
  .quick-track-slots { gap: 5px; }
}

@media (max-width: 420px) {
  .quick-track-glow { margin: 16px; }
  .quick-track { padding: 22px 18px; }
  .home-bento { padding: 14px 18px 20px; }
  .pixel-grid { padding: 12px 18px 20px; }
  .catalog-index { padding: 8px 18px 20px; }
  .closing { padding: 32px 20px; }
}
</style>

