<script setup lang="ts">
/**
 * Pengaturan studio.
 *
 * Dibagi tiga: pembayaran & pengingat (yang memengaruhi pesan ke pelanggan),
 * integrasi (fakta dari server, bukan tebakan), dan akun admin. Bagian
 * integrasi sengaja hanya membaca: nilai rahasia tetap di environment server.
 */
import { computed, onMounted, ref, watch } from 'vue';
import { CircleHelp, LogOut, Plug, RefreshCw, Save, ShieldCheck } from '@lucide/vue';
import Badge from '../../components/ui/Badge.vue';
import Button from '../../components/ui/Button.vue';
import EmptyState from '../../components/ui/EmptyState.vue';
import Field from '../../components/ui/Field.vue';
import Input from '../../components/ui/Input.vue';
import Skeleton from '../../components/ui/Skeleton.vue';
import Switch from '../../components/ui/Switch.vue';
import Textarea from '../../components/ui/Textarea.vue';
import { useAdminData } from '../../stores/admin-data';
import { adminSession, signOutAdmin } from '../../stores/session';
import { notify, errorMessage } from '../../stores/toast';
import { api } from '../../lib/api';
import type { AdminIntegrationsStatus, PaymentSettings } from '../../lib/types';

const { data, loading, error, reload } = useAdminData();

const draft = ref<PaymentSettings | null>(null);
const saved = ref<PaymentSettings | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);

const integrations = ref<AdminIntegrationsStatus | null>(null);
const integrationsLoading = ref(false);
const integrationsError = ref<string | null>(null);

watch(
  () => data.value?.settings,
  (settings) => {
    if (!settings) return;
    saved.value = { ...settings };
    if (!draft.value) draft.value = { ...settings };
  },
  { immediate: true },
);

const dirty = computed(() => {
  if (!draft.value || !saved.value) return false;
  return (Object.keys(saved.value) as Array<keyof PaymentSettings>).some((key) => draft.value![key] !== saved.value![key]);
});

async function loadIntegrations() {
  integrationsLoading.value = true;
  try {
    integrations.value = await api.adminIntegrations();
    integrationsError.value = null;
  } catch (cause) {
    integrationsError.value = errorMessage(cause);
  } finally {
    integrationsLoading.value = false;
  }
}

onMounted(loadIntegrations);

function resetForm() {
  if (saved.value) draft.value = { ...saved.value };
  formError.value = null;
}

async function save() {
  if (!draft.value) return;
  const form = draft.value;
  if (form.enabled && (!form.bankName.trim() || !form.bankAccount.trim())) {
    formError.value = 'Nama bank dan nomor rekening wajib diisi bila pembayaran aktif.';
    return;
  }
  saving.value = true;
  formError.value = null;
  try {
    await api.adminUpdateSettings(form);
    notify.success('Pengaturan disimpan');
    saved.value = { ...form };
    await reload({ force: true });
  } catch (cause) {
    formError.value = errorMessage(cause);
  } finally {
    saving.value = false;
  }
}

async function logout() {
  await signOutAdmin();
  notify.info('Keluar dari konsol');
}

const health = computed(() => {
  const info = integrations.value;
  if (!info) return [];
  return [
    {
      key: 'database',
      label: 'Database',
      ok: info.database.ok,
      detail: info.database.driver === 'postgres' ? 'PostgreSQL · ' + info.database.latencyMs + ' ms' : 'Penyimpanan lokal (JSON) · ' + info.database.latencyMs + ' ms',
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      ok: info.whatsapp.configured && info.whatsapp.reachable,
      detail: info.whatsapp.configured
        ? info.whatsapp.provider + (info.whatsapp.device ? ' · ' + info.whatsapp.device : '') + (info.whatsapp.error ? ' · ' + info.whatsapp.error : '')
        : 'Belum dikonfigurasi di server',
    },
    {
      key: 'midtrans',
      label: 'Midtrans',
      ok: info.midtrans.enabled && !info.midtrans.mismatch,
      detail: info.midtrans.enabled
        ? info.midtrans.environment + (info.midtrans.mismatch ? ' · kunci tidak cocok dengan environment' : '')
        : 'Nonaktif',
    },
    {
      key: 'drive',
      label: 'Google Drive',
      ok: info.drive.enabled && info.drive.folderConfigured,
      detail: info.drive.enabled ? info.drive.authMode + (info.drive.folderConfigured ? ' · folder siap' : ' · folder belum diatur') : 'Nonaktif',
    },
    {
      key: 'push',
      label: 'Notifikasi push',
      ok: info.security.vapidConfigured,
      detail: info.security.vapidConfigured
        ? (info.security.pushSubscriptions ?? 0) + ' perangkat berlangganan'
        : 'Kunci VAPID belum diatur',
    },
  ];
});
</script>

