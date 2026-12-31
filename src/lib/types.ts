import type { PickupRecord } from './pickup';
import type { TugasRework } from './rework';

export type PricingMode = 'flat' | 'per_unit' | 'area';
export type ServiceCategory = 'design' | 'print' | 'other';
export type OrderStatus = 'menunggu' | 'dikerjakan' | 'revisi' | 'selesai' | 'batal';
export type PaymentReviewStatus = 'none' | 'pending_review' | 'approved' | 'rejected';
export type InventoryCategory = 'media' | 'ink' | 'paper' | 'finishing' | 'other';
export type InventoryMovementType = 'in' | 'out';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity: number;
  minimum_quantity: number;
  active: boolean;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  item_id: string;
  item_name: string;
  type: InventoryMovementType;
  quantity: number;
  previous_quantity: number;
  new_quantity: number;
  note: string;
  actor: string;
  order_code?: string | null;
  created_at: string;
}

/** Pemasok bahan baku; dipakai untuk pengadaan dan rencana restok. */
export interface Supplier {
  id: string;
  name: string;
  contact_name: string;
  wa: string;
  email: string;
  address: string;
  lead_days: number;
  /** Kategori bahan yang biasa dipasok, dipisah koma. */
  materials: string;
  /** Link toko online/marketplace untuk cek harga cepat. */
  shop_url: string;
  notes: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type PurchaseOrderStatus = 'draft' | 'dipesan' | 'diterima' | 'dibatalkan';

export interface PurchaseOrderLine {
  item_id: string;
  item_name: string;
  unit: string;
  quantity: number;
  /** Jumlah yang sudah benar-benar diterima; sisa dihitung dari quantity - received_quantity. */
  received_quantity: number;
  unit_cost: number;
}

/** Pesanan pembelian ke pemasok. Stok baru bertambah saat status menjadi 'diterima'. */
export interface PurchaseOrder {
  id: string;
  code: string;
  supplier_id: string;
  supplier_name: string;
  status: PurchaseOrderStatus;
  expected_at: string | null;
  note: string;
  lines: PurchaseOrderLine[];
  total: number;
  created_by: string;
  received_at: string | null;
  received_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RestockSuggestion {
  item: InventoryItem;
  target_quantity: number;
  incoming_quantity: number;
  suggested_quantity: number;
  urgency: 'kritis' | 'menipis';
}

export interface ServiceOption {
  code: string;
  label: string;
  description?: string;
  price_delta: number;
  delta_basis: 'unit' | 'order';
  is_default?: boolean;
  active?: boolean;
  /** Hanya grup select_type 'count': jumlah pcs pertama yang gratis per pesanan. */
  free_qty?: number;
}

export interface ServiceOptionGroup {
  code: string;
  label: string;
  help?: string;
  /** 'count': pelanggan mengisi jumlah pcs; opsi pertama dipakai sebagai tarif per pcs.
   *  'breakdown': pelanggan merinci jumlah pcs per opsi (mis. per ukuran); total harus sama dengan qty, tarif per opsi = price_delta per pcs. */
  select_type: 'single' | 'multi' | 'count' | 'breakdown';
  required: boolean;
  options: ServiceOption[];
}

export interface Service {
  id: string;
  name: string;
  blurb: string;
  category: ServiceCategory;
  pricing_model: PricingMode;
  unit_label: string;
  price_from: number;
  min_price: number;
  min_qty: number;
  max_qty: number;
  round_to: number;
  min_area_m2: number;
  requires_file: boolean;
  days: number;
  sort: number;
  active: boolean;
  price_note: string;
  option_groups: ServiceOptionGroup[];
}

export type QuoteSelection = Record<string, string[] | string | undefined>;

export interface QuoteInput {
  qty?: string | number | null;
  widthCm?: string | number | null;
  heightCm?: string | number | null;
  selected?: QuoteSelection | null;
}

export interface QuoteLine {
  label: string;
  detail?: string;
  amount: number;
}

export interface QuoteOption {
  group: string;
  group_label: string;
  code: string;
  label: string;
  amount: number;
}

export interface QuoteSnapshot {
  version: 1;
  mode: PricingMode;
  summary: string;
  qty: number | null;
  unit: string;
  width_cm: number | null;
  height_cm: number | null;
  area_m2: number | null;
  rate: number;
  base_amount: number;
  lines: QuoteLine[];
  options: QuoteOption[];
  subtotal: number;
  min_adjustment: number;
  rounding_adjustment: number;
  total: number;
}

export interface QuoteResult {
  price: number | null;
  subtotal: number | null;
  qty: number | null;
  unitRate: number | null;
  area: number | null;
  unit: string;
  lines: QuoteLine[];
  options: QuoteOption[];
  snapshot: QuoteSnapshot | null;
  error?: string;
}

/** Hasil kalkulasi harga dari server — sumber kebenaran untuk katalog & simulator. */
export interface QuoteResponse {
  serviceId: string;
  serviceName: string;
  /** Harga sebelum promo. */
  price: number;
  subtotal: number;
  discount: number;
  /** Nominal yang harus dibayar (price - discount, tidak pernah negatif). */
  total: number;
  promoCode: string | null;
  /** Alasan kode promo ditolak; null jika tidak ada promo atau promo valid. */
  promoError: string | null;
  qty: number | null;
  area: number | null;
  unit: string;
  unitRate: number | null;
  lines: QuoteLine[];
  options: QuoteOption[];
  snapshot: QuoteSnapshot;
}

export type PricingWarningLevel = 'error' | 'warn';

/** Temuan audit konfigurasi harga sebuah layanan. */
export interface PricingWarning {
  service_id: string;
  service_name: string;
  level: PricingWarningLevel;
  code: string;
  message: string;
}

export interface PricingAuditResult {
  warnings: PricingWarning[];
  checked: number;
  errors: number;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  type: 'percent' | 'fixed';
  value: number;
  min_order: number;
  max_discount: number | null;
  active: boolean;
  used_count: number;
}

/** Satu tahap kerja pada checklist produksi sebuah pesanan. */
export interface ProductionTask {
  id: string;
  label: string;
  done: boolean;
  done_at: string | null;
  created_at: string;
}

/** Hasil gerbang quality control akhir sebelum pesanan boleh ditutup. */
export type QcStatus = 'belum' | 'lolos' | 'rework' | 'tidak_wajib';

export type QcWasteUnit = 'lembar' | 'm2' | 'pcs' | 'gram';

/** Catatan QC satu pesanan: hasil, alasan rework, dan waste aktual. */
export interface QcRecord {
  status: QcStatus;
  note: string;
  waste_qty: number | null;
  waste_unit: QcWasteUnit | '';
  waste_note: string;
  checked_at: string | null;
  rework_count: number;
  /** Tugas rework yang lahir dari QC gagal; diisi server, terbaru di akhir. */
  rework_tasks?: TugasRework[];
}

/** Tahap desain/SPK sebelum produksi. */
export type DesignStage =
  | 'brief'
  | 'desain'
  | 'verifikasi'
  | 'revisi'
  | 'siap'
  | 'tidak_wajib';

/** Sumber order (Phase 2 roadmap). Default ONLINE untuk alur web existing. */
export type OrderType = 'ONLINE' | 'OFFLINE_STORE' | 'OFFLINE_WHATSAPP';
export type OrderPriority = 'normal' | 'urgent';

/** Status kesiapan file order (Phase 2 roadmap). */
export type OrderFileStatus =
  | 'belum_ada'
  | 'link_dikirim'
  | 'upload_web'
  | 'perlu_follow_up'
  | 'siap_cetak';

/** Status pekerjaan tim lapangan (instalasi/pemasangan). */
export type FieldStatus =
  | 'belum'
  | 'dijadwalkan'
  | 'berangkat'
  | 'dikerjakan'
  | 'selesai'
  | 'batal';

export interface FieldTask {
  enabled: boolean;
  status: FieldStatus;
  scheduled_at: string | null;
  crew: string;
  address: string;
  contact_name: string;
  note: string;
  before_url: string;
  after_url: string;
  signature: string;
  completed_at: string | null;
}

/** Satu perubahan tahap desain/SPK yang dicatat server secara aditif. */
export interface SpkHistoryEvent {
  at: string;
  actor: string;
  from: DesignStage | null;
  to: DesignStage;
  note: string;
}

/**
 * Workflow internal satu pesanan: SPK desain, verifikasi pre-flight, folder
 * kerja bersama, dan tugas lapangan. Disimpan di kolom orders.workflow.
 */
export interface OrderWorkflow {
  spk_no: string;
  designer: string;
  design_stage: DesignStage;
  design_note: string;
  folder_url: string;
  preflight_note: string;
  verified_at: string | null;
  verified_by: string;
  field: FieldTask;
  /** Riwayat perubahan tahap; hanya ditambahkan server, bukan dari patch klien. */
  history: SpkHistoryEvent[];
  updated_at: string | null;
}

export interface Order {
  id: number;
  code: string;
  /** Sumber order. Default ONLINE; offline diisi admin (Phase 2). */
  order_type?: OrderType;
  service_id: string;
  service_label: string;
  category: ServiceCategory;
  name: string;
  wa: string;
  brief: string;
  file_link: string;
  file_name?: string;
  /** Status kesiapan file kerja (Phase 2). */
  file_status?: OrderFileStatus;
  /** Ringkasan spesifikasi internal (ukuran/bahan/finishing/jumlah) untuk SPK (Phase 2). */
  spec_summary?: string;
  /** Kode desainer untuk penamaan folder kerja `{customer_name} {designer_code}`. */
  designer_code?: string;
  /** Nama folder kerja konsisten untuk SPK & Google Drive. */
  drive_folder_name?: string;
  priority?: OrderPriority;
  customer_notified_at?: string | null;
  customer_notified_by?: string | null;
  qty: number | null;
  width_cm: number | null;
  height_cm: number | null;
  unit_label: string;
  unit_rate: number | null;
  subtotal: number | null;
  discount_amount: number;
  promo_code: string;
  price: number | null;
  paid: boolean;
  payment_status: PaymentReviewStatus;
  payment_proof_note?: string;
  payment_proof_at?: string;
  status: OrderStatus;
  deadline_at: string | null;
  /** Tahap produksi yang dicentang admin; terlihat di halaman lacak pelanggan. */
  production_tasks?: ProductionTask[];
  /** Gerbang QC akhir + catatan waste. Pesanan baru wajib lolos sebelum selesai. */
  qc: QcRecord;
  /** Riwayat serah terima (pengambilan) parsial: berapa item sudah diserahkan. */
  pickup?: PickupRecord;
  /** SPK desain, verifikasi, folder bersama, dan tugas lapangan. */
  workflow: OrderWorkflow;
  admin_note: string;
  /** Waktu pelanggan mengajukan pembatalan; kosong bila tidak ada permintaan. */
  cancel_requested_at?: string | null;
  /** Alasan pembatalan dari pelanggan, untuk ditinjau admin. */
  cancel_reason?: string;
  snapshot: QuoteSnapshot | null;
  created_at: string;
  updated_at: string;
}

export interface PublicTrackingResponse {
  order: {
    code: string;
    service_label: string;
    category: ServiceCategory;
    customer_name: string;
    status: OrderStatus;
    paid: boolean;
    payment_status: PaymentReviewStatus;
    qty: number | null;
    width_cm: number | null;
    height_cm: number | null;
    unit_label: string;
    deadline_at: string | null;
    design_stage: DesignStage;
    qc_status: QcStatus;
    proof_status: ProofStatus | null;
    pickup_handed: number;
    pickup_total: number;
    production_tasks: Array<{ label: string; done: boolean }>;
    created_at: string;
    updated_at: string;
  };
  timeline: Array<{
    key: string;
    label: string;
    state: 'done' | 'active' | 'pending' | 'cancelled';
    detail: string;
  }>;
}

/** Satu pesan pada ruang kerja pesanan (percakapan pelanggan <-> studio). */
/** Satu baris kotak masuk: pesanan yang punya percakapan, plus ringkasannya. */
export interface InboxThread {
  order_code: string;
  customer_name: string;
  service_label: string;
  status: string;
  last_body: string;
  last_sender: 'customer' | 'studio';
  last_at: string;
  unread: number;
}

export interface OrderMessage {
  id: string;
  order_code: string;
  sender: 'customer' | 'studio';
  body: string;
  read_by_customer_at?: string | null;
  read_by_studio_at?: string | null;
  created_at: string;
  /** Metadata lampiran (snapshot uploads); URL bertanda tangan diisi server. */
  attachment?: ChatMessageAttachment | null;
}

export interface OrderConversation {
  messages: OrderMessage[];
  unread: { customer: number; studio: number };
}

/** Percakapan umum pelanggan <-> studio, tidak terikat satu pesanan. */
export type ChatSender = 'customer' | 'studio';

export type MessageReceiptStatus = 'pending' | 'sent' | 'delivered' | 'read';

export interface ChatConversation {
  id: string;
  customer_wa: string;
  customer_name: string;
  subject: string;
  status: 'open' | 'closed';
  last_message_at: string;
  created_at: string;
  updated_at: string;
  unread_count: number;
  last_message: string;
  last_sender: ChatSender | null;
  /** Nama pengirim pesan terakhir bila tersedia (mis. nama staf/pelanggan). */
  last_sender_name?: string | null;
  /** Ringkasan media beruntun pada ujung percakapan (mis. "24 foto, 1 video"). */
  recent_media_photos?: number;
  recent_media_videos?: number;
  /** URL foto profil same-origin bertanda tangan (diisi server saat GoWA aktif). */
  avatar_url?: string;
  /** Nama kontak WhatsApp hasil sinkronisasi buku alamat/push name. */
  wa_name?: string;
  /** Timestamp baca terakhir pihak lawan (dipakai untuk centang biru akurat). */
  peer_last_read_at?: string | null;
  /** Aktivitas / terakhir online nyata dari webhook WA atau pesan masuk. */
  last_seen_at?: string | null;
  /** Status presence terkini: 'available' | 'unavailable' | 'composing' | 'recording' | ''. */
  presence_state?: string;
  presence_updated_at?: string | null;
  /** Metadata manajemen obrolan ala WhatsApp Web (khusus admin). */
  archived?: boolean;
  muted_until?: string | null;
  pinned?: boolean;
  assigned_to?: string;
  manual_unread?: boolean;
  favorite?: boolean;
  list_label?: string;
}

export interface WaContact {
  wa: string;
  jid: string;
  display_name: string;
  full_name: string;
  push_name: string;
  business_name: string;
  avatar_url?: string;
  archived?: boolean;
  updated_at: string;
}

export interface WaStatusViewer {
  wa: string;
  name: string;
  avatar_url?: string;
  viewed_at: string;
}

export interface WaStatus {
  id: string;
  author_wa: string;
  author_name: string;
  author_avatar_url?: string;
  is_own: boolean;
  media_kind: 'text' | 'image' | 'video' | 'audio';
  body: string;
  bg_color: string;
  text_color: string;
  media_url: string;
  media_mime: string;
  viewers: WaStatusViewer[];
  created_at: string;
  expires_at: string;
}

export interface WaSyncSummary {
  ok: boolean;
  contactsSynced: number;
  chatsSynced: number;
  namesRepaired: number;
  messagesImported: number;
  warnings: string[];
}

export interface ChatMessageAttachment {
  code: string;
  name: string;
  mime: string;
  size: number;
  /** Tautan bertanda tangan untuk mengunduh berkas (diisi oleh server).
   *  `undefined` hanya pada pesan optimistic di klien. */
  url?: string;
  /** True bila pesan adalah Stiker Suara WhatsApp (audioStickerMessage / studio). */
  is_sound_sticker?: boolean;
  /** Tautan bertanda tangan untuk memutar klip audio stiker suara. */
  sticker_audio_url?: string;
  /** Durasi audio stiker suara (detik), bila tersedia. */
  sticker_audio_duration?: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender: ChatSender;
  sender_name: string;
  body: string;
  client_message_id: string | null;
  created_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
  starred?: boolean;
  pinned?: boolean;
  reaction?: string;
  receipt_status?: '' | 'sent' | 'delivered' | 'read';
  receipt_at?: string | null;
  attachment: ChatMessageAttachment | null;
}

export interface ChatMessagePage {
  conversation: ChatConversation;
  messages: ChatMessage[];
  next_cursor: string | null;
  has_more: boolean;
}

export type NotificationKind = 'chat' | 'order' | 'payment' | 'system';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPage {
  items: NotificationItem[];
  next_cursor: string | null;
  has_more: boolean;
  unread: number;
}

export interface NotificationPreferences {
  in_app_enabled: boolean;
  push_enabled: boolean;
  /**
   * Jam tenang: selama rentang ini notifikasi push ditahan (tidak dikirim ke
   * perangkat), tetapi tetap tercatat di aplikasi. Format `HH:MM` 24 jam.
   */
  quiet_hours_enabled: boolean;
  quiet_start: string;
  quiet_end: string;
  /** Zona waktu IANA, mis. "Asia/Jakarta". Kosong = pakai default server. */
  timezone: string;
}

/** Status persetujuan satu versi proof desain. */
export type ProofStatus = 'menunggu' | 'disetujui' | 'revisi';

/** Satu versi proof desain yang dikirim studio untuk ditinjau pelanggan. */
export interface OrderProof {
  id: string;
  order_code: string;
  version: number;
  file_link: string;
  note: string;
  status: ProofStatus;
  /** Catatan persetujuan atau alasan revisi dari pelanggan. */
  feedback: string;
  /** Token acak untuk halaman ACC publik `/acc/:token`. */
  approval_token?: string | null;
  /** Batas maksimum revisi untuk pesanan ini. */
  revision_quota?: number;
  /** URL file final yang terkunci saat pelanggan klik Setuju Cetak. */
  locked_file_url?: string | null;
  decided_at?: string | null;
  created_at: string;
}

export interface PublicApprovalResponse {
  approval: {
    order_code: string;
    service_label: string;
    customer_name: string;
    version: number;
    mockup_url: string;
    studio_note: string;
    status: ProofStatus;
    customer_note: string;
    locked_file_url: string | null;
    approved_at: string | null;
    created_at: string;
    revision_quota: number;
    revision_used: number;
    revision_remaining: number;
  };
}

export interface OrderProofResult {
  proofs: OrderProof[];
  latest: OrderProof | null;
}

export interface Review {
  id: string;
  order_code?: string;
  name: string;
  role: string;
  rating: number;
  comment: string;
  approved: boolean;
  /** Balasan resmi studio yang tampil bersama ulasan. */
  reply?: string;
  replied_at?: string | null;
  created_at: string;
}

export interface PaymentSettings {
  enabled: boolean;
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  note: string;
  waNumber: string;
  waDisplay: string;
  reminderEnabled: boolean;
  digestEnabled: boolean;
  reorderEnabled: boolean;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  created_at: string;
}

export interface CustomerSummary {
  wa: string;
  name: string;
  orders: number;
  paid_orders: number;
  spent: number;
  due: number;
  last_at: string;
  first_at: string;
  history: Order[];
}

/** Identitas pelanggan yang disimpan aplikasi dari nama/no. WA yang pernah diinput. */
export interface CustomerProfile {
  wa: string;
  name: string;
  orders: number;
  first_at: string | null;
  last_at: string | null;
}

/** Hasil follow-up yang dapat dicatat admin pada jurnal pelanggan. */
export type CustomerFollowUpOutcome = 'terhubung' | 'minat' | 'tidak_terjawab' | 'tidak_minat';

/** Satu catatan jurnal follow-up pelanggan (disimpan di server, bukan di browser). */
export interface CustomerFollowUp {
  id: string;
  customer_wa: string;
  outcome: CustomerFollowUpOutcome;
  note: string;
  next_follow_up_at: string | null;
  created_by: string;
  created_at: string;
}

export type CustomerLookupKind = 'code' | 'wa' | 'nama' | 'none';

export interface CustomerOrderMatch {
  code: string;
  service_label: string;
  status: OrderStatus;
  customer_name: string;
  price: number | null;
  paid: boolean;
  created_at: string;
}

export interface CustomerLookupResult {
  kind: CustomerLookupKind;
  query: string;
  customer: CustomerProfile | null;
  matches: CustomerOrderMatch[];
  notice?: string;
}

export interface GatewayFlags {
  midtransEnabled: boolean;
  midtransEnvironment: 'production' | 'sandbox';
  driveEnabled: boolean;
  waProvider: 'gowa' | 'fonnte' | 'cloud' | 'openwa';
  waConfigured: boolean;
  siteUrl: string;
  vapidPublicKey?: string;
}

export interface MidtransChargeResult {
  method: 'qris' | 'bca_va' | 'bni_va' | 'bri_va' | 'permata_va';
  transactionId: string;
  orderIdUsed: string;
  status: string;
  expiresAt: string;
  qrString?: string;
  qrDataUrl?: string;
  vaNumber?: string;
  bank?: string;
  snapToken?: string;
  redirectUrl?: string;
  viaSnap?: boolean;
}

export interface DriveVerifyCheck {
  key: string;
  tone: 'ok' | 'warn' | 'bad';
  message: string;
}

export interface DriveVerifyResult {
  ok: true;
  summary: string;
  orderCode: string | null;
  fileId: string;
  file: {
    id: string;
    name: string;
    mimeType: string;
    size: number;
    sizeLabel: string;
    webViewLink: string | null;
    createdTime: string | null;
    modifiedTime: string | null;
    md5Checksum: string | null;
    version: string | null;
    owners: Array<{ emailAddress?: string; displayName?: string }>;
    parents: string[];
    inStudioFolder: boolean;
  };
  checks: DriveVerifyCheck[];
  checkedAt: string;
}

export interface AdminIntegrationsStatus {
  siteUrl: string;
  database: {
    ok: boolean;
    driver: 'postgres' | 'local-json';
    latencyMs: number;
  };
  whatsapp: {
    configured: boolean;
    provider: 'gowa' | 'fonnte' | 'cloud' | 'openwa';
    reachable: boolean;
    sessionStatus: string | null;
    device: string | null;
    quota?: string;
    latencyMs: number;
    error?: string;
  };
  midtrans: {
    enabled: boolean;
    environment: 'production' | 'sandbox';
    keyEnvironment: 'production' | 'sandbox' | 'unknown' | 'missing';
    mismatch: boolean;
    clientKeyConfigured?: boolean;
  };
  drive: {
    enabled: boolean;
    authMode: 'oauth' | 'service_account' | 'none';
    folderConfigured: boolean;
  };
  security: {
    cronConfigured: boolean;
    vapidConfigured: boolean;
    /** Jumlah perangkat studio yang aktif menerima notifikasi tembus. */
    pushSubscriptions?: number;
    adminPasswordEnabled: boolean;
    waWebhookSecretConfigured: boolean;
    adminSecretConfigured?: boolean;
  };
  providers?: IntegrationProviderItem[];
}

export type IntegrationStatus = 'connected' | 'degraded' | 'error' | 'unconfigured';
export type IntegrationCategory =
  | 'core'
  | 'messaging'
  | 'payment'
  | 'storage'
  | 'shipping'
  | 'email'
  | 'ocr'
  | 'observability';

export interface IntegrationProviderItem {
  id: string;
  name: string;
  category: IntegrationCategory;
  priority: 'active' | 'P0' | 'P1' | 'P2';
  status: IntegrationStatus;
  configured: boolean;
  summary: string;
  requiredEnv: string[];
  presentEnv: string[];
  missingEnv: string[];
  latencyMs: number | null;
  testable: boolean;
  detail?: string;
}

export interface IntegrationTestResult {
  ok: boolean;
  provider: string;
  status: IntegrationStatus;
  latencyMs: number;
  message: string;
  checkedAt: string;
}

export type CapabilitySupportLayer =
  | 'app_native'
  | 'provider_native'
  | 'hybrid'
  | 'platform_limited';

export interface MessagingCapabilityItem {
  key: string;
  label: string;
  layer: CapabilitySupportLayer;
  status: 'available' | 'requires_connection' | 'limited';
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
