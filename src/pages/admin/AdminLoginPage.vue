<script setup lang="ts">
/**
 * Masuk konsol.
 *
 * Perilaku mengikuti server:
 * - bila belum ada kata sandi sama sekali (auth-status.needsSetup), layar
 *   berubah menjadi "buat kata sandi awal";
 * - bila ada secret tambahan (ADMIN_SECRET), input secret wajib diisi;
 * - galat selalu ditampilkan apa adanya agar tidak menebak penyebabnya.
 */
import { computed, onMounted, ref } from 'vue';
import { ArrowLeft, KeyRound, ShieldCheck } from '@lucide/vue';
import AppLink from '../../shell/AppLink.vue';
import BrandLogo from '../../components/ui/BrandLogo.vue';
import Button from '../../components/ui/Button.vue';
import Field from '../../components/ui/Field.vue';
import Input from '../../components/ui/Input.vue';
import Spinner from '../../components/ui/Spinner.vue';
import Noise from '../../vue-bits/Noise/Noise.vue';
import { api, ApiError, type AdminAuthStatus } from '../../lib/api';
import { bootstrapAdmin, signInAdmin } from '../../stores/session';
import { push } from '../../lib/router';
import { notify } from '../../stores/toast';

const status = ref<AdminAuthStatus | null>(null);
const statusError = ref<string | null>(null);
const password = ref('');
const confirm = ref('');
const secret = ref('');
const busy = ref(false);
const error = ref<string | null>(null);

const needsSetup = computed(() => status.value?.needsSetup === true);
const secretRequired = computed(() => status.value?.secretRequired === true);

const canSubmit = computed(() => {
  if (busy.value) return false;
  if (password.value.length < 6) return false;
  if (needsSetup.value) return confirm.value === password.value;
  if (secretRequired.value) return secret.value.trim().length > 0;
  return true;
});

onMounted(async () => {
  try {
    status.value = await api.adminAuthStatus();
  } catch (cause) {
    statusError.value =
      cause instanceof ApiError ? cause.message : 'Status konsol tidak bisa dibaca. Periksa koneksi server.';
  }
});

function reload() {
  window.location.reload();
}

async function submit() {
  if (!canSubmit.value) return;
  busy.value = true;
  error.value = null;
  try {
    if (needsSetup.value) {
      await bootstrapAdmin(password.value);
      notify.success('Kata sandi konsol dibuat', 'Simpan baik-baik; hanya pemilik studio yang boleh tahu.');
    } else {
      await signInAdmin(secretRequired.value ? secret.value.trim() + ':' + password.value : password.value);
    }
    push('/admin/pemilik', { replace: true });
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.message : 'Tidak bisa masuk. Coba lagi.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login">
    <Noise :opacity="0.04" :size="1.6" :fps="12" class="login-noise" />

    <header class="login-top">
      <AppLink to="/" class="login-home">
        <ArrowLeft width="14" height="14" />
        <span>Kembali ke toko</span>
      </AppLink>
    </header>

    <main class="login-main">
      <div class="login-card">
        <div class="login-brand">
          <BrandLogo size="md" />
          <span class="login-pill"><ShieldCheck width="12" height="12" /> Konsol studio</span>
        </div>

        <template v-if="statusError">
          <p class="login-error" role="alert">{{ statusError }}</p>
          <Button variant="secondary" block @click="reload()">Muat ulang halaman</Button>
        </template>

        <template v-else-if="status">
          <h1 class="login-title">{{ needsSetup ? 'Buat kata sandi konsol' : 'Masuk ke konsol' }}</h1>
          <p class="login-lede">
            {{ needsSetup
              ? 'Belum ada kata sandi. Tetapkan sekarang — kata sandi ini mengunci seluruh data pesanan, pelanggan, dan keuangan.'
              : 'Konsol hanya untuk pemilik studio. Kata sandi disimpan sebagai hash di server, bukan di perangkat.' }}
          </p>

          <form class="login-form" @submit.prevent="submit">
            <Field v-if="!needsSetup && secretRequired" label="Secret konsol" hint="Nilai ADMIN_SECRET di server.">
              <Input v-model="secret" type="password" autocomplete="off" placeholder="••••••••" required />
            </Field>

            <Field :label="needsSetup ? 'Kata sandi baru' : 'Kata sandi'" hint="Minimal 6 karakter.">
              <Input
                v-model="password"
                type="password"
                :autocomplete="needsSetup ? 'new-password' : 'current-password'"
                placeholder="••••••••"
                required
              />
            </Field>

            <Field v-if="needsSetup" label="Ulangi kata sandi" :invalid="confirm.length > 0 && confirm !== password">
              <Input
                v-model="confirm"
                type="password"
                autocomplete="new-password"
                placeholder="••••••••"
                :invalid="confirm.length > 0 && confirm !== password"
                required
              />
            </Field>

            <p v-if="error" class="login-error" role="alert">{{ error }}</p>

            <Button type="submit" variant="primary" block :disabled="!canSubmit" :icon-left="needsSetup ? KeyRound : undefined">
              <Spinner v-if="busy" :size="14" />
              <span v-else>{{ needsSetup ? 'Simpan kata sandi' : 'Masuk' }}</span>
            </Button>
          </form>

          <p class="login-fine">
            {{ needsSetup
              ? 'Setelah tersimpan, layar ini menjadi halaman masuk biasa.'
              : 'Lupa kata sandi? Hapus nilai ADMIN_PASSWORD_HASH di server lalu buka halaman ini untuk membuat ulang.' }}
          </p>
        </template>

        <div v-else class="login-skeleton">
          <Spinner />
          <span>Memeriksa status konsol…</span>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.login {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  background: var(--bg-subtle);
  overflow: hidden;
}

.login-noise {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.login-top {
  position: relative;
  z-index: 1;
  padding: 1rem 1.25rem;
}

.login-home {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  text-decoration: none;
}

.login-home:hover {
  color: var(--text-primary);
}

.login-main {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  padding: 1.25rem;
}

.login-card {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  width: min(100%, 400px);
  padding: 1.5rem;
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
  background: var(--bg);
  box-shadow: var(--shadow-card);
}

.login-brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.25rem;
}

.login-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  height: 24px;
  padding-inline: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.login-title {
  font-family: var(--font-display);
  font-size: 1.375rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--text-primary);
}

.login-lede {
  font-size: 0.8125rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.login-error {
  font-size: 0.75rem;
  line-height: 1.5;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklab, var(--danger) 30%, transparent);
  background: color-mix(in oklab, var(--danger) 9%, transparent);
  color: var(--danger);
}

.login-fine {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.login-skeleton {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
  color: var(--text-muted);
  padding-block: 1.5rem;
}
</style>