/**
 * Registri kapabilitas pesan & WhatsApp Inbox Studio (`in-torma`).
 *
 * Prinsip arsitektur:
 * - Memisahkan fitur `app_native`, `provider_native`, `hybrid`, dan `platform_limited`.
 * - Tidak pernah mengklaim status `terhubung` palsu atau fitur WhatsApp yang
 *   tidak benar-benar didukung oleh provider aktif dan kredensial runtime.
 */
import { getEnv } from '../env';
import { lookupWhatsAppStatus } from '../gateways/whatsapp';
import { bloodInboxCanSendRemote } from './blood-wasm';

export type CapabilitySupportLayer =
  | 'app_native'
  | 'provider_native'
  | 'hybrid'
  | 'platform_limited';

export type CapabilityStatus = 'available' | 'requires_connection' | 'limited';

export interface MessagingCapabilityItem {
  key: string;
  label: string;
  layer: CapabilitySupportLayer;
  status: CapabilityStatus;
  note: string;
}

export interface MessagingCapabilitiesResponse {
  checkedAt: string;
  activeProvider: 'gowa' | 'cloud' | 'fonnte' | 'openwa';
  configured: boolean;
  connected: boolean;
  reachable: boolean;
  sessionStatus: string | null;
  bloodEngine: 'blood-wasm' | 'ts-fallback';
  remoteSendAllowed: boolean;
  internalNoteRemoteBlocked: boolean;
  capabilities: MessagingCapabilityItem[];
  providerNotes: string[];
}

