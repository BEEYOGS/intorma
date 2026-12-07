<script setup lang="ts">
/**
 * Pertanyaan yang sering ditanyakan.
 *
 * Isi FAQ ditulis di satu tempat dan dipakai halaman ini juga footer agar
 * jawaban konsisten. Pencarian sederhana membantu pelanggan menemukan topik
 * tanpa membaca seluruh daftar.
 */
import { computed, ref } from 'vue';
import { MessageCircle, Search } from '@lucide/vue';
import Button from '../components/ui/Button.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import Input from '../components/ui/Input.vue';
import { bootstrapData } from '../stores/bootstrap';
import { formatWaDisplay, waHref } from '../lib/format';

interface FaqEntry {
  id: string;
  topic: string;
  question: string;
  answer: string;
}

const ENTRIES: FaqEntry[] = [
  {
    id: 'order',
    topic: 'Pesanan',
    question: 'Bagaimana cara memesan?',
    answer:
      'Pilih layanan di katalog, tentukan spesifikasi, lalu isi formulir pesanan. Kamu langsung menerima kode pesanan untuk melacak progres produksi. Tidak perlu membuat akun.',
  },
  {
    id: 'brief',
    topic: 'Pesanan',
    question: 'Brief seperti apa yang memudahkan proses?',
    answer:
      'Sebutkan tujuan, gaya visual, warna merek, ukuran akhir, dan referensi. Untuk layanan yang butuh materi desain, siapkan tautan Drive atau Dropbox berisi file mentah (AI, PDF, atau PSD).',
  },
  {
    id: 'price',
    topic: 'Harga',
    question: 'Apakah total di kalkulator sudah final?',
    answer:
      'Angka di kalkulator adalah perkiraan berdasarkan tarif resmi. Total final dikunci di invoice setelah brief ditinjau, termasuk penyesuaian minimum order bila ada.',
  },
  {
    id: 'promo',
    topic: 'Harga',
    question: 'Bagaimana cara memakai kode promo?',
    answer:
      'Masukkan kode di formulir pesanan. Sistem memvalidasi masa berlaku dan batas minimumnya lalu menampilkan diskonnya. Kode yang tidak valid tidak mengubah total.',
  },
  {
    id: 'payment',
    topic: 'Pembayaran',
    question: 'Bagaimana pembayaran dilakukan?',
    answer:
      'Transfer sesuai total ke rekening studio, lalu kirim bukti lewat halaman lacak. Studio memverifikasi maksimal 1x24 jam dan status berubah menjadi lunas.',
  },
  {
    id: 'deadline',
    topic: 'Waktu',
    question: 'Kapan pesanan selesai?',
    answer:
      'Estimasi hari kerja tiap layanan tercantum di halaman layanan. Tenggat resmi muncul di halaman lacak setelah brief dikonfirmasi, dan dihitung sejak materi lengkap diterima.',
  },
  {
    id: 'revision',
    topic: 'Revisi',
    question: 'Berapa kali revisi yang didapat?',
    answer:
      'Setiap layanan desain mendapat dua kali revisi minor tanpa biaya. Revisi desain dari awal atau perubahan spesifikasi setelah produksi jalan dikenai biaya tambahan.',
  },
  {
    id: 'files',
    topic: 'Berkas',
    question: 'File apa yang saya terima?',
    answer:
      'Desain dikirim dalam format cetak (PDF), file editable, dan aset siap media sosial bila termasuk paket. Tautan unduhan tersedia di halaman lacak pesanan.',
  },
  {
    id: 'cancel',
    topic: 'Pesanan',
    question: 'Bisakah pesanan dibatalkan?',
    answer:
      'Bisa, selama pesanan belum selesai. Ajukan pembatalan dari halaman lacak dengan alasan yang jelas. Bila sudah dibayar, pengembalian dana mengikuti progres pekerjaan.',
  },
  {
    id: 'qc',
    topic: 'Produksi',
    question: 'Apakah ada garansi kualitas?',
    answer:
      'Setiap hasil cetak melewati pemeriksaan QC. Bila ada cacat produksi dari sisi kami, kami cetak ulang tanpa biaya. Komplain disertai foto membantu kami menindak cepat.',
  },
];

const settings = computed(() => bootstrapData().value.settings);
const query = ref('');
const openId = ref<string | null>(ENTRIES[0]?.id ?? null);

const topics = computed(() => Array.from(new Set(ENTRIES.map((entry) => entry.topic))));
const activeTopic = ref<string>('Semua');