<template>
  <div class="set">
    <header class="set-head">
      <div>
        <h1 class="set-title">Pengaturan</h1>
        <p class="set-copy">
          {{ dirty ? 'Ada perubahan yang belum disimpan.' : 'Semua perubahan tersimpan.' }}
        </p>
      </div>
      <div class="set-head-actions">
        <Button v-if="dirty" variant="ghost" size="sm" @click="resetForm">Batalkan</Button>
        <Button variant="primary" size="sm" :icon-left="Save" :loading="saving" :disabled="!dirty" @click="save">Simpan</Button>
      </div>
    </header>

    <p v-if="error" class="set-error" role="alert">{{ error }}</p>

    <div v-if="loading && !draft" class="set-loading">
      <Skeleton :height="220" />
      <Skeleton :height="140" />
    </div>

    <template v-else-if="draft">
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Pembayaran</h2>
          <label class="card-switch">
            <Switch :model-value="draft.enabled" @update:model-value="draft.enabled = $event" />
            <span>{{ draft.enabled ? 'Aktif' : 'Nonaktif' }}</span>
          </label>
        </div>
        <p class="card-hint">
          Data ini tampil di halaman pesanan pelanggan dan pada pengingat WhatsApp. Pastikan nama rekening sama dengan mutasi bank.
        </p>

        <div class="set-grid">
          <Field label="Nama bank">
            <Input v-model="draft.bankName" placeholder="BCA" />
          </Field>
          <Field label="Nomor rekening">
            <Input v-model="draft.bankAccount" placeholder="1234567890" />
          </Field>
          <Field label="Atas nama">
            <Input v-model="draft.bankHolder" placeholder="Nama pemilik rekening" />
          </Field>
        </div>

        <Field label="Catatan pembayaran" hint="Muncul di bawah instruksi transfer, mis. 'kirim bukti ke WhatsApp admin'.">
          <Textarea v-model="draft.note" :rows="2" />
        </Field>
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">WhatsApp studio</h2>
        </div>
        <div class="set-grid">
          <Field label="Nomor WhatsApp" hint="Format internasional, mis. 6281234567890.">
            <Input v-model="draft.waNumber" placeholder="628…" />
          </Field>
          <Field label="Tampilan nomor" hint="Format yang dibaca pelanggan.">
            <Input v-model="draft.waDisplay" placeholder="0812-3456-7890" />
          </Field>
        </div>
        <ul class="toggles">
          <li class="toggle-row">
            <div>
              <span class="toggle-label">Pengingat pembayaran otomatis</span>
              <p class="toggle-hint">Kirim pengingat WhatsApp bila pesanan belum dibayar melewati batas waktu.</p>
            </div>
            <Switch :model-value="draft.reminderEnabled" @update:model-value="draft.reminderEnabled = $event" />
          </li>
          <li class="toggle-row">
            <div>
              <span class="toggle-label">Ringkasan harian</span>
              <p class="toggle-hint">Pesan rekap pesanan baru dan tenggat ke nomor studio setiap pagi.</p>
            </div>
            <Switch :model-value="draft.digestEnabled" @update:model-value="draft.digestEnabled = $event" />
          </li>
          <li class="toggle-row">
            <div>
              <span class="toggle-label">Pesanan ulang mandiri</span>
              <p class="toggle-hint">Bolehkan pelanggan membuat pesanan ulang dari riwayat dengan satu klik.</p>
            </div>
            <Switch :model-value="draft.reorderEnabled" @update:model-value="draft.reorderEnabled = $event" />
          </li>
        </ul>
        <p v-if="formError" class="set-error" role="alert">{{ formError }}</p>
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Integrasi server</h2>
          <div class="card-head-actions">
            <Badge tone="neutral" size="sm"><Plug width="10" height="10" /> hanya baca</Badge>
            <Button variant="ghost" size="sm" :loading="integrationsLoading" @click="loadIntegrations">Cek</Button>
          </div>
        </div>

        <p v-if="integrationsError" class="set-error" role="alert">{{ integrationsError }}</p>

        <EmptyState v-if="integrationsLoading && !integrations" title="Memeriksa integrasi…" description="Menghubungi server sebentar lagi." />

        <ul v-else-if="integrations" class="health">
          <li v-for="item in health" :key="item.key" class="health-row">
            <span class="health-dot" :class="{ ok: item.ok }" />
            <span class="health-label">{{ item.label }}</span>
            <span class="health-detail">{{ item.detail }}</span>
          </li>
        </ul>

        <p v-if="integrations" class="card-hint">
          Kunci rahasia (Midtrans, VAPID, token WhatsApp) hanya bisa diubah lewat environment server. Bila ada yang merah, kontak pengembang.
        </p>
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Akun admin</h2>
          <Badge v-if="adminSession" tone="success" size="sm"><ShieldCheck width="10" height="10" /> sesi aktif</Badge>
        </div>
        <p class="card-hint">
          Sesi ini dibuka di perangkat Anda. Keluar untuk mengakhiri akses konsol pada browser ini.
        </p>
        <Button variant="secondary" size="sm" :icon-left="LogOut" @click="logout">Keluar dari konsol</Button>
      </section>

      <section class="card card-muted">
        <div class="card-head">
          <CircleHelp width="14" height="14" />
          <h2 class="card-title">Yang perlu diingat</h2>
        </div>
        <ul class="notes">
          <li>Harga dan kewenangan akhir tetap di server; layar ini tidak pernah menghitung sendiri nilai yang disimpan.</li>
          <li>Setiap perubahan pesanan, harga, promo, dan stok tercatat di audit dengan nama admin dan waktu.</li>
          <li>Menonaktifkan pembayaran tidak menghapus instruksi transfer pada pesanan lama — pelanggan lama tetap bisa melihat catatan yang sama.</li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.set {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 760px;
}

