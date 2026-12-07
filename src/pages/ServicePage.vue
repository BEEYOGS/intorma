<script setup lang="ts">
/**
 * Detail satu layanan: konfigurator + harga langsung dari server.
 *
 * Harga dihitung ulang setiap kali spesifikasi berubah (debounce 320 ms) supaya
 * mengetik ukuran tidak membanjiri server. Selama menghitung, total lama tetap
 * tampil dengan penanda "menghitung" agar layar tidak melompat.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ArrowLeft, ArrowRight, Heart } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Button from '../components/ui/Button.vue';
import Badge from '../components/ui/Badge.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import Tabs from '../components/ui/Tabs.vue';
import ServiceIllustration from '../components/shop/ServiceIllustration.vue';
import ServiceConfigurator from '../components/shop/ServiceConfigurator.vue';
import QuoteBreakdown from '../components/shop/QuoteBreakdown.vue';
import { bootstrapData, bootstrapLoading, findService } from '../stores/bootstrap';
import { favoriteIds, toggleFavorite } from '../stores/favorites';
import { notify } from '../stores/toast';
import { api, ApiError } from '../lib/api';
import { getDefaultSelection } from '../lib/pricing';
import { priceLabel } from '../lib/pricing';
import type { QuoteResponse, Service } from '../lib/types';

const props = defineProps<{ id: string }>();

const data = bootstrapData();
const loading = bootstrapLoading;

const service = computed<Service | undefined>(() => findService(props.id) ?? data.value.services.find((item) => item.id === props.id));

const selection = ref<Record<string, string[]>>({});
const qty = ref('1');
const widthCm = ref('');
const heightCm = ref('');

const quote = ref<QuoteResponse | null>(null);
const quoteError = ref<string | null>(null);
const quoting = ref(false);

const saved = computed(() => (service.value ? favoriteIds.value.includes(service.value.id) : false));

const mode = computed(() => service.value?.pricing_model ?? 'flat');
const hasCountGroup = computed(() => (service.value?.option_groups ?? []).some((group) => group.select_type === 'count'));
const hasBreakdownGroup = computed(() => (service.value?.option_groups ?? []).some((group) => group.select_type === 'breakdown'));

function resetFor(next: Service | undefined) {
  if (!next) return;
  selection.value = getDefaultSelection(next);
  qty.value = String(next.min_qty ?? 1);
  widthCm.value = next.pricing_model === 'area' ? '100' : '';
  heightCm.value = next.pricing_model === 'area' ? '100' : '';
}

watch(service, (next) => resetFor(next), { immediate: true });

let timer: ReturnType<typeof setTimeout> | null = null;
let requestId = 0;

async function runQuote() {
  const current = service.value;
  if (!current) return;
  const myId = ++requestId;
  quoting.value = true;
  quoteError.value = null;
  try {
    const response = await api.quote({
      serviceId: current.id,
      qty: hasCountGroup.value || hasBreakdownGroup.value ? undefined : qty.value,
      widthCm: mode.value === 'area' ? widthCm.value : undefined,
      heightCm: mode.value === 'area' ? heightCm.value : undefined,
      selected: selection.value,
    });
    if (myId !== requestId) return;
    quote.value = response.quote;
  } catch (error) {
    if (myId !== requestId) return;
    quoteError.value = error instanceof ApiError ? error.message : 'Gagal menghitung harga. Periksa koneksi lalu coba lagi.';
  } finally {
    if (myId === requestId) quoting.value = false;
  }
}

function scheduleQuote() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(runQuote, 320);
}

watch([selection, qty, widthCm, heightCm], scheduleQuote, { deep: true });
watch(service, () => scheduleQuote());

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});

function toggleSave() {
  if (!service.value) return;
  const now = toggleFavorite(service.value.id);
  notify.success(now ? 'Disimpan ke favorit' : 'Dihapus dari favorit', service.value.name);
}

const orderHref = computed(() => (service.value ? '/order?layanan=' + service.value.id : '/order'));

const detailTabs = computed(() => {
  const current = service.value;
  if (!current) return [];
  return [
    {
      key: 'spesifikasi',
      label: 'Spesifikasi',
      content: current.blurb,
    },
    {
      key: 'pengerjaan',
      label: 'Pengerjaan',
      content:
        'Estimasi ' + current.days + ' hari kerja setelah pembayaran terverifikasi dan berkas desain lengkap. ' +
        (current.requires_file ? 'Layanan ini membutuhkan berkas desain dari kamu sebelum produksi dimulai.' : 'Berkas desain disiapkan oleh studio.'),
    },
    {
      key: 'studi',
      label: 'Ilustrasi',
      content: '',
    },
  ];
});

const activeTab = ref('spesifikasi');
watch(service, () => {
  activeTab.value = 'spesifikasi';
});
</script>

<template>
  <div class="service route-enter">
    <div class="container-shell">
      <AppLink to="/katalog" class="back-link">
        <ArrowLeft width="14" height="14" />
        <span>Katalog</span>
      </AppLink>

      <div v-if="loading && !service" class="svc-loading">
        <Skeleton :height="28" :width="'42%'" />
        <Skeleton :height="320" />
      </div>

      <EmptyState
        v-else-if="!service"
        title="Layanan tidak ditemukan"
        description="Layanan yang kamu buka mungkin sudah dinonaktifkan atau tautannya salah."
      >
        <template #action>
          <Button as="a" href="/katalog" variant="primary" size="sm">Kembali ke katalog</Button>
        </template>
      </EmptyState>

      <div v-else class="svc-grid">
        <div class="svc-main">
          <div class="svc-hero">
            <Badge tone="neutral">{{ mode === 'flat' ? 'Paket desain' : mode === 'area' ? 'Per meter persegi' : 'Per unit cetak' }}</Badge>
            <h1 class="svc-title">{{ service.name }}</h1>
            <p class="svc-blurb">{{ service.blurb }}</p>
            <div class="svc-facts">
              <span class="fact">{{ priceLabel(service) }}</span>
              <span class="dot" aria-hidden="true">·</span>
              <span class="fact">± {{ service.days }} hari kerja</span>
              <span class="dot" aria-hidden="true">·</span>
              <span class="fact">TERIMA {{ service.min_qty }}{{ service.unit_label ? ' ' + service.unit_label : '' }} ke atas</span>
            </div>
          </div>

          <div class="svc-art">
            <ServiceIllustration :service-id="service.id" />
          </div>

          <Tabs v-model="activeTab" :tabs="detailTabs.map((tab) => ({ value: tab.key, label: tab.label }))" />

          <div class="svc-tab-body">
            <template v-if="activeTab === 'ilustrasi'">
              <p class="svc-tab-copy">
                Diagram ini menunjukkan gaya barang jadi dari layanan, bukan hasil produksi aktual. Warna akhir dan
                potongan mengikuti berkas desain yang disetujui saat tahap proof.
              </p>
            </template>
            <p v-else-if="activeTab === 'spesifikasi'" class="svc-tab-copy">{{ service.blurb }}</p>
            <p v-else class="svc-tab-copy">
              Estimasi {{ service.days }} hari kerja setelah pembayaran terverifikasi dan berkas desain lengkap.
              {{ service.requires_file ? 'Layanan ini membutuhkan berkas desain dari kamu sebelum produksi dimulai.' : 'Berkas desain disiapkan oleh studio.' }}
            </p>
          </div>

          <section class="svc-config">
            <h2 class="svc-section-title">Atur spesifikasi</h2>
            <ServiceConfigurator
              v-model:selection="selection"
              v-model:qty="qty"
              v-model:width-cm="widthCm"
              v-model:height-cm="heightCm"
              :service="service"
            />
          </section>
        </div>

        <aside class="svc-aside">
          <div class="quote-card">
            <div class="quote-head">
              <h2>Rincian harga</h2>
              <span v-if="quoting" class="quote-live">menghitung…</span>
            </div>
            <QuoteBreakdown :quote="quote" :loading="quoting && !quote" :error="quoteError" />
            <div class="quote-actions">
              <Button as="a" :href="orderHref" variant="primary" block :icon-right="ArrowRight">Pesan layanan ini</Button>
              <Button variant="secondary" block :icon-left="Heart" :class="{ saved }" @click="toggleSave">
                {{ saved ? 'Tersimpan di favorit' : 'Simpan ke favorit' }}
              </Button>
            </div>
            <p class="quote-fine">
              Total akhir dikonfirmasi studio setelah berkas diperiksa. Harga di halaman ini berasal langsung dari
              mesin harga server.
            </p>
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.service {
  padding-block: 1.5rem 3.5rem;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  text-decoration: none;
  margin-bottom: 1rem;
}

.back-link:hover {
  color: var(--text-primary);
}

.svc-loading {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.svc-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
}

@media (min-width: 980px) {
  .svc-grid {
    grid-template-columns: minmax(0, 1fr) 340px;
    align-items: start;
    gap: 2rem;
  }
}

.svc-main {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  min-width: 0;
}

.svc-hero {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.svc-title {
  font-family: var(--font-display);
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1.08;
  color: var(--text-primary);
}

.svc-blurb {
  font-size: 0.9375rem;
  line-height: 1.6;
  color: var(--text-secondary);
  max-width: 60ch;
}

.svc-facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  color: var(--text-muted);
}

.svc-art {
  height: 200px;
  padding: 24px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background:
    linear-gradient(var(--bg-subtle) 0 0);
  color: var(--text-primary);
}

.svc-tab-body {
  padding-top: 0.75rem;
}

.svc-tab-copy {
  font-size: 0.8125rem;
  line-height: 1.7;
  color: var(--text-secondary);
  max-width: 68ch;
}

.svc-config {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--border);
}

.svc-section-title {
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.svc-aside {
  min-width: 0;
}

@media (min-width: 980px) {
  .svc-aside {
    position: sticky;
    top: 5rem;
  }
}

.quote-card {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  box-shadow: var(--shadow-card);
}

.quote-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.quote-head h2 {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.quote-live {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--accent);
}

.quote-actions {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.quote-actions .saved {
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 34%, transparent);
}

.quote-fine {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}
</style>
