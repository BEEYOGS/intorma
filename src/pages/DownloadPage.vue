<script setup lang="ts">
/**
 * Kirim berkas ke studio lewat Google Drive.
 *
 * Halaman ini hanya menampilkan unggahan bila server mengaktifkan Drive.
 * Berkas dikirim langsung ke Google Drive memakai resumable session, lalu
 * server memverifikasi metadata dan menyimpan tautan aman /api/upload/:code.
 */
import { computed, ref } from 'vue';
import { CheckCircle2, CloudUpload, Copy, FileText, Info } from '@lucide/vue';
import Button from '../components/ui/Button.vue';
import Field from '../components/ui/Field.vue';
import Input from '../components/ui/Input.vue';
import { api, ApiError } from '../lib/api';
import { notify, errorMessage } from '../stores/toast';
import { bootstrapData } from '../stores/bootstrap';

interface UploadResult {
  code: string;
  name: string;
  size: number;
  mime: string;
  url: string;
  proxyUrl: string;
}

const gateways = computed(() => bootstrapData().value.gateways);
const driveReady = computed(() => gateways.value?.driveEnabled !== false);

const file = ref<File | null>(null);
const busy = ref(false);
const status = ref<string | null>(null);
const error = ref<string | null>(null);
const result = ref<UploadResult | null>(null);
const dragOver = ref(false);

const MAX_BYTES = 200 * 1024 * 1024;

function pick(event: Event) {
  const input = event.target as HTMLInputElement;
  const chosen = input.files?.[0] ?? null;
  accept(chosen);
}

function accept(chosen: File | null) {
  error.value = null;
  result.value = null;
  if (!chosen) {
    file.value = null;
    return;
  }
  if (chosen.size > MAX_BYTES) {
    error.value = 'Berkas terlalu besar. Maksimal 200 MB per file.';
    file.value = null;
    return;
  }
  file.value = chosen;
}

function drop(event: DragEvent) {
  dragOver.value = false;
  accept(event.dataTransfer?.files?.[0] ?? null);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

async function upload() {
  const chosen = file.value;
  if (!chosen) {
    error.value = 'Pilih berkas terlebih dahulu.';
    return;
  }
  busy.value = true;
  error.value = null;
  status.value = 'Menyiapkan sesi unggah...';
  try {
    const session = await api.getUploadSession();
    status.value = 'Mengunggah langsung ke Google Drive...';
    const init = await api.initDriveUpload(session.token, {
      fileName: chosen.name,
      mimeType: chosen.type || 'application/octet-stream',
      fileSize: chosen.size,
    });
    const response = await fetch(init.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': chosen.type || 'application/octet-stream',
        'Content-Length': String(chosen.size),
      },
      body: chosen,
    });
    if (!response.ok) throw new Error('Google Drive menolak unggahan (' + response.status + ').');
    const payload = (await response.json()) as { id?: string };
    if (!payload.id) throw new Error('Drive tidak mengembalikan ID berkas.');
    status.value = 'Memverifikasi berkas di server...';
    const finalized = await api.finalizeDriveUpload(session.token, payload.id);
    result.value = {
      code: finalized.code,
      name: finalized.name,
      size: finalized.size,
      mime: finalized.mime,
      url: finalized.url,
      proxyUrl: finalized.proxyUrl,
    };
    status.value = null;
    file.value = null;
    notify.success('Berkas terkirim', 'Tempelkan tautan aman ini di formulir pesanan.');
  } catch (cause) {
    status.value = null;
    error.value = cause instanceof ApiError ? errorMessage(cause) : cause instanceof Error ? cause.message : 'Unggahan gagal.';
  } finally {
    busy.value = false;
  }
}

