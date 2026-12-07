<script setup lang="ts">
/**
 * Halaman pemesanan.
 *
 * Alur dibuat satu kolom agar pelanggan tidak kehilangan konteks: pilih layanan,
 * isi brief singkat, lalu kirim. Harga selalu berasal dari server lewat
 * /api/quote, termasuk saat keranjang mengirim beberapa layanan sekaligus.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { ArrowLeft, Check, ClipboardList, Send } from '@lucide/vue';
import AppLink from '../shell/AppLink.vue';
import Badge from '../components/ui/Badge.vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Field from '../components/ui/Field.vue';
import Input from '../components/ui/Input.vue';
import Skeleton from '../components/ui/Skeleton.vue';
import Textarea from '../components/ui/Textarea.vue';
import ServiceConfigurator from '../components/shop/ServiceConfigurator.vue';
import QuoteBreakdown from '../components/shop/QuoteBreakdown.vue';
import { api, ApiError } from '../lib/api';
import { push } from '../lib/router';
import { notify, errorMessage } from '../stores/toast';
import { bootstrapData, findService } from '../stores/bootstrap';
import { cartItems, clearCart, removeFromCart } from '../stores/cart';
import { customerSession, rememberFromOrder } from '../stores/session';
import { getDefaultSelection } from '../lib/pricing';
import { formatQty, normalizeWA, rupiah } from '../lib/format';
import type { QuoteResponse, Service } from '../lib/types';

const data = bootstrapData();
const services = computed(() => data.value.services.filter((service) => service.active));

const pickedId = ref<string>('');
const picked = computed<Service | undefined>(() => findService(pickedId.value) ?? services.value.find((service) => service.id === pickedId.value));

const selection = ref<Record<string, string[]>>({});
const qty = ref('1');
const widthCm = ref('');
const heightCm = ref('');

const quote = ref<QuoteResponse | null>(null);
const quoteError = ref<string | null>(null);
const quoting = ref(false);

const form = ref({
  name: customerSession.value?.name ?? '',
  wa: customerSession.value?.wa ?? '',
  brief: '',
  fileLink: '',
  fileName: '',
  promoCode: '',
  designAck: false,
});
const formErrors = ref<Record<string, string>>({});
const submitting = ref(false);

const mode = computed(() => picked.value?.pricing_model ?? 'flat');

function resetFor(service: Service | undefined) {
  if (!service) return;
  selection.value = getDefaultSelection(service);
  qty.value = String(service.min_qty ?? 1);
  widthCm.value = service.pricing_model === 'area' ? '100' : '';
  heightCm.value = service.pricing_model === 'area' ? '100' : '';
}

watch(picked, (next) => resetFor(next), { immediate: true });

let timer: ReturnType<typeof setTimeout> | null = null;

async function runQuote() {
  const service = picked.value;
  if (!service) {
    quote.value = null;
    return;
  }
  quoting.value = true;
  try {
    const result = await api.quote({
      serviceId: service.id,
      qty: qty.value,
      widthCm: widthCm.value,
      heightCm: heightCm.value,
      selected: selection.value,
      promoCode: form.value.promoCode.trim(),
    });
    quote.value = result.quote;
    quoteError.value = null;
  } catch (cause) {
    quoteError.value = errorMessage(cause);
  } finally {
    quoting.value = false;
  }
}

watch(
  [selection, qty, widthCm, heightCm, pickedId],
  () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void runQuote(), 320);
  },
  { deep: true },
);

watch(() => form.value.promoCode, () => {
  if (!form.value.promoCode.trim()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void runQuote(), 400);
});

onMounted(() => {
  const first = cartItems.value[0]?.serviceId;
  pickedId.value = first && findService(first) ? first : services.value[0]?.id ?? '';
  void runQuote();
});

function validate(): boolean {
  const errors: Record<string, string> = {};
  if (form.value.name.trim().length < 2) errors.name = 'Tulis nama pemesan.';
  if (normalizeWA(form.value.wa).length < 9) errors.wa = 'Nomor WhatsApp tidak valid.';
  if (form.value.brief.trim().length < 10) errors.brief = 'Brief minimal 10 karakter agar kami paham kebutuhanmu.';
  if (picked.value?.requires_file && !form.value.fileLink.trim()) {
    errors.fileLink = 'Layanan ini butuh berkas referensi atau materi desain.';
  }
  if (form.value.fileLink.trim() && !/^https?:\/\//i.test(form.value.fileLink.trim())) {
    errors.fileLink = 'Tautan harus diawali http:// atau https://.';
  }
  if (!form.value.designAck) errors.designAck = 'Konfirmasi bahwa brief sudah final sebelum dikirim.';
  formErrors.value = errors;
  return Object.keys(errors).length === 0;
}

async function submit() {
  if (!picked.value) return;
  if (!validate()) return;
  submitting.value = true;
  try {
    const result = await api.createOrder({
      serviceId: picked.value.id,
      name: form.value.name.trim(),
      wa: normalizeWA(form.value.wa),
      brief: form.value.brief.trim(),
      fileLink: form.value.fileLink.trim(),
      fileName: form.value.fileName.trim(),
      qty: qty.value,
      widthCm: widthCm.value,
      heightCm: heightCm.value,
      selected: selection.value,
      promoCode: form.value.promoCode.trim(),
      designAck: form.value.designAck,
    });
    rememberFromOrder({ name: result.order.name, wa: result.order.wa });
    clearCart();
    notify.success('Pesanan terkirim', 'Simpan kode ' + result.order.code + ' untuk melacak pesanan.');
    push('/lacak/' + result.order.code);
  } catch (cause) {
    notify.error('Pesanan gagal dikirim', errorMessage(cause));
  } finally {
    submitting.value = false;
  }
}

function serviceName(serviceId: string): string {
  return findService(serviceId)?.name ?? serviceId;
}

function useCartItem(serviceId: string) {
  pickedId.value = serviceId;
}

function dismissCartItem(serviceId: string) {
  removeFromCart(serviceId);
}
</script>
<template>
  <div class="order-page">
    <header class="order-head">
      <AppLink to="/katalog" class="back"><ArrowLeft width="13" height="13" /> Katalog</AppLink>
      <h1 class="order-title">Formulir pesanan</h1>
      <p class="order-sub">Tidak perlu akun. Isi brief, kirim, lalu simpan kodenya untuk melacak produksi.</p>
    </header>

    <Skeleton v-if="!services.length" :height="220" />

    <EmptyState
      v-else-if="!picked"
      title="Belum ada layanan aktif"
      description="Katalog sedang diperbarui. Hubungi studio lewat WhatsApp untuk pesanan manual."
    />

    <div v-else class="layout">
      <form class="form" @submit.prevent="submit">
        <section v-if="cartItems.length" class="card">
          <h2 class="card-title"><ClipboardList width="13" height="13" /> Dari keranjang</h2>
          <ul class="cart-list">
            <li v-for="item in cartItems" :key="item.serviceId" class="cart-item" :class="{ active: item.serviceId === pickedId }">
              <button type="button" class="cart-pick" @click="useCartItem(item.serviceId)">
                <span class="cart-name">{{ serviceName(item.serviceId) }}</span>
                <span class="cart-qty">{{ formatQty(item.qty) }} pcs</span>
              </button>
              <button type="button" class="cart-remove" aria-label="Hapus dari keranjang" @click="dismissCartItem(item.serviceId)">
                Hapus
              </button>
            </li>
          </ul>
        </section>

        <section class="card">
          <h2 class="card-title">1. Pilih layanan</h2>
          <div class="service-grid">
            <button
              v-for="service in services"
              :key="service.id"
              type="button"
              class="service-chip"
              :class="{ active: service.id === pickedId }"
              @click="pickedId = service.id"
            >
              <span class="chip-name">{{ service.name }}</span>
              <span class="chip-meta">{{ service.days }} hari kerja</span>
            </button>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title">2. Spesifikasi</h2>
          <ServiceConfigurator
            :service="picked"
            v-model:selection="selection"
            v-model:qty="qty"
            v-model:width-cm="widthCm"
            v-model:height-cm="heightCm"
          />
        </section>

        <section class="card">
          <h2 class="card-title">3. Data pemesan</h2>
          <div class="row">
            <Field label="Nama" :error="formErrors.name" required>
              <Input v-model="form.name" placeholder="Nama atau nama brand" autocomplete="name" />
            </Field>
            <Field label="WhatsApp" :error="formErrors.wa" hint="Dipakai untuk konfirmasi dan melacak pesanan." required>
              <Input v-model="form.wa" type="tel" placeholder="0812xxxxxxx" autocomplete="tel" />
            </Field>
          </div>
          <Field label="Brief" :error="formErrors.brief" hint="Ceritakan tujuan, gaya visual, warna merek, dan hal yang harus dihindari." required>
            <Textarea v-model="form.brief" :rows="5" placeholder="Contoh: logo untuk kedai kopi, gaya hangat dan sederhana, hindari warna merah." />
          </Field>
          <div class="row">
            <Field
              label="Tautan berkas"
              :error="formErrors.fileLink"
              :hint="picked.requires_file ? 'Layanan ini butuh materi desain (Drive/Dropbox).' : 'Opsional, mis. tautan referensi atau aset desain.'"
            >
              <Input v-model="form.fileLink" placeholder="https://drive.google.com/..." />
            </Field>
            <Field label="Nama berkas" hint="Membantu kami menemukan berkas di folder bersama.">
              <Input v-model="form.fileName" placeholder="logo-referensi.zip" />
            </Field>
          </div>
        </section>

        <section class="card">
          <h2 class="card-title">4. Promo</h2>
          <div class="row">
            <Field label="Kode promo" hint="Total dihitung ulang otomatis setelah kode dimasukkan.">
              <Input v-model="form.promoCode" placeholder="HEMAT10" />
            </Field>
          </div>
          <p v-if="quote?.promoError" class="promo-error" role="status">{{ quote.promoError }}</p>
        </section>

        <section class="card">
          <label class="ack">
            <input v-model="form.designAck" type="checkbox" />
            <span>
              Saya sudah memastikan teks, ukuran, dan materi pada brief ini benar. Perubahan setelah produksi dimulai
              akan dikenai biaya tambahan sesuai kebijakan studio.
            </span>
          </label>
          <p v-if="formErrors.designAck" class="field-error">{{ formErrors.designAck }}</p>
        </section>

        <div class="submit-bar">
          <div class="submit-total">
            <span class="submit-label">Perkiraan total</span>
            <span class="submit-value">{{ quote ? rupiah(quote.total) : 'Menghitung...' }}</span>
          </div>
          <Button variant="primary" type="submit" :icon-left="Send" :loading="submitting">Kirim pesanan</Button>
        </div>
      </form>

      <aside class="aside">
        <QuoteBreakdown :quote="quote" :loading="quoting" :error="quoteError" />
        <section class="card card-quiet">
          <h2 class="card-title">Setelah pesanan dikirim</h2>
          <ol class="steps">
            <li>Studio meninjau brief lalu mengirim invoice.</li>
            <li>Kamu mengirim bukti transfer dari halaman lacak.</li>
            <li>Produksi berjalan dan progres bisa kamu pantau kapan saja.</li>
          </ol>
          <Badge tone="accent" size="sm"><Check width="10" height="10" /> Tanpa biaya untuk revisi minor</Badge>
        </section>
      </aside>
    </div>
  </div>
</template>
<style scoped>
.order-page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 1080px;
  margin-inline: auto;
  padding: 1rem;
}

.order-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
  text-decoration: none;
}

.back:hover {
  color: var(--text-primary);
}

.order-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.order-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 0.75rem;
  align-items: start;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.aside {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  position: sticky;
  top: 1rem;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
  padding: 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
}

.card-quiet {
  background: var(--bg-subtle);
}

.card-title {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.5rem;
}

.service-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.service-chip {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.0625rem;
  padding: 0.4375rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
  cursor: pointer;
  text-align: left;
}

.service-chip:hover {
  border-color: var(--border-strong);
}

.service-chip.active {
  border-color: var(--accent);
  background: color-mix(in oklab, var(--accent) 7%, var(--bg));
}

.chip-name {
  font-size: 0.75rem;
  color: var(--text-primary);
}

.chip-meta {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.cart-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.cart-item {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.3125rem 0.375rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
}

.cart-item.active {
  border-color: var(--accent);
}

.cart-pick {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 0.75rem;
  color: var(--text-primary);
  text-align: left;
}

.cart-qty {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  color: var(--text-muted);
}

.cart-remove {
  border: none;
  background: transparent;
  font-size: 0.625rem;
  color: var(--text-muted);
  cursor: pointer;
}

.cart-remove:hover {
  color: var(--danger);
}

.promo-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

.ack {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--text-secondary);
  cursor: pointer;
}

.ack input {
  margin-top: 0.1875rem;
  accent-color: var(--accent);
}

.field-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

.submit-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 0.875rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: var(--surface);
}

.submit-total {
  display: flex;
  flex-direction: column;
  gap: 0.0625rem;
}

.submit-label {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.submit-value {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
}

.steps {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.steps li {
  padding-left: 1rem;
  position: relative;
}

.steps li::before {
  content: '';
  position: absolute;
  left: 0.25rem;
  top: 0.4375rem;
  width: 4px;
  height: 4px;
  border-radius: 9999px;
  background: var(--border-strong);
}

@media (max-width: 920px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .aside {
    position: static;
  }
}
</style>
