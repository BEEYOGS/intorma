<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { tanggal, waHref } from '../../lib/format';
import CountUp from '../components/vuebits/CountUp.vue';
import ReflectiveCard from '../components/vuebits/ReflectiveCard.vue';
import GeistFrame from '../components/ui/GeistFrame.vue';
import StarRating from '../components/ui/StarRating.vue';
import { ensureBootstrap, useBootstrap } from '../lib/bootstrap';
import { usePreferences } from '../lib/preferences';

const PAGE_SIZE = 6;
const RATING_FILTERS = [5, 4, 3, 2, 1];

type SortKey = 'newest' | 'highest' | 'oldest';

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'highest', label: 'Rating tertinggi' },
  { value: 'oldest', label: 'Terlama' },
];

const { reviews, settings } = useBootstrap();
const { isDark, reducedMotion } = usePreferences();

const waLink = computed(() =>
  waHref(settings.waNumber, 'Halo in.torma, saya ingin menulis ulasan untuk pesanan yang sudah selesai.'),
);

onMounted(() => {
  ensureBootstrap();
});

const approved = computed(() => reviews.filter((review) => review.approved));

const stats = computed(() => {
  const list = approved.value;
  const distribution = RATING_FILTERS.map((star) => ({
    star,
    count: list.filter((review) => review.rating === star).length,
  }));
  const average = list.length ? list.reduce((sum, review) => sum + review.rating, 0) / list.length : 0;
  return { distribution, average, total: list.length };
});

const rating = ref<number | null>(null);
const sort = ref<SortKey>('newest');
const page = ref(1);

const timestamp = (value: string) => {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const filtered = computed(() => {
  const base = rating.value === null ? approved.value : approved.value.filter((review) => review.rating === rating.value);
  const ordered = base.map((review, index) => ({ review, index }));
  ordered.sort((a, b) => {
    if (sort.value === 'highest') {
      return (
        b.review.rating - a.review.rating ||
        timestamp(b.review.created_at) - timestamp(a.review.created_at) ||
        a.index - b.index
      );
    }
    if (sort.value === 'oldest') {
      return timestamp(a.review.created_at) - timestamp(b.review.created_at) || a.index - b.index;
    }
    return timestamp(b.review.created_at) - timestamp(a.review.created_at) || a.index - b.index;
  });
  return ordered.map((entry) => entry.review);
});

const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)));
const safePage = computed(() => Math.min(page.value, totalPages.value));
const visible = computed(() =>
  filtered.value.slice((safePage.value - 1) * PAGE_SIZE, safePage.value * PAGE_SIZE),
);

const pageNumbers = computed(() => {
  const max = Math.min(totalPages.value, 5);
  const start = Math.max(1, Math.min(safePage.value - 2, totalPages.value - max + 1));
  return Array.from({ length: max }, (_, index) => start + index);
});

watch([rating, sort], () => {
  page.value = 1;
});

const pickRating = (star: number) => {
  rating.value = rating.value === star ? null : star;
};

const percentOf = (count: number) => (stats.value.total ? (count / stats.value.total) * 100 : 0);

const latestReview = computed(() => {
  let latest = approved.value[0] ?? null;
  for (const review of approved.value) {
    if (latest && timestamp(review.created_at) > timestamp(latest.created_at)) latest = review;
  }
  return latest;
});
</script>