export async function buildMessagingCapabilities(): Promise<MessagingCapabilitiesResponse> {
  const env = getEnv();
  const status = await lookupWhatsAppStatus();
  const session = status.sessionStatus?.toLowerCase() ?? null;
  const connected = Boolean(
    status.configured &&
      status.reachable &&
      (session === null ||
        session === 'connected' ||
        session === 'open' ||
        session === 'online' ||
        session === 'authenticated' ||
        session === 'ready' ||
        session === 'true'),
  );

  const [remoteDecision, noteDecision] = await Promise.all([
    bloodInboxCanSendRemote(false, connected, status.configured),
    bloodInboxCanSendRemote(true, true, true),
  ]);

  const isGowa = env.waProvider === 'gowa';
  const isCloud = env.waProvider === 'cloud';
  const remoteStatus = (supported: boolean): CapabilityStatus => {
    if (!supported) return 'limited';
    return connected ? 'available' : 'requires_connection';
  };

  const capabilities: MessagingCapabilityItem[] = [
    {
      key: 'thread_search_filters',
      label: 'Pencarian, filter, semat, arsip & label',
      layer: 'app_native',
      status: 'available',
      note: 'Tersimpan di basis data in.torma dan lokal browser.',
    },
    {
      key: 'drafts_export_shortcuts',
      label: 'Draf per utas, pintasan keyboard & ekspor .txt',
      layer: 'app_native',
      status: 'available',
      note: 'Berjalan lokal di browser tanpa ketergantungan provider.',
    },
    {
      key: 'link_preview_safe',
      label: 'Pratinjau tautan aman (tanpa SSRF)',
      layer: 'app_native',
      status: 'available',
      note: 'Parsing deterministik di klien hanya untuk skema http/https.',
    },
    {
      key: 'text_messaging',
      label: 'Pesan teks & balasan kutipan',
      layer: 'hybrid',
      status: remoteStatus(true),
      note: connected
        ? `Siap dikirim via ${env.waProvider}.`
        : 'Tersimpan di portal in.torma; kirim WA menunggu koneksi provider.',
    },
    {
      key: 'receipts_monotonic',
      label: 'Status centang monotonik (Blood WASM)',
      layer: 'hybrid',
      status: 'available',
      note: 'Transisi pending/sent/delivered/read dijaga modul Blood WASM.',
    },
    {
      key: 'media_voice_video',
      label: 'Gambar, dokumen, video & pesan suara',
      layer: 'provider_native',
      status: remoteStatus(isGowa || isCloud),
      note: isGowa
        ? 'Didukung oleh GoWA (butuh sesi perangkat terhubung).'
        : isCloud
          ? 'Didukung oleh WhatsApp Cloud API resmi.'
          : 'Dukungan penuh media hanya tersedia di GoWA atau Cloud API.',
    },
    {
      key: 'reactions_edit_revoke',
      label: 'Reaksi, edit, tarik pesan, bintang & pin',
      layer: 'hybrid',
      status: remoteStatus(isGowa),
      note: isGowa
        ? 'Disinkronkan ke WhatsApp bila GoWA terhubung; metadata lokal tetap aktif.'
        : 'Tersimpan lokal di in.torma; sinkron WA membutuhkan GoWA.',
    },
    {
      key: 'polls_location_contact',
      label: 'Polling, lokasi, kontak & stiker suara',
      layer: 'provider_native',
      status: remoteStatus(isGowa),
      note: isGowa
        ? 'Didukung endpoint GoWA v10.'
        : 'Membutuhkan adapter GoWA v10.',
    },
    {
      key: 'wa_status_snap',
      label: 'Status / Snap WhatsApp',
      layer: 'provider_native',
      status: remoteStatus(isGowa),
      note: isGowa
        ? 'Ditangani lewat event status@broadcast & endpoint GoWA.'
        : 'Tidak didukung penuh di luar GoWA.',
    },
    {
      key: 'presence_typing',
      label: 'Indikator mengetik & kehadiran',
      layer: 'provider_native',
      status: remoteStatus(isGowa),
      note: isGowa
        ? 'Disinkronkan dari webhook chat_presence GoWA.'
        : 'Tergantung dukungan webhook provider.',
    },
    {
      key: 'view_once_media',
      label: 'Deteksi pesan sekali lihat (Foto/Video/Suara)',
      layer: 'platform_limited',
      status: isGowa ? (connected ? 'available' : 'requires_connection') : 'limited',
      note: 'Pesan sekali lihat selalu dicatat agar tidak hilang di inbox. Unduhan isi media bergantung pada ketersediaan file dari provider/GoWA; WhatsApp membatasi pembukaan ulang media sekali lihat pada perangkat tertaut.',
    },
    {
      key: 'wa_calls_e2ee',
      label: 'Panggilan suara/video & kunci enkripsi WA pribadi',
      layer: 'platform_limited',
      status: 'limited',
      note: 'Dibatasi kebijakan & protokol WhatsApp; tidak dapat ditiru oleh web inbox.',
    },
    {
      key: 'full_history_bypass',
      label: 'Impor riwayat tanpa batas dari perangkat lain',
      layer: 'platform_limited',
      status: 'limited',
      note: 'Hanya pesan yang tersedia melalui sesi provider yang diizinkan yang dapat disinkronkan.',
    },
  ];

  const providerNotes: string[] = [];
  if (!status.configured) {
    providerNotes.push(status.error || 'Provider WhatsApp belum dikonfigurasi pada environment server.');
  } else if (!status.reachable) {
    providerNotes.push(status.error || `Endpoint provider ${env.waProvider} tidak dapat dijangkau.`);
  } else if (!connected && status.sessionStatus) {
    providerNotes.push(`Status sesi ${env.waProvider}: ${status.sessionStatus}.`);
  }
  if (!env.waWebhookSecret && env.waProvider !== 'cloud') {
    providerNotes.push('WA_WEBHOOK_SECRET belum diatur — verifikasi webhook masuk perlu dikeraskan.');
  }
  if (!isCloud) {
    providerNotes.push('WhatsApp Cloud API resmi disarankan untuk template notifikasi & stabilitas jangka panjang.');
  }

  return {
    checkedAt: new Date().toISOString(),
    activeProvider: env.waProvider,
    configured: status.configured,
    connected,
    reachable: status.reachable,
    sessionStatus: status.sessionStatus,
    bloodEngine: remoteDecision.engine,
    remoteSendAllowed: remoteDecision.allowed,
    internalNoteRemoteBlocked: !noteDecision.allowed,
    capabilities,
    providerNotes,
  };
}