function absolute(path: string): string {
  if (!path) return '';
  if (/^https?:/i.test(path)) return path;
  return window.location.origin + path;
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    notify.success('Tautan disalin');
  } catch {
    notify.error('Tidak bisa menyalin', 'Salin tautannya secara manual.');
  }
}
</script>
<template>
  <div class="dl-page">
    <header class="dl-head">
      <h1 class="dl-title"><CloudUpload width="18" height="18" /> Kirim berkas</h1>
      <p class="dl-sub">
        Materi desain, referensi, atau foto kondisi lapangan bisa diunggah langsung ke folder studio.
      </p>
    </header>

    <section v-if="!driveReady" class="dl-off">
      <Info width="15" height="15" />
      <div>
        <p class="off-title">Unggahan berkas belum aktif</p>
        <p class="off-text">
          Studio belum menghubungkan Google Drive. Kirim berkas lewat WhatsApp atau tempel tautan Drive di formulir pesanan.
        </p>
      </div>
    </section>

    <template v-else>
      <section
        class="dropzone"
        :class="{ over: dragOver, filled: !!file }"
        @dragover.prevent="dragOver = true"
        @dragleave.prevent="dragOver = false"
        @drop.prevent="drop"
      >
        <FileText v-if="file" width="26" height="26" />
        <CloudUpload v-else width="26" height="26" />
        <template v-if="file">
          <p class="dz-name">{{ file.name }}</p>
          <p class="dz-meta">{{ formatBytes(file.size) }} · {{ file.type || 'tipe tidak dikenal' }}</p>
          <Button variant="ghost" size="sm" @click="file = null">Ganti berkas</Button>
        </template>
        <template v-else>
          <p class="dz-name">Tarik berkas ke sini</p>
          <p class="dz-meta">Maksimal 200 MB per berkas, format apa pun.</p>
          <label class="dz-pick">
            <input type="file" class="dz-input" @change="pick" />
            <span>Pilih berkas</span>
          </label>
        </template>
      </section>

      <p v-if="status" class="dl-status">{{ status }}</p>
      <p v-if="error" class="dl-error" role="alert">{{ error }}</p>

      <div class="dl-actions">
        <Button variant="primary" :icon-left="CloudUpload" :loading="busy" :disabled="!file" @click="upload">
          Unggah berkas
        </Button>
      </div>

      <section v-if="result" class="result">
        <div class="result-head">
          <CheckCircle2 width="15" height="15" />
          <p class="result-title">Berkas tersimpan</p>
        </div>
        <dl class="result-facts">
          <div class="fact">
            <dt>Nama berkas</dt>
            <dd>{{ result.name }}</dd>
          </div>
          <div class="fact">
            <dt>Ukuran</dt>
            <dd>{{ formatBytes(result.size) }}</dd>
          </div>
          <div class="fact">
            <dt>Kode berkas</dt>
            <dd class="mono">{{ result.code }}</dd>
          </div>
        </dl>
        <Field label="Tautan aman" hint="Tempel tautan ini di kolom berkas pada formulir pesanan.">
          <div class="copy-row">
            <Input :model-value="absolute(result.proxyUrl)" readonly />
            <Button variant="secondary" size="sm" :icon-left="Copy" @click="copy(absolute(result.proxyUrl))">Salin</Button>
          </div>
        </Field>
        <a :href="absolute(result.proxyUrl)" target="_blank" rel="noopener noreferrer" class="result-link">
          Buka berkas
        </a>
      </section>

      <footer class="dl-foot">
        <p class="foot-title">Berkas dikirim langsung ke Google Drive studio.</p>
        <p class="foot-sub">
          Server hanya menyimpan metadata dan tautan aman. Tautan bisa kamu bagikan ke studio bila unggahan gagal.
        </p>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.dl-page {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 680px;
  margin-inline: auto;
  padding: 1rem;
}

.dl-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.dl-title {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.dl-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.dl-off {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--warning) 34%, transparent);
  background: color-mix(in oklab, var(--warning) 7%, transparent);
  color: color-mix(in oklab, var(--warning) 72%, var(--text-primary));
}

.off-title {
  font-size: 0.8125rem;
  font-weight: 500;
}

.off-text {
  font-size: 0.75rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3125rem;
  padding: 1.75rem 1rem;
  border-radius: var(--radius-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-subtle);
  color: var(--text-muted);
  text-align: center;
  transition: border-color 160ms var(--motion-ease), background 160ms var(--motion-ease);
}

.dropzone.over {
  border-color: var(--accent);
  background: color-mix(in oklab, var(--accent) 6%, transparent);
}

.dropzone.filled {
  border-style: solid;
  border-color: var(--border-strong);
}

.dz-name {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dz-meta {
  font-family: var(--font-mono);
  font-size: 0.625rem;
  color: var(--text-muted);
}

.dz-pick {
  margin-top: 0.25rem;
  font-size: 0.6875rem;
  color: var(--accent);
  cursor: pointer;
}

.dz-input {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}

.dl-status {
  font-size: 0.6875rem;
  color: var(--text-secondary);
}

.dl-error {
  font-size: 0.6875rem;
  color: var(--danger);
}

.dl-actions {
  display: flex;
  justify-content: flex-end;
}

.result {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid color-mix(in oklab, var(--success) 32%, transparent);
  background: color-mix(in oklab, var(--success) 5%, transparent);
}

.result-head {
  display: inline-flex;
  align-items: center;
  gap: 0.3125rem;
  color: color-mix(in oklab, var(--success) 82%, var(--text-primary));
}

.result-title {
  font-size: 0.8125rem;
  font-weight: 500;
}

.result-facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.5rem;
}

.fact dt {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.fact dd {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-primary);
}

.mono {
  font-family: var(--font-mono);
}

.copy-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.result-link {
  font-size: 0.6875rem;
  color: var(--accent);
  text-decoration: none;
}

.dl-foot {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.foot-title {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary);
}

.foot-sub {
  font-size: 0.6875rem;
  line-height: 1.55;
  color: var(--text-muted);
}
</style>