<template>
  <main id="konten" class="page-main">
    <GeistFrame class="page-frame">
      <header class="page-head">
        <p class="eyebrow">Ulasan Klien Terverifikasi</p>
        <h1>Cerita dari klien yang sudah mencetak.</h1>
        <p class="lede">
          Semua ulasan di sini berasal dari pesanan yang sudah selesai dan diperiksa admin.
        </p>
      </header>

      <template v-if="stats.total">
        <section class="summary" aria-label="Ringkasan rating">
          <ReflectiveCard
            class="rating-plate"
            :theme="isDark ? 'dark' : 'light'"
            :width="'100%'"
            :height="272"
            :radius="18"
            :tint="isDark ? '#6f8dff' : '#dbe6ff'"
            :metalness="0.82"
            :roughness="0.38"
            :glare="0.4"
            :enable-tilt="!reducedMotion"
            :intro="!reducedMotion"
          >
            <div class="reflect-body">
              <span class="reflect-kicker">Ulasan terverifikasi</span>
              <p class="reflect-score">
                <CountUp :to="stats.average" :decimals="1" :duration="1.1" :delay="0.15" />
                <span class="reflect-outof">/ 5</span>
              </p>
              <StarRating :rating="stats.average" :size="16" />
              <p class="reflect-meta">Dari {{ stats.total }} ulasan yang sudah diperiksa admin.</p>
              <p v-if="latestReview" class="reflect-latest">
                Ulasan terbaru {{ tanggal(latestReview.created_at) }}
              </p>
            </div>
          </ReflectiveCard>

          <div class="summary-bars">
            <p class="label">Sebaran rating</p>
            <button
              v-for="entry in stats.distribution"
              :key="entry.star"
              type="button"
              class="bar-row"
              :class="{ 'is-active': rating === entry.star }"
              :aria-pressed="rating === entry.star"
              :aria-label="`Filter ${entry.star} bintang (${entry.count} ulasan)`"
              @click="pickRating(entry.star)"
            >
              <span class="bar-star">{{ entry.star }}</span>
              <span class="bar-track"><span class="bar-fill" :style="{ width: `${percentOf(entry.count)}%` }"></span></span>
              <span class="bar-count">{{ entry.count }}</span>
            </button>
          </div>
        </section>

        <div class="list-tools">
          <div class="chips" role="group" aria-label="Filter rating">
            <button
              type="button"
              :class="['chip', { 'is-active': rating === null }]"
              :aria-pressed="rating === null"
              @click="rating = null"
            >
              Semua
            </button>
            <button
              v-for="star in RATING_FILTERS"
              :key="star"
              type="button"
              :class="['chip', { 'is-active': rating === star }]"
              :aria-pressed="rating === star"
              @click="pickRating(star)"
            >
              {{ star }} bintang
            </button>
          </div>
          <select v-model="sort" aria-label="Urutkan ulasan">
            <option v-for="item in SORT_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
        </div>

        <div class="review-grid">
          <article v-for="review in visible" :key="review.id" class="review-card">
            <div class="review-body">
            <header>
              <StarRating :rating="review.rating" />
              <span class="review-date">{{ tanggal(review.created_at) }}</span>
            </header>
            <blockquote>“{{ review.comment }}”</blockquote>
            <div v-if="review.reply" class="reply">
              <p class="reply-label">Balasan studio</p>
              <p>{{ review.reply }}</p>
            </div>
            <footer>
              <strong>{{ review.name }}</strong>
              <span>{{ review.role }}</span>
            </footer>
            </div>
          </article>
        </div>

        <p v-if="!visible.length" class="empty">Belum ada ulasan dengan rating ini.</p>

        <nav v-if="totalPages > 1" class="pager" aria-label="Navigasi halaman ulasan">
          <button type="button" :disabled="safePage === 1" @click="page = safePage - 1">Sebelumnya</button>
          <button
            v-for="number in pageNumbers"
            :key="number"
            type="button"
            :class="{ 'is-active': number === safePage }"
            :aria-current="number === safePage ? 'page' : undefined"
            @click="page = number"
          >
            {{ number }}
          </button>
          <button type="button" :disabled="safePage === totalPages" @click="page = safePage + 1">Berikutnya</button>
        </nav>
      </template>

      <section v-else class="empty-state">
        <h2>Belum ada ulasan terverifikasi</h2>
        <p>Jadi klien pertama yang membagikan pengalaman setelah pesanan selesai.</p>
        <a href="/lacak" class="btn-primary">Buka halaman lacak</a>
      </section>

      <section class="cta">
        <div>
          <h2>Sudah pernah mencetak di in.torma?</h2>
          <p>Bagikan pengalamanmu lewat WhatsApp. Ulasan tampil setelah diperiksa admin.</p>
        </div>
        <div class="cta-actions">
          <a :href="waLink" target="_blank" rel="noopener noreferrer" class="btn-primary">Tulis ulasan</a>
          <a href="/lacak" class="btn-ghost">Lacak pesanan</a>
        </div>
      </section>
    </GeistFrame>
  </main>
</template>

<style scoped>
.page-main { flex: 1; }
.page-frame { padding: 0 32px 64px; }
.page-head { padding: 48px 0 22px; }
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
  max-width: 24ch;
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 500;
  letter-spacing: -0.04em;
  line-height: 1.05;
}
.lede { margin: 0; max-width: 60ch; font-size: 0.875rem; line-height: 1.65; color: var(--text-secondary); }