.set-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem;
}

.set-head-actions {
  display: flex;
  gap: 0.375rem;
}

.set-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.set-copy {
  margin-top: 0.1875rem;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.set-error {
  font-size: 0.75rem;
  color: var(--danger);
}

.set-loading {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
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

.card-muted {
  background: var(--bg-subtle);
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  color: var(--text-muted);
}

.card-head-actions {
  display: flex;
  align-items: center;
  gap: 0.3125rem;
}

.card-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.card-switch {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.6875rem;
  color: var(--text-muted);
}

.card-hint {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.set-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.5rem;
}

.toggles {
  list-style: none;
  display: flex;
  flex-direction: column;
}

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-top: 1px solid var(--border);
}

.toggle-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-primary);
}

.toggle-hint {
  margin-top: 0.0625rem;
  font-size: 0.6875rem;
  line-height: 1.5;
  color: var(--text-muted);
}

.health {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.health-row {
  display: grid;
  grid-template-columns: 8px 110px minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  font-size: 0.6875rem;
}

.health-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--danger);
}

.health-dot.ok {
  background: var(--success);
}

.health-label {
  font-weight: 500;
  color: var(--text-primary);
}

.health-detail {
  color: var(--text-muted);
}

.notes {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.3125rem;
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.notes li {
  padding-left: 0.75rem;
  border-left: 2px solid var(--border);
}
</style>