const filtered = computed(() => {
  const term = query.value.trim().toLowerCase();
  return ENTRIES.filter((entry) => {
    if (activeTopic.value !== 'Semua' && entry.topic !== activeTopic.value) return false;
    if (!term) return true;
    return (entry.question + ' ' + entry.answer).toLowerCase().includes(term);
  });
});

function toggle(id: string) {
  openId.value = openId.value === id ? null : id;
}

function chat() {
  const number = settings.value?.waNumber;
  if (!number) return;
  window.open(waHref(number, 'Halo studio, saya ingin bertanya.'), '_blank', 'noopener');
}
</script>
<template>
  <div class="faq-page">
    <header class="faq-head">
      <h1 class="faq-title">Pertanyaan umum</h1>
      <p class="faq-sub">Alur pesanan, harga, revisi, sampai berkas akhir.</p>
    </header>

    <div class="faq-controls">
      <div class="search">
        <Search width="14" height="14" aria-hidden="true" />
        <Input v-model="query" placeholder="Cari topik, mis. revisi" aria-label="Cari pertanyaan" />
      </div>
      <div class="topics">
        <button
          v-for="topic in ['Semua', ...topics]"
          :key="topic"
          type="button"
          class="topic"
          :class="{ active: activeTopic === topic }"
          @click="activeTopic = topic"
        >
          {{ topic }}
        </button>
      </div>
    </div>

    <EmptyState
      v-if="!filtered.length"
      title="Belum ada yang cocok"
      description="Coba kata kunci lain, atau tanyakan langsung lewat WhatsApp."
    />

    <ul v-else class="faq-list">
      <li v-for="entry in filtered" :key="entry.id" class="faq-item" :class="{ open: openId === entry.id }">
        <button type="button" class="faq-q" :aria-expanded="openId === entry.id" @click="toggle(entry.id)">
          <span class="faq-topic">{{ entry.topic }}</span>
          <span class="faq-text">{{ entry.question }}</span>
          <span class="faq-sign" aria-hidden="true">{{ openId === entry.id ? '-' : '+' }}</span>
        </button>
        <p v-if="openId === entry.id" class="faq-a">{{ entry.answer }}</p>
      </li>
    </ul>

    <footer class="faq-foot">
      <div>
        <p class="foot-title">Masih ada pertanyaan?</p>
        <p class="foot-sub">
          {{ formatWaDisplay(settings?.waNumber) || 'Hubungi studio lewat WhatsApp.' }} · dijawab pada jam kerja WIB.
        </p>
      </div>
      <Button variant="primary" size="sm" :icon-left="MessageCircle" @click="chat">Chat studio</Button>
    </footer>
  </div>
</template>

<style scoped>
.faq-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  max-width: 760px;
  margin-inline: auto;
  padding: 1rem;
}

.faq-head {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.faq-title {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}

.faq-sub {
  font-size: 0.8125rem;
  color: var(--text-muted);
}

.faq-controls {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.search {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding-inline: 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--bg-subtle);
  color: var(--text-muted);
}

.topics {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.topic {
  height: 26px;
  padding-inline: 0.5rem;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: transparent;
  font-size: 0.6875rem;
  color: var(--text-muted);
  cursor: pointer;
}

.topic.active {
  border-color: var(--accent);
  background: color-mix(in oklab, var(--accent) 10%, transparent);
  color: color-mix(in oklab, var(--accent) 78%, var(--text-primary));
}

.faq-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.faq-item {
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--bg);
  overflow: hidden;
}

.faq-item.open {
  border-color: var(--border-strong);
}

.faq-q {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.625rem 0.75rem;
  border: none;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.faq-topic {
  font-family: var(--font-mono);
  font-size: 0.5625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.faq-text {
  font-size: 0.8125rem;
  color: var(--text-primary);
}

.faq-sign {
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  color: var(--text-muted);
  text-align: right;
}

.faq-a {
  padding: 0 0.75rem 0.75rem 0.75rem;
  font-size: 0.75rem;
  line-height: 1.65;
  color: var(--text-secondary);
}

.faq-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: var(--radius-md);
  background: var(--bg-subtle);
}

.foot-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-primary);
}

.foot-sub {
  font-size: 0.6875rem;
  color: var(--text-muted);
}

@media (max-width: 560px) {
  .faq-q {
    grid-template-columns: minmax(0, 1fr) 20px;
  }

  .faq-topic {
    grid-column: 1 / -1;
  }
}
</style>