.summary { display: grid; gap: 24px; padding: 20px 0; border-block: 1px solid var(--border); }
.label { margin: 0; font-family: var(--font-mono); font-size: 0.6875rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-muted); }
.rating-plate { width: 100%; align-self: stretch; }
.reflect-body { display: flex; height: 100%; flex-direction: column; gap: 8px; color: var(--rc-ink); }
.reflect-kicker { font-family: var(--font-mono); font-size: 0.625rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--rc-muted); }
.reflect-score { display: flex; align-items: baseline; gap: 7px; margin: 6px 0 2px; font-family: var(--font-display); font-size: 3.1rem; font-weight: 500; letter-spacing: -0.05em; line-height: 1; }
.reflect-outof { font-family: var(--font-mono); font-size: 0.75rem; letter-spacing: 0.02em; color: var(--rc-muted); }
.reflect-meta { margin: auto 0 0; max-width: 32ch; font-size: 0.7188rem; line-height: 1.55; color: var(--rc-muted); }
.reflect-latest { margin: 0; font-family: var(--font-mono); font-size: 0.625rem; letter-spacing: 0.02em; color: var(--rc-muted); }
.summary-bars { display: grid; gap: 2px; align-content: start; }
.bar-row {
  display: grid;
  grid-template-columns: 16px 1fr 28px;
  align-items: center;
  gap: 10px;
  padding: 4px 6px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--text-secondary);
  font-size: 0.7188rem;
  cursor: pointer;
  text-align: left;
}
.bar-row:hover, .bar-row.is-active { background: var(--surface-hover); }
.bar-row.is-active { color: var(--accent); }
.bar-star, .bar-count { font-family: var(--font-mono); }
.bar-track { display: block; height: 6px; border-radius: 999px; background: var(--surface-hover); overflow: hidden; }
.bar-fill { display: block; height: 100%; background: var(--warning); }
.bar-row.is-active .bar-fill { background: var(--accent); }

.list-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  padding: 5px 11px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.7813rem;
  cursor: pointer;
}
.chip:hover { color: var(--text-primary); border-color: var(--border-strong); }
.chip.is-active { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }
.list-tools select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.7813rem;
}

.review-grid { display: grid; gap: 14px; grid-template-columns: 1fr; }
.review-card {
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg);
  transition: border-color 180ms ease, transform 180ms ease;
}
.review-card:hover { border-color: var(--border-strong); transform: translateY(-2px); }
.review-body { display: grid; gap: 12px; }
.review-card header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.review-date { font-size: 0.7188rem; color: var(--text-muted); }
.review-card blockquote { margin: 0; font-size: 0.8438rem; line-height: 1.65; color: var(--text-primary); }
.reply { padding: 10px 12px; border-left: 2px solid var(--accent); border-radius: 0 var(--radius-sm) var(--radius-sm) 0; background: var(--bg-subtle); }
.reply p { margin: 0; font-size: 0.7813rem; line-height: 1.6; color: var(--text-secondary); }
.reply-label { margin-bottom: 4px !important; font-family: var(--font-mono); font-size: 0.6563rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); }
.review-card footer { display: grid; gap: 1px; padding-top: 10px; border-top: 1px solid var(--border); font-size: 0.75rem; color: var(--text-muted); }
.review-card strong { font-size: 0.8125rem; font-weight: 600; color: var(--text-primary); }
.empty { padding: 32px 0; font-size: 0.8438rem; color: var(--text-secondary); }

.pager { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; margin-top: 28px; }
.pager button {
  min-width: 34px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-secondary);
  font-size: 0.7813rem;
  cursor: pointer;
}
.pager button:hover:not(:disabled) { color: var(--text-primary); border-color: var(--border-strong); }
.pager button.is-active { border-color: var(--accent); color: var(--accent); }
.pager button:disabled { opacity: 0.45; cursor: not-allowed; }

.empty-state { display: grid; gap: 10px; justify-items: start; padding: 56px 0; }
.empty-state h2 { margin: 0; font-family: var(--font-display); font-size: 1.375rem; font-weight: 500; letter-spacing: -0.02em; }
.empty-state p { margin: 0; font-size: 0.8438rem; color: var(--text-secondary); }
.cta {
  display: grid;
  gap: 16px;
  margin-top: 40px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-subtle);
}
.cta h2 { margin: 0 0 6px; font-family: var(--font-display); font-size: 1.25rem; font-weight: 500; letter-spacing: -0.025em; }
.cta p { margin: 0; max-width: 56ch; font-size: 0.8438rem; line-height: 1.6; color: var(--text-secondary); }
.cta-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.btn-ghost {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg);
  color: var(--text-primary);
  font-size: 0.8125rem;
  text-decoration: none;
}
.btn-ghost:hover { border-color: var(--border-strong); background: var(--surface-hover); }
.btn-primary {
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  border-radius: var(--radius-md);
  background: var(--text-primary);
  color: var(--bg);
  font-size: 0.8125rem;
  font-weight: 500;
  text-decoration: none;
}
.btn-primary:hover { background: var(--accent); color: #fff; }

@media (max-width: 640px) {
  .page-frame { padding: 0 20px 48px; }
  .page-head { padding: 32px 0 18px; }
}
@media (min-width: 760px) {
  .review-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary { grid-template-columns: 260px 1fr; align-items: center; }
  .cta { grid-template-columns: 1fr auto; align-items: center; }
}
@media (min-width: 1080px) {
  .review-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
