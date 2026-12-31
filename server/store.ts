import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { type NeonQueryFunction } from '@neondatabase/serverless';
import { Pool } from 'pg';
import { getEnv } from './env';
import {
  INITIAL_ORDERS,
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_PROMOS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
} from '../src/lib/catalog-data';
import { normalizeCode, normalizeWA } from '../src/lib/format';
import { isValidTimezone, parseClock } from '../src/lib/quiet-hours';
import { MESSAGE_BODY_MAX, normalizeMessageBody } from '../src/lib/messages';
import { asStatus } from '../src/lib/status';
import { normalizeProofFeedback, normalizeProofLink, normalizeProofNote, nextProofVersion } from '../src/lib/proofs';
import { defaultProductionTasks, sanitizeProductionTasks } from '../src/lib/production';
import { emptyQcRecord, normalizeQcRecord } from '../src/lib/qc';
import { emptyWorkflow, normalizeWorkflow } from '../src/lib/workflow';
import { emptyPickup, normalizePickup } from '../src/lib/pickup';
import type { PickupRecord } from '../src/lib/pickup';
import { calculateInventoryBalance } from '../src/lib/inventory';
import {
  bloodWaReceiptCode,
  bloodWaReceiptTransitionAllowed,
  receiptStatusToBloodCode,
} from './lib/blood-wasm';
import { maskPhonesInText } from '../src/lib/phone-mask';
import { ROLE_KEYS } from '../src/lib/rbac';
import {
  FOLLOW_UP_NOTE_MAX,
  isCustomerFollowUpOutcome,
} from '../src/lib/customer-followup';
import {
  normalizePurchaseOrderReceipts,
  remainingPurchaseOrderQuantity,
  roundQuantity,
} from '../src/lib/procurement';
import type {
  AuditEntry,
  ChatConversation,
  ChatMessage,
  ChatMessagePage,
  ChatSender,
  CustomerFollowUp,
  CustomerFollowUpOutcome,
  CustomerProfile,
  NotificationItem,
  NotificationKind,
  NotificationPage,
  NotificationPreferences,
  InventoryCategory,
  InventoryItem,
  InventoryMovement,
  InventoryMovementType,
  Order,
  OrderMessage,
  OrderProof,
  OrderStatus,
  PaymentReviewStatus,
  PaymentSettings,
  ProductionTask,
  PromoCode,
  QcRecord,
  OrderWorkflow,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderStatus,
  QuoteSnapshot,
  InboxThread,
  Review,
  Service,
  ServiceOptionGroup,
  Supplier,
} from '../src/lib/types';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_HASH_RE = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

export interface UploadRecord {
  id: number;
  code: string;
  file_name: string;
  mime: string;
  size: number;
  drive_file_id: string | null;
  drive_web_link: string | null;
  /**
   * Batas waktu berkas boleh dipakai pada pesanan baru (ISO). `null` = tidak
   * bisa diklaim (mis. unggahan admin atau berkas lama).
   */
  claimable_until?: string | null;
  /** Kode pesanan yang sudah mengklaim berkas ini; `null` bila belum. */
  claimed_by_order?: string | null;
  /** Pemilik unggahan: nomor WA ternormalisasi, atau `admin`. */
  owner_wa?: string | null;
  created_at?: string | null;
}

export interface PaymentRecord {
  order_code: string;
  provider: string;
  method: string;
  amount: number;
  status: string;
  order_id_used: string;
  expires_at: string | null;
  qr_string?: string;
  va_number?: string;
  bank?: string;
  snap_token?: string;
  redirect_url?: string;
}

/**
 * Satu event webhook yang sudah diproses (tabel `webhook_events`, migrasi
 * 0013). Kunci `(provider, event_key)` mencegah replay notifikasi sah
 * memicu pemrosesan ulang.
 */
export interface WebhookEventRecord {
  provider: string;
  event_key: string;
  order_code: string;
  order_id_used: string;
  status_code: string;
  transaction_status: string;
  received_at: string;
}

export type PushRole = 'admin' | 'customer';

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
  role: PushRole;
  customer_wa: string | null;
  user_agent: string;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  role: PushRole;
  customerWa?: string | null;
  userAgent?: string;
}

/**
 * Satu notifikasi yang ditahan jam tenang, menunggu dikirim ulang.
 * Kuncinya (recipient, tag): entri baru dengan tag sama menggantikan yang lama.
 */
export interface QuietPushQueueRecord {
  recipient_type: PushRole;
  /** `studio` untuk admin, nomor WA ternormalisasi untuk pelanggan. */
  recipient_ref: string;
  title: string;
  body: string;
  url: string;
  tag: string;
  /** Berapa kali notifikasi untuk tag ini ditahan; ditampilkan sebagai ringkasan. */
  suppressed_count: number;
  /** Berapa kali pengiriman ulang sudah dicoba dan gagal. */
  attempts?: number;
  /** ISO-8601 — kapan jam tenang penerima berakhir. */
  next_attempt_at: string;
}

export interface WaContactStoreRecord {
  wa: string;
  jid: string;
  display_name: string;
  full_name: string;
  push_name: string;
  business_name: string;
  archived: boolean;
  last_seen_at?: string | null;
  presence_state?: string;
  presence_updated_at?: string | null;
  updated_at: string;
}

export interface WaMessageMetaStoreRecord {
  message_id: string;
  conversation_id: string;
  wa_message_id: string;
  starred: boolean;
  pinned: boolean;
  reaction: string;
  receipt_status: '' | 'sent' | 'delivered' | 'read';
  receipt_at: string | null;
  updated_at: string;
}

export interface WaStatusViewerRecord {
  wa: string;
  name: string;
  viewed_at: string;
}

export interface WaStatusStoreRecord {
  id: string;
  author_wa: string;
  author_name: string;
  is_own: boolean;
  media_kind: 'text' | 'image' | 'video' | 'audio';
  body: string;
  bg_color: string;
  text_color: string;
  media_url: string;
  media_mime: string;
  media_data: string | null;
  viewers: WaStatusViewerRecord[];
  created_at: string;
  expires_at: string;
}

export interface WaChatMetaStoreRecord {
  conversation_id: string;
  archived: boolean;
  muted_until: string | null;
  pinned: boolean;
  assigned_to: string;
  manual_unread: boolean;
  favorite: boolean;
  list_label: string;
  updated_at: string;
}

export interface WaStickerAudioStoreRecord {
  message_id: string;
  conversation_id: string;
  wa_message_id: string;
  audio_mime: string;
  audio_data: string;
  audio_size: number;
  duration_sec: number;
  created_at: string;
}

export interface WaStickerAudioMetaRecord {
  message_id: string;
  wa_message_id: string;
  audio_mime: string;
  audio_size: number;
  duration_sec: number;
}

export interface ChatConversationRecord {
  id: string;
  customer_wa: string;
  customer_name: string;
  subject: string;
  status: 'open' | 'closed';
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMemberRecord {
  conversation_id: string;
  member_type: 'customer' | 'studio';
  member_ref: string;
  last_read_at: string;
  joined_at: string;
}

export interface ChatMessageAttachmentRecord {
  code: string;
  name: string;
  mime: string;
  size: number;
}

export interface ChatMessageRecord {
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
  /** Metadata berkas terlampir; URL bertanda tangan disusun di route. */
  attachment: ChatMessageAttachmentRecord | null;
}

export interface ChatViewer {
  role: 'admin' | 'customer';
  /** Nomor WA untuk pelanggan; 'studio' untuk admin. */
  ref: string;
}

export interface NotificationRecord {
  id: string;
  recipient_type: 'admin' | 'customer';
  recipient_ref: string;
  kind: NotificationKind;
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
}

interface LocalStoreState {
  services: Service[];
  orders: Order[];
  orderMessages: OrderMessage[];
  orderProofs: OrderProof[];
  promos: PromoCode[];
  reviews: Review[];
  settings: PaymentSettings;
  audits: AuditEntry[];
  nextOrderId: number;
  dailyCounters: Record<string, number>;
  /** Peta kode pesanan -> access_token acak untuk halaman publik /track/:token (tidak diekspos di Order). */
  orderAccessTokens?: Record<string, string>;
  uploads: UploadRecord[];
  payments: PaymentRecord[];
  customers: CustomerProfile[];
  customerFollowUps: CustomerFollowUp[];
  inventoryItems: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  pushSubscriptions: PushSubscriptionRecord[];
  webhookEvents: WebhookEventRecord[];
  chatConversations: ChatConversationRecord[];
  chatMembers: ChatMemberRecord[];
  chatMessages: ChatMessageRecord[];
  waContacts?: WaContactStoreRecord[];
  waMessageMeta?: WaMessageMetaStoreRecord[];
  waStatuses?: WaStatusStoreRecord[];
  waChatMeta?: WaChatMetaStoreRecord[];
  waStickerAudio?: WaStickerAudioStoreRecord[];
  notifications: NotificationRecord[];
  notificationPreferences: Array<
    NotificationPreferences & {
      recipient_type: 'admin' | 'customer';
      recipient_ref: string;
      updated_at: string;
    }
  >;
  /**
   * Push yang ditahan jam tenang, menunggu dikirim ulang saat jam tenang berakhir.
   * Lihat `server/gateways/quiet-queue.ts`.
   */
  quietPushQueue: QuietPushQueueRecord[];
  adminPasswordHash?: string;
  /**
   * Rahasia server yang harus stabil lintas restart/deploy (mis. kunci VAPID).
   * Tidak pernah dikirim ke klien.
   */
  secrets?: Record<string, string>;
}

let schemaReadyForUrl: string | null = null;
let schemaInitPromise: Promise<void> | null = null;

/**
 * Koneksi SQL pengganti khusus uji (mis. PGlite/WASM) agar jalur query asli
 * `storeRepo` dapat diuji terhadap Postgres nyata, bukan hanya cadangan JSON.
 * Tidak pernah diisi di produksi.
 */
let sqlOverrideForTests: PgCompatSql | null = null;

export function setStoreSqlForTests(sql: PgCompatSql | null): void {
  sqlOverrideForTests = sql;
}

interface PgExecutor {
  query(text: string, params?: any[]): Promise<any[]>;
}

export interface PgCompatSql extends PgExecutor {
  transaction<T>(work: (tx: PgExecutor) => Promise<T>): Promise<T>;
}

function createPgSql(databaseUrl: string): PgCompatSql {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 8_000,
  });
  return {
    query: (text: string, params: any[] = []) => pool.query(text, params).then((result) => result.rows),
    transaction: async <T>(work: (tx: PgExecutor) => Promise<T>): Promise<T> => {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work({
          query: (text: string, params: any[] = []) => client.query(text, params).then((response) => response.rows),
        });
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

/** Menyimpan grup dan opsi layanan dari katalog (idempotent, mengikuti urutan katalog). */
async function seedOptionGroups(
  sql: NeonQueryFunction<false, false>,
  serviceId: string,
  groups: (typeof INITIAL_SERVICES)[number]['option_groups'],
): Promise<void> {
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const grp = groups[gIdx];
    const gRows = (await sql.query(
      `insert into service_option_groups (service_id, code, label, help, select_type, required, sort, active)
       values ($1,$2,$3,$4,$5,$6,$7,true)
       on conflict (service_id, code) do update set label = excluded.label, help = excluded.help,
         select_type = excluded.select_type, required = excluded.required, sort = excluded.sort, active = true
       returning id`,
      [serviceId, grp.code, grp.label, grp.help ?? null, grp.select_type, grp.required, gIdx + 1],
    )) as Array<{ id: number }>;
    const groupId = Number(gRows[0]?.id);
    if (!groupId) continue;
    for (let oIdx = 0; oIdx < grp.options.length; oIdx++) {
      const opt = grp.options[oIdx];
      await sql.query(
        `insert into service_options (group_id, code, label, description, price_delta, delta_basis, is_default, sort, active, free_qty)
         values ($1,$2,$3,$4,$5,$6,$7,$8,true,$9)
         on conflict (group_id, code) do nothing`,
        [
          groupId,
          opt.code,
          opt.label,
          opt.description ?? null,
          opt.price_delta,
          opt.delta_basis,
          Boolean(opt.is_default),
          oIdx + 1,
          Math.max(0, Math.floor(opt.free_qty ?? 0)),
        ],
      );
    }
  }
}

/**
 * Diekspor agar tes dapat membuktikan DDL apa yang benar-benar dikirim ke
 * database yang sudah berisi tabel (keadaan produksi).
 */
export async function ensureNeonSchema(sql: NeonQueryFunction<false, false>, databaseUrl: string): Promise<void> {
  if (schemaReadyForUrl === databaseUrl) return;
  if (schemaInitPromise) return schemaInitPromise;

  schemaInitPromise = (async () => {
    try {
      const check = (await sql.query(
        `select to_regclass('public.orders')::text as orders_tbl,
                to_regclass('public.admin_accounts')::text as admin_tbl`,
      )) as Array<{ orders_tbl: string | null; admin_tbl: string | null }>;

      const hasOrders = Boolean(check[0]?.orders_tbl);
      const hasAdmin = Boolean(check[0]?.admin_tbl);

      if (!hasOrders) {
        await sql.query(`create table if not exists services (
          id text primary key,
          name text not null,
          blurb text not null default '',
          price_from int not null default 0,
          days int not null default 3,
          sort int not null default 0,
          active boolean not null default true,
          pricing_mode text not null default 'flat',
          unit_label text not null default '',
          min_qty numeric(10,2) not null default 1,
          max_qty numeric(10,2) not null default 10000,
          category text not null default 'design',
          pricing_model text,
          min_price int not null default 0,
          round_to int not null default 0,
          min_area_m2 numeric(10,2) not null default 1,
          requires_file boolean not null default false,
          price_note text not null default ''
        )`);

        await sql.query(`create table if not exists service_option_groups (
          id serial primary key,
          service_id text not null references services(id) on delete cascade,
          code text not null,
          label text not null,
          help text,
          select_type text not null default 'single',
          required boolean not null default true,
          sort int not null default 0,
          active boolean not null default true,
          unique (service_id, code)
        )`);

        await sql.query(`create table if not exists service_options (
          id serial primary key,
          group_id int not null references service_option_groups(id) on delete cascade,
          code text not null,
          label text not null,
          description text,
          price_delta int not null default 0,
          delta_basis text not null default 'unit',
          is_default boolean not null default false,
          sort int not null default 0,
          active boolean not null default true,
          unique (group_id, code)
        )`);

        await sql.query(`create table if not exists orders (
          id serial primary key,
          code text unique not null,
          name text not null,
          wa text not null,
          service_id text references services(id),
          service_label text,
          brief text not null default '',
          ref_link text,
          file_url text,
          file_name text,
          deadline date,
          deadline_at timestamptz,
          production_tasks jsonb not null default '[]'::jsonb,
          qc jsonb not null default '{}'::jsonb,
          workflow jsonb not null default '{}'::jsonb,
          pickup jsonb not null default '{}'::jsonb,
          status text not null default 'menunggu',
          cancel_requested_at timestamptz,
          cancel_reason text not null default '',
          price int,
          subtotal int,
          discount_amount int not null default 0,
          promo_code text,
          qty numeric(10,2),
          width_cm numeric(10,2),
          height_cm numeric(10,2),
          unit_rate numeric(10,2),
          options jsonb,
          note text,
          paid boolean not null default false,
          paid_at timestamptz,
          payment_method text not null default 'transfer',
          payment_status text not null default 'unpaid',
          access_token text,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        )`);

        await sql.query(`create table if not exists payments (
          id serial primary key,
          order_id int not null references orders(id) on delete cascade,
          provider text not null default 'manual',
          method text not null default 'transfer',
          amount int not null,
          status text not null default 'pending',
          reference text,
          proof_url text,
          raw jsonb,
          created_at timestamptz not null default now(),
          paid_at timestamptz
        )`);

        await sql.query(`create table if not exists app_settings (
          key text primary key,
          value text not null default '',
          updated_at timestamptz not null default now()
        )`);

        await sql.query(`create table if not exists promo_codes (
          id serial primary key,
          code text unique not null,
          type text not null check (type in ('percent', 'fixed')),
          value numeric(10,2) not null,
          min_order int not null default 0,
          max_discount int,
          usage_limit int,
          used_count int not null default 0,
          active boolean not null default true,
          expires_at timestamptz,
          created_at timestamptz not null default now()
        )`);

        await sql.query(`create table if not exists reviews (
          id serial primary key,
          order_id int references orders(id) on delete set null,
          name text not null,
          rating int not null check (rating between 1 and 5),
          comment text not null,
          approved boolean not null default false,
          reply text not null default '',
          replied_at timestamptz,
          created_at timestamptz not null default now()
        )`);

        // Migrasi aman untuk database lama: balasan studio pada ulasan.
        await sql.query(`alter table reviews add column if not exists reply text not null default ''`);
        await sql.query(`alter table reviews add column if not exists replied_at timestamptz`);

        await sql.query(`create table if not exists uploads (
          id serial primary key,
          code text not null unique,
          file_name text not null,
          mime text not null,
          size bigint not null,
          storage text not null default 'drive',
          drive_file_id text,
          drive_web_link text,
          created_at timestamptz not null default now()
        )`);
        // Migrasi aditif (migrasi 0005): berkas pelanggan boleh dipakai pada
        // pesanan baru selama jendela singkat, lalu diklaim sekali pakai.
        await sql.query(`alter table uploads add column if not exists claimable_until timestamptz`);
        await sql.query(`alter table uploads add column if not exists claimed_by_order text`);
        await sql.query(`alter table uploads add column if not exists owner_wa text`);
        await sql.query(
          `create index if not exists uploads_owner_created_idx on uploads (owner_wa, created_at)`,
        );
        await sql.query(
          `create index if not exists uploads_claimable_idx on uploads (claimable_until) where claimed_by_order is null`,
        );

        await sql.query(`create table if not exists audit_log (
          id bigserial primary key,
          actor text not null default 'admin',
          action text not null,
          entity text not null,
          entity_id text,
          meta jsonb,
          created_at timestamptz not null default now()
        )`);

        await sql.query(`create table if not exists order_code_counters (
          day char(6) primary key,
          last_seq int not null default 0
        )`);

        await sql.query(`create table if not exists wa_outbox (
          id bigserial primary key,
          to_number text not null,
          content text not null,
          status text not null default 'pending',
          attempts int not null default 0,
          last_error text,
          idempotency_key text,
          next_attempt_at timestamptz not null default now(),
          created_at timestamptz not null default now(),
          sent_at timestamptz
        )`);

        await sql.query(`create unique index if not exists wa_outbox_idempotency_idx on wa_outbox (idempotency_key) where idempotency_key is not null`);
      }

      /*
       * Penyimpanan hitungan rate limit bersama (migrasi 0007). DI LUAR
       * `if (!hasOrders)` dengan sengaja: database produksi sudah punya tabel
       * `orders`, jadi DDL di dalam blok itu tidak pernah dijalankan di sana.
       * Akibatnya seluruh rute berlimiter 500 karena tabel tidak ada (insiden
       * 2026-12-15, deploy `bdd82b8`). DDL dijalankan sekali per proses dan
       * idempoten — aman untuk database baru maupun lama.
       */
      await sql.query(`create table if not exists rate_limit_hits (
        key text primary key,
        hits integer not null default 0,
        reset_at timestamptz not null,
        updated_at timestamptz not null default now()
      )`);

      await sql.query(`create index if not exists rate_limit_hits_reset_at_idx on rate_limit_hits (reset_at)`);

      /*
       * Sesi admin yang dapat dicabut (migrasi 0008). Tanpa tabel ini, logout
       * tidak bisa mengakhiri sesi: token HMAC memang berlaku sampai `exp`.
       * Harus dibuat juga di database yang sudah berisi `orders` (produksi).
       */
      await sql.query(`create table if not exists admin_sessions (
        jti text primary key,
        actor text not null,
        issued_at timestamptz not null default now(),
        expires_at timestamptz not null,
        revoked_at timestamptz
      )`);

      await sql.query(`create index if not exists admin_sessions_revoked_idx on admin_sessions (expires_at) where revoked_at is not null`);

      /*
       * Penanda dedupe event webhook (migrasi 0013). DI LUAR `if (!hasOrders)`
       * dengan alasan yang sama seperti dua tabel di atas: database produksi
       * sudah berisi `orders`, jadi tabel ini wajib dibuat di jalur lama juga.
       * Tanpa tabel ini replay notifikasi Midtrans yang sah memicu pemanggilan
       * status & pemrosesan ulang.
       */
      await sql.query(`create table if not exists webhook_events (
        provider text not null,
        event_key text not null,
        order_code text not null,
        order_id_used text not null default '',
        status_code text not null default '',
        transaction_status text not null default '',
        received_at timestamptz not null default now(),
        primary key (provider, event_key)
      )`);

      await sql.query(`create index if not exists webhook_events_order_idx on webhook_events (order_code, received_at desc)`);

      /*
       * Jurnal follow-up pelanggan (migrasi 0019). DI LUAR `if (!hasOrders)`
       * agar database produksi yang sudah berisi tabel orders ikut dibuatkan.
       */
      await sql.query(`create table if not exists customer_follow_ups (
        id text primary key,
        customer_wa text not null,
        outcome text not null check (outcome in ('terhubung', 'minat', 'tidak_terjawab', 'tidak_minat')),
        note text not null default '',
        next_follow_up_at timestamptz,
        created_by text not null default 'admin',
        created_at timestamptz not null default now()
      )`);
      await sql.query(`create index if not exists customer_follow_ups_wa_created_idx
        on customer_follow_ups (customer_wa, created_at desc)`);
      await sql.query(`create index if not exists customer_follow_ups_next_idx
        on customer_follow_ups (next_follow_up_at) where next_follow_up_at is not null`);

      await sql.query(`create table if not exists inventory_items (
        id text primary key,
        name text not null,
        category text not null check (category in ('media', 'ink', 'paper', 'finishing', 'other')),
        unit text not null,
        quantity numeric(14,3) not null default 0 check (quantity >= 0),
        minimum_quantity numeric(14,3) not null default 0 check (minimum_quantity >= 0),
        active boolean not null default true,
        updated_at timestamptz not null default now()
      )`);
      await sql.query(`create table if not exists inventory_movements (
        id text primary key,
        item_id text not null references inventory_items(id),
        item_name text not null,
        type text not null check (type in ('in', 'out')),
        quantity numeric(14,3) not null check (quantity > 0),
        previous_quantity numeric(14,3) not null,
        new_quantity numeric(14,3) not null check (new_quantity >= 0),
        note text not null,
        actor text not null default 'admin',
        order_code text,
        created_at timestamptz not null default now()
      )`);
      await sql.query(`alter table inventory_movements add column if not exists order_code text`);
      await sql.query(`create unique index if not exists inventory_items_name_ci_idx on inventory_items (lower(name))`);
      await sql.query(`create index if not exists inventory_movements_created_idx on inventory_movements (created_at desc)`);
      await sql.query(`create index if not exists inventory_movements_item_idx on inventory_movements (item_id, created_at desc)`);

      await sql.query(`create table if not exists suppliers (
        id text primary key,
        name text not null,
        contact_name text not null default '',
        wa text not null default '',
        email text not null default '',
        address text not null default '',
        lead_days int not null default 0 check (lead_days >= 0),
        materials text not null default '',
        shop_url text not null default '',
        notes text not null default '',
        active boolean not null default true,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
      await sql.query(`alter table suppliers add column if not exists materials text not null default ''`);
      await sql.query(`alter table suppliers add column if not exists shop_url text not null default ''`);
      await sql.query(`create unique index if not exists suppliers_name_ci_idx on suppliers (lower(name))`);
      await sql.query(`create table if not exists purchase_orders (
        id text primary key,
        code text unique not null,
        supplier_id text not null references suppliers(id),
        supplier_name text not null,
        status text not null default 'draft' check (status in ('draft', 'dipesan', 'diterima', 'dibatalkan')),
        expected_at date,
        note text not null default '',
        lines jsonb not null default '[]'::jsonb,
        total numeric(16,2) not null default 0,
        created_by text not null default 'admin',
        received_at timestamptz,
        received_by text,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
      await sql.query(`create index if not exists purchase_orders_status_created_idx on purchase_orders (status, created_at desc)`);
      await sql.query(`create index if not exists purchase_orders_supplier_idx on purchase_orders (supplier_id, created_at desc)`);

      await sql.query(`alter table service_options add column if not exists free_qty int not null default 0`);
      await sql.query(`alter table orders add column if not exists cancel_requested_at timestamptz`);
      await sql.query(`alter table orders add column if not exists cancel_reason text not null default ''`);
      await sql.query(`alter table orders add column if not exists production_tasks jsonb not null default '[]'::jsonb`);
      await sql.query(`alter table orders add column if not exists qc jsonb not null default '{}'::jsonb`);
      await sql.query(`alter table orders add column if not exists workflow jsonb not null default '{}'::jsonb`);
      await sql.query(`alter table orders add column if not exists pickup jsonb not null default '{}'::jsonb`);

      await sql.query(`create table if not exists push_subscriptions (
        endpoint text primary key,
        p256dh text not null,
        auth text not null,
        role text not null default 'customer',
        customer_wa text,
        user_agent text not null default '',
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`);
      await sql.query(`create index if not exists push_subscriptions_role_idx on push_subscriptions (role, customer_wa)`);

      // Antrean push yang ditahan jam tenang (migrasi 0004).
      //
      // FAKTA PENTING: `ensureNeonSchema()` inilah yang benar-benar membuat
      // skema di produksi — runner `db/migrations/` tidak dijalankan otomatis
      // saat deploy. Tanpa statement ini, kueri `quiet_push_queue` di produksi
      // gagal "relation does not exist" dan notifikasi tertahan hilang tanpa
      // pesan apa pun. Migrasi 0004 tetap wajib ada agar riwayatnya tercatat.
      await sql.query(`create table if not exists quiet_push_queue (
        id bigserial primary key,
        recipient_type text not null check (recipient_type in ('admin', 'customer')),
        recipient_ref text not null,
        title text not null,
        body text not null,
        url text not null default '/',
        tag text not null default 'in-torma',
        suppressed_count int not null default 1,
        attempts int not null default 0,
        next_attempt_at timestamptz not null,
        created_at timestamptz not null default now()
      )`);
      await sql.query(
        `create unique index if not exists quiet_push_queue_key_idx
           on quiet_push_queue (recipient_type, recipient_ref, tag)`,
      );
      await sql.query(
        `create index if not exists quiet_push_queue_due_idx on quiet_push_queue (next_attempt_at)`,
      );

      const svcCountRows = (await sql.query(
        'select count(*)::int as total from services',
      )) as Array<{ total: number }>;
      const hasServices = Number(svcCountRows[0]?.total ?? 0) > 0;

      if (!hasServices) {
        const { waNumber } = getEnv();
        const defaultSettings: Array<[string, string]> = [
          ['payment_enabled', INITIAL_PAYMENT_SETTINGS.enabled ? '1' : '0'],
          ['bank_name', INITIAL_PAYMENT_SETTINGS.bankName],
          ['bank_account', INITIAL_PAYMENT_SETTINGS.bankAccount],
          ['bank_holder', INITIAL_PAYMENT_SETTINGS.bankHolder],
          ['payment_note', INITIAL_PAYMENT_SETTINGS.note],
          ['wa_number', waNumber || INITIAL_PAYMENT_SETTINGS.waNumber],
          ['wa_display', INITIAL_PAYMENT_SETTINGS.waDisplay],
          ['reminders_enabled', INITIAL_PAYMENT_SETTINGS.reminderEnabled ? '1' : '0'],
          ['admin_digest_enabled', INITIAL_PAYMENT_SETTINGS.digestEnabled ? '1' : '0'],
          ['reorder_enabled', INITIAL_PAYMENT_SETTINGS.reorderEnabled ? '1' : '0'],
        ];
        for (const [k, v] of defaultSettings) {
          await sql.query(
            `insert into app_settings (key, value) values ($1, $2) on conflict (key) do nothing`,
            [k, v],
          );
        }

        await sql.query(
          `insert into promo_codes (code, type, value, min_order, max_discount, usage_limit, active)
           values ('REORDER10', 'percent', 10, 100000, 100000, 500, true)
           on conflict (code) do nothing`,
        );

        for (const svc of INITIAL_SERVICES) {
          await sql.query(
            `insert into services (
               id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
               min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
               requires_file, price_note
             ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             on conflict (id) do nothing`,
            [
              svc.id,
              svc.name,
              svc.blurb,
              svc.price_from,
              svc.days,
              svc.sort,
              svc.active,
              svc.pricing_model === 'area' ? 'per_unit' : svc.pricing_model,
              svc.unit_label,
              svc.min_qty,
              svc.max_qty,
              svc.category,
              svc.pricing_model,
              svc.min_price,
              svc.round_to,
              svc.min_area_m2,
              svc.requires_file,
              svc.price_note,
            ],
          );

          await seedOptionGroups(sql, svc.id, svc.option_groups);
        }
      }

      if (!hasAdmin) {
        await sql.query(`create table if not exists admin_accounts (
          id serial primary key,
          username text unique not null,
          label text not null default '',
          password_hash text not null,
          active boolean not null default true,
          role text not null default 'operator',
          token_version int not null default 0,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now(),
          last_login_at timestamptz
        )`);
      }

       // Direktori pelanggan: menyimpan nama + nomor WA yang pernah diinput
 // agar pelacakan lewat nama/nomor bisa dikenali lagi.
 await sql.query(`create table if not exists customers (
 wa text primary key,
 name text not null default '',
 first_seen_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
 )`);

 // Ruang kerja pesanan: percakapan dua arah pelanggan <-> studio.
 await sql.query(`create table if not exists order_messages (
   id bigserial primary key,
   order_code text not null references orders(code) on delete cascade,
   sender text not null check (sender in ('customer', 'studio')),
   body text not null,
   read_by_customer_at timestamptz,
   read_by_studio_at timestamptz,
   created_at timestamptz not null default now()
 )`);
 // Konvergensi bentuk lama (migrasi 0001: studio boolean/read_at) — aditif,
 // harus berjalan SEBELUM indeks di bawah yang merujuk kolom baru.
 await sql.query(`alter table order_messages add column if not exists sender text`);
 await sql.query(`alter table order_messages add column if not exists read_by_customer_at timestamptz`);
 await sql.query(`alter table order_messages add column if not exists read_by_studio_at timestamptz`);
 await sql.query(`do $do$
 begin
   if exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
   ) then
     execute 'update order_messages
                 set sender = case when studio then ''studio'' else ''customer'' end
               where sender is null';
   end if;
   if exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'read_at'
   ) and exists (
     select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'order_messages' and column_name = 'studio'
   ) then
     execute 'update order_messages
                 set read_by_studio_at = read_at
               where read_by_studio_at is null and read_at is not null and not studio';
     execute 'update order_messages
                 set read_by_customer_at = read_at
               where read_by_customer_at is null and read_at is not null and studio';
   end if;
 end
 $do$`);
 await sql.query(`create index if not exists order_messages_order_created_idx
   on order_messages (order_code, created_at)`);
 await sql.query(`create index if not exists order_messages_studio_unread_idx
   on order_messages (order_code) where sender = 'customer' and read_by_studio_at is null`);
 await sql.query(`create index if not exists order_messages_customer_unread_idx
   on order_messages (order_code) where sender = 'studio' and read_by_customer_at is null`);
  // Lampiran pesan pesanan (0018): metadata snapshot dari tabel uploads.
  await sql.query(`alter table order_messages add column if not exists attachment_code text`);
  await sql.query(`alter table order_messages add column if not exists attachment_name text`);
  await sql.query(`alter table order_messages add column if not exists attachment_mime text`);
  await sql.query(`alter table order_messages add column if not exists attachment_size bigint`);

  // Persetujuan proof desain: versi file yang dikirim studio dan keputusan pelanggan.
  await sql.query(`create table if not exists order_proofs (
    id text primary key,
    order_code text not null references orders(code) on delete cascade,
    version int not null,
    file_link text not null,
    note text not null default '',
    status text not null default 'menunggu' check (status in ('menunggu', 'disetujui', 'revisi')),
    feedback text not null default '',
    decided_at timestamptz,
    approval_token text,
    revision_quota int not null default 3,
    locked_file_url text,
    created_at timestamptz not null default now(),
    unique (order_code, version)
  )`);
  await sql.query(`alter table order_proofs add column if not exists approval_token text`);
  await sql.query(`alter table order_proofs add column if not exists revision_quota int not null default 3`);
  await sql.query(`alter table order_proofs add column if not exists locked_file_url text`);
  await sql.query(`create unique index if not exists order_proofs_approval_token_key
    on order_proofs (approval_token) where approval_token is not null`);
  await sql.query(`alter table orders add column if not exists designer_code text not null default ''`);
  await sql.query(`alter table orders add column if not exists drive_folder_name text not null default ''`);
  await sql.query(`create index if not exists order_proofs_order_version_idx
    on order_proofs (order_code, version)`);
  await sql.query(`create index if not exists order_proofs_status_idx
    on order_proofs (status, created_at)`);

  // Tabel chat (conversations/conversation_members/chat_messages/
  // chat_conversations/chat_conversation_members) dibuat lewat
  // ensureChatSchema() — satu sumber DDL yang konvergen dengan
  // db/migrations/0002-chat.sql + 0006-chat-attachments.sql.

  await sql.query(`create table if not exists notifications (
    id bigserial primary key,
    recipient_type text not null check (recipient_type in ('admin', 'customer')),
    recipient_ref text not null,
    kind text not null default 'system',
    title text not null,
    body text not null default '',
    resource_type text,
    resource_id text,
    dedupe_key text,
    read_at timestamptz,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists notifications_recipient_idx
    on notifications (recipient_type, recipient_ref, id desc)`);
  await sql.query(`create index if not exists notifications_unread_idx
    on notifications (recipient_type, recipient_ref, id) where read_at is null`);
  await sql.query(`create unique index if not exists notifications_dedupe_idx
    on notifications (dedupe_key) where dedupe_key is not null`);

  await sql.query(`create table if not exists notification_preferences (
    recipient_type text not null check (recipient_type in ('admin', 'customer')),
    recipient_ref text not null,
    in_app_enabled boolean not null default true,
    push_enabled boolean not null default true,
    quiet_hours_enabled boolean not null default false,
    quiet_start text not null default '21:00',
    quiet_end text not null default '07:00',
    timezone text not null default 'Asia/Jakarta',
    updated_at timestamptz not null default now(),
    primary key (recipient_type, recipient_ref)
  )`);
  // Aditif: pemasangan lama belum punya kolom jam tenang.
  for (const [column, ddl] of [
    ['quiet_hours_enabled', 'boolean not null default false'],
    ['quiet_start', "text not null default '21:00'"],
    ['quiet_end', "text not null default '07:00'"],
    ['timezone', "text not null default 'Asia/Jakarta'"],
  ] as const) {
    await sql.query(
      `alter table notification_preferences add column if not exists ${column} ${ddl}`,
    );
  }

 // Migrasi katalog sekali jalan (aman diulang): Desain Web & Copywriting dinonaktifkan
 // (riwayat pesanan tetap utuh), mata ayam Flexi menjadi grup hitung dengan 4 pcs gratis.
 const catalogMigration = (await sql.query(
   `insert into app_settings (key, value) values ('catalog_migration', 'flexi_mata_ayam_free4')
    on conflict (key) do nothing returning key`,
 )) as Array<{ key: string }>;
 if (catalogMigration.length > 0) {
   await sql.query(`update services set active = false where id in ('desain-web', 'copywriting')`);
   await sql.query(`update service_options set active = false
     where code = 'mata-ayam' and group_id in (
       select id from service_option_groups where service_id = 'spanduk-flexi' and code = 'finishing')`);
   await sql.query(`insert into service_option_groups (service_id, code, label, help, select_type, required, sort, active)
     values ('spanduk-flexi', 'mata-ayam', 'Mata ayam', '4 pcs pertama gratis di setiap pesanan. Pcs berikutnya Rp2.000/pcs.', 'count', false, 3, true)
     on conflict (service_id, code) do update set label = excluded.label, help = excluded.help,
       select_type = excluded.select_type, required = excluded.required, active = true`);
   await sql.query(`insert into service_options (group_id, code, label, price_delta, delta_basis, is_default, free_qty, sort, active)
     select id, 'pcs', 'Mata ayam', 2000, 'unit', false, 4, 1, true
     from service_option_groups where service_id = 'spanduk-flexi' and code = 'mata-ayam'
     on conflict (group_id, code) do update set price_delta = excluded.price_delta,
       free_qty = excluded.free_qty, delta_basis = excluded.delta_basis, active = true`);
 }

 // Migrasi katalog kaos (sekali jalan): ukuran & posisi diganti rincian ukuran, jenis, warna, dan titik sablon.
 const kaosMigration = (await sql.query(
   `insert into app_settings (key, value) values ('catalog_migration_kaos', 'jenis_warna_rincian_titik')
    on conflict (key) do nothing returning key`,
 )) as Array<{ key: string }>;
 if (kaosMigration.length > 0) {
   await sql.query(`update service_option_groups set active = false
     where service_id = 'kaos-dtf' and code in ('ukuran', 'posisi')`);
   const kaos = INITIAL_SERVICES.find((s) => s.id === 'kaos-dtf');
   if (kaos) await seedOptionGroups(sql, kaos.id, kaos.option_groups);
 }

 // Migrasi katalog ID card CR80 (sekali jalan): layanan baru tanpa mengganggu layanan lama.
 const idCardMigration = (await sql.query(
   "insert into app_settings (key, value) values ('catalog_migration_id_card', 'cr80_dua_sisi') " +
     'on conflict (key) do nothing returning key',
 )) as Array<{ key: string }>;
 if (idCardMigration.length > 0) {
   const idCard = INITIAL_SERVICES.find((s) => s.id === 'id-card');
   if (idCard) {
     await sql.query(
       'insert into services (' +
         'id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label, ' +
         'min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2, ' +
         'requires_file, price_note' +
         ') values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ' +
         'on conflict (id) do nothing',
       [
         idCard.id,
         idCard.name,
         idCard.blurb,
         idCard.price_from,
         idCard.days,
         idCard.sort,
         idCard.active,
         idCard.pricing_model === 'area' ? 'per_unit' : idCard.pricing_model,
         idCard.unit_label,
         idCard.min_qty,
         idCard.max_qty,
         idCard.category,
         idCard.pricing_model,
         idCard.min_price,
         idCard.round_to,
         idCard.min_area_m2,
         idCard.requires_file,
         idCard.price_note,
       ],
     );
     await seedOptionGroups(sql, idCard.id, idCard.option_groups);
   }
 }

 // Tabel chat dibuat lewat migrasi db/migrations/0002-chat.sql. Jalankan DDL
 // yang sama di sini supaya lingkungan baru tidak perlu langkah manual.
 await ensureChatSchema(sql as unknown as PgCompatSql);
 await ensureWaContactsSchema(sql as unknown as PgCompatSql);

 // Configuration Registry & UMK master (migrasi 0019).
 const { ensureConfigSchema } = await import('./lib/config-store');
 await ensureConfigSchema(sql as unknown as PgCompatSql);

 // HR, Attendance, Payroll Periods, AR Collection & System Incidents (migrasi 0020).
 const { ensureOpsSchema } = await import('./lib/ops-store');
 await ensureOpsSchema(sql as unknown as PgCompatSql);

 // Cash, Job Costing, Assets/Maintenance, Stock Reservations & Training (migrasi 0021).
 const { ensureOpsExtSchema } = await import('./lib/ops-ext-store');
 await ensureOpsExtSchema(sql as unknown as PgCompatSql);

 // Multi-item Order, Multi-SPK, Custom Fields & Business Rules (migrasi 0022).
 const { ensureV4MetaSchema } = await import('./lib/v4-meta-store');
 await ensureV4MetaSchema(sql as unknown as PgCompatSql);

 schemaReadyForUrl = databaseUrl;
    } finally {
      schemaInitPromise = null;
    }
  })();

  return schemaInitPromise;
}

/**
 * DDL tabel chat — sumber tunggal saat start. Konvergen dengan rangkaian
 * migrasi db/migrations/0002-chat.sql + 0006-chat-attachments.sql
 * (dijaga server/chat-schema-parity.test.ts).
 *
 * SEJARAH PENYIMPANGAN (jangan diulang): 0002 membuat `chat_messages` ber-id
 * percakapan TEXT dengan kolom sender_role/sender_key, sedangkan kode sejak
 * c90834a memakai `chat_conversations` (uuid) + kolom sender/sender_name.
 * Pemasangan lama bisa memegang salah satu bentuk. Blok ini menyatukan
 * keduanya secara aditif: kolom baru ditambah jika belum ada, `sender_role`
 * dilonggarkan (boleh null) supaya insert bentuk baru tidak patah, dan FK
 * `chat_messages -> conversations` bentuk lama dilepas agar id uuid
 * `chat_conversations` tidak melanggar integritas. Semua idempoten.
 */
async function ensureChatSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists conversations (
    id text primary key,
    kind text not null default 'direct',
    subject text not null default '',
    order_code text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    last_message_at timestamptz,
    archived_at timestamptz
  )`);
  await sql.query('create index if not exists conversations_order_idx on conversations (order_code)');
  await sql.query(
    'create index if not exists conversations_recent_idx on conversations (last_message_at desc nulls last)',
  );
  await sql.query(`create table if not exists conversation_members (
    conversation_id text not null references conversations (id) on delete cascade,
    role text not null,
    member_key text not null default '',
    display_name text not null default '',
    joined_at timestamptz not null default now(),
    last_read_at timestamptz,
    primary key (conversation_id, role, member_key)
  )`);
  await sql.query(
    'create index if not exists conversation_members_member_idx on conversation_members (role, member_key)',
  );

  await sql.query(`create table if not exists chat_conversations (
    id uuid primary key,
    customer_wa text not null unique,
    customer_name text not null default '',
    subject text not null default '',
    status text not null default 'open' check (status in ('open', 'closed')),
    last_message_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists chat_conversations_recent_idx
    on chat_conversations (last_message_at desc)`);
  await sql.query(`create table if not exists chat_conversation_members (
    conversation_id uuid not null references chat_conversations (id) on delete cascade,
    member_type text not null check (member_type in ('customer', 'studio')),
    member_ref text not null,
    last_read_at timestamptz not null default now(),
    joined_at timestamptz not null default now(),
    primary key (conversation_id, member_type, member_ref)
  )`);

  await sql.query(`create table if not exists chat_messages (
    id bigserial primary key,
    conversation_id uuid not null references chat_conversations (id) on delete cascade,
    sender text not null check (sender in ('customer', 'studio')),
    sender_name text not null default '',
    body text not null,
    client_message_id text,
    created_at timestamptz not null default now(),
    edited_at timestamptz,
    deleted_at timestamptz,
    sender_role text not null default '',
    sender_key text not null default '',
    attachment_code text,
    attachment_name text,
    attachment_mime text,
    attachment_size bigint
  )`);
  // Konvergensi bentuk lama (0002): tambahkan kolom yang dipakai kode baru.
  // (Semua string memakai backtick agar tes paritas bisa mengekstrak DDL
  // persis seperti yang dijalankan runtime — lihat chat-schema-parity.test.ts.)
  await sql.query(`alter table chat_messages add column if not exists sender text`);
  await sql.query(`alter table chat_messages add column if not exists sender_name text not null default ''`);
  await sql.query(`alter table chat_messages add column if not exists sender_role text not null default ''`);
  await sql.query(`alter table chat_messages add column if not exists sender_key text not null default ''`);
  await sql.query(`alter table chat_messages add column if not exists attachment_code text`);
  await sql.query(`alter table chat_messages add column if not exists attachment_name text`);
  await sql.query(`alter table chat_messages add column if not exists attachment_mime text`);
  await sql.query(`alter table chat_messages add column if not exists attachment_size bigint`);
  // Insert bentuk baru tidak mengisi sender_role (0002 tanpa default, not
  // null) — wajib dilonggarkan agar tidak gagal pada pemasangan bentuk lama.
  await sql.query(`alter table chat_messages alter column sender_role drop not null`);
  // FK 0002 (chat_messages -> conversations) melarang id uuid dari
  // chat_conversations. Lepaskan hanya jika FK itu benar-benar ada.
  await sql.query(`do $do$
  begin
    if exists (
      select 1 from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_class r on r.oid = c.confrelid
      where c.contype = 'f'
        and t.relname = 'chat_messages'
        and r.relname = 'conversations'
    ) then
      alter table chat_messages drop constraint chat_messages_conversation_id_fkey;
    end if;
  end
  $do$`);
  await sql.query(
    'create index if not exists chat_messages_conversation_created_idx on chat_messages (conversation_id, created_at desc, id desc)',
  );
  // Kunci idempotensi yang benar-benar dipakai createChatMessage
  // (on conflict (conversation_id, client_message_id)) — 0002 memakai
  // indeks 4 kolom yang tidak cocok dengan klausa itu.
  await sql.query(`create unique index if not exists chat_messages_client_key
    on chat_messages (conversation_id, client_message_id)
    where client_message_id is not null`);
  await sql.query(`create index if not exists chat_messages_unread_idx
    on chat_messages (conversation_id, created_at)
    where deleted_at is null`);
}

/** Tabel kontak WhatsApp (migrasi 0029 + 0030), di luar blok ensureChatSchema. */
async function ensureWaContactsSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists wa_contacts (
    wa text primary key,
    jid text not null default '',
    display_name text not null default '',
    full_name text not null default '',
    push_name text not null default '',
    business_name text not null default '',
    archived boolean not null default false,
    last_seen_at timestamptz,
    presence_state text not null default '',
    presence_updated_at timestamptz,
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`alter table wa_contacts add column if not exists last_seen_at timestamptz`);
  await sql.query(`alter table wa_contacts add column if not exists presence_state text not null default ''`);
  await sql.query(`alter table wa_contacts add column if not exists presence_updated_at timestamptz`);
  await sql.query(`create index if not exists wa_contacts_display_name_idx
    on wa_contacts (display_name)`);
  await sql.query(`create table if not exists wa_message_meta (
    message_id text primary key,
    conversation_id text not null,
    wa_message_id text not null default '',
    starred boolean not null default false,
    pinned boolean not null default false,
    reaction text not null default '',
    receipt_status text not null default '',
    receipt_at timestamptz,
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists wa_message_meta_conv_idx
    on wa_message_meta (conversation_id)`);
  await sql.query(`create index if not exists wa_message_meta_wa_id_idx
    on wa_message_meta (wa_message_id)
    where wa_message_id <> ''`);
  await sql.query(`create table if not exists wa_statuses (
    id text primary key,
    author_wa text not null default '',
    author_name text not null default '',
    is_own boolean not null default false,
    media_kind text not null default 'text',
    body text not null default '',
    bg_color text not null default '#111b21',
    text_color text not null default '#ffffff',
    media_url text not null default '',
    media_mime text not null default '',
    media_data text,
    viewers_json jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
  )`);
  await sql.query(`create index if not exists wa_statuses_expires_idx
    on wa_statuses (expires_at desc)`);
  await sql.query(`create table if not exists wa_chat_meta (
    conversation_id text primary key,
    archived boolean not null default false,
    muted_until timestamptz,
    pinned boolean not null default false,
    assigned_to text not null default '',
    manual_unread boolean not null default false,
    favorite boolean not null default false,
    list_label text not null default '',
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists wa_chat_meta_archived_idx on wa_chat_meta (archived)`);
  await sql.query(`create index if not exists wa_chat_meta_favorite_idx on wa_chat_meta (favorite)`);
  await sql.query(`create table if not exists wa_sticker_audio (
    message_id text primary key,
    conversation_id text not null,
    wa_message_id text not null default '',
    audio_mime text not null default 'audio/ogg',
    audio_data text not null,
    audio_size integer not null default 0,
    duration_sec integer not null default 0,
    created_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists wa_sticker_audio_conv_idx
    on wa_sticker_audio (conversation_id)`);
  await sql.query(`create index if not exists wa_sticker_audio_wa_id_idx
    on wa_sticker_audio (wa_message_id)
    where wa_message_id <> ''`);
}

function mapWaChatMetaRow(row: Record<string, unknown>): WaChatMetaStoreRecord {
  return {
    conversation_id: String(row.conversation_id ?? ''),
    archived: Boolean(row.archived),
    muted_until: row.muted_until ? safeIso(row.muted_until) : null,
    pinned: Boolean(row.pinned),
    assigned_to: String(row.assigned_to ?? '').trim(),
    manual_unread: Boolean(row.manual_unread),
    favorite: Boolean(row.favorite),
    list_label: String(row.list_label ?? '').trim(),
    updated_at: safeIso(row.updated_at ?? new Date().toISOString()),
  };
}

function mapWaStatusRow(row: Record<string, unknown>): WaStatusStoreRecord {
  const rawViewers = Array.isArray(row.viewers_json) ? row.viewers_json : [];
  const viewers: WaStatusViewerRecord[] = rawViewers
    .map((v) => {
      if (!v || typeof v !== 'object') return null;
      const item = v as Record<string, unknown>;
      const wa = normalizeWA(String(item.wa ?? ''));
      if (!wa) return null;
      return {
        wa,
        name: String(item.name ?? '').trim().slice(0, 80),
        viewed_at: safeIso(item.viewed_at ?? new Date().toISOString()),
      };
    })
    .filter((v): v is WaStatusViewerRecord => Boolean(v));
  const rawKind = String(row.media_kind ?? 'text');
  const media_kind: 'text' | 'image' | 'video' | 'audio' =
    rawKind === 'image' || rawKind === 'video' || rawKind === 'audio' ? rawKind : 'text';
  return {
    id: String(row.id ?? ''),
    author_wa: normalizeWA(String(row.author_wa ?? '')) || String(row.author_wa ?? ''),
    author_name: String(row.author_name ?? '').trim(),
    is_own: Boolean(row.is_own),
    media_kind,
    body: String(row.body ?? ''),
    bg_color: String(row.bg_color ?? '#111b21') || '#111b21',
    text_color: String(row.text_color ?? '#ffffff') || '#ffffff',
    media_url: String(row.media_url ?? ''),
    media_mime: String(row.media_mime ?? ''),
    media_data: typeof row.media_data === 'string' && row.media_data ? row.media_data : null,
    viewers,
    created_at: safeIso(row.created_at ?? new Date().toISOString()),
    expires_at: safeIso(row.expires_at ?? new Date(Date.now() + 86_400_000).toISOString()),
  };
}

function receiptRank(status: '' | 'sent' | 'delivered' | 'read' | string): number {
  if (status === 'read') return 3;
  if (status === 'delivered') return 2;
  if (status === 'sent') return 1;
  return 0;
}

function mapWaMessageMetaRow(row: Record<string, unknown>): WaMessageMetaStoreRecord {
  const rs = String(row.receipt_status ?? '');
  return {
    message_id: String(row.message_id ?? ''),
    conversation_id: String(row.conversation_id ?? ''),
    wa_message_id: String(row.wa_message_id ?? ''),
    starred: Boolean(row.starred),
    pinned: Boolean(row.pinned),
    reaction: String(row.reaction ?? ''),
    receipt_status: rs === 'read' || rs === 'delivered' || rs === 'sent' ? rs : '',
    receipt_at: row.receipt_at ? safeIso(row.receipt_at) : null,
    updated_at: safeIso(row.updated_at),
  };
}

const GENERIC_CHAT_NAMES = new Set([
  'pelanggan',
  'pelanggan wa',
  'tanpa nama',
  'unknown',
  'customer',
  'kontak wa',
]);

function isGenericChatName(value: unknown): boolean {
  const clean = String(value ?? '').trim();
  if (!clean) return true;
  if (GENERIC_CHAT_NAMES.has(clean.toLowerCase())) return true;
  if (/@(s\.whatsapp\.net|lid|g\.us|c\.us|newsletter)$/i.test(clean)) return true;
  if (/^[+\d\s\-().]+$/.test(clean)) return true;
  return false;
}

function mapWaContactRow(row: Record<string, unknown>): WaContactStoreRecord {
  return {
    wa: normalizeWA(String(row.wa ?? '')),
    jid: String(row.jid ?? ''),
    display_name: String(row.display_name ?? ''),
    full_name: String(row.full_name ?? ''),
    push_name: String(row.push_name ?? ''),
    business_name: String(row.business_name ?? ''),
    archived: Boolean(row.archived),
    last_seen_at: row.last_seen_at ? safeIso(row.last_seen_at) : null,
    presence_state: String(row.presence_state ?? ''),
    presence_updated_at: row.presence_updated_at ? safeIso(row.presence_updated_at) : null,
    updated_at: safeIso(row.updated_at),
  };
}

export async function getReadyPgSql(): Promise<PgCompatSql | null> {
  return getReadySql();
}

async function getReadySql(): Promise<PgCompatSql | null> {
  if (sqlOverrideForTests) return sqlOverrideForTests;
  const { databaseUrl } = getEnv();
  if (!databaseUrl) return null;
  const sql = getPgSql();
  if (!sql) return null;
  await ensureNeonSchema(sql as unknown as NeonQueryFunction<false, false>, databaseUrl).catch(() => undefined);
  return sql;
}

/**
 * Satu koneksi SQL bersama untuk modul di luar `storeRepo`.
 *
 * Kenapa perlu ada: `getReadySql()` membuat `new Pool(...)` SETIAP panggilan.
 * Modul seperti penyimpanan rate limit dipanggil pada setiap permintaan, jadi
 * memakai fungsi itu akan membocorkan koneksi sampai Postgres menolak
 * sambungan baru. Fungsi ini menyimpan satu instance per `DATABASE_URL` dan
 * mengembalikan `null` bila database belum dikonfigurasi, sehingga pemanggil
 * bisa jatuh ke perilaku cadangan (mis. MemoryStore untuk limiter).
 */
let sharedPgSql: PgCompatSql | null = null;
let sharedPgSqlUrl: string | null = null;

export function getPgSql(): PgCompatSql | null {
  const { databaseUrl } = getEnv();
  if (!databaseUrl) return null;
  if (sharedPgSql && sharedPgSqlUrl === databaseUrl) return sharedPgSql;
  sharedPgSql = createPgSql(databaseUrl);
  sharedPgSqlUrl = databaseUrl;
  return sharedPgSql;
}

/**
 * Penyimpanan JSON hanya untuk pengembangan dan uji. Di produksi,
 * `DATABASE_URL` yang kosong/salah ketik tidak boleh diam-diam menyimpan ke
 * `/tmp` (hilang saat instance didaur ulang) — lebih baik gagal keras.
 * Lihat docs/INTORMA_TECH_AUDIT.md F-2.
 */
function assertDatabaseConfiguredOutsideProduction(): void {
  const env = process.env.NODE_ENV;
  if (env !== 'production') return;
  if ((process.env.DATABASE_URL || '').trim()) return;
  if (process.env.INTORMA_ALLOW_EPHEMERAL_STORE === '1') return;
  throw new Error(
    'DATABASE_URL wajib diisi di produksi. Penyimpanan JSON lokal hanya untuk pengembangan/uji; ' +
      'set INTORMA_ALLOW_EPHEMERAL_STORE=1 hanya bila penyimpanan sementara memang diinginkan.',
  );
}

function resolveStorePath(): string {
  assertDatabaseConfiguredOutsideProduction();
  // INTORMA_DATA_DIR memisahkan data uji/staging dari data pengembangan lokal.
  const overrideDir = (process.env.INTORMA_DATA_DIR || '').trim();
  const preferredDir = overrideDir
    ? path.resolve(overrideDir)
    : path.resolve(process.cwd(), '.data');
  try {
    if (!fs.existsSync(preferredDir)) fs.mkdirSync(preferredDir, { recursive: true });
    return path.join(preferredDir, 'intorma-store.json');
  } catch {
    return '/tmp/intorma-store.json';
  }
}

function createInitialLocalState(): LocalStoreState {
  const env = getEnv();
  return {
    services: structuredClone(INITIAL_SERVICES),
    orders: structuredClone(INITIAL_ORDERS),
    orderMessages: [],
    orderProofs: [],
    promos: structuredClone(INITIAL_PROMOS),
    reviews: structuredClone(INITIAL_REVIEWS),
    settings: {
      ...structuredClone(INITIAL_PAYMENT_SETTINGS),
      waNumber: env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber,
    },
    audits: [
      {
        id: 'aud-1',
        actor: 'admin',
        action: 'SYSTEM_INIT',
        target: 'katalog',
        detail: `${INITIAL_SERVICES.length} layanan aktif dan konfigurasi pembayaran dimuat.`,
        created_at: new Date().toISOString(),
      },
    ],
    nextOrderId: INITIAL_ORDERS.length + 1,
    dailyCounters: {},
    uploads: [],
    payments: [],
    customers: [],
    customerFollowUps: [],
    inventoryItems: [],
    inventoryMovements: [],
    suppliers: [],
    purchaseOrders: [],
    pushSubscriptions: [],
    webhookEvents: [],
    chatConversations: [],
    chatMembers: [],
    chatMessages: [],
    waContacts: [],
    waMessageMeta: [],
    waStatuses: [],
    waChatMeta: [],
    waStickerAudio: [],
    notifications: [],
    notificationPreferences: [],
    quietPushQueue: [],
  };
}

function readLocalStore(): LocalStoreState {
  const storePath = resolveStorePath();
  try {
    if (!fs.existsSync(storePath)) {
      const initial = createInitialLocalState();
      fs.writeFileSync(storePath, JSON.stringify(initial, null, 2));
      return initial;
    }
    const parsed = JSON.parse(fs.readFileSync(storePath, 'utf-8')) as Partial<LocalStoreState>;
    const base = createInitialLocalState();
    // Store lama masih memakai grup ukuran/posisi kaos: ganti dengan katalog terbaru.
    const services = (parsed.services ?? base.services).map((s) =>
      s.id === 'kaos-dtf' && !s.option_groups.some((g) => g.select_type === 'breakdown')
        ? { ...s, option_groups: base.services.find((b) => b.id === 'kaos-dtf')?.option_groups ?? s.option_groups }
        : s,
    );
    // Katalog baru tetap muncul pada store lokal lama tanpa menghapus data pesanan.
    for (const svc of base.services) {
      if (!services.some((s) => s.id === svc.id)) services.push(structuredClone(svc));
    }
    const orders = (parsed.orders ?? base.orders).map((order) => ({
      ...order,
      production_tasks:
        sanitizeProductionTasks(order.production_tasks ?? [], [], Date.now()) ?? [],
      qc: normalizeQcRecord(order.qc),
      workflow: normalizeWorkflow(order.workflow, order.code),
    }));
    return {
      ...base,
      ...parsed,
      services,
      orders,
      uploads: parsed.uploads ?? [],
      payments: parsed.payments ?? [],
      orderMessages: parsed.orderMessages ?? [],
      orderProofs: parsed.orderProofs ?? [],
      customers: parsed.customers ?? [],
      customerFollowUps: Array.isArray(parsed.customerFollowUps) ? parsed.customerFollowUps : [],
      inventoryItems: parsed.inventoryItems ?? [],
      inventoryMovements: parsed.inventoryMovements ?? [],
      suppliers: (parsed.suppliers ?? []).map((supplier) => ({
        ...supplier,
        materials: String(supplier.materials ?? ''),
        shop_url: String(supplier.shop_url ?? ''),
      })),
      purchaseOrders: (parsed.purchaseOrders ?? []).map((order) => ({
        ...order,
        lines: parsePurchaseOrderLines(order.lines, asPurchaseOrderStatus(order.status)),
      })),
      pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
      webhookEvents: Array.isArray(parsed.webhookEvents) ? parsed.webhookEvents : [],
      chatConversations: Array.isArray(parsed.chatConversations) ? parsed.chatConversations : [],
      chatMembers: Array.isArray(parsed.chatMembers) ? parsed.chatMembers : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
      waContacts: Array.isArray(parsed.waContacts) ? parsed.waContacts : [],
      waMessageMeta: Array.isArray(parsed.waMessageMeta) ? parsed.waMessageMeta : [],
      waStatuses: Array.isArray(parsed.waStatuses) ? parsed.waStatuses : [],
      waChatMeta: Array.isArray(parsed.waChatMeta) ? parsed.waChatMeta : [],
      waStickerAudio: Array.isArray(parsed.waStickerAudio) ? parsed.waStickerAudio : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      notificationPreferences: Array.isArray(parsed.notificationPreferences)
        ? parsed.notificationPreferences
        : [],
      quietPushQueue: Array.isArray(parsed.quietPushQueue) ? parsed.quietPushQueue : [],
    };
  } catch {
    return createInitialLocalState();
  }
}

function writeLocalStore(state: LocalStoreState): void {
  const storePath = resolveStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${storePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, storePath);
}

function normalizePaymentReviewStatus(raw: unknown, paid: boolean): PaymentReviewStatus {
  if (paid) return 'approved';
  const s = String(raw || '').toLowerCase();
  if (s === 'pending_review') return 'pending_review';
  if (s === 'approved' || s === 'paid') return 'approved';
  if (s === 'rejected') return 'rejected';
  return 'none';
}

function normalizeOrderType(value: unknown): Order['order_type'] {
  const v = String(value ?? '').trim().toUpperCase();
  if (v === 'OFFLINE_STORE' || v === 'OFFLINE_WHATSAPP' || v === 'ONLINE') return v;
  return 'ONLINE';
}

function normalizeOrderFileStatus(value: unknown, fileLink: string): Order['file_status'] {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === 'belum_ada' || v === 'link_dikirim' || v === 'upload_web' || v === 'perlu_follow_up' || v === 'siap_cetak') return v;
  return fileLink.trim() ? 'link_dikirim' : 'belum_ada';
}

function normalizeSpecSummary(value: unknown): string {
  return String(value ?? '').trim().slice(0, 2000);
}

function normalizePriority(value: unknown): Order['priority'] {
  const v = String(value ?? '').trim().toLowerCase();
  return v === 'urgent' ? 'urgent' : 'normal';
}

function normalizeLocalOrder(o: Order): Order {
  return {
    ...o,
    order_type: normalizeOrderType(o.order_type),
    file_status: normalizeOrderFileStatus(o.file_status, o.file_link || ''),
    spec_summary: normalizeSpecSummary(o.spec_summary),
    priority: normalizePriority(o.priority),
    customer_notified_at: o.customer_notified_at ?? null,
    customer_notified_by: o.customer_notified_by ?? null,
    pickup: normalizePickup(o.pickup),
  };
}

function mapPgOrder(row: Record<string, unknown>, unitLabel = 'paket'): Order {
  const paid = Boolean(row.paid);
  const fileLink = String(row.file_url ?? row.ref_link ?? '');
  return {
    id: Number(row.id),
    code: String(row.code),
    order_type: normalizeOrderType(row.order_type),
    service_id: String(row.service_id ?? 'lain'),
    service_label: String(row.service_label ?? row.service_name ?? 'Layanan Studio'),
    category:
      row.category === 'print' || row.category === 'other'
        ? row.category
        : 'design',
    name: String(row.name ?? ''),
    wa: String(row.wa ?? ''),
    brief: String(row.brief ?? ''),
    file_link: fileLink,
    file_name: row.file_name ? String(row.file_name) : undefined,
    file_status: normalizeOrderFileStatus(row.file_status, fileLink),
    spec_summary: normalizeSpecSummary(row.spec_summary),
    designer_code: row.designer_code ? String(row.designer_code) : '',
    drive_folder_name: row.drive_folder_name ? String(row.drive_folder_name) : '',
    priority: normalizePriority(row.priority),
    customer_notified_at: row.customer_notified_at ? String(row.customer_notified_at) : null,
    customer_notified_by: row.customer_notified_by ? String(row.customer_notified_by) : null,
    qty: row.qty != null ? Number(row.qty) : null,
    width_cm: row.width_cm != null ? Number(row.width_cm) : null,
    height_cm: row.height_cm != null ? Number(row.height_cm) : null,
    unit_label: String(row.unit_label ?? unitLabel ?? 'paket'),
    unit_rate: row.unit_rate != null ? Number(row.unit_rate) : null,
    subtotal: row.subtotal != null ? Number(row.subtotal) : row.price != null ? Number(row.price) : null,
    discount_amount: Number(row.discount_amount ?? 0),
    promo_code: String(row.promo_code ?? ''),
    price: row.price != null ? Number(row.price) : null,
    paid,
    payment_status: normalizePaymentReviewStatus(row.payment_status, paid),
    payment_proof_note: row.payment_proof_note ? String(row.payment_proof_note) : undefined,
    payment_proof_at: row.payment_proof_at ? String(row.payment_proof_at) : undefined,
    status: asStatus(String(row.status ?? 'menunggu')),
    cancel_requested_at: row.cancel_requested_at
      ? new Date(String(row.cancel_requested_at)).toISOString()
      : null,
    cancel_reason: String(row.cancel_reason ?? ''),
    deadline_at: row.deadline_at
      ? new Date(String(row.deadline_at)).toISOString()
      : row.deadline
        ? new Date(String(row.deadline)).toISOString()
        : null,
    production_tasks: sanitizeProductionTasks(row.production_tasks ?? [], [], Date.now()) ?? [],
    qc: normalizeQcRecord(row.qc),
    workflow: normalizeWorkflow(row.workflow, String(row.code ?? '')),
    pickup: normalizePickup(row.pickup),
    admin_note: String(row.note ?? ''),
    snapshot: (row.options as QuoteSnapshot | null) ?? null,
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
    updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString(),
  };
}

function mapPgOrderMessage(row: Record<string, unknown>): OrderMessage {
  const attachmentCode = row.attachment_code ? String(row.attachment_code) : '';
  return {
    id: String(row.id),
    order_code: String(row.order_code),
    sender: row.sender === 'studio' ? 'studio' : 'customer',
    body: String(row.body ?? ''),
    read_by_customer_at: isoOrNull(row.read_by_customer_at),
    read_by_studio_at: isoOrNull(row.read_by_studio_at),
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
    attachment: attachmentCode
      ? {
          code: attachmentCode,
          name: String(row.attachment_name ?? 'lampiran'),
          mime: String(row.attachment_mime ?? 'application/octet-stream'),
          size: Number(row.attachment_size ?? 0) || 0,
        }
      : null,
  };
}

function mapChatConversationRow(row: Record<string, unknown>): ChatConversationRecord {
  return {
    id: String(row.id),
    customer_wa: String(row.customer_wa ?? ''),
    customer_name: String(row.customer_name ?? ''),
    subject: String(row.subject ?? ''),
    status: row.status === 'closed' ? 'closed' : 'open',
    last_message_at: safeIso(row.last_message_at),
    created_at: safeIso(row.created_at),
    updated_at: safeIso(row.updated_at),
  };
}

function mapChatMessageRow(row: Record<string, unknown>): ChatMessageRecord {
  const attachmentCode = row.attachment_code ? String(row.attachment_code) : '';
  return {
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    sender: row.sender === 'studio' ? 'studio' : 'customer',
    sender_name: String(row.sender_name ?? ''),
    body: String(row.body ?? ''),
    client_message_id: row.client_message_id ? String(row.client_message_id) : null,
    created_at: safeIso(row.created_at),
    edited_at: row.edited_at ? safeIso(row.edited_at) : null,
    deleted_at: row.deleted_at ? safeIso(row.deleted_at) : null,
    attachment: attachmentCode
      ? {
          code: attachmentCode,
          name: String(row.attachment_name ?? 'lampiran'),
          mime: String(row.attachment_mime ?? 'application/octet-stream'),
          size: Number(row.attachment_size ?? 0) || 0,
        }
      : null,
  };
}

function mapNotificationRow(row: Record<string, unknown>): NotificationRecord {
  const kind = String(row.kind ?? 'system');
  return {
    id: String(row.id),
    recipient_type: row.recipient_type === 'customer' ? 'customer' : 'admin',
    recipient_ref: String(row.recipient_ref ?? ''),
    kind: kind === 'chat' || kind === 'order' || kind === 'payment' ? kind : 'system',
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    resource_type: row.resource_type ? String(row.resource_type) : null,
    resource_id: row.resource_id ? String(row.resource_id) : null,
    dedupe_key: row.dedupe_key ? String(row.dedupe_key) : null,
    read_at: isoOrNull(row.read_at),
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
  };
}

function chatSenderFor(viewer: ChatViewer): ChatSender {
  return viewer.role === 'admin' ? 'studio' : 'customer';
}

/** Pesan lampiran-saja tetap perlu potongan teks di daftar percakapan. */
function chatLastMessageLabel(
  body: string,
  attachment: ChatMessageAttachmentRecord | null,
): string {
  if (body) return body;
  if (attachment) return `Lampiran: ${attachment.name}`;
  return '';
}

function mapPgOrderProof(row: Record<string, unknown>): OrderProof {
  const status = String(row.status ?? '');
  return {
    id: String(row.id),
    order_code: String(row.order_code),
    version: Number(row.version ?? 1),
    file_link: String(row.file_link ?? ''),
    note: String(row.note ?? ''),
    status: status === 'disetujui' || status === 'revisi' ? status : 'menunggu',
    feedback: String(row.feedback ?? ''),
    approval_token: row.approval_token ? String(row.approval_token) : null,
    revision_quota: Number.isFinite(Number(row.revision_quota)) ? Math.max(0, Math.floor(Number(row.revision_quota))) : 3,
    locked_file_url: row.locked_file_url ? String(row.locked_file_url) : null,
    decided_at: isoOrNull(row.decided_at),
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
  };
}

function mapPgSupplier(row: Record<string, unknown>): Supplier {
  return {
    id: String(row.id),
    name: String(row.name),
    contact_name: String(row.contact_name ?? ''),
    wa: String(row.wa ?? ''),
    email: String(row.email ?? ''),
    address: String(row.address ?? ''),
    lead_days: Number(row.lead_days ?? 0),
    materials: String(row.materials ?? ''),
    shop_url: String(row.shop_url ?? ''),
    notes: String(row.notes ?? ''),
    active: Boolean(row.active),
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
    updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString(),
  };
}

function asPurchaseOrderStatus(value: unknown): PurchaseOrderStatus {
  return value === 'dipesan' || value === 'diterima' || value === 'dibatalkan'
    ? value
    : 'draft';
}

function parsePurchaseOrderLines(value: unknown, status: PurchaseOrderStatus): PurchaseOrderLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const line = entry as Record<string, unknown>;
    const itemId = String(line.item_id ?? '').trim();
    if (!itemId) return [];
    const quantity = Number(line.quantity);
    const unitCost = Number(line.unit_cost);
    const ordered = Number.isFinite(quantity) ? quantity : 0;
    const storedReceived = Number(line.received_quantity);
    const received = line.received_quantity === undefined
      ? (status === 'diterima' ? ordered : 0)
      : Number.isFinite(storedReceived) ? storedReceived : 0;
    return [{
      item_id: itemId,
      item_name: String(line.item_name ?? itemId),
      unit: String(line.unit ?? 'pcs'),
      quantity: ordered,
      received_quantity: Math.max(0, Math.min(ordered, Math.round(received * 1000) / 1000)),
      unit_cost: Number.isFinite(unitCost) ? unitCost : 0,
    }];
  });
}

function mapPgPurchaseOrder(row: Record<string, unknown>): PurchaseOrder {
  return {
    id: String(row.id),
    code: String(row.code),
    supplier_id: String(row.supplier_id),
    supplier_name: String(row.supplier_name ?? ''),
    status: asPurchaseOrderStatus(row.status),
    expected_at: row.expected_at ? new Date(String(row.expected_at)).toISOString().slice(0, 10) : null,
    note: String(row.note ?? ''),
    lines: parsePurchaseOrderLines(row.lines, asPurchaseOrderStatus(row.status)),
    total: Number(row.total ?? 0),
    created_by: String(row.created_by ?? 'admin'),
    received_at: isoOrNull(row.received_at),
    received_by: row.received_by ? String(row.received_by) : null,
    created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
    updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString(),
  };
}

function makePurchaseOrderCode(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const dayKey = `${part('year')}${part('month')}${part('day')}`;
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PO-${dayKey}-${suffix}`;
}

function makeLocalOrderCode(store: LocalStoreState): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const dayKey = `${part('day')}${part('month')}${part('year')}`;
  const current = store.dailyCounters[dayKey] ?? 0;
  const nextSeq = current + 1;
  store.dailyCounters[dayKey] = nextSeq;
  return `INT-${dayKey}${String(nextSeq).padStart(3, '0')}`;
}

export function safeIso(value: unknown): string {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date().toISOString() : value.toISOString();
  }
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return new Date().toISOString();
    const candidate = /^\d{4}-\d{2}-\d{2} /.test(trimmed)
      ? trimmed.replace(' ', 'T')
      : /^\d+$/.test(trimmed)
        ? Number(trimmed)
        : trimmed;
    const d = new Date(candidate);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  return new Date().toISOString();
}

function isoOrNull(value: unknown): string | null {
 if (!value) return null;
 if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
 const date = new Date(String(value));
 return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function summarizeCustomerProfile(
 wa: string,
 registeredName: string | null | undefined,
 orders: readonly Order[],
 firstSeenAt?: unknown,
): CustomerProfile {
 const sorted = [...orders].sort(
 (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
 );
 const firstOrder = sorted[0];
 const lastOrder = sorted[sorted.length - 1];
 const orderName = lastOrder?.name?.trim();
 const name = (registeredName ?? '').trim() || orderName || 'Pelanggan in.torma';
 return {
 wa,
 name,
 orders: sorted.length,
 first_at: firstOrder?.created_at ?? isoOrNull(firstSeenAt),
 last_at: lastOrder?.created_at ?? null,
 };
}

function mapPgCustomerFollowUp(row: Record<string, unknown>): CustomerFollowUp {
 const outcome = String(row.outcome ?? '');
 return {
 id: String(row.id ?? ''),
 customer_wa: String(row.customer_wa ?? ''),
 outcome: (isCustomerFollowUpOutcome(outcome) ? outcome : 'terhubung') as CustomerFollowUpOutcome,
 note: String(row.note ?? ''),
 next_follow_up_at: isoOrNull(row.next_follow_up_at),
 created_by: String(row.created_by ?? 'admin'),
 created_at: isoOrNull(row.created_at) ?? new Date(0).toISOString(),
 };
}

async function hashScryptPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyScryptHash(password: string, stored: string): Promise<boolean> {
  if (!SCRYPT_HASH_RE.test(stored)) return false;
  const [salt, hex] = stored.split(':');
  const expected = Buffer.from(hex, 'hex');
  if (expected.length !== 64) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return crypto.timingSafeEqual(expected, derived);
}

export const storeRepo = {
  async checkHealth(): Promise<{ ok: boolean; driver: 'postgres' | 'local-json'; latencyMs: number }> {
    const started = Date.now();
    // Ping kesehatan wajib ringan (select 1 saja) lewat koneksi pool bersama —
    // jangan memicu DDL ensureNeonSchema() yang bisa memakan puluhan detik saat cold start.
    const sql = sqlOverrideForTests ?? getPgSql();
    if (!sql) {
      readLocalStore();
      return { ok: true, driver: 'local-json', latencyMs: Date.now() - started };
    }
    try {
      await sql.query('select 1');
      return { ok: true, driver: 'postgres', latencyMs: Date.now() - started };
    } catch {
      return { ok: false, driver: 'postgres', latencyMs: Date.now() - started };
    }
  },

  async needsAdminSetup(): Promise<{ needsSetup: boolean; envPasswordConfigured: boolean }> {
    const env = getEnv();
    if (env.adminPasswordEnabled && env.adminPassword) {
      return { needsSetup: false, envPasswordConfigured: true };
    }
    const sql = await getReadySql();
    if (sql) {
      try {
        const rows = (await sql.query(
          'select count(*)::int as total from admin_accounts where active = true',
        )) as Array<{ total: number }>;
        return {
          needsSetup: Number(rows[0]?.total ?? 0) === 0,
          envPasswordConfigured: false,
        };
      } catch {
        return { needsSetup: true, envPasswordConfigured: false };
      }
    }
    const local = readLocalStore();
    return {
      needsSetup: !local.adminPasswordHash,
      envPasswordConfigured: false,
    };
  },

  async claimInitialAdmin(password: string): Promise<{ ok: boolean; actor: string; error?: string }> {
    const status = await this.needsAdminSetup();
    if (!status.needsSetup) {
      return { ok: false, actor: 'admin', error: 'Akses admin sudah dikonfigurasi.' };
    }
    if (password.length < 8) {
      return { ok: false, actor: 'admin', error: 'Password minimal 8 karakter.' };
    }

    const passwordHash = await hashScryptPassword(password);
    const sql = await getReadySql();
    if (sql) {
      await sql.query(`
        create table if not exists admin_accounts (
          id serial primary key,
          username text unique not null,
          password_hash text not null,
          active boolean not null default true,
          last_login_at timestamptz,
          created_at timestamptz not null default now()
        )
      `);
      const existing = (await sql.query(
        'select count(*)::int as total from admin_accounts where active = true',
      )) as Array<{ total: number }>;
      if (Number(existing[0]?.total ?? 0) > 0) {
        return { ok: false, actor: 'admin', error: 'Akun admin sudah terdaftar.' };
      }
      const inserted = (await sql.query(
        `insert into admin_accounts (username, password_hash, active, last_login_at)
         values ($1, $2, true, now())
         returning id`,
        ['admin', passwordHash],
      )) as Array<{ id: number }>;
      const accountId = inserted[0]?.id;
      if (accountId != null) {
        await sql.query(`create table if not exists admin_account_roles (
          account_id integer not null,
          role_key text not null,
          created_at timestamptz not null default now(),
          primary key (account_id, role_key)
        )`);
        await sql.query(
          'insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing',
          [accountId, 'OWNER'],
        );
      }
      return { ok: true, actor: 'admin' };
    }

    const store = readLocalStore();
    if (store.adminPasswordHash) {
      return { ok: false, actor: 'admin', error: 'Akun admin sudah terdaftar.' };
    }
    store.adminPasswordHash = passwordHash;
    writeLocalStore(store);
    return { ok: true, actor: 'admin' };
  },

  async verifyAdminPassword(password: string): Promise<{ ok: boolean; actor: string }> {
    const env = getEnv();
    if (!password) return { ok: false, actor: 'admin' };

    if (env.adminPasswordEnabled && env.adminPassword) {
      const a = crypto.createHash('sha256').update(password).digest();
      const b = crypto.createHash('sha256').update(env.adminPassword).digest();
      if (crypto.timingSafeEqual(a, b)) {
        return { ok: true, actor: 'admin (env)' };
      }
    }

    const sql = await getReadySql();
    if (sql) {
      try {
        const rows = (await sql.query(
          'select id, username, password_hash from admin_accounts where active = true',
        )) as Array<{ id: number; username: string; password_hash: string }>;
        for (const row of rows) {
          if (await verifyScryptHash(password, String(row.password_hash))) {
            await sql
              .query('update admin_accounts set last_login_at = now() where id = $1', [row.id])
              .catch(() => undefined);
            return { ok: true, actor: row.username };
          }
        }
      } catch {
        // Fallback when admin_accounts table does not exist yet
      }
    } else {
      const local = readLocalStore();
      if (local.adminPasswordHash && (await verifyScryptHash(password, local.adminPasswordHash))) {
        return { ok: true, actor: 'admin' };
      }
    }

    return { ok: false, actor: 'admin' };
  },

  /**
   * Ubah kata sandi admin dari dalam aplikasi. Kata sandi yang berasal dari
   * variabel ADMIN_PASSWORD tidak bisa diubah di sini karena nilainya di hosting.
   */
  async changeAdminPassword(
    currentPassword: string,
    nextPassword: string,
    expectedActor?: string,
  ): Promise<{ ok: boolean; error?: string; status?: number }> {
    const current = String(currentPassword ?? '');
    const next = String(nextPassword ?? '');
    if (!current) return { ok: false, status: 400, error: 'Password saat ini wajib diisi.' };
    if (next.length < 8) {
      return { ok: false, status: 400, error: 'Password baru minimal 8 karakter.' };
    }
    if (next.length > 200) {
      return { ok: false, status: 400, error: 'Password baru maksimal 200 karakter.' };
    }
    if (next === current) {
      return { ok: false, status: 400, error: 'Password baru harus berbeda dari password saat ini.' };
    }

    const expected = String(expectedActor ?? '').trim();
    if (expected && expected.endsWith('(env)')) {
      return {
        ok: false,
        status: 409,
        error:
          'Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi.',
      };
    }

    const passwordHash = await hashScryptPassword(next);
    const sql = await getReadySql();
    if (sql) {
      if (expected) {
        // Wajib cocokkan terhadap akun pemanggil sendiri agar tidak bisa mengganti
        // password akun lain meskipun mengetahui password lama akun tersebut.
        const rows = (await sql.query(
          'select id, username, password_hash from admin_accounts where username = $1 and active = true limit 1',
          [expected],
        )) as Array<{ id: number; username: string; password_hash: string }>;
        const account = rows[0];
        if (!account || !(await verifyScryptHash(current, String(account.password_hash)))) {
          return { ok: false, status: 401, error: 'Password saat ini tidak sesuai.' };
        }
        await sql.query(
          'update admin_accounts set password_hash = $1 where id = $2',
          [passwordHash, account.id],
        );
        return { ok: true };
      }

      const verified = await this.verifyAdminPassword(current);
      if (!verified.ok) {
        return { ok: false, status: 401, error: 'Password saat ini tidak sesuai.' };
      }
      if (verified.actor.endsWith('(env)')) {
        return {
          ok: false,
          status: 409,
          error:
            'Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi.',
        };
      }
      const updated = (await sql.query(
        'update admin_accounts set password_hash = $1 where username = $2 and active = true returning id',
        [passwordHash, verified.actor],
      )) as Array<{ id: number }>;
      if (updated.length === 0) {
        return { ok: false, status: 404, error: 'Akun admin tidak ditemukan.' };
      }
      return { ok: true };
    }

    const verified = await this.verifyAdminPassword(current);
    if (!verified.ok || (expected && verified.actor !== expected)) {
      return { ok: false, status: 401, error: 'Password saat ini tidak sesuai.' };
    }
    if (verified.actor.endsWith('(env)')) {
      return {
        ok: false,
        status: 409,
        error:
          'Password aktif berasal dari variabel ADMIN_PASSWORD di hosting. Ubah variabel itu lalu deploy ulang, atau hapus agar bisa diubah dari aplikasi.',
      };
    }

    const store = readLocalStore();
    if (!store.adminPasswordHash) {
      return { ok: false, status: 404, error: 'Akun admin belum dibuat.' };
    }
    store.adminPasswordHash = passwordHash;
    writeLocalStore(store);
    return { ok: true };
  },

  /**
   * Ambil role admin dari pemetaan DB (fail-closed).
   * Bila DB gagal atau akun tidak memiliki pemetaan role, kembalikan []
   * agar tidak pernah menaikkan hak akses menjadi OWNER secara diam-diam.
   */
  async getAdminRoles(actor: string): Promise<string[]> {
    const normalizedActor = String(actor || '').trim();
    if (!normalizedActor) return [];
    // Akun env tidak ada di tabel admin_accounts.
    if (normalizedActor.endsWith('(env)')) return ['OWNER'];

    const sql = await getReadySql();
    if (sql) {
      try {
        const rows = (await sql.query(
          `select r.role_key
             from admin_account_roles r
             join admin_accounts a on a.id = r.account_id
            where a.username = $1 and a.active = true
            order by r.role_key asc`,
          [normalizedActor],
        )) as Array<{ role_key: string }>;
        return rows.map((r) => String(r.role_key));
      } catch {
        // Error DB -> fail-closed.
        return [];
      }
    }

    // Mode file lokal single-admin (bukan mode database multi-akun).
    const local = readLocalStore();
    if (local.adminPasswordHash && normalizedActor === 'admin') return ['OWNER'];
    return [];
  },

  async listAdminUsersWithRoles(): Promise<Array<{ username: string; label: string; active: boolean; roles: string[]; lastLoginAt: string | null }>> {
    const sql = await getReadySql();
    if (sql) {
      try {
        const accounts = (await sql.query(
          `select id, username, coalesce(label, '') as label, active, last_login_at
             from admin_accounts
            order by username asc`,
        )) as Array<{ id: number; username: string; label: string; active: boolean; last_login_at: string | null }>;
        if (accounts.length === 0) return [];

        let roleRows: Array<{ account_id: number; role_key: string }> = [];
        try {
          roleRows = (await sql.query(
            'select account_id, role_key from admin_account_roles order by role_key asc',
          )) as Array<{ account_id: number; role_key: string }>;
        } catch {
          // tabel role belum ada
        }
        const byId = new Map<number, string[]>();
        for (const row of roleRows) {
          const arr = byId.get(row.account_id) ?? [];
          arr.push(String(row.role_key));
          byId.set(row.account_id, arr);
        }
        return accounts.map((a) => ({
          username: String(a.username),
          label: String(a.label || ''),
          active: Boolean(a.active),
          roles: byId.get(a.id) ?? [],
          lastLoginAt: a.last_login_at ? String(a.last_login_at) : null,
        }));
      } catch {
        // fallback lokal/legacy
      }
    }

    const local = readLocalStore();
    if (!local.adminPasswordHash) return [];
    return [{
      username: 'admin',
      label: 'Admin Lokal',
      active: true,
      roles: ['OWNER'],
      lastLoginAt: null,
    }];
  },

  async setAdminAccountRoles(username: string, roles: string[]): Promise<{ ok: boolean; error?: string }> {
    const normalizedUsername = String(username || '').trim();
    const allowed = new Set<string>(ROLE_KEYS);
    const nextRoles = Array.from(new Set((roles || []).map((r) => String(r).trim().toUpperCase()).filter((r) => allowed.has(r))));
    if (!normalizedUsername) return { ok: false, error: 'Username wajib diisi.' };
    if (nextRoles.length === 0) return { ok: false, error: 'Minimal satu role harus dipilih.' };

    const sql = await getReadySql();
    if (!sql) {
      return { ok: false, error: 'Pengaturan role akun hanya tersedia pada mode database.' };
    }
    try {
      const accountRows = (await sql.query(
        'select id, active from admin_accounts where username = $1 limit 1',
        [normalizedUsername],
      )) as Array<{ id: number; active: boolean }>;
      const account = accountRows[0];
      if (!account) return { ok: false, error: 'Akun admin tidak ditemukan.' };

      // Pastikan akun punya minimal satu OWNER aktif di sistem.
      const currentOwners = (await sql.query(
        `select a.username
           from admin_account_roles r
           join admin_accounts a on a.id = r.account_id
          where r.role_key = 'OWNER' and a.active = true`,
      )) as Array<{ username: string }>;
      const ownerUsernames = currentOwners.map((o) => String(o.username));
      const isRemovingLastOwner =
        !nextRoles.includes('OWNER') &&
        ownerUsernames.length === 1 &&
        ownerUsernames[0] === normalizedUsername;
      if (isRemovingLastOwner) {
        return { ok: false, error: 'Tidak bisa menghapus OWNER terakhir yang aktif.' };
      }

      await sql.query('delete from admin_account_roles where account_id = $1', [account.id]);
      for (const role of nextRoles) {
        await sql.query(
          'insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing',
          [account.id, role],
        );
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan role akun.' };
    }
  },

  async createAdminAccount(input: {
    username: string;
    password: string;
    label?: string;
    roles?: string[];
  }): Promise<{ ok: boolean; error?: string; status?: number }> {
    const username = String(input?.username ?? '').trim();
    const password = String(input?.password ?? '');
    const label = String(input?.label ?? '').trim();
    const allowed = new Set<string>(ROLE_KEYS);
    const nextRoles = Array.from(
      new Set(
        (input?.roles && input.roles.length ? input.roles : ['ADMIN'])
          .map((r) => String(r).trim().toUpperCase())
          .filter((r) => allowed.has(r)),
      ),
    );
    if (!username) return { ok: false, status: 400, error: 'Username wajib diisi.' };
    if (username.length > 60) return { ok: false, status: 400, error: 'Username maksimal 60 karakter.' };
    if (password.length < 8) return { ok: false, status: 400, error: 'Password minimal 8 karakter.' };
    if (password.length > 200) return { ok: false, status: 400, error: 'Password maksimal 200 karakter.' };
    if (nextRoles.length === 0) return { ok: false, status: 400, error: 'Minimal satu role harus dipilih.' };

    const sql = await getReadySql();
    if (!sql) {
      return { ok: false, status: 409, error: 'Pembuatan akun hanya tersedia pada mode database.' };
    }
    try {
      await sql.query(`create table if not exists admin_accounts (
        id serial primary key,
        username text unique not null,
        password_hash text not null,
        active boolean not null default true,
        label text not null default '',
        last_login_at timestamptz,
        created_at timestamptz not null default now()
      )`);
      await sql.query(`create table if not exists admin_account_roles (
        account_id int not null references admin_accounts(id) on delete cascade,
        role_key text not null,
        primary key (account_id, role_key)
      )`);
      const existing = (await sql.query(
        'select id from admin_accounts where username = $1 limit 1',
        [username],
      )) as Array<{ id: number }>;
      if (existing.length > 0) {
        return { ok: false, status: 409, error: 'Username sudah dipakai.' };
      }
      const passwordHash = await hashScryptPassword(password);
      const inserted = (await sql.query(
        `insert into admin_accounts (username, password_hash, active, label)
         values ($1, $2, true, $3)
         returning id`,
        [username, passwordHash, label],
      )) as Array<{ id: number }>;
      const accountId = inserted[0]?.id;
      if (!accountId) return { ok: false, status: 500, error: 'Gagal membuat akun.' };
      for (const role of nextRoles) {
        await sql.query(
          'insert into admin_account_roles (account_id, role_key) values ($1, $2) on conflict do nothing',
          [accountId, role],
        );
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, status: 500, error: err instanceof Error ? err.message : 'Gagal membuat akun.' };
    }
  },


  async getSettings(): Promise<PaymentSettings> {
    const env = getEnv();
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().settings;
    }
    try {
      const rows = (await sql.query('select key, value from app_settings')) as Array<{
        key: string;
        value: string;
      }>;
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      return {
        enabled: map.payment_enabled !== '0',
        bankName: map.bank_name ?? INITIAL_PAYMENT_SETTINGS.bankName,
        bankAccount: map.bank_account ?? INITIAL_PAYMENT_SETTINGS.bankAccount,
        bankHolder: map.bank_holder ?? INITIAL_PAYMENT_SETTINGS.bankHolder,
        note: map.payment_note ?? INITIAL_PAYMENT_SETTINGS.note,
        waNumber: map.wa_number || env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber,
        waDisplay: map.wa_display || INITIAL_PAYMENT_SETTINGS.waDisplay,
        reminderEnabled: map.reminders_enabled === '1',
        digestEnabled: map.admin_digest_enabled !== '0',
        reorderEnabled: map.reorder_enabled !== '0',
      };
    } catch {
      return {
        ...INITIAL_PAYMENT_SETTINGS,
        waNumber: env.waNumber || INITIAL_PAYMENT_SETTINGS.waNumber,
      };
    }
  },

  /**
   * Ambil rahasia server; buat sekali lewat `factory` bila belum ada.
   *
   * Nilai yang dikembalikan selalu yang *tersimpan*, bukan yang baru dibuat.
   * Di Postgres dipakai `on conflict do nothing` lalu dibaca ulang supaya dua
   * instance serverless yang start bersamaan tetap sepakat pada satu nilai —
   * kalau tidak, kunci VAPID bisa berbeda antar instance dan langganan push
   * yang dibuat dengan kunci lama akan ditolak.
   */
  async getOrCreateSecret(key: string, factory: () => string): Promise<string> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const existing = store.secrets?.[key];
      if (existing) return existing;
      const value = factory();
      store.secrets = { ...(store.secrets ?? {}), [key]: value };
      writeLocalStore(store);
      return value;
    }

    const candidate = factory();
    await sql.query(
      `insert into app_settings (key, value, updated_at)
       values ($1, $2, now())
       on conflict (key) do nothing`,
      [key, candidate],
    );
    const rows = (await sql.query('select value from app_settings where key = $1', [
      key,
    ])) as Array<{ value: string }>;
    return String(rows[0]?.value ?? candidate);
  },

  async updateSettings(patch: Partial<PaymentSettings>): Promise<PaymentSettings> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      store.settings = { ...store.settings, ...patch };
      writeLocalStore(store);
      return store.settings;
    }

    const current = await this.getSettings();
    const next = { ...current, ...patch };
    const entries: Array<[string, string]> = [
      ['payment_enabled', next.enabled ? '1' : '0'],
      ['bank_name', next.bankName],
      ['bank_account', next.bankAccount],
      ['bank_holder', next.bankHolder],
      ['payment_note', next.note],
      ['wa_number', next.waNumber],
      ['wa_display', next.waDisplay],
      ['reminders_enabled', next.reminderEnabled ? '1' : '0'],
      ['admin_digest_enabled', next.digestEnabled ? '1' : '0'],
      ['reorder_enabled', next.reorderEnabled ? '1' : '0'],
    ];

    for (const [key, value] of entries) {
      await sql.query(
        `insert into app_settings (key, value, updated_at)
         values ($1, $2, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [key, value],
      );
    }
    return next;
  },

  async getServices(includeInactive = false): Promise<Service[]> {
    const sql = await getReadySql();
    if (!sql) {
      const list = readLocalStore().services;
      return (includeInactive ? list : list.filter((s) => s.active)).sort(
        (a, b) => a.sort - b.sort || a.name.localeCompare(b.name),
      );
    }

    try {
      const rows = (await sql.query(
        `select id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
                min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
                requires_file, price_note
         from services
         ${includeInactive ? '' : 'where active = true'}
         order by sort asc, name asc`,
      )) as Array<Record<string, unknown>>;

      if (!rows.length) {
        return includeInactive
          ? INITIAL_SERVICES
          : INITIAL_SERVICES.filter((s) => s.active);
      }

      const ids = rows.map((r) => String(r.id));
      const groups = (await sql.query(
        `select id, service_id, code, label, help, select_type, required, sort, active
         from service_option_groups
         where ${includeInactive ? 'true' : 'active = true'} and service_id = any($1::text[])
         order by sort asc, id asc`,
        [ids],
      )) as Array<Record<string, unknown>>;

      const groupIds = groups.map((g) => Number(g.id));
      const options = groupIds.length
        ? ((await sql.query(
            `select id, group_id, code, label, description, price_delta, delta_basis, is_default, free_qty, sort, active
             from service_options
             where ${includeInactive ? 'true' : 'active = true'} and group_id = any($1::int[])
             order by sort asc, id asc`,
            [groupIds],
          )) as Array<Record<string, unknown>>)
        : [];

      const optByGroup = new Map<number, ServiceOptionGroup['options']>();
      for (const o of options) {
        const gid = Number(o.group_id);
        const list = optByGroup.get(gid) ?? [];
        list.push({
          code: String(o.code),
          label: String(o.label),
          description: o.description ? String(o.description) : undefined,
          price_delta: Number(o.price_delta ?? 0),
          delta_basis: o.delta_basis === 'order' ? 'order' : 'unit',
          is_default: Boolean(o.is_default),
          free_qty: Number(o.free_qty ?? 0),
          active: o.active !== false,
        });
        optByGroup.set(gid, list);
      }

      const grpByService = new Map<string, ServiceOptionGroup[]>();
      for (const g of groups) {
        const sid = String(g.service_id);
        const list = grpByService.get(sid) ?? [];
        list.push({
          code: String(g.code),
          label: String(g.label),
          help: g.help ? String(g.help) : undefined,
          select_type:
            g.select_type === 'multi' || g.select_type === 'count' ? g.select_type : 'single',
          required: Boolean(g.required),
          options: optByGroup.get(Number(g.id)) ?? [],
        });
        grpByService.set(sid, list);
      }

      return rows.map((r) => {
        const id = String(r.id);
        const modelRaw = String(r.pricing_model || r.pricing_mode || 'flat');
        const pricingModel =
          modelRaw === 'area' || modelRaw === 'per_unit' ? modelRaw : 'flat';
        return {
          id,
          name: String(r.name),
          blurb: String(r.blurb ?? ''),
          category:
            r.category === 'print' || r.category === 'other' ? r.category : 'design',
          pricing_model: pricingModel,
          unit_label: String(r.unit_label ?? ''),
          price_from: Number(r.price_from ?? 0),
          min_price: Number(r.min_price ?? 0),
          min_qty: Number(r.min_qty ?? 1),
          max_qty: Number(r.max_qty ?? 10000),
          round_to: Number(r.round_to ?? 0),
          min_area_m2: Number(r.min_area_m2 ?? 1),
          requires_file: Boolean(r.requires_file),
          days: Number(r.days ?? 3),
          sort: Number(r.sort ?? 0),
          active: Boolean(r.active),
          price_note: String(r.price_note ?? ''),
          option_groups: grpByService.get(id) ?? [],
        };
      });
    } catch {
      return INITIAL_SERVICES.filter((s) => includeInactive || s.active);
    }
  },

  async createService(service: Service): Promise<Service> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (store.services.some((s) => s.id === service.id)) {
        throw new Error('Slug ID layanan sudah digunakan.');
      }
      store.services.push(service);
      writeLocalStore(store);
      return service;
    }

    await sql.query(
      `insert into services (
         id, name, blurb, price_from, days, sort, active, pricing_mode, unit_label,
         min_qty, max_qty, category, pricing_model, min_price, round_to, min_area_m2,
         requires_file, price_note
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        service.id,
        service.name,
        service.blurb,
        service.price_from,
        service.days,
        service.sort,
        service.active,
        service.pricing_model === 'area' ? 'per_unit' : service.pricing_model,
        service.unit_label,
        service.min_qty,
        service.max_qty,
        service.category,
        service.pricing_model,
        service.min_price,
        service.round_to,
        service.min_area_m2,
        service.requires_file,
        service.price_note,
      ],
    );
    return service;
  },

  async updateService(id: string, patch: Partial<Service>): Promise<Service | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const svc = store.services.find((s) => s.id === id);
      if (!svc) return null;
      Object.assign(svc, patch);
      writeLocalStore(store);
      return svc;
    }

    const existing = (await this.getServices(true)).find((s) => s.id === id);
    if (!existing) return null;
    const next = { ...existing, ...patch };
    await sql.query(
      `update services set
         name = $2, blurb = $3, price_from = $4, min_price = $5, days = $6,
         active = $7, price_note = $8, category = $9, pricing_model = $10, unit_label = $11
       where id = $1`,
      [
        id,
        next.name,
        next.blurb,
        next.price_from,
        next.min_price,
        next.days,
        next.active,
        next.price_note,
        next.category,
        next.pricing_model,
        next.unit_label,
      ],
    );
    return next;
  },

  async deleteService(id: string): Promise<void> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      store.services = store.services.filter((s) => s.id !== id);
      writeLocalStore(store);
      return;
    }
    await sql.query('update services set active = false where id = $1', [id]);
  },

  async getPromos(onlyActive = false): Promise<PromoCode[]> {
    const sql = await getReadySql();
    if (!sql) {
      const promos = readLocalStore().promos;
      return onlyActive ? promos.filter((p) => p.active) : promos;
    }
    try {
      const rows = (await sql.query(
        `select id, code, type, value, min_order, max_discount, active, used_count
         from promo_codes
         ${onlyActive ? 'where active = true' : ''}
         order by id desc`,
      )) as Array<Record<string, unknown>>;
      return rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        description: `Diskon kode ${String(r.code)}`,
        type: r.type === 'fixed' ? 'fixed' : 'percent',
        value: Number(r.value ?? 0),
        min_order: Number(r.min_order ?? 0),
        max_discount: r.max_discount != null ? Number(r.max_discount) : null,
        active: Boolean(r.active),
        used_count: Number(r.used_count ?? 0),
      }));
    } catch {
      return INITIAL_PROMOS;
    }
  },

  async findPromoByCode(code: string): Promise<PromoCode | undefined> {
    const clean = code.trim().toUpperCase();
    const list = await this.getPromos(false);
    return list.find((p) => p.code.toUpperCase() === clean);
  },

  async createPromo(promo: Omit<PromoCode, 'id'>): Promise<PromoCode> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (store.promos.some((p) => p.code === promo.code)) {
        throw new Error('Kode promo sudah ada.');
      }
      const created: PromoCode = { ...promo, id: `promo-${Date.now()}` };
      store.promos.unshift(created);
      writeLocalStore(store);
      return created;
    }
    const rows = (await sql.query(
      `insert into promo_codes (code, type, value, min_order, max_discount, active, used_count)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [promo.code, promo.type, promo.value, promo.min_order, promo.max_discount, promo.active, 0],
    )) as Array<{ id: number }>;
    return { ...promo, id: String(rows[0]?.id ?? Date.now()) };
  },

  async updatePromoActive(id: string, active: boolean): Promise<PromoCode | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const found = store.promos.find((p) => p.id === id);
      if (!found) return null;
      found.active = active;
      writeLocalStore(store);
      return found;
    }
    await sql.query('update promo_codes set active = $2 where id = $1', [Number(id), active]);
    const list = await this.getPromos(false);
    return list.find((p) => p.id === id) ?? null;
  },

  async deletePromo(id: string): Promise<void> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      store.promos = store.promos.filter((p) => p.id !== id);
      writeLocalStore(store);
      return;
    }
    await sql.query('delete from promo_codes where id = $1', [Number(id)]);
  },

  async getOrders(limit = 250): Promise<Order[]> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().orders.map(normalizeLocalOrder);
    }
    const rows = (await sql.query(
      `select o.*, s.category, s.unit_label,
              p.reference as payment_proof_note, p.created_at as payment_proof_at
       from orders o
       left join services s on s.id = o.service_id
       left join lateral (
         select reference, created_at from payments
         where order_id = o.id and provider = 'manual'
         order by created_at desc limit 1
       ) p on true
       order by o.created_at desc
       limit $1`,
 [Math.max(1, Math.min(2000, Math.floor(limit)))],
    )) as Array<Record<string, unknown>>;
    return rows.map((r) => mapPgOrder(r));
  },

  async getOrderByCode(rawCode: string): Promise<Order | null> {
    const code = normalizeCode(rawCode);
    const sql = await getReadySql();
    if (!sql) {
      const found = readLocalStore().orders.find((o) => o.code === code);
      return found ? normalizeLocalOrder(found) : null;
    }
    const rows = (await sql.query(
      `select o.*, s.category, s.unit_label,
              p.reference as payment_proof_note, p.created_at as payment_proof_at
       from orders o
       left join services s on s.id = o.service_id
       left join lateral (
         select reference, created_at from payments
         where order_id = o.id and provider = 'manual'
         order by created_at desc limit 1
       ) p on true
       where o.code = $1
       limit 1`,
      [code],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgOrder(rows[0]) : null;
  },

  /** Ambil token tracking acak untuk satu pesanan (hanya dipanggil server untuk pemilik/admin). */
  async getOrderAccessToken(rawCode: string): Promise<string | null> {
    const code = normalizeCode(rawCode);
    if (!code) return null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const existing = store.orderAccessTokens?.[code];
      if (existing) return existing;
      const found = store.orders.find((o) => o.code === code);
      if (!found) return null;
      const generated = crypto.randomBytes(16).toString('hex');
      if (!store.orderAccessTokens) store.orderAccessTokens = {};
      store.orderAccessTokens[code] = generated;
      writeLocalStore(store);
      return generated;
    }
    const rows = (await sql.query(
      'select access_token from orders where code = $1 limit 1',
      [code],
    )) as Array<{ access_token: string | null }>;
    const token = rows[0]?.access_token ? String(rows[0].access_token).trim() : '';
    return token || null;
  },

  /** Cari pesanan lewat token acak non-urut untuk rute publik /track/:token. */
  async getOrderByAccessToken(rawToken: string): Promise<Order | null> {
    const token = String(rawToken ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{24,64}$/.test(token)) return null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const tokens = store.orderAccessTokens ?? {};
      const tokenBuf = Buffer.from(token);
      let matchedCode: string | null = null;
      for (const [orderCode, stored] of Object.entries(tokens)) {
        const storedBuf = Buffer.from(String(stored).toLowerCase());
        if (storedBuf.length === tokenBuf.length && crypto.timingSafeEqual(storedBuf, tokenBuf)) {
          matchedCode = orderCode;
          break;
        }
      }
      if (!matchedCode) return null;
      const found = store.orders.find((o) => o.code === matchedCode);
      return found ? normalizeLocalOrder(found) : null;
    }
    const rows = (await sql.query(
      `select o.*, s.category, s.unit_label
       from orders o
       left join services s on s.id = o.service_id
       where o.access_token = $1
       limit 1`,
      [token],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgOrder(rows[0]) : null;
  },

  async getOrdersByWa(wa: string): Promise<Order[]> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().orders.filter((o) => o.wa === wa).map(normalizeLocalOrder);
    }
    const legacy = wa.startsWith('62') ? `0${wa.slice(2)}` : wa;
    const rows = (await sql.query(
      `select o.*, s.category, s.unit_label
       from orders o
       left join services s on s.id = o.service_id
       where o.wa = $1 or o.wa = $2
       order by o.created_at desc
       limit 100`,
      [wa, legacy],
    )) as Array<Record<string, unknown>>;
    return rows.map((r) => mapPgOrder(r));
  },

   async getCustomerProfile(rawWa: string): Promise<CustomerProfile | null> {
 const wa = normalizeWA(rawWa) || String(rawWa ?? '').trim();
 if (!wa) return null;
 const sql = await getReadySql();
 if (!sql) {
 const store = readLocalStore();
 const registered = store.customers.find((c) => c.wa === wa);
 const orders = store.orders.filter((o) => o.wa === wa || normalizeWA(o.wa) === wa);
 if (!registered && !orders.length) return null;
 return summarizeCustomerProfile(wa, registered?.name, orders, registered?.first_at);
 }
 try {
 const rows = (await sql.query(
 'select wa, name, first_seen_at from customers where wa = $1 limit 1',
 [wa],
 )) as Array<{ wa: string; name: string; first_seen_at: string | Date | null }>;
 const orders = await this.getOrdersByWa(wa);
 if (!rows[0] && !orders.length) return null;
 return summarizeCustomerProfile(wa, rows[0]?.name, orders, rows[0]?.first_seen_at);
 } catch {
 return null;
 }
 },

 async upsertCustomer(input: { wa: string; name?: string }): Promise<CustomerProfile | null> {
 const wa = normalizeWA(String(input?.wa ?? ''));
 if (!wa) return null;
 const name = String(input?.name ?? '').trim().slice(0, 80);
 const sql = await getReadySql();
 if (!sql) {
 const store = readLocalStore();
 if (!Array.isArray(store.customers)) store.customers = [];
 const existing = store.customers.find((c) => c.wa === wa);
 if (!existing) {
 store.customers.push({
 wa,
 name: name || 'Pelanggan in.torma',
 orders: 0,
 first_at: new Date().toISOString(),
 last_at: new Date().toISOString(),
 });
 } else if (name) {
 existing.name = name;
 }
 writeLocalStore(store);
 return this.getCustomerProfile(wa);
 }
 try {
 await sql.query(
 `insert into customers (wa, name, first_seen_at, last_seen_at)
 values ($1, $2, now(), now())
 on conflict (wa) do update set
 name = case when excluded.name <> '' then excluded.name else customers.name end,
 last_seen_at = now(),
 updated_at = now()`,
 [wa, name],
 );
 } catch {
 return null;
 }
 return this.getCustomerProfile(wa);
 },
 async getCustomerFollowUps(options: { customerWa?: string; limit?: number } = {}): Promise<CustomerFollowUp[]> {
 const rawWa = String(options.customerWa ?? '').trim();
 const wa = rawWa ? normalizeWA(rawWa) : '';
 if (rawWa && !wa) return [];
 const max = Math.max(1, Math.min(1000, Math.floor(Number(options.limit) || 500)));
 const sql = await getReadySql();
 if (!sql) {
 const rows = (readLocalStore().customerFollowUps ?? []).filter((row) => {
 if (!wa) return true;
 return (normalizeWA(row.customer_wa) || String(row.customer_wa ?? '').trim()) === wa;
 });
 return rows
 .slice()
 .sort((a, b) => {
 const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
 return Number.isFinite(diff) && diff !== 0 ? diff : String(b.id).localeCompare(String(a.id));
 })
 .slice(0, max);
 }
 try {
 const rows = (await sql.query(
 `select id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at
 from customer_follow_ups
 where ($1::text is null or customer_wa = $1)
 order by created_at desc, id desc
 limit $2`,
 [wa || null, max],
 )) as Array<Record<string, unknown>>;
 return rows.map(mapPgCustomerFollowUp);
 } catch {
 return [];
 }
 },
 async createCustomerFollowUp(input: {
 customerWa: string;
 outcome: CustomerFollowUpOutcome;
 note?: string;
 nextFollowUpAt?: string | null;
 createdBy?: string;
 }): Promise<CustomerFollowUp> {
 const wa = normalizeWA(String(input?.customerWa ?? ''));
 if (!wa) throw new Error('Nomor WhatsApp pelanggan tidak valid.');
 if (!isCustomerFollowUpOutcome(input?.outcome)) {
 throw new Error('Hasil follow-up pelanggan tidak valid.');
 }
 const note = String(input?.note ?? '').trim().slice(0, FOLLOW_UP_NOTE_MAX);
 const nextDate = input?.nextFollowUpAt ? new Date(String(input.nextFollowUpAt)) : null;
 const nextFollowUpAt = nextDate && !Number.isNaN(nextDate.getTime()) ? nextDate.toISOString() : null;
 const createdBy = String(input?.createdBy ?? '').trim().slice(0, 80) || 'admin';
 const createdAt = new Date().toISOString();
 const record: CustomerFollowUp = {
 id: `cfu-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
 customer_wa: wa,
 outcome: input.outcome,
 note,
 next_follow_up_at: nextFollowUpAt,
 created_by: createdBy,
 created_at: createdAt,
 };
 const sql = await getReadySql();
 if (!sql) {
 const store = readLocalStore();
 store.customerFollowUps = [record, ...(store.customerFollowUps ?? [])].slice(0, 10_000);
 writeLocalStore(store);
 return record;
 }
 const rows = (await sql.query(
 `insert into customer_follow_ups
   (id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at)
 values ($1, $2, $3, $4, $5, $6, $7)
 returning id, customer_wa, outcome, note, next_follow_up_at, created_by, created_at`,
 [record.id, record.customer_wa, record.outcome, record.note, record.next_follow_up_at, record.created_by, record.created_at],
 )) as Array<Record<string, unknown>>;
 return mapPgCustomerFollowUp(rows[0] ?? {});
 },
 async createOrder(input: {
    service: Service;
    name: string;
    wa: string;
    brief: string;
    fileLink: string;
    fileName?: string;
    qty: number | null;
    widthCm: number | null;
    heightCm: number | null;
    unitRate: number | null;
    subtotal: number | null;
    discountAmount: number;
    promoCode: string;
    total: number | null;
    deadlineAt: string | null;
    snapshot: QuoteSnapshot | null;
    orderType?: Order['order_type'];
    fileStatus?: Order['file_status'];
    specSummary?: string;
  }): Promise<Order> {
    const sql = await getReadySql();
    const orderType = normalizeOrderType(input.orderType);
    const fileStatus = normalizeOrderFileStatus(input.fileStatus, input.fileLink);
    const specSummary = normalizeSpecSummary(input.specSummary);
    if (!sql) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      const code = makeLocalOrderCode(store);
      if (input.promoCode) {
        const promo = store.promos.find((p) => p.code === input.promoCode);
        if (promo) promo.used_count += 1;
      }
      const order: Order = {
        id: store.nextOrderId++,
        code,
        order_type: normalizeOrderType((input as any).orderType),
        service_id: input.service.id,
        service_label: input.service.name,
        category: input.service.category,
        name: input.name,
        wa: input.wa,
        brief: input.brief,
        file_link: input.fileLink,
        file_name: input.fileName || undefined,
        file_status: normalizeOrderFileStatus((input as any).fileStatus, input.fileLink),
        spec_summary: normalizeSpecSummary((input as any).specSummary),
        qty: input.qty,
        width_cm: input.widthCm,
        height_cm: input.heightCm,
        unit_label: input.service.unit_label || (input.service.pricing_model === 'area' ? 'm²' : 'paket'),
        unit_rate: input.unitRate,
        subtotal: input.subtotal,
        discount_amount: input.discountAmount,
        promo_code: input.promoCode,
        price: input.total,
        paid: false,
        payment_status: 'none',
        status: 'menunggu',
        deadline_at: input.deadlineAt,
        production_tasks: defaultProductionTasks(input.service.id, input.service.category),
        qc: emptyQcRecord('belum'),
        workflow: emptyWorkflow(code),
        admin_note: '',
        cancel_requested_at: null,
        cancel_reason: '',
        snapshot: input.snapshot,
        created_at: now,
        updated_at: now,
      };
      store.orders.unshift(order);
      if (!store.orderAccessTokens) store.orderAccessTokens = {};
      store.orderAccessTokens[code] = crypto.randomBytes(16).toString('hex');
      writeLocalStore(store);
      return order;
    }

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    }).formatToParts(new Date());
    const p = (t: string) => parts.find((x) => x.type === t)?.value ?? '00';
    const dayKey = `${p('day')}${p('month')}${p('year')}`;
    const counterRows = (await sql.query(
      `insert into order_code_counters (day, last_seq) values ($1, 1)
       on conflict (day) do update set last_seq = order_code_counters.last_seq + 1
       returning last_seq`,
      [dayKey],
    )) as Array<{ last_seq: number }>;
    const seq = Number(counterRows[0]?.last_seq ?? 1);
    const code = `INT-${dayKey}${String(seq).padStart(3, '0')}`;
    const accessToken = crypto.randomBytes(16).toString('hex');

    if (input.promoCode) {
      await sql.query(
        'update promo_codes set used_count = used_count + 1 where upper(code) = $1',
        [input.promoCode.toUpperCase()],
      );
    }

    let rows: Array<Record<string, unknown>>;
    try {
      rows = (await sql.query(
        `insert into orders (
           code, name, wa, service_id, service_label, brief, ref_link, file_url,
           deadline, deadline_at, status, price, subtotal, discount_amount, promo_code,
           qty, width_cm, height_cm, unit_rate, options, paid, payment_status, access_token,
           production_tasks, qc, workflow, order_type, file_status, spec_summary
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$7,
           $8,$9,'menunggu',$10,$11,$12,$13,
           $14,$15,$16,$17,$18,false,'unpaid',$19,$20,$21,$22,$23,$24,$25
         ) returning *`,
        [
          code,
          input.name,
          input.wa,
          input.service.id,
          input.service.name,
          input.brief,
          input.fileLink || null,
          input.deadlineAt ? input.deadlineAt.slice(0, 10) : null,
          input.deadlineAt,
          input.total,
          input.subtotal,
          input.discountAmount,
          input.promoCode || null,
          input.qty,
          input.widthCm,
          input.heightCm,
          input.unitRate,
          input.snapshot ? JSON.stringify(input.snapshot) : null,
          accessToken,
          JSON.stringify(defaultProductionTasks(input.service.id, input.service.category)),
          JSON.stringify(emptyQcRecord('belum')),
          JSON.stringify(emptyWorkflow(code)),
          orderType,
          fileStatus,
          specSummary,
        ],
      )) as Array<Record<string, unknown>>;
    } catch (err) {
      // Fallback aman bila migration 0010 (order_type/file_status/spec_summary) belum dijalankan.
      const msg = err instanceof Error ? err.message : String(err);
      const missingNewColumn = /(order_type|file_status|spec_summary|customer_notified)/i.test(msg) && /(column|does not exist|undefined)/i.test(msg);
      if (!missingNewColumn) throw err;
      rows = (await sql.query(
        `insert into orders (
           code, name, wa, service_id, service_label, brief, ref_link, file_url,
           deadline, deadline_at, status, price, subtotal, discount_amount, promo_code,
           qty, width_cm, height_cm, unit_rate, options, paid, payment_status, access_token,
           production_tasks, qc, workflow
         ) values (
           $1,$2,$3,$4,$5,$6,$7,$7,
           $8,$9,'menunggu',$10,$11,$12,$13,
           $14,$15,$16,$17,$18,false,'unpaid',$19,$20,$21,$22
         ) returning *`,
        [
          code,
          input.name,
          input.wa,
          input.service.id,
          input.service.name,
          input.brief,
          input.fileLink || null,
          input.deadlineAt ? input.deadlineAt.slice(0, 10) : null,
          input.deadlineAt,
          input.total,
          input.subtotal,
          input.discountAmount,
          input.promoCode || null,
          input.qty,
          input.widthCm,
          input.heightCm,
          input.unitRate,
          input.snapshot ? JSON.stringify(input.snapshot) : null,
          accessToken,
          JSON.stringify(defaultProductionTasks(input.service.id, input.service.category)),
          JSON.stringify(emptyQcRecord('belum')),
          JSON.stringify(emptyWorkflow(code)),
        ],
      )) as Array<Record<string, unknown>>;
    }

    return mapPgOrder(rows[0], input.service.unit_label);
  },

  async saveManualPaymentProof(code: string, note: string): Promise<Order | null> {
    const clean = normalizeCode(code);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.orders.find((o) => o.code === clean);
      if (!order) return null;
      order.payment_status = 'pending_review';
      order.payment_proof_note = note;
      order.payment_proof_at = new Date().toISOString();
      order.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return order;
    }

    const existing = await this.getOrderByCode(clean);
    if (!existing) return null;
    await sql.query(
      `insert into payments (order_id, provider, method, amount, status, reference)
       values ($1, 'manual', 'transfer', $2, 'pending', $3)`,
      [existing.id, existing.price ?? 0, note],
    );
    await sql.query(
      `update orders set payment_status = 'pending_review', updated_at = now() where id = $1`,
      [existing.id],
    );
    return this.getOrderByCode(clean);
  },

  async saveCancelRequest(code: string, reason: string): Promise<Order | null> {
    const clean = normalizeCode(code);
    const cleanReason = reason.trim().slice(0, 500);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.orders.find((o) => o.code === clean);
      if (!order) return null;
      order.cancel_requested_at = new Date().toISOString();
      order.cancel_reason = cleanReason;
      order.updated_at = order.cancel_requested_at;
      writeLocalStore(store);
      return order;
    }

    await sql.query(
      `update orders set cancel_requested_at = now(), cancel_reason = $2, updated_at = now()
       where code = $1`,
      [clean, cleanReason],
    );
    return this.getOrderByCode(clean);
  },

  async resolveCancelRequest(code: string, action: 'approve' | 'reject'): Promise<Order | null> {
    const clean = normalizeCode(code);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.orders.find((o) => o.code === clean);
      if (!order) return null;
      if (action === 'approve') order.status = 'batal';
      order.cancel_requested_at = null;
      order.cancel_reason = '';
      order.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return order;
    }

    await sql.query(
      `update orders set
         status = case when $2 = 'approve' then 'batal' else status end,
         cancel_requested_at = null,
         cancel_reason = '',
         updated_at = now()
       where code = $1`,
      [clean, action],
    );
    return this.getOrderByCode(clean);
  },

  async updateOrder(
    code: string,
    patch: {
      status?: OrderStatus;
      paid?: boolean;
      payment_status?: PaymentReviewStatus;
      price?: number | null;
      admin_note?: string;
      deadline_at?: string | null;
      production_tasks?: ProductionTask[];
      qc?: QcRecord;
      workflow?: OrderWorkflow;
      order_type?: Order['order_type'];
      file_status?: Order['file_status'];
      spec_summary?: string;
      priority?: Order['priority'];
      customer_notified_at?: string | null;
      customer_notified_by?: string | null;
      pickup?: PickupRecord;
    },
  ): Promise<Order | null> {
    const clean = normalizeCode(code);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.orders.find((o) => o.code === clean);
      if (!order) return null;
      if (patch.status !== undefined) order.status = patch.status;
      if (typeof patch.paid === 'boolean') {
        order.paid = patch.paid;
        order.payment_status = patch.paid ? 'approved' : order.payment_status === 'approved' ? 'none' : order.payment_status;
      }
      if (patch.payment_status !== undefined) {
        order.payment_status = patch.payment_status;
        if (patch.payment_status === 'approved') order.paid = true;
        if (patch.payment_status === 'rejected') order.paid = false;
      }
      if (patch.price !== undefined) order.price = patch.price;
      if (patch.admin_note !== undefined) order.admin_note = patch.admin_note;
      if (patch.deadline_at !== undefined) order.deadline_at = patch.deadline_at;
      if (patch.production_tasks !== undefined) order.production_tasks = patch.production_tasks;
      if (patch.qc !== undefined) order.qc = patch.qc;
      if (patch.workflow !== undefined) order.workflow = patch.workflow;
      if (patch.order_type !== undefined) order.order_type = normalizeOrderType(patch.order_type);
      if (patch.file_status !== undefined) order.file_status = normalizeOrderFileStatus(patch.file_status, order.file_link || '');
      if (patch.spec_summary !== undefined) order.spec_summary = normalizeSpecSummary(patch.spec_summary);
      if (patch.priority !== undefined) order.priority = normalizePriority(patch.priority);
      if (patch.customer_notified_at !== undefined) order.customer_notified_at = patch.customer_notified_at;
      if (patch.customer_notified_by !== undefined) order.customer_notified_by = patch.customer_notified_by;
      if (patch.pickup !== undefined) order.pickup = normalizePickup(patch.pickup);
      order.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return order;
    }

    const order = await this.getOrderByCode(clean);
    if (!order) return null;
    const nextStatus = patch.status ?? order.status;
    let nextPaid = typeof patch.paid === 'boolean' ? patch.paid : order.paid;
    let nextPayStatus = patch.payment_status ?? order.payment_status;
    if (nextPayStatus === 'approved') nextPaid = true;
    if (nextPayStatus === 'rejected') nextPaid = false;
    const nextPrice = patch.price !== undefined ? patch.price : order.price;
    const nextNote = patch.admin_note !== undefined ? patch.admin_note : order.admin_note;
    const nextDeadline = patch.deadline_at !== undefined ? patch.deadline_at : order.deadline_at;
    const nextTasks = patch.production_tasks !== undefined ? patch.production_tasks : order.production_tasks ?? [];
    const nextQc = patch.qc !== undefined ? patch.qc : order.qc ?? normalizeQcRecord(null);
    const nextWorkflow = patch.workflow !== undefined ? patch.workflow : order.workflow;
    const nextOrderType = patch.order_type !== undefined ? normalizeOrderType(patch.order_type) : normalizeOrderType(order.order_type);
    const nextFileStatus = patch.file_status !== undefined ? normalizeOrderFileStatus(patch.file_status, order.file_link || '') : normalizeOrderFileStatus(order.file_status, order.file_link || '');
    const nextSpecSummary = patch.spec_summary !== undefined ? normalizeSpecSummary(patch.spec_summary) : normalizeSpecSummary(order.spec_summary);
    const nextPriority = patch.priority !== undefined ? normalizePriority(patch.priority) : normalizePriority(order.priority);
    const nextPickup = patch.pickup !== undefined ? normalizePickup(patch.pickup) : normalizePickup(order.pickup);

    try {
      await sql.query(
        `update orders set
           status = $2,
           paid = $3,
           paid_at = case when $3 and paid_at is null then now() else paid_at end,
           payment_status = $4,
           price = $5,
           note = $6,
           deadline_at = $7,
           deadline = $8,
           production_tasks = $9,
           qc = $10,
           workflow = $11,
           order_type = $12,
           file_status = $13,
           spec_summary = $14,
           customer_notified_at = $15,
           customer_notified_by = $16,
           priority = $17,
           pickup = $18,
           updated_at = now()
         where id = $1`,
        [
          order.id,
          nextStatus,
          nextPaid,
          nextPaid ? 'paid' : nextPayStatus,
          nextPrice,
          nextNote,
          nextDeadline,
          nextDeadline ? nextDeadline.slice(0, 10) : null,
          JSON.stringify(nextTasks),
          JSON.stringify(nextQc),
          JSON.stringify(nextWorkflow),
          nextOrderType,
          nextFileStatus,
          nextSpecSummary,
          patch.customer_notified_at !== undefined ? patch.customer_notified_at : order.customer_notified_at,
          patch.customer_notified_by !== undefined ? patch.customer_notified_by : order.customer_notified_by,
          nextPriority,
          JSON.stringify(nextPickup),
        ],
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const missingNewColumn = /(order_type|file_status|spec_summary)/i.test(msg) && /(column|does not exist|undefined)/i.test(msg);
      if (!missingNewColumn) throw err;
      await sql.query(
        `update orders set
           status = $2,
           paid = $3,
           paid_at = case when $3 and paid_at is null then now() else paid_at end,
           payment_status = $4,
           price = $5,
           note = $6,
           deadline_at = $7,
           deadline = $8,
           production_tasks = $9,
           qc = $10,
           workflow = $11,
           updated_at = now()
         where id = $1`,
        [
          order.id,
          nextStatus,
          nextPaid,
          nextPaid ? 'paid' : nextPayStatus,
          nextPrice,
          nextNote,
          nextDeadline,
          nextDeadline ? nextDeadline.slice(0, 10) : null,
          JSON.stringify(nextTasks),
          JSON.stringify(nextQc),
          JSON.stringify(nextWorkflow),
        ],
      );
    }
    return this.getOrderByCode(clean);
  },

  async bulkUpdateOrders(codes: string[], payload: { status?: OrderStatus; paid?: boolean }): Promise<number> {
    let count = 0;
    for (const raw of codes) {
      const updated = await this.updateOrder(raw, {
        status: payload.status,
        paid: payload.paid,
        payment_status: payload.paid ? 'approved' : undefined,
      });
      if (updated) count += 1;
    }
    return count;
  },

  async deleteOrder(code: string): Promise<boolean> {
    const clean = normalizeCode(code);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = store.orders.length;
      store.orders = store.orders.filter((o) => o.code !== clean);
      writeLocalStore(store);
      return store.orders.length < before;
    }
    const rows = (await sql.query('delete from orders where code = $1 returning id', [clean])) as Array<{
      id: number;
    }>;
    return rows.length > 0;
  },

  async getReviews(onlyApproved = false): Promise<Review[]> {
    const sql = await getReadySql();
    if (!sql) {
      const reviews = readLocalStore().reviews.map((review) => ({
        ...review,
        reply: review.reply ?? '',
        replied_at: review.replied_at ?? null,
      }));
      return onlyApproved ? reviews.filter((r) => r.approved) : reviews;
    }
    try {
      const rows = (await sql.query(
        `select r.*, o.code as order_code
         from reviews r
         left join orders o on o.id = r.order_id
         ${onlyApproved ? 'where r.approved = true' : ''}
         order by r.created_at desc
         limit 100`,
      )) as Array<Record<string, unknown>>;
      return rows.map((r) => ({
        id: String(r.id),
        order_code: r.order_code ? String(r.order_code) : undefined,
        name: String(r.name),
        role: 'Pelanggan in.torma',
        rating: Number(r.rating ?? 5),
        comment: String(r.comment ?? ''),
        approved: Boolean(r.approved),
        reply: String(r.reply ?? ''),
        replied_at: r.replied_at ? new Date(String(r.replied_at)).toISOString() : null,
        created_at: new Date(String(r.created_at ?? Date.now())).toISOString(),
      }));
    } catch {
      return INITIAL_REVIEWS;
    }
  },

  async createReview(input: {
    orderCode?: string;
    name: string;
    role: string;
    rating: number;
    comment: string;
  }): Promise<Review> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const review: Review = {
        id: `rev-${Date.now()}`,
        order_code: input.orderCode,
        name: input.name,
        role: input.role,
        rating: input.rating,
        comment: input.comment,
        approved: input.orderCode ? false : true,
        reply: '',
        replied_at: null,
        created_at: new Date().toISOString(),
      };
      store.reviews.unshift(review);
      writeLocalStore(store);
      return review;
    }

    let orderId: number | null = null;
    if (input.orderCode) {
      const order = await this.getOrderByCode(input.orderCode);
      orderId = order?.id ?? null;
    }
    const rows = (await sql.query(
      `insert into reviews (order_id, name, rating, comment, approved)
       values ($1, $2, $3, $4, $5) returning id, created_at`,
      [orderId, input.name, input.rating, input.comment, !input.orderCode],
    )) as Array<{ id: number; created_at: string }>;
    return {
      id: String(rows[0]?.id ?? Date.now()),
      order_code: input.orderCode,
      name: input.name,
      role: input.role,
      rating: input.rating,
      comment: input.comment,
      approved: !input.orderCode,
      reply: '',
      replied_at: null,
      created_at: new Date(rows[0]?.created_at ?? Date.now()).toISOString(),
    };
  },

  async moderateReview(id: string, approved: boolean): Promise<Review | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const found = store.reviews.find((r) => r.id === id);
      if (!found) return null;
      found.approved = approved;
      writeLocalStore(store);
      return found;
    }
    await sql.query('update reviews set approved = $2 where id = $1', [Number(id), approved]);
    const list = await this.getReviews(false);
    return list.find((r) => r.id === id) ?? null;
  },

  async replyToReview(id: string, reply: string): Promise<Review | null> {
    const clean = reply.trim().slice(0, 1000);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const found = store.reviews.find((review) => review.id === id);
      if (!found) return null;
      found.reply = clean;
      found.replied_at = clean ? new Date().toISOString() : null;
      writeLocalStore(store);
      return { ...found, reply: clean, replied_at: found.replied_at };
    }

    const numericId = Number(id);
    if (!Number.isInteger(numericId)) return null;
    const rows = (await sql.query(
      `update reviews set reply = $2,
         replied_at = case when $2 = '' then null else now() end
       where id = $1 returning id`,
      [numericId, clean],
    )) as Array<{ id: number }>;
    if (rows.length === 0) return null;
    const list = await this.getReviews(false);
    return list.find((review) => review.id === id) ?? null;
  },

  /**
   * Kotak masuk gabungan: satu baris per pesanan yang punya pesan, urut aktivitas
   * terbaru. `studio` melihat semua pesanan; `customer` hanya pesanan miliknya.
   * Keanggotaan ditegakkan di dalam query, bukan di pemanggil.
   */
  async listInboxThreads(
    viewer: 'studio' | 'customer',
    options: { wa?: string; limit?: number } = {},
  ): Promise<InboxThread[]> {
    const max = Math.max(1, Math.min(200, Math.floor(options.limit ?? 60)));
    const wa = viewer === 'customer' ? normalizeWA(String(options.wa ?? '')) : '';
    if (viewer === 'customer' && !wa) return [];
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const byCode = new Map<string, InboxThread>();
      for (const message of store.orderMessages ?? []) {
        const order = (store.orders ?? []).find((o) => o.code === message.order_code);
        if (!order) continue;
        if (viewer === 'customer' && normalizeWA(order.wa) !== wa) continue;
        const unread =
          viewer === 'studio'
            ? message.sender === 'customer' && !message.read_by_studio_at
            : message.sender === 'studio' && !message.read_by_customer_at;
        const prev = byCode.get(message.order_code);
        const at = new Date(message.created_at).getTime();
        if (!prev || at >= new Date(prev.last_at).getTime()) {
          byCode.set(message.order_code, {
            order_code: message.order_code,
            customer_name: order.name,
            service_label: order.service_label || order.service_id || '',
            status: order.status,
            last_body: message.body,
            last_sender: message.sender,
            last_at: message.created_at,
            unread: (prev && at === new Date(prev.last_at).getTime() ? prev.unread : 0) + (unread ? 1 : 0),
          });
        } else if (unread && prev) {
          byCode.set(message.order_code, { ...prev, unread: prev.unread + 1 });
        }
      }
      return [...byCode.values()]
        .sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime())
        .slice(0, max);
    }
    const rows = (await sql.query(
      `with last as (
         select distinct on (order_code) order_code, sender, body, created_at
         from order_messages
         order by order_code, created_at desc
       ), agg as (
         select order_code,
                count(*) filter (where sender = 'customer' and read_by_studio_at is null)::int as studio_unread,
                count(*) filter (where sender = 'studio' and read_by_customer_at is null)::int as customer_unread
         from order_messages group by order_code
       )
       select o.code as order_code, o.name as customer_name,
              coalesce(o.service_label, o.service_id, '') as service_label, o.status,
              l.sender as last_sender, l.body as last_body, l.created_at as last_at,
              case when $1 = 'studio' then a.studio_unread else a.customer_unread end as unread
       from last l
       join agg a on a.order_code = l.order_code
       join orders o on o.code = l.order_code
       where ($1 = 'studio' or o.wa = $2)
       order by l.created_at desc
       limit $3`,
      [viewer, wa, max],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      order_code: String(row.order_code),
      customer_name: String(row.customer_name ?? ''),
      service_label: String(row.service_label ?? ''),
      status: String(row.status ?? ''),
      last_body: String(row.last_body ?? ''),
      last_sender: row.last_sender === 'studio' ? 'studio' : 'customer',
      last_at: new Date(String(row.last_at)).toISOString(),
      unread: Number(row.unread ?? 0),
    }));
  },

  /**
   * Satu-satunya sumber kebenaran "ada berapa pesan yang belum saya baca".
   *
   * Sebelumnya dua endpoint menghitung hal berbeda: `/api/inbox` menghitung
   * pesan pesanan (`order_messages`), sedangkan `/api/chat/unread` menghitung
   * pesan chat (`chat_messages`). Akibatnya pelanggan yang jelas punya pesan
   * belum dibaca melihat badge lonceng 0 di header.
   *
   * Keduanya kini memakai fungsi ini. Hasilnya = pesan chat belum dibaca +
   * pesan pesanan belum dibaca; keduanya memang muncul di kotak masuk, jadi
   * menjumlahkan bukan menghitung ganda.
   */
  async getUnreadTotals(
    role: 'admin' | 'customer',
    ref: string,
  ): Promise<{ chat: number; order: number; total: number }> {
    const normalizedWa = role === 'customer' ? normalizeWA(ref) : '';
    const viewer: 'studio' | 'customer' = role === 'admin' ? 'studio' : 'customer';

    const [conversations, threads] = await Promise.all([
      role === 'customer' && !normalizedWa
        ? Promise.resolve([])
        : this.listChatConversations({
            role,
            ref: role === 'admin' ? 'studio' : normalizedWa,
          }).catch(() => []),
      (role === 'admin' || normalizedWa
        ? this.listInboxThreads(viewer, { wa: normalizedWa, limit: 200 })
        : Promise.resolve([])
      ).catch(() => []),
    ]);

    const chat = conversations.reduce((sum, c) => sum + c.unread_count, 0);
    const order = threads.reduce((sum, t) => sum + t.unread, 0);
    return { chat, order, total: chat + order };
  },

  async getOrderMessages(rawCode: string, limit = 200): Promise<OrderMessage[]> {
    const code = normalizeCode(rawCode);
    const max = Math.max(1, Math.min(500, Math.floor(limit)));
    const sql = await getReadySql();
    if (!sql) {
      const messages = (readLocalStore().orderMessages ?? []).filter((m) => m.order_code === code);
      messages.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      return messages.slice(-max).map((m) => ({ ...m, attachment: m.attachment ?? null }));
    }
    const rows = (await sql.query(
      `select * from (
         select * from order_messages
         where order_code = $1
         order by created_at desc
         limit $2
       ) recent order by created_at asc`,
      [code, max],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => mapPgOrderMessage(row));
  },

  async getOrderMessageUnread(rawCode: string): Promise<{ customer: number; studio: number }> {
    const code = normalizeCode(rawCode);
    const sql = await getReadySql();
    if (!sql) {
      const messages = (readLocalStore().orderMessages ?? []).filter((m) => m.order_code === code);
      return {
        customer: messages.filter((m) => m.sender === 'studio' && !m.read_by_customer_at).length,
        studio: messages.filter((m) => m.sender === 'customer' && !m.read_by_studio_at).length,
      };
    }
    const rows = (await sql.query(
      `select
         count(*) filter (where sender = 'studio' and read_by_customer_at is null)::int as customer_unread,
         count(*) filter (where sender = 'customer' and read_by_studio_at is null)::int as studio_unread
       from order_messages where order_code = $1`,
      [code],
    )) as Array<{ customer_unread: number; studio_unread: number }>;
    return {
      customer: Number(rows[0]?.customer_unread ?? 0),
      studio: Number(rows[0]?.studio_unread ?? 0),
    };
  },

  async getStudioUnreadMessageCounts(): Promise<Record<string, number>> {
    const sql = await getReadySql();
    if (!sql) {
      const counts: Record<string, number> = {};
      for (const message of readLocalStore().orderMessages ?? []) {
        if (message.sender === 'customer' && !message.read_by_studio_at) {
          counts[message.order_code] = (counts[message.order_code] ?? 0) + 1;
        }
      }
      return counts;
    }
    try {
      const rows = (await sql.query(
        `select order_code, count(*)::int as total from order_messages
         where sender = 'customer' and read_by_studio_at is null
         group by order_code`,
      )) as Array<{ order_code: string; total: number }>;
      const counts: Record<string, number> = {};
      for (const row of rows) counts[String(row.order_code)] = Number(row.total ?? 0);
      return counts;
    } catch {
      return {};
    }
  },

  async createOrderMessage(input: {
    orderCode: string;
    sender: 'customer' | 'studio';
    body: string;
    attachment?: ChatMessageAttachmentRecord | null;
  }): Promise<OrderMessage> {
    const code = normalizeCode(input.orderCode);
    const body = normalizeMessageBody(input.body).slice(0, MESSAGE_BODY_MAX);
    const attachment =
      input.attachment && input.attachment.code
        ? {
            code: String(input.attachment.code).slice(0, 64),
            name: String(input.attachment.name ?? 'lampiran').slice(0, 160),
            mime: String(input.attachment.mime ?? 'application/octet-stream').slice(0, 120),
            size: Math.max(0, Math.floor(Number(input.attachment.size ?? 0) || 0)),
          }
        : null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      const message: OrderMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        order_code: code,
        sender: input.sender,
        body,
        read_by_customer_at: input.sender === 'customer' ? now : null,
        read_by_studio_at: input.sender === 'studio' ? now : null,
        created_at: now,
        attachment,
      };
      store.orderMessages = [...(store.orderMessages ?? []), message].slice(-5_000);
      writeLocalStore(store);
      return message;
    }

    const rows = (await sql.query(
      `insert into order_messages
         (order_code, sender, body, read_by_customer_at, read_by_studio_at,
          attachment_code, attachment_name, attachment_mime, attachment_size)
       values ($1, $2, $3,
         case when $2 = 'customer' then now() else null end,
         case when $2 = 'studio' then now() else null end,
         $4, $5, $6, $7)
       returning *`,
      [
        code,
        input.sender,
        body,
        attachment?.code ?? null,
        attachment?.name ?? null,
        attachment?.mime ?? null,
        attachment?.size ?? null,
      ],
    )) as Array<Record<string, unknown>>;
    return mapPgOrderMessage(rows[0] ?? {});
  },

  async markOrderMessagesRead(
    rawCode: string,
    reader: 'customer' | 'studio',
  ): Promise<number> {
    const code = normalizeCode(rawCode);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      let updated = 0;
      for (const message of store.orderMessages ?? []) {
        if (message.order_code !== code) continue;
        if (reader === 'customer' && message.sender === 'studio' && !message.read_by_customer_at) {
          message.read_by_customer_at = now;
          updated += 1;
        }
        if (reader === 'studio' && message.sender === 'customer' && !message.read_by_studio_at) {
          message.read_by_studio_at = now;
          updated += 1;
        }
      }
      if (updated > 0) writeLocalStore(store);
      return updated;
    }

    const rows = (await sql.query(
      reader === 'customer'
        ? `update order_messages set read_by_customer_at = now()
           where order_code = $1 and sender = 'studio' and read_by_customer_at is null
           returning id`
        : `update order_messages set read_by_studio_at = now()
           where order_code = $1 and sender = 'customer' and read_by_studio_at is null
           returning id`,
      [code],
    )) as Array<{ id: number }>;
    return rows.length;
  },

  async getOrderProofs(rawCode: string, limit = 50): Promise<OrderProof[]> {
    const code = normalizeCode(rawCode);
    const max = Math.max(1, Math.min(100, Math.floor(limit)));
    const sql = await getReadySql();
    if (!sql) {
      const proofs = (readLocalStore().orderProofs ?? [])
        .filter((proof) => proof.order_code === code)
        .sort((a, b) => Number(a.version) - Number(b.version));
      return proofs.slice(-max);
    }
    const rows = (await sql.query(
      `select * from (
         select * from order_proofs
         where order_code = $1
         order by version desc
         limit $2
       ) recent order by version asc`,
      [code, max],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => mapPgOrderProof(row));
  },

  async createOrderProof(input: {
    orderCode: string;
    fileLink: string;
    note?: string;
    revisionQuota?: number;
  }): Promise<OrderProof> {
    const code = normalizeCode(input.orderCode);
    const fileLink = normalizeProofLink(input.fileLink).slice(0, 2048);
    const note = normalizeProofNote(input.note ?? '').slice(0, 1200);
    const approvalToken = crypto.randomBytes(16).toString('hex');
    const revisionQuota =
      typeof input.revisionQuota === 'number' && Number.isFinite(input.revisionQuota)
        ? Math.max(0, Math.min(20, Math.floor(input.revisionQuota)))
        : 3;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const version = nextProofVersion(
        (store.orderProofs ?? []).filter((proof) => proof.order_code === code),
      );
      const proof: OrderProof = {
        id: `proof-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        order_code: code,
        version,
        file_link: fileLink,
        note,
        status: 'menunggu',
        feedback: '',
        approval_token: approvalToken,
        revision_quota: revisionQuota,
        locked_file_url: null,
        decided_at: null,
        created_at: new Date().toISOString(),
      };
      store.orderProofs = [...(store.orderProofs ?? []), proof].slice(-5_000);
      writeLocalStore(store);
      return proof;
    }

    const rows = (await sql.query(
      `insert into order_proofs (id, order_code, version, file_link, note, approval_token, revision_quota)
       select $1, $2, coalesce(max(version), 0) + 1, $3, $4, $5, $6
       from order_proofs where order_code = $2
       returning *`,
      [`proof-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, code, fileLink, note, approvalToken, revisionQuota],
    )) as Array<Record<string, unknown>>;
    return mapPgOrderProof(rows[0] ?? {});
  },

  async getOrderProofByApprovalToken(rawToken: string): Promise<OrderProof | null> {
    const token = String(rawToken ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{24,64}$/.test(token)) return null;
    const sql = await getReadySql();
    if (!sql) {
      const tokenBuf = Buffer.from(token);
      for (const proof of readLocalStore().orderProofs ?? []) {
        const stored = String(proof.approval_token ?? '').toLowerCase();
        const storedBuf = Buffer.from(stored);
        if (storedBuf.length === tokenBuf.length && crypto.timingSafeEqual(storedBuf, tokenBuf)) {
          return proof;
        }
      }
      return null;
    }
    const rows = (await sql.query(
      'select * from order_proofs where approval_token = $1 limit 1',
      [token],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgOrderProof(rows[0]) : null;
  },

  async decideOrderProof(input: {
    orderCode: string;
    proofId: string;
    decision: 'approve' | 'revisi';
    feedback?: string;
  }): Promise<OrderProof | null> {
    const code = normalizeCode(input.orderCode);
    const proofId = String(input.proofId ?? '').trim();
    if (!proofId) return null;
    const feedback =
      input.decision === 'revisi' ? normalizeProofFeedback(input.feedback ?? '').slice(0, 1000) : '';
    const status = input.decision === 'approve' ? 'disetujui' : 'revisi';
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const found = (store.orderProofs ?? []).find(
        (proof) => proof.order_code === code && proof.id === proofId && proof.status === 'menunggu',
      );
      if (!found) return null;
      found.status = status;
      found.feedback = feedback;
      found.decided_at = new Date().toISOString();
      if (input.decision === 'approve') {
        found.locked_file_url = found.file_link;
      }
      writeLocalStore(store);
      return found;
    }

    const rows = (await sql.query(
      `update order_proofs
          set status = $3,
              feedback = $4,
              decided_at = now(),
              locked_file_url = case when $3 = 'disetujui' then file_link else locked_file_url end
       where order_code = $1 and id = $2 and status = 'menunggu'
       returning *`,
      [code, proofId, status, feedback],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgOrderProof(rows[0]) : null;
  },

  async getLatestProofStatusByOrder(): Promise<Record<string, OrderProof['status']>> {
    const sql = await getReadySql();
    if (!sql) {
      const latest = new Map<string, OrderProof>();
      for (const proof of readLocalStore().orderProofs ?? []) {
        const current = latest.get(proof.order_code);
        if (!current || Number(proof.version) > Number(current.version)) {
          latest.set(proof.order_code, proof);
        }
      }
      return Object.fromEntries(Array.from(latest, ([code, proof]) => [code, proof.status]));
    }
    try {
      const rows = (await sql.query(
        `select distinct on (order_code) order_code, status
         from order_proofs
         order by order_code, version desc`,
      )) as Array<{ order_code: string; status: string }>;
      const statuses: Record<string, OrderProof['status']> = {};
      for (const row of rows) {
        if (row.status === 'disetujui' || row.status === 'revisi' || row.status === 'menunggu') {
          statuses[String(row.order_code)] = row.status;
        }
      }
      return statuses;
    } catch {
      return {};
    }
  },

  async getInventoryItems(): Promise<InventoryItem[]> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().inventoryItems.sort((a, b) => a.name.localeCompare(b.name, 'id'));
    }
    const rows = (await sql.query(
      `select id, name, category, unit, quantity, minimum_quantity, active, updated_at
       from inventory_items order by active desc, lower(name) asc`,
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      category: row.category as InventoryCategory,
      unit: String(row.unit),
      quantity: Number(row.quantity),
      minimum_quantity: Number(row.minimum_quantity),
      active: Boolean(row.active),
      updated_at: new Date(String(row.updated_at)).toISOString(),
    }));
  },

  async getInventoryMovements(limit = 100): Promise<InventoryMovement[]> {
    const sql = await getReadySql();
    if (!sql) return readLocalStore().inventoryMovements.slice(0, limit);
    const rows = (await sql.query(
      `select id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code, created_at
       from inventory_movements order by created_at desc limit $1`,
      [limit],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      id: String(row.id),
      item_id: String(row.item_id),
      item_name: String(row.item_name),
      type: row.type as InventoryMovementType,
      quantity: Number(row.quantity),
      previous_quantity: Number(row.previous_quantity),
      new_quantity: Number(row.new_quantity),
      note: String(row.note ?? ''),
      actor: String(row.actor ?? 'admin'),
      order_code: row.order_code ? String(row.order_code) : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    }));
  },

  async createInventoryItem(input: {
    name: string;
    category: InventoryCategory;
    unit: string;
    minimum_quantity: number;
  }): Promise<InventoryItem> {
    const sql = await getReadySql();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    if (!sql) {
      const store = readLocalStore();
      const item: InventoryItem = { ...input, id, quantity: 0, active: true, updated_at: now };
      store.inventoryItems.push(item);
      writeLocalStore(store);
      return item;
    }
    const rows = (await sql.query(
      `insert into inventory_items (id, name, category, unit, minimum_quantity)
       values ($1,$2,$3,$4,$5)
       returning id, name, category, unit, quantity, minimum_quantity, active, updated_at`,
      [id, input.name, input.category, input.unit, input.minimum_quantity],
    )) as Array<Record<string, unknown>>;
    const row = rows[0];
    return {
      id: String(row.id), name: String(row.name), category: row.category as InventoryCategory,
      unit: String(row.unit), quantity: Number(row.quantity), minimum_quantity: Number(row.minimum_quantity),
      active: Boolean(row.active), updated_at: new Date(String(row.updated_at)).toISOString(),
    };
  },

  async updateInventoryItem(
    id: string,
    patch: { name: string; category: InventoryCategory; unit: string; minimum_quantity: number; active: boolean },
  ): Promise<InventoryItem | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const index = store.inventoryItems.findIndex((item) => item.id === id);
      if (index < 0) return null;
      store.inventoryItems[index] = { ...store.inventoryItems[index], ...patch, updated_at: new Date().toISOString() };
      writeLocalStore(store);
      return store.inventoryItems[index];
    }
    const rows = (await sql.query(
      `update inventory_items set name=$2, category=$3, unit=$4, minimum_quantity=$5, active=$6, updated_at=now()
       where id=$1 returning id, name, category, unit, quantity, minimum_quantity, active, updated_at`,
      [id, patch.name, patch.category, patch.unit, patch.minimum_quantity, patch.active],
    )) as Array<Record<string, unknown>>;
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id), name: String(row.name), category: row.category as InventoryCategory,
      unit: String(row.unit), quantity: Number(row.quantity), minimum_quantity: Number(row.minimum_quantity),
      active: Boolean(row.active), updated_at: new Date(String(row.updated_at)).toISOString(),
    };
  },

  async adjustInventoryToCount(
    itemId: string,
    actualQuantity: number,
    note: string,
    actor: string,
  ): Promise<{ item: InventoryItem; movement: InventoryMovement | null } | null> {
    const sql = await getReadySql();
    const id = crypto.randomUUID();
    if (!sql) {
      const store = readLocalStore();
      const item = store.inventoryItems.find((candidate) => candidate.id === itemId && candidate.active);
      if (!item) return null;
      const previous = item.quantity;
      const now = new Date().toISOString();
      item.quantity = actualQuantity;
      item.updated_at = now;
      let movement: InventoryMovement | null = null;
      if (actualQuantity !== previous) {
        movement = {
          id,
          item_id: item.id,
          item_name: item.name,
          type: actualQuantity > previous ? 'in' : 'out',
          quantity: Math.abs(actualQuantity - previous),
          previous_quantity: previous,
          new_quantity: actualQuantity,
          note: `Stock opname: ${note}`,
          actor,
          created_at: now,
        };
        store.inventoryMovements.unshift(movement);
      }
      writeLocalStore(store);
      return { item, movement };
    }
    const rows = (await sql.query(
      `with target as (
         select id, quantity as previous_quantity
         from inventory_items where id = $2 and active = true for update
       ), updated as (
         update inventory_items as item
         set quantity = $1, updated_at = now()
         from target
         where item.id = target.id
         returning item.id, item.name, item.category, item.unit, item.quantity,
                   item.minimum_quantity, item.active, item.updated_at, target.previous_quantity
       ), inserted as (
         insert into inventory_movements (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor)
         select $3, updated.id, updated.name,
                case when updated.quantity > updated.previous_quantity then 'in' else 'out' end,
                abs(updated.quantity - updated.previous_quantity), updated.previous_quantity,
                updated.quantity, $4, $5
         from updated where updated.quantity <> updated.previous_quantity
         returning id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, created_at
       )
       select updated.id, updated.name, updated.category, updated.unit, updated.quantity,
              updated.minimum_quantity, updated.active, updated.updated_at,
              inserted.id as movement_id, inserted.item_id as movement_item_id,
              inserted.item_name as movement_item_name, inserted.type as movement_type,
              inserted.quantity as movement_quantity, inserted.previous_quantity as movement_previous_quantity,
              inserted.new_quantity as movement_new_quantity, inserted.note as movement_note,
              inserted.actor as movement_actor, inserted.created_at as movement_created_at
       from updated left join inserted on inserted.item_id = updated.id`,
      [actualQuantity, itemId, id, `Stock opname: ${note}`, actor],
    )) as Array<Record<string, unknown>>;
    const row = rows[0];
    if (!row) return null;
    const item: InventoryItem = {
      id: String(row.id), name: String(row.name), category: row.category as InventoryCategory,
      unit: String(row.unit), quantity: Number(row.quantity), minimum_quantity: Number(row.minimum_quantity),
      active: Boolean(row.active), updated_at: new Date(String(row.updated_at)).toISOString(),
    };
    const movement: InventoryMovement | null = row.movement_id ? {
      id: String(row.movement_id), item_id: String(row.movement_item_id),
      item_name: String(row.movement_item_name), type: row.movement_type as InventoryMovementType,
      quantity: Number(row.movement_quantity), previous_quantity: Number(row.movement_previous_quantity),
      new_quantity: Number(row.movement_new_quantity), note: String(row.movement_note),
      actor: String(row.movement_actor), created_at: new Date(String(row.movement_created_at)).toISOString(),
    } : null;
    return { item, movement };
  },

  async recordInventoryMovement(
    itemId: string,
    type: InventoryMovementType,
    quantity: number,
    note: string,
    actor: string,
    orderCode: string | null = null,
  ): Promise<InventoryMovement | null> {
    const sql = await getReadySql();
    const id = crypto.randomUUID();
    if (!sql) {
      const store = readLocalStore();
      const item = store.inventoryItems.find((candidate) => candidate.id === itemId && candidate.active);
      if (!item) return null;
      const balance = calculateInventoryBalance(item.quantity, type, quantity);
      if (!balance) return null;
      const movement: InventoryMovement = {
        id, item_id: item.id, item_name: item.name, type, quantity,
        previous_quantity: balance.previous, new_quantity: balance.next, note, actor,
        order_code: orderCode,
        created_at: new Date().toISOString(),
      };
      item.quantity = balance.next;
      item.updated_at = movement.created_at;
      store.inventoryMovements.unshift(movement);
      writeLocalStore(store);
      return movement;
    }
    const delta = type === 'in' ? quantity : -quantity;
    const rows = (await sql.query(
      `with updated as (
         update inventory_items
         set quantity = quantity + $1, updated_at = now()
         where id = $2 and active = true and quantity + $1 >= 0
         returning id, name, quantity - $1 as previous_quantity, quantity as new_quantity
       )
       insert into inventory_movements (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code)
       select $3, id, name, $4, $5, previous_quantity, new_quantity, $6, $7, $8 from updated
       returning id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor, order_code, created_at`,
      [delta, itemId, id, type, quantity, note, actor, orderCode],
    )) as Array<Record<string, unknown>>;
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id), item_id: String(row.item_id), item_name: String(row.item_name),
      type: row.type as InventoryMovementType, quantity: Number(row.quantity),
      previous_quantity: Number(row.previous_quantity), new_quantity: Number(row.new_quantity),
      note: String(row.note), actor: String(row.actor),
      order_code: row.order_code ? String(row.order_code) : null,
      created_at: new Date(String(row.created_at)).toISOString(),
    };
  },

  async getSuppliers(includeInactive = false): Promise<Supplier[]> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().suppliers
        .filter((supplier) => includeInactive || supplier.active)
        .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'id'));
    }
    const rows = (await sql.query(
      `select id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at
       from suppliers ${includeInactive ? '' : 'where active = true'}
       order by active desc, lower(name) asc`,
    )) as Array<Record<string, unknown>>;
    return rows.map(mapPgSupplier);
  },

  async createSupplier(input: {
    name: string;
    contact_name: string;
    wa: string;
    email: string;
    address: string;
    lead_days: number;
    materials: string;
    shop_url: string;
    notes: string;
  }): Promise<Supplier> {
    const sql = await getReadySql();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (!sql) {
      const store = readLocalStore();
      const supplier: Supplier = { ...input, id, active: true, created_at: now, updated_at: now };
      store.suppliers.push(supplier);
      writeLocalStore(store);
      return supplier;
    }
    const rows = (await sql.query(
      `insert into suppliers (id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       returning id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at`,
      [id, input.name, input.contact_name, input.wa, input.email, input.address, input.lead_days, input.materials, input.shop_url, input.notes],
    )) as Array<Record<string, unknown>>;
    return mapPgSupplier(rows[0]);
  },

  async updateSupplier(
    id: string,
    patch: {
      name: string;
      contact_name: string;
      wa: string;
      email: string;
      address: string;
      lead_days: number;
      materials: string;
      shop_url: string;
      notes: string;
      active: boolean;
    },
  ): Promise<Supplier | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const index = store.suppliers.findIndex((supplier) => supplier.id === id);
      if (index < 0) return null;
      store.suppliers[index] = {
        ...store.suppliers[index],
        ...patch,
        updated_at: new Date().toISOString(),
      };
      writeLocalStore(store);
      return store.suppliers[index];
    }
    const rows = (await sql.query(
      `update suppliers
       set name=$2, contact_name=$3, wa=$4, email=$5, address=$6, lead_days=$7, materials=$8, shop_url=$9, notes=$10, active=$11, updated_at=now()
       where id=$1
       returning id, name, contact_name, wa, email, address, lead_days, materials, shop_url, notes, active, created_at, updated_at`,
      [id, patch.name, patch.contact_name, patch.wa, patch.email, patch.address, patch.lead_days, patch.materials, patch.shop_url, patch.notes, patch.active],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgSupplier(rows[0]) : null;
  },

  async getPurchaseOrders(limit = 100): Promise<PurchaseOrder[]> {
    const sql = await getReadySql();
    if (!sql) {
      return [...readLocalStore().purchaseOrders]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, limit);
    }
    const rows = (await sql.query(
      `select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
              created_by, received_at, received_by, created_at, updated_at
       from purchase_orders order by created_at desc limit $1`,
      [limit],
    )) as Array<Record<string, unknown>>;
    return rows.map(mapPgPurchaseOrder);
  },

  async getPurchaseOrder(id: string): Promise<PurchaseOrder | null> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().purchaseOrders.find((order) => order.id === id) ?? null;
    }
    const rows = (await sql.query(
      `select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
              created_by, received_at, received_by, created_at, updated_at
       from purchase_orders where id=$1`,
      [id],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
  },

  async createPurchaseOrder(input: {
    supplier_id: string;
    supplier_name: string;
    expected_at: string | null;
    note: string;
    lines: PurchaseOrderLine[];
    total: number;
    actor: string;
  }): Promise<PurchaseOrder> {
    const sql = await getReadySql();
    const id = crypto.randomUUID();
    const code = makePurchaseOrderCode();
    const now = new Date().toISOString();
    if (!sql) {
      const store = readLocalStore();
      const order: PurchaseOrder = {
        id,
        code,
        supplier_id: input.supplier_id,
        supplier_name: input.supplier_name,
        status: 'draft',
        expected_at: input.expected_at,
        note: input.note,
        lines: input.lines,
        total: input.total,
        created_by: input.actor,
        received_at: null,
        received_by: null,
        created_at: now,
        updated_at: now,
      };
      store.purchaseOrders.unshift(order);
      writeLocalStore(store);
      return order;
    }
    const rows = (await sql.query(
      `insert into purchase_orders
         (id, code, supplier_id, supplier_name, expected_at, note, lines, total, created_by)
       values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`,
      [
        id,
        code,
        input.supplier_id,
        input.supplier_name,
        input.expected_at,
        input.note,
        JSON.stringify(input.lines),
        input.total,
        input.actor,
      ],
    )) as Array<Record<string, unknown>>;
    return mapPgPurchaseOrder(rows[0]);
  },

  async updatePurchaseOrder(
    id: string,
    patch: {
      supplier_id: string;
      supplier_name: string;
      expected_at: string | null;
      note: string;
      lines: PurchaseOrderLine[];
      total: number;
    },
  ): Promise<PurchaseOrder | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.purchaseOrders.find((entry) => entry.id === id && entry.status === 'draft');
      if (!order) return null;
      Object.assign(order, {
        supplier_id: patch.supplier_id,
        supplier_name: patch.supplier_name,
        expected_at: patch.expected_at,
        note: patch.note,
        lines: patch.lines,
        total: patch.total,
        updated_at: new Date().toISOString(),
      });
      writeLocalStore(store);
      return order;
    }
    const rows = (await sql.query(
      `update purchase_orders
       set supplier_id=$2, supplier_name=$3, expected_at=$4, note=$5, lines=$6::jsonb, total=$7, updated_at=now()
       where id=$1 and status='draft'
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`,
      [
        id,
        patch.supplier_id,
        patch.supplier_name,
        patch.expected_at,
        patch.note,
        JSON.stringify(patch.lines),
        patch.total,
      ],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
  },

  async markPurchaseOrderOrdered(id: string): Promise<PurchaseOrder | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.purchaseOrders.find((entry) => entry.id === id && entry.status === 'draft');
      if (!order) return null;
      order.status = 'dipesan';
      order.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return order;
    }
    const rows = (await sql.query(
      `update purchase_orders set status='dipesan', updated_at=now()
       where id=$1 and status='draft'
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`,
      [id],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
  },

  async cancelPurchaseOrder(id: string): Promise<PurchaseOrder | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.purchaseOrders.find(
        (entry) => entry.id === id && (entry.status === 'draft' || entry.status === 'dipesan'),
      );
      if (!order) return null;
      order.status = 'dibatalkan';
      order.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return order;
    }
    const rows = (await sql.query(
      `update purchase_orders set status='dibatalkan', updated_at=now()
       where id=$1 and status in ('draft', 'dipesan')
       returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                 created_by, received_at, received_by, created_at, updated_at`,
      [id],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
  },

  async receivePurchaseOrder(id: string, actor: string, rawReceipts: unknown): Promise<PurchaseOrder | null> {
    const sql = await getReadySql();
    const now = new Date().toISOString();
    if (!sql) {
      const store = readLocalStore();
      const order = store.purchaseOrders.find(
        (entry) => entry.id === id && (entry.status === 'draft' || entry.status === 'dipesan'),
      );
      if (!order) return null;
      const parsed = normalizePurchaseOrderReceipts(order, rawReceipts);
      if (parsed.error) return null;

      const items = new Map(store.inventoryItems.filter((item) => item.active).map((item) => [item.id, item]));
      if (parsed.receipts.some((receipt) => !items.has(receipt.item_id))) return null;

      const additions = new Map(parsed.receipts.map((receipt) => [receipt.item_id, receipt.quantity]));
      const complete = order.lines.every((line) =>
        roundQuantity((line.received_quantity ?? 0) + (additions.get(line.item_id) ?? 0)) >= line.quantity,
      );
      const lineByItem = new Map(order.lines.map((line) => [line.item_id, line]));
      if (parsed.receipts.some((receipt) => !lineByItem.has(receipt.item_id))) return null;
      const movements: InventoryMovement[] = [];
      for (const receipt of parsed.receipts) {
        const item = items.get(receipt.item_id);
        const line = lineByItem.get(receipt.item_id);
        if (!item || !line) throw new Error('Bahan penerimaan PO tidak konsisten.');
        const movement: InventoryMovement = {
          id: crypto.randomUUID(),
          item_id: item.id,
          item_name: item.name,
          type: 'in',
          quantity: receipt.quantity,
          previous_quantity: item.quantity,
          new_quantity: roundQuantity(item.quantity + receipt.quantity),
          note: complete ? `Penerimaan PO ${order.code}` : `Penerimaan bertahap PO ${order.code}`,
          actor,
          order_code: null,
          created_at: now,
        };
        item.quantity = movement.new_quantity;
        item.updated_at = now;
        line.received_quantity = roundQuantity((line.received_quantity ?? 0) + receipt.quantity);
        movements.push(movement);
      }

      order.status = complete ? 'diterima' : 'dipesan';
      order.received_at = complete ? now : null;
      order.received_by = complete ? actor : null;
      order.updated_at = now;
      store.inventoryMovements.unshift(...movements);
      writeLocalStore(store);
      return order;
    }

    return sql.transaction(async (tx) => {
      const orderRows = (await tx.query(
        `select id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                created_by, received_at, received_by, created_at, updated_at
         from purchase_orders where id=$1 and status in ('draft', 'dipesan') for update`,
        [id],
      )) as Array<Record<string, unknown>>;
      if (!orderRows[0]) return null;
      const order = mapPgPurchaseOrder(orderRows[0]);
      const parsed = normalizePurchaseOrderReceipts(order, rawReceipts);
      if (parsed.error) return null;

      const itemIds = [...new Set(parsed.receipts.map((receipt) => receipt.item_id))];
      const itemRows = (await tx.query(
        `select id, name, quantity from inventory_items
         where id = any($1::text[]) and active = true for update`,
        [itemIds],
      )) as Array<Record<string, unknown>>;
      if (itemRows.length !== itemIds.length) return null;
      const items = new Map(itemRows.map((row) => [String(row.id), {
        id: String(row.id),
        name: String(row.name),
        quantity: Number(row.quantity),
      }]));

      const additions = new Map(parsed.receipts.map((receipt) => [receipt.item_id, receipt.quantity]));
      const nextLines = order.lines.map((line) => ({
        ...line,
        received_quantity: roundQuantity((line.received_quantity ?? 0) + (additions.get(line.item_id) ?? 0)),
      }));
      const complete = nextLines.every((line) => remainingPurchaseOrderQuantity(line) <= 0);

      for (const receipt of parsed.receipts) {
        const item = items.get(receipt.item_id);
        if (!item) throw new Error('Bahan penerimaan PO tidak konsisten.');
        const previousQuantity = item.quantity;
        const newQuantity = roundQuantity(previousQuantity + receipt.quantity);
        await tx.query(
          `update inventory_items set quantity=$2, updated_at=now() where id=$1`,
          [item.id, newQuantity],
        );
        await tx.query(
          `insert into inventory_movements
             (id, item_id, item_name, type, quantity, previous_quantity, new_quantity, note, actor)
           values ($1,$2,$3,'in',$4,$5,$6,$7,$8)`,
          [
            crypto.randomUUID(),
            item.id,
            item.name,
            receipt.quantity,
            previousQuantity,
            newQuantity,
            complete ? `Penerimaan PO ${order.code}` : `Penerimaan bertahap PO ${order.code}`,
            actor,
          ],
        );
        item.quantity = newQuantity;
      }

      const rows = (await tx.query(
        `update purchase_orders
         set status=$2, lines=$3::jsonb, received_at=$4, received_by=$5, updated_at=now()
         where id=$1
         returning id, code, supplier_id, supplier_name, status, expected_at, note, lines, total,
                   created_by, received_at, received_by, created_at, updated_at`,
        [id, complete ? 'diterima' : 'dipesan', JSON.stringify(nextLines), complete ? now : null, complete ? actor : null],
      )) as Array<Record<string, unknown>>;
      return rows[0] ? mapPgPurchaseOrder(rows[0]) : null;
    });
  },

  async addAudit(actor: string, action: string, target: string, detail: string): Promise<void> {
    // Nomor telepon pelanggan tidak boleh tersimpan di audit; kode pesanan
    // (INT-...) tetap utuh karena hanya nomor seluler yang disamarkan.
    const amanDetail = maskPhonesInText(detail);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      store.audits.unshift({
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor,
        action,
        target,
        detail: amanDetail,
        created_at: new Date().toISOString(),
      });
      if (store.audits.length > 200) store.audits = store.audits.slice(0, 200);
      writeLocalStore(store);
      return;
    }
    await sql
      .query(
        `insert into audit_log (actor, action, entity, entity_id, meta)
         values ($1, $2, $3, $4, $5::jsonb)`,
        [actor, action, target, target, JSON.stringify({ detail: amanDetail })],
      )
      .catch(() => undefined);
  },

  async getAudits(limit = 60): Promise<AuditEntry[]> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().audits.slice(0, limit);
    }
    try {
      const rows = (await sql.query(
        `select id, actor, action, entity, entity_id, meta, created_at
         from audit_log order by created_at desc limit $1`,
        [limit],
      )) as Array<Record<string, unknown>>;
      return rows.map((r) => {
        const meta = r.meta as { detail?: string } | null;
        return {
          id: String(r.id),
          actor: String(r.actor ?? 'admin'),
          action: String(r.action),
          target: String(r.entity_id ?? r.entity ?? ''),
          detail: meta?.detail || JSON.stringify(r.meta ?? ''),
          created_at: new Date(String(r.created_at)).toISOString(),
        };
      });
    } catch {
      return [];
    }
  },

  async recordUpload(rec: Omit<UploadRecord, 'id'>): Promise<UploadRecord> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const created: UploadRecord = {
        ...rec,
        // `created_at` wajib diisi di jalur lokal: kuota per nomor menyaring
        // berdasarkan waktu, dan tanpa cap waktu semua unggahan akan dianggap
        // "di luar jendela" sehingga kuota tidak pernah terhitung.
        created_at: rec.created_at ?? new Date().toISOString(),
        id: store.uploads.length + 1,
      };
      store.uploads.unshift(created);
      writeLocalStore(store);
      return created;
    }
    const rows = (await sql.query(
      `insert into uploads (code, file_name, mime, size, storage, drive_file_id, drive_web_link, owner_wa, claimable_until)
       values ($1,$2,$3,$4,'drive',$5,$6,$7,$8) returning id`,
      [
        rec.code,
        rec.file_name,
        rec.mime,
        rec.size,
        rec.drive_file_id,
        rec.drive_web_link,
        rec.owner_wa ?? null,
        rec.claimable_until ?? null,
      ],
    )) as Array<{ id: number }>;
    return { ...rec, id: Number(rows[0]?.id ?? 0) };
  },

  /**
   * Tandai berkas boleh dipakai pada pesanan BARU sampai `until` (ISO).
   * Dipakai untuk menutup jeda antara "pelanggan memilih berkas" dan
   * "pelanggan menekan Kirim Pesanan" — pada pesanan pertama, pesanan belum
   * ada saat berkas diunggah, jadi tidak ada baris pesanan yang bisa
   * dijadikan bukti kepemilikan.
   */
  async markUploadClaimable(code: string, until: string): Promise<void> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const target = store.uploads.find((u) => u.code === code);
      if (!target) return;
      target.claimable_until = until;
      writeLocalStore(store);
      return;
    }
    await sql.query('update uploads set claimable_until = $2 where code = $1', [code, until]);
  },

  /**
   * Pakai (claim) berkas untuk sebuah pesanan. Atomik: hanya berhasil bila
   * berkas ada, belum kedaluwarsa, dan BELUM pernah diklaim. Mengembalikan
   * true bila berhasil. Pengklaiman ganda ditolak agar satu berkas tidak bisa
   * dipakai berulang untuk banyak pesanan oleh orang luar.
   */
  async claimUpload(code: string, orderCode: string, now: Date = new Date()): Promise<boolean> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const target = store.uploads.find((u) => u.code === code);
      if (!target) return false;
      if (target.claimed_by_order) return false;
      if (!target.claimable_until) return false;
      if (new Date(target.claimable_until).getTime() < now.getTime()) return false;
      target.claimed_by_order = orderCode;
      writeLocalStore(store);
      return true;
    }
    const rows = (await sql.query(
      `update uploads
          set claimed_by_order = $2
        where code = $1
          and claimed_by_order is null
          and claimable_until is not null
          and claimable_until >= $3
        returning code`,
      [code, orderCode, now.toISOString()],
    )) as Array<{ code: string }>;
    return rows.length > 0;
  },

  /**
   * Hitung pemakaian kuota unggahan satu pemilik sejak `since` (ISO).
   * Mengembalikan jumlah berkas dan total byte. Dipakai untuk membatasi
   * penyalahgunaan Drive studio sebagai tempat penyimpanan gratis.
   */
  async getUploadUsage(ownerWa: string, since: string): Promise<{ count: number; bytes: number }> {
    const sql = await getReadySql();
    if (!sql) {
      const rows = readLocalStore().uploads.filter(
        (u) => u.owner_wa === ownerWa && String(u.created_at ?? '') >= since,
      );
      return { count: rows.length, bytes: rows.reduce((sum, u) => sum + Number(u.size ?? 0), 0) };
    }
    const rows = (await sql.query(
      `select count(*)::int as count, coalesce(sum(size), 0)::bigint as bytes
         from uploads where owner_wa = $1 and created_at >= $2`,
      [ownerWa, since],
    )) as Array<{ count: number; bytes: string | number }>;
    return { count: Number(rows[0]?.count ?? 0), bytes: Number(rows[0]?.bytes ?? 0) };
  },

  async getUploadByCode(code: string): Promise<UploadRecord | null> {
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().uploads.find((u) => u.code === code) ?? null;
    }
    const rows = (await sql.query(
      `select id, code, file_name, mime, size, drive_file_id, drive_web_link,
              owner_wa, claimable_until, claimed_by_order, created_at
         from uploads where code = $1 limit 1`,
      [code],
    )) as Array<Record<string, unknown>>;
    const r = rows[0];
    if (!r) return null;
    return {
      id: Number(r.id),
      code: String(r.code),
      file_name: String(r.file_name),
      mime: String(r.mime),
      size: Number(r.size),
      drive_file_id: r.drive_file_id ? String(r.drive_file_id) : null,
      drive_web_link: r.drive_web_link ? String(r.drive_web_link) : null,
      // owner_wa WAJIB ikut: cek kepemilikan lampiran (chat & pesanan)
      // membandingkan kolom ini. Tanpa select ini, seluruh lampiran
      // pelanggan ditolak 403 di Postgres (hanya lolos di cadangan JSON).
      owner_wa: r.owner_wa ? String(r.owner_wa) : null,
      claimable_until: isoOrNull(r.claimable_until),
      claimed_by_order: r.claimed_by_order ? String(r.claimed_by_order) : null,
      created_at: isoOrNull(r.created_at),
    };
  },

  async saveMidtransCharge(orderId: number, charge: PaymentRecord): Promise<void> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      store.payments = [
        charge,
        ...store.payments.filter(
          (p) => !(p.order_code === charge.order_code && p.provider === 'midtrans' && p.status === 'pending'),
        ),
      ];
      writeLocalStore(store);
      return;
    }

    await sql.query(
      `update payments set status = 'failed'
       where order_id = $1 and provider = 'midtrans' and status = 'pending'`,
      [orderId],
    );
    await sql.query(
      `insert into payments (order_id, provider, method, amount, status, reference, raw)
       values ($1, 'midtrans', $2, $3, 'pending', $4, $5::jsonb)`,
      [
        orderId,
        charge.method,
        charge.amount,
        charge.order_id_used,
        JSON.stringify({
          order_id_used: charge.order_id_used,
          expires_at: charge.expires_at,
          qr_string: charge.qr_string,
          va_number: charge.va_number,
          bank: charge.bank,
          snap_token: charge.snap_token,
          redirect_url: charge.redirect_url,
        }),
      ],
    );
  },

  async getPendingMidtransCharge(order: Order): Promise<PaymentRecord | null> {
    const sql = await getReadySql();
    if (!sql) {
      return (
        readLocalStore().payments.find(
          (p) => p.order_code === order.code && p.provider === 'midtrans' && p.status === 'pending',
        ) ?? null
      );
    }
    const rows = (await sql.query(
      `select method, amount, status,
              coalesce(raw->>'order_id_used', reference) as order_id_used,
              raw->>'expires_at' as expires_at,
              raw->>'qr_string' as qr_string,
              raw->>'va_number' as va_number,
              raw->>'bank' as bank,
              raw->>'snap_token' as snap_token,
              raw->>'redirect_url' as redirect_url
       from payments
       where order_id = $1 and provider = 'midtrans' and status = 'pending'
       order by created_at desc limit 1`,
      [order.id],
    )) as Array<Record<string, unknown>>;
    const r = rows[0];
    if (!r) return null;
    return {
      order_code: order.code,
      provider: 'midtrans',
      method: String(r.method),
      amount: Number(r.amount),
      status: String(r.status),
      order_id_used: String(r.order_id_used ?? ''),
      expires_at: r.expires_at ? String(r.expires_at) : null,
      qr_string: r.qr_string ? String(r.qr_string) : undefined,
      va_number: r.va_number ? String(r.va_number) : undefined,
      bank: r.bank ? String(r.bank) : undefined,
      snap_token: r.snap_token ? String(r.snap_token) : undefined,
      redirect_url: r.redirect_url ? String(r.redirect_url) : undefined,
    };
  },

  async findWebhookEvent(provider: string, eventKey: string): Promise<WebhookEventRecord | null> {
    const cleanProvider = String(provider ?? '').trim();
    const cleanKey = String(eventKey ?? '').trim();
    if (!cleanProvider || !cleanKey) return null;
    const sql = await getReadySql();
    if (!sql) {
      return (
        readLocalStore().webhookEvents.find(
          (row) => row.provider === cleanProvider && row.event_key === cleanKey,
        ) ?? null
      );
    }
    const rows = (await sql.query(
      `select provider, event_key, order_code, order_id_used, status_code, transaction_status, received_at
         from webhook_events
        where provider = $1 and event_key = $2
        limit 1`,
      [cleanProvider, cleanKey],
    )) as Array<Record<string, unknown>>;
    const r = rows[0];
    if (!r) return null;
    return {
      provider: String(r.provider),
      event_key: String(r.event_key),
      order_code: String(r.order_code ?? ''),
      order_id_used: String(r.order_id_used ?? ''),
      status_code: String(r.status_code ?? ''),
      transaction_status: String(r.transaction_status ?? ''),
      received_at: new Date(String(r.received_at ?? Date.now())).toISOString(),
    };
  },

  /**
   * Catat event webhook yang sudah diproses. Mengembalikan `true` bila baru
   * tercatat, `false` bila event yang sama sudah ada (replay) atau input tidak
   * lengkap. Konflik primary key diabaikan atomik di Postgres.
   */
  async recordWebhookEvent(input: {
    provider: string;
    eventKey: string;
    orderCode: string;
    orderIdUsed?: string;
    statusCode?: string;
    transactionStatus?: string;
  }): Promise<boolean> {
    const cleanProvider = String(input.provider ?? '').trim();
    const cleanKey = String(input.eventKey ?? '').trim();
    const orderCode = normalizeCode(input.orderCode ?? '');
    if (!cleanProvider || !cleanKey || !orderCode) return false;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (!Array.isArray(store.webhookEvents)) store.webhookEvents = [];
      if (
        store.webhookEvents.some(
          (row) => row.provider === cleanProvider && row.event_key === cleanKey,
        )
      ) {
        return false;
      }
      store.webhookEvents.push({
        provider: cleanProvider,
        event_key: cleanKey,
        order_code: orderCode,
        order_id_used: String(input.orderIdUsed ?? ''),
        status_code: String(input.statusCode ?? ''),
        transaction_status: String(input.transactionStatus ?? ''),
        received_at: new Date().toISOString(),
      });
      writeLocalStore(store);
      return true;
    }
    const rows = (await sql.query(
      `insert into webhook_events
         (provider, event_key, order_code, order_id_used, status_code, transaction_status)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (provider, event_key) do nothing
       returning event_key`,
      [
        cleanProvider,
        cleanKey,
        orderCode,
        String(input.orderIdUsed ?? ''),
        String(input.statusCode ?? ''),
        String(input.transactionStatus ?? ''),
      ],
    )) as Array<{ event_key: string }>;
    return rows.length > 0;
  },

  async listWebhookEvents(limit = 50): Promise<WebhookEventRecord[]> {
    const max = Math.max(1, Math.min(200, Math.floor(limit)));
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const rows = Array.isArray(store.webhookEvents) ? store.webhookEvents : [];
      return [...rows]
        .sort((a, b) => String(b.received_at ?? '').localeCompare(String(a.received_at ?? '')))
        .slice(0, max);
    }
    const rows = (await sql.query(
      `select provider, event_key, order_code, order_id_used, status_code, transaction_status, received_at
       from webhook_events
       order by received_at desc
       limit $1`,
      [max],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      provider: String(row.provider ?? ''),
      event_key: String(row.event_key ?? ''),
      order_code: String(row.order_code ?? ''),
      order_id_used: String(row.order_id_used ?? ''),
      status_code: String(row.status_code ?? ''),
      transaction_status: String(row.transaction_status ?? ''),
      received_at: safeIso(row.received_at),
    }));
  },

  async settleMidtransOrder(
    orderCode: string,
    orderIdUsed: string,
  ): Promise<{ order: Order; newlySettled: boolean } | null> {
    const clean = normalizeCode(orderCode);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const order = store.orders.find((o) => o.code === clean);
      const payment = order && store.payments.find(
        (candidate) => candidate.order_code === clean && candidate.provider === 'midtrans' && candidate.order_id_used === orderIdUsed,
      );
      if (!order || !payment || payment.amount !== order.price || (payment.status !== 'pending' && payment.status !== 'paid')) return null;
      const newlySettled = !order.paid;
      const now = new Date().toISOString();
      if (newlySettled) {
        order.paid = true;
        order.payment_status = 'approved';
        order.updated_at = now;
      }
      payment.status = 'paid';
      writeLocalStore(store);
      return { order, newlySettled };
    }

    const settled = await sql.transaction(async (tx) => {
      const payments = (await tx.query(
        `update payments p set status = 'paid', paid_at = coalesce(paid_at, now())
         from orders o
         where p.order_id = o.id and o.code = $1
           and p.provider = 'midtrans' and p.status = 'pending' and p.amount = o.price
           and (p.reference = $2 or p.raw->>'order_id_used' = $2)
         returning p.order_id`,
        [clean, orderIdUsed],
      )) as Array<{ order_id: number }>;

      if (payments.length) {
        const rows = await tx.query(
          `update orders set paid = true, paid_at = coalesce(paid_at, now()),
             payment_status = 'approved', payment_method = 'midtrans', updated_at = now()
           where id = $1 and paid = false returning id`,
          [payments[0].order_id],
        );
        if (rows.length) return 'new' as const;
      }

      const existing = await tx.query(
        `select o.id from orders o
         join payments p on p.order_id = o.id
         where o.code = $1 and o.paid = true and p.provider = 'midtrans' and p.status = 'paid'
           and p.amount = o.price and (p.reference = $2 or p.raw->>'order_id_used' = $2)
         limit 1`,
        [clean, orderIdUsed],
      );
      return existing.length ? 'already' as const : null;
    });

    if (!settled) return null;
    const order = await this.getOrderByCode(clean);
    return order ? { order, newlySettled: settled === 'new' } : null;
  },

  async getOrCreateChatConversation(input: {
    customerWa: string;
    customerName: string;
    subject?: string;
  }): Promise<ChatConversationRecord> {
    const wa = normalizeWA(input.customerWa);
    if (!wa) throw new Error('Nomor WhatsApp tidak valid.');
    const rawName = String(input.customerName ?? '').trim().slice(0, 80);
    const name = isGenericChatName(rawName) ? '' : rawName;
    const subject = String(input.subject ?? '').trim().slice(0, 120);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      let conversation = store.chatConversations.find((item) => item.customer_wa === wa);
      const now = new Date().toISOString();
      if (!conversation) {
        const contactName = (store.waContacts ?? []).find((c) => c.wa === wa)?.display_name ?? '';
        conversation = {
          id: crypto.randomUUID(),
          customer_wa: wa,
          customer_name: name || contactName || rawName,
          subject,
          status: 'open',
          last_message_at: now,
          created_at: now,
          updated_at: now,
        };
        store.chatConversations.push(conversation);
      } else if (name && (isGenericChatName(conversation.customer_name) || conversation.customer_name !== name)) {
        conversation.customer_name = name;
        conversation.updated_at = now;
      } else if (isGenericChatName(conversation.customer_name)) {
        const contactName = (store.waContacts ?? []).find((c) => c.wa === wa)?.display_name ?? '';
        if (contactName && !isGenericChatName(contactName)) {
          conversation.customer_name = contactName;
          conversation.updated_at = now;
        }
      }
      for (const member of [
        { member_type: 'customer' as const, member_ref: wa },
        { member_type: 'studio' as const, member_ref: 'studio' },
      ]) {
        if (
          !store.chatMembers.some(
            (row) =>
              row.conversation_id === conversation!.id &&
              row.member_type === member.member_type &&
              row.member_ref === member.member_ref,
          )
        ) {
          store.chatMembers.push({
            conversation_id: conversation.id,
            ...member,
            last_read_at: now,
            joined_at: now,
          });
        }
      }
      writeLocalStore(store);
      return conversation;
    }

    const rows = (await sql.query(
      `insert into chat_conversations (id, customer_wa, customer_name, subject)
       values ($1, $2, $3, $4)
       on conflict (customer_wa) do update set
         customer_name = case
           when excluded.customer_name <> '' then excluded.customer_name
           else chat_conversations.customer_name
         end,
         subject = case when excluded.subject <> '' then excluded.subject else chat_conversations.subject end,
         updated_at = now()
       returning *`,
      [crypto.randomUUID(), wa, name, subject],
    )) as Array<Record<string, unknown>>;
    const conversation = mapChatConversationRow(rows[0] ?? {});
    await sql.query(
      `insert into chat_conversation_members (conversation_id, member_type, member_ref)
       values ($1, 'customer', $2), ($1, 'studio', 'studio')
       on conflict (conversation_id, member_type, member_ref) do nothing`,
      [conversation.id, wa],
    );
    return conversation;
  },

  async upsertWaContacts(
    contacts: Array<{
      wa: string;
      jid?: string;
      displayName?: string;
      fullName?: string;
      pushName?: string;
      businessName?: string;
      archived?: boolean;
    }>,
  ): Promise<{ upserted: number; namesRepaired: number }> {
    const cleanItems = contacts
      .map((item) => {
        const wa = normalizeWA(item.wa);
        if (!wa) return null;
        const fullName = isGenericChatName(item.fullName) ? '' : String(item.fullName ?? '').trim().slice(0, 80);
        const pushName = isGenericChatName(item.pushName) ? '' : String(item.pushName ?? '').trim().slice(0, 80);
        const businessName = isGenericChatName(item.businessName)
          ? ''
          : String(item.businessName ?? '').trim().slice(0, 80);
        const rawDisplay = isGenericChatName(item.displayName)
          ? ''
          : String(item.displayName ?? '').trim().slice(0, 80);
        const displayName = rawDisplay || fullName || businessName || pushName || '';
        return {
          wa,
          jid: String(item.jid ?? `${wa}@s.whatsapp.net`).trim().slice(0, 120),
          displayName,
          fullName,
          pushName,
          businessName,
          archived: Boolean(item.archived),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (cleanItems.length === 0) return { upserted: 0, namesRepaired: 0 };

    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const map = new Map((store.waContacts ?? []).map((c) => [c.wa, c]));
      const now = new Date().toISOString();
      let namesRepaired = 0;
      for (const item of cleanItems) {
        const prev = map.get(item.wa);
        const full_name = item.fullName || prev?.full_name || '';
        const push_name = item.pushName || prev?.push_name || '';
        const business_name = item.businessName || prev?.business_name || '';
        const display_name =
          full_name || item.displayName || business_name || push_name || prev?.display_name || '';
        map.set(item.wa, {
          wa: item.wa,
          jid: item.jid || prev?.jid || `${item.wa}@s.whatsapp.net`,
          display_name,
          full_name,
          push_name,
          business_name,
          archived: item.archived || Boolean(prev?.archived),
          updated_at: now,
        });
        if (display_name) {
          const conv = store.chatConversations.find((c) => c.customer_wa === item.wa);
          if (conv && isGenericChatName(conv.customer_name)) {
            conv.customer_name = display_name;
            conv.updated_at = now;
            namesRepaired += 1;
          }
        }
      }
      store.waContacts = [...map.values()];
      writeLocalStore(store);
      return { upserted: cleanItems.length, namesRepaired };
    }

    let namesRepaired = 0;
    for (const item of cleanItems) {
      await sql.query(
        `insert into wa_contacts (wa, jid, display_name, full_name, push_name, business_name, archived, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, now())
         on conflict (wa) do update set
           jid = case when excluded.jid <> '' then excluded.jid else wa_contacts.jid end,
           full_name = case when excluded.full_name <> '' then excluded.full_name else wa_contacts.full_name end,
           push_name = case when excluded.push_name <> '' then excluded.push_name else wa_contacts.push_name end,
           business_name = case when excluded.business_name <> '' then excluded.business_name else wa_contacts.business_name end,
           display_name = case
             when excluded.full_name <> '' then excluded.full_name
             when excluded.display_name <> '' and wa_contacts.full_name = '' then excluded.display_name
             when wa_contacts.display_name <> '' then wa_contacts.display_name
             else excluded.display_name
           end,
           archived = excluded.archived or wa_contacts.archived,
           updated_at = now()`,
        [
          item.wa,
          item.jid,
          item.displayName,
          item.fullName,
          item.pushName,
          item.businessName,
          item.archived,
        ],
      );
      if (item.displayName) {
        const updated = (await sql.query(
          `update chat_conversations
           set customer_name = $2, updated_at = now()
           where customer_wa = $1
             and (
               btrim(customer_name) = ''
               or lower(btrim(customer_name)) in ('pelanggan', 'pelanggan wa', 'tanpa nama', 'unknown', 'customer', 'kontak wa')
               or btrim(customer_name) ~ '^[+0-9 ()-]+$'
             )
           returning id`,
          [item.wa, item.displayName],
        )) as Array<{ id: unknown }>;
        namesRepaired += updated.length;
      }
    }
    return { upserted: cleanItems.length, namesRepaired };
  },

  async getWaContact(waInput: string): Promise<WaContactStoreRecord | null> {
    const wa = normalizeWA(waInput);
    if (!wa) return null;
    const sql = await getReadySql();
    if (!sql) {
      return (readLocalStore().waContacts ?? []).find((c) => c.wa === wa) ?? null;
    }
    const rows = (await sql.query('select * from wa_contacts where wa = $1 limit 1', [wa])) as Array<
      Record<string, unknown>
    >;
    return rows[0] ? mapWaContactRow(rows[0]) : null;
  },

  async listWaContacts(search = '', limit = 500): Promise<WaContactStoreRecord[]> {
    const max = Math.max(1, Math.min(1000, Math.floor(limit)));
    const q = String(search ?? '').trim().toLowerCase();
    const sql = await getReadySql();
    if (!sql) {
      const list = (readLocalStore().waContacts ?? []).filter((c) => {
        if (!q) return true;
        return (
          c.display_name.toLowerCase().includes(q) ||
          c.full_name.toLowerCase().includes(q) ||
          c.push_name.toLowerCase().includes(q) ||
          c.wa.includes(q.replace(/\D/g, '') || q)
        );
      });
      return list
        .sort((a, b) => (a.display_name || a.wa).localeCompare(b.display_name || b.wa, 'id-ID'))
        .slice(0, max);
    }
    const pattern = `%${q}%`;
    const rows = (await sql.query(
      `select * from wa_contacts
       where ($1 = '' or lower(display_name) like $2 or lower(full_name) like $2 or lower(push_name) like $2 or wa like $2)
       order by nullif(display_name, '') asc nulls last, wa asc
       limit $3`,
      [q, pattern, max],
    )) as Array<Record<string, unknown>>;
    return rows.map(mapWaContactRow);
  },

  async updateChatConversation(
    id: string,
    patch: { customerName?: string; status?: 'open' | 'closed'; subject?: string },
  ): Promise<ChatConversationRecord | null> {
    const cleanId = String(id ?? '').trim();
    if (!cleanId) return null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const conv = store.chatConversations.find((row) => row.id === cleanId);
      if (!conv) return null;
      if (patch.customerName !== undefined) {
        const nextName = String(patch.customerName).trim().slice(0, 80);
        if (nextName) conv.customer_name = nextName;
      }
      if (patch.status === 'open' || patch.status === 'closed') conv.status = patch.status;
      if (patch.subject !== undefined) conv.subject = String(patch.subject).trim().slice(0, 120);
      conv.updated_at = new Date().toISOString();
      writeLocalStore(store);
      return conv;
    }
    const existing = await this.getChatConversation(cleanId);
    if (!existing) return null;
    const nextName =
      patch.customerName !== undefined
        ? String(patch.customerName).trim().slice(0, 80) || existing.customer_name
        : existing.customer_name;
    const nextStatus =
      patch.status === 'open' || patch.status === 'closed' ? patch.status : existing.status;
    const nextSubject =
      patch.subject !== undefined
        ? String(patch.subject).trim().slice(0, 120)
        : existing.subject;
    const rows = (await sql.query(
      `update chat_conversations
       set customer_name = $2, status = $3, subject = $4, updated_at = now()
       where id::text = $1::text
       returning *`,
      [cleanId, nextName, nextStatus, nextSubject],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapChatConversationRow(rows[0]) : null;
  },

  async getChatConversation(id: string): Promise<ChatConversationRecord | null> {
    const clean = String(id ?? '').trim();
    if (!clean) return null;
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().chatConversations.find((row) => row.id === clean) ?? null;
    }
    const rows = (await sql.query('select * from chat_conversations where id::text = $1::text', [clean])) as Array<
      Record<string, unknown>
    >;
    return rows[0] ? mapChatConversationRow(rows[0]) : null;
  },

  async getChatUnreadCount(
    conversationId: string,
    viewer: ChatViewer,
  ): Promise<number> {
    const memberType = viewer.role === 'admin' ? 'studio' : 'customer';
    const sender = chatSenderFor(viewer);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const member = store.chatMembers.find(
        (row) =>
          row.conversation_id === conversationId &&
          row.member_type === memberType &&
          row.member_ref === viewer.ref,
      );
      const conversation = store.chatConversations.find((row) => row.id === conversationId);
      const since = member?.last_read_at ?? conversation?.created_at ?? '';
      return store.chatMessages.filter(
        (message) =>
          message.conversation_id === conversationId &&
          message.sender !== sender &&
          !(message.client_message_id ?? '').startsWith('ord-') &&
          message.created_at > since,
      ).length;
    }
    const rows = (await sql.query(
      `select count(*)::int as total
       from chat_messages m
       where m.conversation_id::text = $1::text
         and m.sender <> $2
         and (m.client_message_id is null or m.client_message_id not like 'ord-%')
         and m.created_at > coalesce(
           (select last_read_at from chat_conversation_members
            where conversation_id::text = $1::text and member_type = $3 and member_ref = $4),
           (select created_at from chat_conversations where id::text = $1::text)
         )`,
      [conversationId, sender, memberType, viewer.ref],
    )) as Array<{ total: number }>;
    return Number(rows[0]?.total ?? 0);
  },

  async getChatConversationSummary(
    id: string,
    viewer: ChatViewer,
  ): Promise<ChatConversation | null> {
    const conversation = await this.getChatConversation(id);
    if (!conversation) return null;
    const sql = await getReadySql();
    let lastMessage = '';
    let lastSender: ChatSender | null = null;
    if (!sql) {
      const messages = readLocalStore()
        .chatMessages.filter((message) => message.conversation_id === conversation.id)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
      const last = messages[messages.length - 1];
      lastMessage = chatLastMessageLabel(last?.body ?? '', last?.attachment ?? null);
      lastSender = last?.sender ?? null;
    } else {
      const rows = (await sql.query(
        `select body, sender, attachment_code, attachment_name from chat_messages
         where conversation_id::text = $1::text order by created_at desc, id desc limit 1`,
        [conversation.id],
      )) as Array<{ body: string; sender: string; attachment_code: string | null; attachment_name: string | null }>;
      lastMessage = chatLastMessageLabel(
        String(rows[0]?.body ?? ''),
        rows[0]?.attachment_code
          ? {
              code: String(rows[0].attachment_code),
              name: String(rows[0].attachment_name ?? 'lampiran'),
              mime: '',
              size: 0,
            }
          : null,
      );
      lastSender = rows[0]?.sender === 'studio' ? 'studio' : rows[0] ? 'customer' : null;
    }
    return {
      ...conversation,
      unread_count: await this.getChatUnreadCount(conversation.id, viewer),
      last_message: lastMessage,
      last_sender: lastSender,
    };
  },

  async listChatConversations(viewer: ChatViewer, limit = 100): Promise<ChatConversation[]> {
    const max = Math.max(1, Math.min(200, Math.floor(limit)));
    const memberType = viewer.role === 'admin' ? 'studio' : 'customer';
    const sender = chatSenderFor(viewer);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const chatMetaMap = new Map((store.waChatMeta ?? []).map((m) => [m.conversation_id, m] as const));
      const visible = store.chatConversations
        .filter((conversation) => viewer.role === 'admin' || conversation.customer_wa === viewer.ref)
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
        .slice(0, max);
      return visible.map((conversation) => {
        const messages = store.chatMessages
          .filter((message) => message.conversation_id === conversation.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
        const last = messages[messages.length - 1];
        const member = store.chatMembers.find(
          (row) =>
            row.conversation_id === conversation.id &&
            row.member_type === memberType &&
            row.member_ref === viewer.ref,
        );
        const peerMember =
          viewer.role === 'admin'
            ? store.chatMembers.find(
                (row) =>
                  row.conversation_id === conversation.id &&
                  row.member_type === 'customer',
              )
            : undefined;
        const lastCustMsgAt =
          viewer.role === 'admin'
            ? [...messages].reverse().find((m) => m.sender === 'customer')?.created_at ?? null
            : null;
        const effectivePeerRead =
          peerMember?.last_read_at && lastCustMsgAt
            ? peerMember.last_read_at >= lastCustMsgAt
              ? peerMember.last_read_at
              : lastCustMsgAt
            : peerMember?.last_read_at ?? lastCustMsgAt;
        const since = member?.last_read_at ?? conversation.created_at;
        const meta = viewer.role === 'admin' ? chatMetaMap.get(conversation.id) : undefined;
        let recentPhotos = 0;
        let recentVideos = 0;
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          const att = messages[i].attachment;
          if (!att) break;
          const mime = String(att.mime ?? '').toLowerCase();
          const fname = String(att.name ?? '').toLowerCase();
          if (mime === 'image/webp' && /stiker|sticker/i.test(fname)) break;
          if (mime.startsWith('image/') || /\.(jpe?g|png|gif|bmp|heic|avif)$/i.test(fname)) {
            recentPhotos += 1;
          } else if (mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|3gp)$/i.test(fname)) {
            recentVideos += 1;
          } else {
            break;
          }
        }
        return {
          ...conversation,
          unread_count: messages.filter(
            (message) =>
              message.sender !== sender &&
              !(message.client_message_id ?? '').startsWith('ord-') &&
              message.created_at > since,
          ).length,
          last_message: chatLastMessageLabel(last?.body ?? '', last?.attachment ?? null),
          last_sender: last?.sender ?? null,
          last_sender_name: last?.sender_name ?? null,
          ...(recentPhotos + recentVideos >= 2
            ? { recent_media_photos: recentPhotos, recent_media_videos: recentVideos }
            : {}),
          ...(effectivePeerRead ? { peer_last_read_at: effectivePeerRead } : {}),
          ...(meta
            ? {
                archived: meta.archived,
                muted_until: meta.muted_until,
                pinned: meta.pinned,
                assigned_to: meta.assigned_to,
                manual_unread: meta.manual_unread,
                favorite: meta.favorite,
                list_label: meta.list_label,
              }
            : {}),
        };
      });
    }

    const rows = (await sql.query(
      `select c.*,
         coalesce((
           select count(*) from chat_messages m
           where m.conversation_id::text = c.id::text
             and m.sender <> $1
             and (m.client_message_id is null or m.client_message_id not like 'ord-%')
             and m.created_at > coalesce((
               select mem.last_read_at from chat_conversation_members mem
               where mem.conversation_id = c.id and mem.member_type = $2 and mem.member_ref = $3
             ), c.created_at)
         ), 0)::int as unread_count,
         coalesce(lm.body, '') as last_message,
         coalesce(lm.attachment_code, '') as last_attachment_code,
         coalesce(lm.attachment_name, '') as last_attachment_name,
         lm.sender as last_sender
       from chat_conversations c
       left join lateral (
         select body, sender, attachment_code, attachment_name from chat_messages
         where conversation_id::text = c.id::text order by created_at desc, id desc limit 1
       ) lm on true
       where ($4 = '' or c.customer_wa = $4)
       order by c.last_message_at desc
       limit $5`,
      [sender, memberType, viewer.ref, viewer.role === 'customer' ? viewer.ref : '', max],
    )) as Array<Record<string, unknown>>;
    let chatMetaMap = new Map<string, WaChatMetaStoreRecord>();
    const peerReadMap = new Map<string, string>();
    const trailingMediaMap = new Map<string, { photos: number; videos: number }>();
    const lastSenderNameMap = new Map<string, string>();
    if (viewer.role === 'admin' && rows.length > 0) {
      const convIds = rows.map((r) => String(r.id ?? '')).filter(Boolean);
      const [metaRes, peerRes, mediaRes] = await Promise.all([
        sql
          .query('select * from wa_chat_meta where conversation_id = any($1::text[])', [convIds])
          .catch(() => [] as Array<Record<string, unknown>>),
        sql
          .query(
            `select conversation_id::text as cid, max(last_read_at) as ts
             from chat_conversation_members
             where member_type = 'customer' and conversation_id::text = any($1::text[])
             group by conversation_id
             union all
             select conversation_id::text as cid, max(created_at) as ts
             from chat_messages
             where sender = 'customer' and conversation_id::text = any($1::text[])
             group by conversation_id`,
            [convIds],
          )
          .catch(() => [] as Array<{ cid: unknown; ts: unknown }>),
        sql
          .query(
            `select cid, rn, sender_name, attachment_mime, attachment_name from (
               select
                 conversation_id::text as cid,
                 coalesce(sender_name, '') as sender_name,
                 coalesce(attachment_mime, '') as attachment_mime,
                 coalesce(attachment_name, '') as attachment_name,
                 row_number() over (partition by conversation_id order by created_at desc, id desc) as rn
               from chat_messages
               where conversation_id::text = any($1::text[])
             ) ranked
             where rn <= 30
             order by cid, rn asc`,
            [convIds],
          )
          .catch(
            () =>
              [] as Array<{
                cid: unknown;
                rn?: unknown;
                sender_name?: unknown;
                attachment_mime: unknown;
                attachment_name: unknown;
              }>,
          ),
      ]);
      const stoppedCids = new Set<string>();
      for (const mr of mediaRes as Array<{
        cid: unknown;
        rn?: unknown;
        sender_name?: unknown;
        attachment_mime: unknown;
        attachment_name: unknown;
      }>) {
        const cid = String(mr.cid ?? '');
        if (!cid) continue;
        if (Number(mr.rn ?? 0) === 1 && mr.sender_name) {
          const sn = String(mr.sender_name).trim();
          if (sn) lastSenderNameMap.set(cid, sn);
        }
        if (stoppedCids.has(cid)) continue;
        const mime = String(mr.attachment_mime ?? '').toLowerCase();
        const fname = String(mr.attachment_name ?? '').toLowerCase();
        if (!mime && !fname) {
          stoppedCids.add(cid);
          continue;
        }
        if (mime === 'image/webp' && /stiker|sticker/i.test(fname)) {
          stoppedCids.add(cid);
          continue;
        }
        const entry = trailingMediaMap.get(cid) ?? { photos: 0, videos: 0 };
        if (mime.startsWith('image/') || /\.(jpe?g|png|gif|bmp|heic|avif)$/i.test(fname)) {
          entry.photos += 1;
          trailingMediaMap.set(cid, entry);
        } else if (mime.startsWith('video/') || /\.(mp4|mov|webm|mkv|3gp)$/i.test(fname)) {
          entry.videos += 1;
          trailingMediaMap.set(cid, entry);
        } else {
          stoppedCids.add(cid);
        }
      }
      chatMetaMap = new Map(
        (metaRes as Array<Record<string, unknown>>).map((m) => {
          const parsed = mapWaChatMetaRow(m);
          return [parsed.conversation_id, parsed] as const;
        }),
      );
      for (const p of peerRes as Array<{ cid: unknown; ts: unknown }>) {
        if (!p.ts) continue;
        const cid = String(p.cid);
        const iso = safeIso(p.ts);
        const prev = peerReadMap.get(cid);
        if (!prev || iso > prev) peerReadMap.set(cid, iso);
      }
    }
    return rows.map((row) => {
      const convId = String(row.id ?? '');
      const meta = viewer.role === 'admin' ? chatMetaMap.get(convId) : undefined;
      const peerLastReadAt = viewer.role === 'admin' ? peerReadMap.get(convId) ?? null : null;
      const mediaCounts = trailingMediaMap.get(convId);
      return {
        ...mapChatConversationRow(row),
        unread_count: Number(row.unread_count ?? 0),
        last_message: chatLastMessageLabel(
          String(row.last_message ?? ''),
          String(row.last_attachment_code ?? '')
            ? {
                code: String(row.last_attachment_code),
                name: String(row.last_attachment_name ?? 'lampiran'),
                mime: '',
                size: 0,
              }
            : null,
        ),
        last_sender: row.last_sender === 'studio' ? 'studio' : row.last_sender ? 'customer' : null,
        last_sender_name: lastSenderNameMap.get(convId) ?? null,
        ...(mediaCounts && mediaCounts.photos + mediaCounts.videos >= 2
          ? {
              recent_media_photos: mediaCounts.photos,
              recent_media_videos: mediaCounts.videos,
            }
          : {}),
        ...(peerLastReadAt ? { peer_last_read_at: peerLastReadAt } : {}),
        ...(meta
          ? {
              archived: meta.archived,
              muted_until: meta.muted_until,
              pinned: meta.pinned,
              assigned_to: meta.assigned_to,
              manual_unread: meta.manual_unread,
              favorite: meta.favorite,
              list_label: meta.list_label,
            }
          : {}),
      };
    });
  },

  async updateWaPresence(
    waInput: string,
    presenceState: string,
    lastSeenAt: string | null = null,
  ): Promise<void> {
    const wa = normalizeWA(waInput);
    if (!wa) return;
    const state = String(presenceState ?? '').trim().slice(0, 32);
    const seenIso = lastSeenAt ? safeIso(lastSeenAt) : new Date().toISOString();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const list = store.waContacts ?? [];
      const existing = list.find((c) => c.wa === wa);
      const now = new Date().toISOString();
      if (existing) {
        existing.presence_state = state;
        existing.presence_updated_at = now;
        if (lastSeenAt || state === 'available' || state === 'composing' || state === 'recording') {
          existing.last_seen_at = seenIso;
        }
        existing.updated_at = now;
      } else {
        list.push({
          wa,
          jid: `${wa}@s.whatsapp.net`,
          display_name: '',
          full_name: '',
          push_name: '',
          business_name: '',
          archived: false,
          last_seen_at: seenIso,
          presence_state: state,
          presence_updated_at: now,
          updated_at: now,
        });
      }
      store.waContacts = list;
      writeLocalStore(store);
      return;
    }
    await sql.query(
      `insert into wa_contacts (wa, jid, presence_state, presence_updated_at, last_seen_at, updated_at)
       values ($1, $2, $3, now(), $4::timestamptz, now())
       on conflict (wa) do update set
         presence_state = excluded.presence_state,
         presence_updated_at = now(),
         last_seen_at = case
           when $4::timestamptz is not null then greatest(coalesce(wa_contacts.last_seen_at, $4::timestamptz), $4::timestamptz)
           else wa_contacts.last_seen_at
         end,
         updated_at = now()`,
      [wa, `${wa}@s.whatsapp.net`, state, lastSeenAt || (state === 'available' || state === 'composing' || state === 'recording' ? seenIso : null)],
    );
  },

  async getPeerLastReadAt(conversationId: string, viewer: ChatViewer): Promise<string | null> {
    const peerType = viewer.role === 'admin' ? 'customer' : 'studio';
    const peerSender = viewer.role === 'admin' ? 'customer' : 'studio';
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const member = store.chatMembers.find(
        (m) => m.conversation_id === conversationId && m.member_type === peerType,
      );
      const lastPeerMsg = store.chatMessages
        .filter((m) => m.conversation_id === conversationId && m.sender === peerSender)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
      const a = member?.last_read_at ?? null;
      const b = lastPeerMsg?.created_at ?? null;
      if (a && b) return a >= b ? a : b;
      return a ?? b;
    }
    const rows = (await sql.query(
      `select max(ts) as last_read_at from (
         select max(last_read_at) as ts from chat_conversation_members
         where conversation_id::text = $1::text and member_type = $2
         union all
         select max(created_at) as ts from chat_messages
         where conversation_id::text = $1::text and sender = $3
       ) t`,
      [conversationId, peerType, peerSender],
    )) as Array<{ last_read_at: unknown }>;
    return rows[0]?.last_read_at ? safeIso(rows[0].last_read_at) : null;
  },

  async getMessageMetaMap(conversationId: string): Promise<Map<string, WaMessageMetaStoreRecord>> {
    const sql = await getReadySql();
    if (!sql) {
      const list = (readLocalStore().waMessageMeta ?? []).filter(
        (m) => m.conversation_id === conversationId,
      );
      return new Map(list.map((m) => [m.message_id, m] as const));
    }
    const rows = (await sql.query(
      `select * from wa_message_meta where conversation_id = $1`,
      [conversationId],
    )) as Array<Record<string, unknown>>;
    return new Map(rows.map((r) => {
      const m = mapWaMessageMetaRow(r);
      return [m.message_id, m] as const;
    }));
  },

  async upsertMessageMeta(patch: {
    messageId: string;
    conversationId: string;
    waMessageId?: string;
    starred?: boolean;
    pinned?: boolean;
    reaction?: string;
    receiptStatus?: '' | 'sent' | 'delivered' | 'read';
    receiptAt?: string | null;
  }): Promise<WaMessageMetaStoreRecord> {
    const messageId = String(patch.messageId ?? '').trim();
    const conversationId = String(patch.conversationId ?? '').trim();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const list = store.waMessageMeta ?? [];
      let row = list.find((m) => m.message_id === messageId);
      const now = new Date().toISOString();
      if (!row) {
        row = {
          message_id: messageId,
          conversation_id: conversationId,
          wa_message_id: patch.waMessageId ?? '',
          starred: Boolean(patch.starred),
          pinned: Boolean(patch.pinned),
          reaction: patch.reaction ?? '',
          receipt_status: patch.receiptStatus ?? '',
          receipt_at: patch.receiptAt ?? null,
          updated_at: now,
        };
        list.push(row);
      } else {
        if (patch.waMessageId !== undefined) row.wa_message_id = patch.waMessageId;
        if (patch.starred !== undefined) row.starred = patch.starred;
        if (patch.pinned !== undefined) row.pinned = patch.pinned;
        if (patch.reaction !== undefined) row.reaction = patch.reaction;
        if (
          patch.receiptStatus !== undefined &&
          receiptRank(patch.receiptStatus) >= receiptRank(row.receipt_status)
        ) {
          row.receipt_status = patch.receiptStatus;
          row.receipt_at = patch.receiptAt ?? now;
        }
        row.updated_at = now;
      }
      store.waMessageMeta = list;
      writeLocalStore(store);
      return row;
    }

    const existingRows = (await sql.query(
      'select * from wa_message_meta where message_id = $1 limit 1',
      [messageId],
    )) as Array<Record<string, unknown>>;
    const prev = existingRows[0] ? mapWaMessageMetaRow(existingRows[0]) : null;
    const nextWaId = patch.waMessageId !== undefined ? patch.waMessageId : prev?.wa_message_id ?? '';
    const nextStarred = patch.starred !== undefined ? patch.starred : prev?.starred ?? false;
    const nextPinned = patch.pinned !== undefined ? patch.pinned : prev?.pinned ?? false;
    const nextReaction = patch.reaction !== undefined ? patch.reaction : prev?.reaction ?? '';
    const nextStatus =
      patch.receiptStatus !== undefined &&
      receiptRank(patch.receiptStatus) >= receiptRank(prev?.receipt_status ?? '')
        ? patch.receiptStatus
        : prev?.receipt_status ?? '';
    const nextReceiptAt =
      patch.receiptStatus !== undefined &&
      receiptRank(patch.receiptStatus) >= receiptRank(prev?.receipt_status ?? '')
        ? patch.receiptAt ?? new Date().toISOString()
        : prev?.receipt_at ?? null;
    const rows = (await sql.query(
      `insert into wa_message_meta
         (message_id, conversation_id, wa_message_id, starred, pinned, reaction, receipt_status, receipt_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, now())
       on conflict (message_id) do update set
         wa_message_id = excluded.wa_message_id,
         starred = excluded.starred,
         pinned = excluded.pinned,
         reaction = excluded.reaction,
         receipt_status = excluded.receipt_status,
         receipt_at = excluded.receipt_at,
         updated_at = now()
       returning *`,
      [messageId, conversationId, nextWaId, nextStarred, nextPinned, nextReaction, nextStatus, nextReceiptAt],
    )) as Array<Record<string, unknown>>;
    return mapWaMessageMetaRow(rows[0] ?? {});
  },

  async applyWaReceipt(
    waInput: string,
    waMessageIds: string[],
    status: 'sent' | 'delivered' | 'read',
    timestampIso?: string | null,
  ): Promise<number> {
    const wa = normalizeWA(waInput);
    const ts = timestampIso ? safeIso(timestampIso) : new Date().toISOString();
    const targetReceipt = await bloodWaReceiptCode(
      receiptStatusToBloodCode(status),
      false,
      waMessageIds.length > 0,
      false,
    );
    const clientIds = waMessageIds
      .map((id) => `wa-${String(id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 72)}`)
      .filter((id) => id.length >= 4);
    const sql = await getReadySql();
    let updated = 0;
    if (!sql) {
      const store = readLocalStore();
      const conv = wa ? store.chatConversations.find((c) => c.customer_wa === wa) : undefined;
      for (const m of store.chatMessages) {
        if (!clientIds.includes(m.client_message_id ?? '') && !(conv && m.conversation_id === conv.id && status === 'read' && m.sender === 'studio' && m.created_at <= ts)) {
          continue;
        }
        const metaList = store.waMessageMeta ?? [];
        let meta = metaList.find((x) => x.message_id === m.id);
        if (!meta) {
          meta = {
            message_id: m.id,
            conversation_id: m.conversation_id,
            wa_message_id: (m.client_message_id ?? '').replace(/^wa-/, ''),
            starred: false,
            pinned: false,
            reaction: '',
            receipt_status: status,
            receipt_at: ts,
            updated_at: ts,
          };
          metaList.push(meta);
          store.waMessageMeta = metaList;
          updated += 1;
        } else {
          const transition = await bloodWaReceiptTransitionAllowed(
            receiptStatusToBloodCode(meta.receipt_status),
            targetReceipt.code,
          );
          if (transition.allowed) {
            meta.receipt_status = status;
            meta.receipt_at = ts;
            meta.updated_at = ts;
            updated += 1;
          }
        }
      }
      if (status === 'read' && conv) {
        const mem = store.chatMembers.find(
          (row) => row.conversation_id === conv.id && row.member_type === 'customer' && row.member_ref === wa,
        );
        if (mem && ts > mem.last_read_at) mem.last_read_at = ts;
      }
      writeLocalStore(store);
      if (wa && status === 'read') await this.updateWaPresence(wa, '', ts);
      return updated;
    }

    const rawIds = waMessageIds.map((id) => String(id ?? '').trim()).filter(Boolean);
    if (clientIds.length > 0) {
      const rows = (await sql.query(
        `select id, conversation_id, client_message_id from chat_messages
         where client_message_id = any($1::text[])`,
        [clientIds],
      )) as Array<{ id: unknown; conversation_id: unknown; client_message_id: unknown }>;
      for (const r of rows) {
        const prevRows = (await sql.query(
          'select receipt_status from wa_message_meta where message_id = $1 limit 1',
          [String(r.id)],
        )) as Array<{ receipt_status?: unknown }>;
        const transition = await bloodWaReceiptTransitionAllowed(
          receiptStatusToBloodCode(String(prevRows[0]?.receipt_status ?? '')),
          targetReceipt.code,
        );
        if (!transition.allowed) continue;
        await this.upsertMessageMeta({
          messageId: String(r.id),
          conversationId: String(r.conversation_id),
          waMessageId: String(r.client_message_id ?? '').replace(/^wa-/, ''),
          receiptStatus: status,
          receiptAt: ts,
        });
        updated += 1;
      }
    }
    if (rawIds.length > 0) {
      try {
        const metaMatches = (await sql.query(
          `select message_id, conversation_id, wa_message_id, receipt_status from wa_message_meta
           where wa_message_id = any($1::text[])`,
          [rawIds],
        )) as Array<{
          message_id: unknown;
          conversation_id: unknown;
          wa_message_id: unknown;
          receipt_status?: unknown;
        }>;
        for (const r of metaMatches) {
          const transition = await bloodWaReceiptTransitionAllowed(
            receiptStatusToBloodCode(String(r.receipt_status ?? '')),
            targetReceipt.code,
          );
          if (!transition.allowed) continue;
          await this.upsertMessageMeta({
            messageId: String(r.message_id),
            conversationId: String(r.conversation_id),
            waMessageId: String(r.wa_message_id),
            receiptStatus: status,
            receiptAt: ts,
          });
          updated += 1;
        }
      } catch {
        // Abaikan bila wa_message_meta belum ada di skema migrasi lama.
      }
    }
    if (status === 'read' && wa) {
      await sql.query(
        `update chat_conversation_members m
         set last_read_at = greatest(m.last_read_at, $2::timestamptz)
         from chat_conversations c
         where m.conversation_id = c.id
           and c.customer_wa = $1
           and m.member_type = 'customer'`,
        [wa, ts],
      );
      await this.updateWaPresence(wa, '', ts);
    }
    return updated;
  },

  async upsertWaStatus(input: {
    id: string;
    authorWa: string;
    authorName: string;
    isOwn: boolean;
    mediaKind: 'text' | 'image' | 'video' | 'audio';
    body: string;
    bgColor?: string;
    textColor?: string;
    mediaUrl?: string;
    mediaMime?: string;
    mediaData?: string | null;
    createdAt?: string | null;
    expiresAt?: string | null;
  }): Promise<WaStatusStoreRecord> {
    const id = String(input.id ?? '').trim().slice(0, 120);
    const createdAt = input.createdAt ? safeIso(input.createdAt) : new Date().toISOString();
    const expiresAt = input.expiresAt
      ? safeIso(input.expiresAt)
      : new Date(new Date(createdAt).getTime() + 86_400_000).toISOString();
    const record: WaStatusStoreRecord = {
      id,
      author_wa: normalizeWA(input.authorWa) || String(input.authorWa ?? '').trim(),
      author_name: String(input.authorName ?? '').trim().slice(0, 80),
      is_own: Boolean(input.isOwn),
      media_kind: input.mediaKind,
      body: String(input.body ?? '').slice(0, 2000),
      bg_color: /^#[0-9a-fA-F]{6}$/.test(input.bgColor ?? '') ? input.bgColor! : '#111b21',
      text_color: /^#[0-9a-fA-F]{6}$/.test(input.textColor ?? '') ? input.textColor! : '#ffffff',
      media_url: String(input.mediaUrl ?? '').slice(0, 500),
      media_mime: String(input.mediaMime ?? '').slice(0, 120),
      media_data: input.mediaData ?? null,
      viewers: [],
      created_at: createdAt,
      expires_at: expiresAt,
    };
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const list = Array.isArray(store.waStatuses) ? [...store.waStatuses] : [];
      const idx = list.findIndex((s) => s.id === id);
      if (idx >= 0) {
        record.viewers = list[idx].viewers ?? [];
        list[idx] = record;
      } else {
        list.unshift(record);
      }
      store.waStatuses = list.slice(0, 200);
      writeLocalStore(store);
      return record;
    }
    const rows = (await sql.query(
      `insert into wa_statuses
         (id, author_wa, author_name, is_own, media_kind, body, bg_color, text_color, media_url, media_mime, media_data, created_at, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::timestamptz, $13::timestamptz)
       on conflict (id) do update set
         author_name = case when excluded.author_name <> '' then excluded.author_name else wa_statuses.author_name end,
         body = excluded.body,
         bg_color = excluded.bg_color,
         text_color = excluded.text_color,
         media_url = case when excluded.media_url <> '' then excluded.media_url else wa_statuses.media_url end,
         media_mime = case when excluded.media_mime <> '' then excluded.media_mime else wa_statuses.media_mime end,
         media_data = coalesce(excluded.media_data, wa_statuses.media_data)
       returning *`,
      [
        record.id,
        record.author_wa,
        record.author_name,
        record.is_own,
        record.media_kind,
        record.body,
        record.bg_color,
        record.text_color,
        record.media_url,
        record.media_mime,
        record.media_data,
        record.created_at,
        record.expires_at,
      ],
    )) as Array<Record<string, unknown>>;
    return mapWaStatusRow(rows[0] ?? {});
  },

  async listWaStatuses(): Promise<WaStatusStoreRecord[]> {
    const nowIso = new Date().toISOString();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      return (store.waStatuses ?? [])
        .filter((s) => s.expires_at > nowIso)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    }
    const rows = (await sql.query(
      `select * from wa_statuses
       where expires_at > now()
       order by created_at desc
       limit 200`,
    )) as Array<Record<string, unknown>>;
    return rows.map(mapWaStatusRow);
  },

  async getWaStatus(id: string): Promise<WaStatusStoreRecord | null> {
    const cleanId = String(id ?? '').trim();
    if (!cleanId) return null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      return (store.waStatuses ?? []).find((s) => s.id === cleanId) ?? null;
    }
    const rows = (await sql.query(
      'select * from wa_statuses where id = $1 limit 1',
      [cleanId],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapWaStatusRow(rows[0]) : null;
  },

  async deleteWaStatus(id: string): Promise<boolean> {
    const cleanId = String(id ?? '').trim();
    if (!cleanId) return false;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = (store.waStatuses ?? []).length;
      store.waStatuses = (store.waStatuses ?? []).filter((s) => s.id !== cleanId);
      writeLocalStore(store);
      return store.waStatuses.length < before;
    }
    const rows = (await sql.query(
      'delete from wa_statuses where id = $1 returning id',
      [cleanId],
    )) as Array<Record<string, unknown>>;
    return rows.length > 0;
  },

  async recordWaStatusView(
    statusId: string,
    viewer: { wa: string; name?: string; viewedAt?: string | null },
  ): Promise<boolean> {
    const cleanId = String(statusId ?? '').trim();
    const wa = normalizeWA(viewer.wa);
    if (!cleanId || !wa) return false;
    const viewedAt = viewer.viewedAt ? safeIso(viewer.viewedAt) : new Date().toISOString();
    const name = String(viewer.name ?? '').trim().slice(0, 80);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const target = (store.waStatuses ?? []).find((s) => s.id === cleanId);
      if (!target) return false;
      const viewers = Array.isArray(target.viewers) ? [...target.viewers] : [];
      const existing = viewers.find((v) => v.wa === wa);
      if (existing) {
        if (name && !existing.name) existing.name = name;
        existing.viewed_at = viewedAt;
      } else {
        viewers.push({ wa, name, viewed_at: viewedAt });
      }
      target.viewers = viewers;
      writeLocalStore(store);
      return true;
    }
    const current = await this.getWaStatus(cleanId);
    if (!current) return false;
    const viewers = [...current.viewers];
    const existing = viewers.find((v) => v.wa === wa);
    if (existing) {
      if (name && !existing.name) existing.name = name;
      existing.viewed_at = viewedAt;
    } else {
      viewers.push({ wa, name, viewed_at: viewedAt });
    }
    await sql.query(
      'update wa_statuses set viewers_json = $2::jsonb where id = $1',
      [cleanId, JSON.stringify(viewers)],
    );
    return true;
  },

  async editChatMessage(
    conversationId: string,
    messageId: string,
    body: string,
  ): Promise<ChatMessageRecord | null> {
    const cleanBody = normalizeMessageBody(body).slice(0, MESSAGE_BODY_MAX);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const msg = store.chatMessages.find(
        (m) => m.id === messageId && m.conversation_id === conversationId,
      );
      if (!msg || msg.deleted_at) return null;
      msg.body = cleanBody;
      msg.edited_at = new Date().toISOString();
      writeLocalStore(store);
      return msg;
    }
    const rows = (await sql.query(
      `update chat_messages
       set body = $3, edited_at = now()
       where conversation_id::text = $1::text and id::text = $2::text and deleted_at is null
       returning *`,
      [conversationId, messageId, cleanBody],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapChatMessageRow(rows[0]) : null;
  },

  async deleteChatMessage(
    conversationId: string,
    messageId: string,
  ): Promise<ChatMessageRecord | null> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const msg = store.chatMessages.find(
        (m) => m.id === messageId && m.conversation_id === conversationId,
      );
      if (!msg) return null;
      msg.deleted_at = new Date().toISOString();
      msg.body = '';
      msg.attachment = null;
      writeLocalStore(store);
      return msg;
    }
    const rows = (await sql.query(
      `update chat_messages
       set deleted_at = now(), body = '', attachment_code = null, attachment_name = null, attachment_mime = null, attachment_size = null
       where conversation_id::text = $1::text and id::text = $2::text
       returning *`,
      [conversationId, messageId],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapChatMessageRow(rows[0]) : null;
  },

  async getChatMessageById(
    conversationId: string,
    messageId: string,
  ): Promise<ChatMessageRecord | null> {
    const sql = await getReadySql();
    if (!sql) {
      return (
        readLocalStore().chatMessages.find(
          (m) => m.id === messageId && m.conversation_id === conversationId,
        ) ?? null
      );
    }
    const rows = (await sql.query(
      `select * from chat_messages where conversation_id::text = $1::text and id::text = $2::text limit 1`,
      [conversationId, messageId],
    )) as Array<Record<string, unknown>>;
    return rows[0] ? mapChatMessageRow(rows[0]) : null;
  },

  async backfillChatMessageAttachment(
    conversationId: string,
    clientMessageId: string,
    attachment: ChatMessageAttachmentRecord,
  ): Promise<boolean> {
    if (!clientMessageId || !attachment?.code) return false;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const target = store.chatMessages.find(
        (m) =>
          m.conversation_id === conversationId &&
          m.client_message_id === clientMessageId &&
          !m.attachment,
      );
      if (!target) return false;
      target.attachment = attachment;
      writeLocalStore(store);
      return true;
    }
    const rows = (await sql.query(
      `update chat_messages
       set attachment_code = $3, attachment_name = $4, attachment_mime = $5, attachment_size = $6
       where conversation_id::text = $1::text
         and client_message_id = $2
         and attachment_code is null
       returning id`,
      [
        conversationId,
        clientMessageId,
        attachment.code.slice(0, 64),
        attachment.name.slice(0, 160),
        attachment.mime.slice(0, 120),
        Math.max(0, Math.floor(Number(attachment.size) || 0)),
      ],
    )) as Array<{ id: unknown }>;
    return rows.length > 0;
  },

  async listChatMessages(
    conversationId: string,
    viewer: ChatViewer,
    options: { beforeId?: string | null; limit?: number } = {},
  ): Promise<ChatMessagePage | null> {
    const conversation = await this.getChatConversationSummary(conversationId, viewer);
    if (!conversation) return null;
    const max = Math.max(1, Math.min(60, Math.floor(options.limit ?? 30)));
    const before = String(options.beforeId ?? '').trim();
    const metaMap = await this.getMessageMetaMap(conversationId).catch(
      () => new Map<string, WaMessageMetaStoreRecord>(),
    );
    const enrichMsg = (m: ChatMessageRecord): ChatMessageRecord => {
      const meta = metaMap.get(m.id);
      if (!meta) return m;
      return {
        ...m,
        starred: meta.starred,
        pinned: meta.pinned,
        reaction: meta.reaction || undefined,
        receipt_status: meta.receipt_status || undefined,
        receipt_at: meta.receipt_at,
      };
    };
    const peerLastReadAt = await this.getPeerLastReadAt(conversationId, viewer).catch(() => null);
    const enrichedConversation: ChatConversation = {
      ...conversation,
      peer_last_read_at: peerLastReadAt,
    };
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const ordered = store.chatMessages
        .filter((message) => message.conversation_id === conversationId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
      const endIndex = before ? ordered.findIndex((message) => message.id === before) : ordered.length;
      const cutoff = endIndex < 0 ? ordered.length : endIndex;
      const start = Math.max(0, cutoff - max);
      const messages = ordered.slice(start, cutoff).map(enrichMsg);
      return {
        conversation: enrichedConversation,
        messages,
        next_cursor: start > 0 ? messages[0]?.id ?? null : null,
        has_more: start > 0,
      };
    }

    const beforeNumeric = /^\d+$/.test(before) ? before : null;
    const rows = (await sql.query(
      `select * from chat_messages
       where conversation_id::text = $1::text and ($2::bigint is null or id < $2::bigint)
       order by created_at desc, id desc limit $3`,
      [conversationId, beforeNumeric, max + 1],
    )) as Array<Record<string, unknown>>;
    const hasMore = rows.length > max;
    const selected = rows.slice(0, max).reverse();
    const messages = selected.map((row) => enrichMsg(mapChatMessageRow(row)));
    return {
      conversation: enrichedConversation,
      messages,
      next_cursor: hasMore ? messages[0]?.id ?? null : null,
      has_more: hasMore,
    };
  },

  async createChatMessage(input: {
    conversationId: string;
    sender: ChatSender;
    senderName: string;
    body: string;
    clientMessageId?: string | null;
    attachment?: ChatMessageAttachmentRecord | null;
    createdAt?: string | null;
  }): Promise<{ message: ChatMessageRecord; created: boolean }> {
    const body = normalizeMessageBody(input.body).slice(0, MESSAGE_BODY_MAX);
    const clientMessageId = String(input.clientMessageId ?? '').trim().slice(0, 80) || null;
    const requestedCreatedAt = input.createdAt ? safeIso(input.createdAt) : null;
    const attachment =
      input.attachment && input.attachment.code
        ? {
            code: String(input.attachment.code).slice(0, 64),
            name: String(input.attachment.name ?? 'lampiran').slice(0, 160),
            mime: String(input.attachment.mime ?? 'application/octet-stream').slice(0, 120),
            size: Math.max(0, Math.floor(Number(input.attachment.size ?? 0) || 0)),
          }
        : null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (clientMessageId) {
        const existing = store.chatMessages.find(
          (message) =>
            message.conversation_id === input.conversationId &&
            message.client_message_id === clientMessageId,
        );
        if (existing) return { message: existing, created: false };
      }
      const now = requestedCreatedAt || new Date().toISOString();
      const message: ChatMessageRecord = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        conversation_id: input.conversationId,
        sender: input.sender,
        sender_name: String(input.senderName ?? '').trim().slice(0, 80),
        body,
        client_message_id: clientMessageId,
        created_at: now,
        attachment,
      };
      store.chatMessages = [...store.chatMessages, message].slice(-20_000);
      const conversation = store.chatConversations.find(
        (row) => row.id === input.conversationId,
      );
      if (conversation && (!requestedCreatedAt || now >= conversation.last_message_at)) {
        conversation.last_message_at = now;
        conversation.updated_at = new Date().toISOString();
      }
      writeLocalStore(store);
      return { message, created: true };
    }

    return sql.transaction(async (tx) => {
      const rows = requestedCreatedAt
        ? ((await tx.query(
            `insert into chat_messages
               (conversation_id, sender, sender_name, body, client_message_id,
                attachment_code, attachment_name, attachment_mime, attachment_size, created_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz)
             on conflict (conversation_id, client_message_id)
               where client_message_id is not null do nothing
             returning *`,
            [
              input.conversationId,
              input.sender,
              String(input.senderName ?? '').trim().slice(0, 80),
              body,
              clientMessageId,
              attachment?.code ?? null,
              attachment?.name ?? null,
              attachment?.mime ?? null,
              attachment?.size ?? null,
              requestedCreatedAt,
            ],
          )) as Array<Record<string, unknown>>)
        : ((await tx.query(
            `insert into chat_messages
               (conversation_id, sender, sender_name, body, client_message_id,
                attachment_code, attachment_name, attachment_mime, attachment_size)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             on conflict (conversation_id, client_message_id)
               where client_message_id is not null do nothing
             returning *`,
            [
              input.conversationId,
              input.sender,
              String(input.senderName ?? '').trim().slice(0, 80),
              body,
              clientMessageId,
              attachment?.code ?? null,
              attachment?.name ?? null,
              attachment?.mime ?? null,
              attachment?.size ?? null,
            ],
          )) as Array<Record<string, unknown>>);
      if (!rows[0]) {
        const existing = (await tx.query(
          `select * from chat_messages
           where conversation_id::text = $1::text and client_message_id = $2 limit 1`,
          [input.conversationId, clientMessageId],
        )) as Array<Record<string, unknown>>;
        return {
          message: mapChatMessageRow(existing[0] ?? {}),
          created: false,
        };
      }
      if (requestedCreatedAt) {
        await tx.query(
          `update chat_conversations
           set last_message_at = greatest(last_message_at, $2::timestamptz), updated_at = now()
           where id::text = $1::text`,
          [input.conversationId, requestedCreatedAt],
        );
      } else {
        await tx.query(
          `update chat_conversations
           set last_message_at = now(), updated_at = now()
           where id::text = $1::text`,
          [input.conversationId],
        );
      }
      return { message: mapChatMessageRow(rows[0]), created: true };
    });
  },

  async markCustomerOrderMessagesRead(
    customerWa: string,
    viewer: 'studio' | 'customer',
  ): Promise<number> {
    const wa = normalizeWA(customerWa);
    if (!wa) return 0;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const orderCodes = new Set(
        (store.orders ?? [])
          .filter((o) => normalizeWA(o.wa) === wa)
          .map((o) => o.code),
      );
      if (orderCodes.size === 0) return 0;
      const now = new Date().toISOString();
      let updated = 0;
      for (const m of store.orderMessages ?? []) {
        if (!orderCodes.has(m.order_code)) continue;
        if (viewer === 'studio' && m.sender === 'customer' && !m.read_by_studio_at) {
          m.read_by_studio_at = now;
          updated += 1;
        }
        if (viewer === 'customer' && m.sender === 'studio' && !m.read_by_customer_at) {
          m.read_by_customer_at = now;
          updated += 1;
        }
      }
      if (updated > 0) writeLocalStore(store);
      return updated;
    }
    const col = viewer === 'studio' ? 'read_by_studio_at' : 'read_by_customer_at';
    const targetSender = viewer === 'studio' ? 'customer' : 'studio';
    const rows = (await sql.query(
      `update order_messages m
       set ${col} = now()
       from orders o
       where m.order_code = o.code
         and o.wa = $1
         and m.sender = $2
         and m.${col} is null
       returning m.id`,
      [wa, targetSender],
    )) as Array<{ id: unknown }>;
    return rows.length;
  },

  /**
   * Sinkronisasi idempoten dari `order_messages` ke percakapan terpadu
   * (`chat_conversations` / `chat_messages`) agar riwayat pesanan dan WhatsApp
   * tampil bersama di `/pesan` dan `/admin/pesan`. Baris cermin memakai
   * `client_message_id = 'ord-<id>'` sehingga tidak pernah dihitung ganda di badge.
   */
  async syncOrderMessagesToChat(scope: { wa?: string } = {}): Promise<number> {
    const filterWa = scope.wa ? normalizeWA(scope.wa) : '';
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const ordersByCode = new Map((store.orders ?? []).map((o) => [o.code, o]));
      let inserted = 0;
      for (const m of store.orderMessages ?? []) {
        const order = ordersByCode.get(m.order_code);
        if (!order) continue;
        const wa = normalizeWA(order.wa);
        if (!wa || (filterWa && wa !== filterWa)) continue;
        const clientId = `ord-${String(m.id).slice(0, 70)}`;
        let conv = store.chatConversations.find((c) => c.customer_wa === wa);
        if (!conv) {
          const ts = safeIso(m.created_at);
          conv = {
            id: crypto.randomUUID(),
            customer_wa: wa,
            customer_name: String(order.name ?? 'Pelanggan').trim().slice(0, 80) || 'Pelanggan',
            subject: order.code,
            status: 'open',
            last_message_at: ts,
            created_at: ts,
            updated_at: ts,
          };
          store.chatConversations.push(conv);
          for (const member of [
            { member_type: 'customer' as const, member_ref: wa },
            { member_type: 'studio' as const, member_ref: 'studio' },
          ]) {
            store.chatMembers.push({
              conversation_id: conv.id,
              ...member,
              last_read_at: new Date(0).toISOString(),
              joined_at: ts,
            });
          }
        }
        const exists = store.chatMessages.some(
          (cm) => cm.conversation_id === conv!.id && cm.client_message_id === clientId,
        );
        if (exists) continue;
        const ts = safeIso(m.created_at);
        store.chatMessages.push({
          id: `msg-ord-${m.id}`,
          conversation_id: conv.id,
          sender: m.sender === 'studio' ? 'studio' : 'customer',
          sender_name:
            m.sender === 'studio'
              ? 'Studio in.torma'
              : String(order.name ?? 'Pelanggan').trim().slice(0, 80) || 'Pelanggan',
          body: String(m.body ?? ''),
          client_message_id: clientId,
          created_at: ts,
          attachment: m.attachment ?? null,
        });
        if (ts > conv.last_message_at) {
          conv.last_message_at = ts;
          conv.updated_at = ts;
        }
        inserted += 1;
      }
      if (inserted > 0) writeLocalStore(store);
      return inserted;
    }

    const rows = (await sql.query(
      `select m.id, m.order_code, m.sender, m.body, m.created_at,
              m.attachment_code, m.attachment_name, m.attachment_mime, m.attachment_size,
              o.wa, o.name as customer_name
       from order_messages m
       join orders o on o.code = m.order_code
       where ($1 = '' or o.wa = $1)
       order by m.created_at asc, m.id asc
       limit 200`,
      [filterWa],
    )) as Array<Record<string, unknown>>;

    let inserted = 0;
    const convByWa = new Map<string, ChatConversationRecord>();
    for (const row of rows) {
      const wa = normalizeWA(String(row.wa ?? ''));
      if (!wa) continue;
      const existingConv = convByWa.get(wa);
      const conv =
        existingConv ??
        (await this.getOrCreateChatConversation({
          customerWa: wa,
          customerName: String(row.customer_name ?? 'Pelanggan'),
          subject: String(row.order_code ?? ''),
        }));
      if (!existingConv) convByWa.set(wa, conv);
      const clientId = `ord-${String(row.id).slice(0, 70)}`;
      const sender = row.sender === 'studio' ? 'studio' : 'customer';
      const senderName =
        sender === 'studio'
          ? 'Studio in.torma'
          : String(row.customer_name ?? 'Pelanggan').trim().slice(0, 80) || 'Pelanggan';
      const createdIso = safeIso(row.created_at);
      const res = (await sql.query(
        `insert into chat_messages
           (conversation_id, sender, sender_name, body, client_message_id,
            attachment_code, attachment_name, attachment_mime, attachment_size, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz)
         on conflict (conversation_id, client_message_id)
           where client_message_id is not null do nothing
         returning id`,
        [
          conv.id,
          sender,
          senderName,
          String(row.body ?? ''),
          clientId,
          row.attachment_code ? String(row.attachment_code) : null,
          row.attachment_name ? String(row.attachment_name) : null,
          row.attachment_mime ? String(row.attachment_mime) : null,
          row.attachment_size != null ? Number(row.attachment_size) || 0 : null,
          createdIso,
        ],
      )) as Array<{ id: unknown }>;
      if (res.length > 0) {
        inserted += 1;
        await sql.query(
          `update chat_conversations
           set last_message_at = greatest(last_message_at, $2::timestamptz),
               updated_at = greatest(updated_at, $2::timestamptz)
           where id = $1`,
          [conv.id, createdIso],
        );
      }
    }
    return inserted;
  },

  async markChatConversationRead(
    conversationId: string,
    viewer: ChatViewer,
  ): Promise<number> {
    const memberType = viewer.role === 'admin' ? 'studio' : 'customer';
    const before = await this.getChatUnreadCount(conversationId, viewer);
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const nowMs = Date.now();
      const maxMsgMs = store.chatMessages
        .filter((m) => m.conversation_id === conversationId)
        .reduce((acc, m) => Math.max(acc, new Date(m.created_at).getTime() || 0), 0);
      const readAt = new Date(Math.max(nowMs, maxMsgMs + 1)).toISOString();
      const member = store.chatMembers.find(
        (row) =>
          row.conversation_id === conversationId &&
          row.member_type === memberType &&
          row.member_ref === viewer.ref,
      );
      if (member) member.last_read_at = member.last_read_at > readAt ? member.last_read_at : readAt;
      else {
        store.chatMembers.push({
          conversation_id: conversationId,
          member_type: memberType,
          member_ref: viewer.ref,
          last_read_at: readAt,
          joined_at: readAt,
        });
      }
      if (viewer.role === 'admin') {
        const metaRow = (store.waChatMeta ?? []).find((m) => m.conversation_id === conversationId);
        if (metaRow) metaRow.manual_unread = false;
      }
      writeLocalStore(store);
      return before;
    }
    // Majukan last_read_at melampaui pesan terbaru di obrolan agar clock skew
    // dari HP pengirim (timestamp sedikit di masa depan) tidak membuat unread macet.
    await sql.query(
      `insert into chat_conversation_members
         (conversation_id, member_type, member_ref, last_read_at)
       select c.id, $2, $3,
         greatest(now(), coalesce((select max(created_at) + interval '1 millisecond' from chat_messages where conversation_id::text = $1::text), now()))
       from chat_conversations c
       where c.id::text = $1::text
       on conflict (conversation_id, member_type, member_ref)
       do update set last_read_at = greatest(
         chat_conversation_members.last_read_at,
         excluded.last_read_at
       )`,
      [conversationId, memberType, viewer.ref],
    );
    if (viewer.role === 'admin') {
      try {
        await sql.query(
          `update wa_chat_meta set manual_unread = false, updated_at = now()
           where conversation_id = $1 and manual_unread = true`,
          [conversationId],
        );
      } catch {
        // DB migrasi lama sebelum 0032 belum memiliki wa_chat_meta.
      }
    }
    return before;
  },

  async upsertWaChatMeta(
    conversationId: string,
    patch: {
      archived?: boolean;
      mutedUntil?: string | null;
      pinned?: boolean;
      assignedTo?: string;
      manualUnread?: boolean;
      favorite?: boolean;
      listLabel?: string;
    },
  ): Promise<WaChatMetaStoreRecord> {
    const now = new Date().toISOString();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const list = Array.isArray(store.waChatMeta) ? [...store.waChatMeta] : [];
      let row = list.find((m) => m.conversation_id === conversationId);
      if (!row) {
        row = {
          conversation_id: conversationId,
          archived: false,
          muted_until: null,
          pinned: false,
          assigned_to: '',
          manual_unread: false,
          favorite: false,
          list_label: '',
          updated_at: now,
        };
        list.push(row);
      }
      if (patch.archived !== undefined) row.archived = Boolean(patch.archived);
      if (patch.mutedUntil !== undefined) row.muted_until = patch.mutedUntil;
      if (patch.pinned !== undefined) row.pinned = Boolean(patch.pinned);
      if (patch.assignedTo !== undefined) row.assigned_to = String(patch.assignedTo).trim().slice(0, 60);
      if (patch.manualUnread !== undefined) row.manual_unread = Boolean(patch.manualUnread);
      if (patch.favorite !== undefined) row.favorite = Boolean(patch.favorite);
      if (patch.listLabel !== undefined) row.list_label = String(patch.listLabel).trim().slice(0, 40);
      row.updated_at = now;
      store.waChatMeta = list;
      writeLocalStore(store);
      return row;
    }
    const existingRows = (await sql.query(
      'select * from wa_chat_meta where conversation_id = $1 limit 1',
      [conversationId],
    )) as Array<Record<string, unknown>>;
    const prev = existingRows[0] ? mapWaChatMetaRow(existingRows[0]) : null;
    const nextArchived = patch.archived !== undefined ? Boolean(patch.archived) : prev?.archived ?? false;
    const nextMuted = patch.mutedUntil !== undefined ? patch.mutedUntil : prev?.muted_until ?? null;
    const nextPinned = patch.pinned !== undefined ? Boolean(patch.pinned) : prev?.pinned ?? false;
    const nextAssigned =
      patch.assignedTo !== undefined ? String(patch.assignedTo).trim().slice(0, 60) : prev?.assigned_to ?? '';
    const nextManualUnread =
      patch.manualUnread !== undefined ? Boolean(patch.manualUnread) : prev?.manual_unread ?? false;
    const nextFavorite = patch.favorite !== undefined ? Boolean(patch.favorite) : prev?.favorite ?? false;
    const nextListLabel =
      patch.listLabel !== undefined ? String(patch.listLabel).trim().slice(0, 40) : prev?.list_label ?? '';
    const rows = (await sql.query(
      `insert into wa_chat_meta
         (conversation_id, archived, muted_until, pinned, assigned_to, manual_unread, favorite, list_label, updated_at)
       values ($1, $2, $3::timestamptz, $4, $5, $6, $7, $8, now())
       on conflict (conversation_id) do update set
         archived = excluded.archived,
         muted_until = excluded.muted_until,
         pinned = excluded.pinned,
         assigned_to = excluded.assigned_to,
         manual_unread = excluded.manual_unread,
         favorite = excluded.favorite,
         list_label = excluded.list_label,
         updated_at = now()
       returning *`,
      [
        conversationId,
        nextArchived,
        nextMuted,
        nextPinned,
        nextAssigned,
        nextManualUnread,
        nextFavorite,
        nextListLabel,
      ],
    )) as Array<Record<string, unknown>>;
    return mapWaChatMetaRow(rows[0] ?? {});
  },

  async clearChatMessages(conversationId: string): Promise<number> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = store.chatMessages.length;
      store.chatMessages = store.chatMessages.filter((m) => m.conversation_id !== conversationId);
      store.waMessageMeta = (store.waMessageMeta ?? []).filter((m) => m.conversation_id !== conversationId);
      store.waStickerAudio = (store.waStickerAudio ?? []).filter((m) => m.conversation_id !== conversationId);
      writeLocalStore(store);
      return before - store.chatMessages.length;
    }
    const deleted = (await sql.query(
      'delete from chat_messages where conversation_id::text = $1::text returning id',
      [conversationId],
    )) as Array<Record<string, unknown>>;
    await sql.query('delete from wa_message_meta where conversation_id = $1', [conversationId]);
    await sql.query('delete from wa_sticker_audio where conversation_id = $1', [conversationId]).catch(() => undefined);
    return deleted.length;
  },

  async findStudioMessageForWaEcho(
    conversationId: string,
    waMessageId: string,
    body: string,
    timestampIso?: string | null,
  ): Promise<{ id: string; wa_message_id: string } | null> {
    const cleanWaId = String(waMessageId ?? '').trim();
    const cleanBody = normalizeMessageBody(body).trim();
    const refMs = timestampIso ? new Date(safeIso(timestampIso)).getTime() : Date.now();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (cleanWaId) {
        const meta = (store.waMessageMeta ?? []).find(
          (m) => m.conversation_id === conversationId && m.wa_message_id === cleanWaId,
        );
        if (meta) return { id: meta.message_id, wa_message_id: meta.wa_message_id };
      }
      if (cleanBody) {
        const hit = store.chatMessages.find((m) => {
          if (m.conversation_id !== conversationId || m.sender !== 'studio') return false;
          if ((m.client_message_id ?? '').startsWith('wa-')) return false;
          if (m.body.trim() !== cleanBody) return false;
          const t = new Date(m.created_at).getTime();
          return !Number.isNaN(t) && Math.abs(refMs - t) <= 120_000;
        });
        if (hit) return { id: hit.id, wa_message_id: '' };
      }
      return null;
    }
    if (cleanWaId) {
      try {
        const byMeta = (await sql.query(
          `select message_id, wa_message_id from wa_message_meta
           where conversation_id = $1 and wa_message_id = $2 limit 1`,
          [conversationId, cleanWaId],
        )) as Array<{ message_id: unknown; wa_message_id: unknown }>;
        if (byMeta[0]) {
          return {
            id: String(byMeta[0].message_id),
            wa_message_id: String(byMeta[0].wa_message_id ?? ''),
          };
        }
      } catch {
        // Lanjut ke pencocokan isi pesan.
      }
    }
    if (cleanBody) {
      const windowStart = new Date(refMs - 120_000).toISOString();
      const windowEnd = new Date(refMs + 120_000).toISOString();
      const rows = (await sql.query(
        `select id from chat_messages
         where conversation_id::text = $1::text
           and sender = 'studio'
           and (client_message_id is null or client_message_id not like 'wa-%')
           and btrim(body) = $2
           and created_at between $3::timestamptz and $4::timestamptz
         order by created_at desc
         limit 1`,
        [conversationId, cleanBody, windowStart, windowEnd],
      )) as Array<{ id: unknown }>;
      if (rows[0]) return { id: String(rows[0].id), wa_message_id: '' };
    }
    return null;
  },

  async advanceCustomerReadAt(
    conversationId: string,
    customerWa: string,
    timestampIso?: string | null,
  ): Promise<void> {
    const wa = normalizeWA(customerWa);
    if (!wa) return;
    const ts = timestampIso ? safeIso(timestampIso) : new Date().toISOString();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const mem = store.chatMembers.find(
        (m) => m.conversation_id === conversationId && m.member_type === 'customer' && m.member_ref === wa,
      );
      if (mem) {
        if (ts > mem.last_read_at) mem.last_read_at = ts;
      } else {
        store.chatMembers.push({
          conversation_id: conversationId,
          member_type: 'customer',
          member_ref: wa,
          last_read_at: ts,
          joined_at: ts,
        });
      }
      writeLocalStore(store);
      return;
    }
    await sql.query(
      `insert into chat_conversation_members (conversation_id, member_type, member_ref, last_read_at)
       select c.id, 'customer', $2, $3::timestamptz
       from chat_conversations c where c.id::text = $1::text
       on conflict (conversation_id, member_type, member_ref)
       do update set last_read_at = greatest(chat_conversation_members.last_read_at, $3::timestamptz)`,
      [conversationId, wa, ts],
    );
  },

  async deleteChatConversation(conversationId: string): Promise<boolean> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = store.chatConversations.length;
      store.chatConversations = store.chatConversations.filter((c) => c.id !== conversationId);
      store.chatMessages = store.chatMessages.filter((m) => m.conversation_id !== conversationId);
      store.chatMembers = store.chatMembers.filter((m) => m.conversation_id !== conversationId);
      store.waMessageMeta = (store.waMessageMeta ?? []).filter((m) => m.conversation_id !== conversationId);
      store.waChatMeta = (store.waChatMeta ?? []).filter((m) => m.conversation_id !== conversationId);
      store.waStickerAudio = (store.waStickerAudio ?? []).filter((m) => m.conversation_id !== conversationId);
      writeLocalStore(store);
      return store.chatConversations.length < before;
    }
    await sql.query('delete from wa_message_meta where conversation_id = $1', [conversationId]);
    await sql.query('delete from wa_chat_meta where conversation_id = $1', [conversationId]);
    await sql.query('delete from wa_sticker_audio where conversation_id = $1', [conversationId]).catch(() => undefined);
    const rows = (await sql.query(
      'delete from chat_conversations where id::text = $1::text returning id',
      [conversationId],
    )) as Array<Record<string, unknown>>;
    return rows.length > 0;
  },

  async upsertWaStickerAudio(input: {
    messageId: string;
    conversationId: string;
    waMessageId?: string;
    audioMime: string;
    audioData: string;
    audioSize: number;
    durationSec?: number;
  }): Promise<WaStickerAudioStoreRecord> {
    const record: WaStickerAudioStoreRecord = {
      message_id: String(input.messageId).trim(),
      conversation_id: String(input.conversationId).trim(),
      wa_message_id: String(input.waMessageId ?? '').trim().slice(0, 120),
      audio_mime: String(input.audioMime || 'audio/ogg').trim().slice(0, 80),
      audio_data: input.audioData,
      audio_size: Math.max(0, Math.floor(Number(input.audioSize) || 0)),
      duration_sec: Math.max(0, Math.min(60, Math.round(Number(input.durationSec) || 0))),
      created_at: new Date().toISOString(),
    };
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const list = Array.isArray(store.waStickerAudio) ? [...store.waStickerAudio] : [];
      const idx = list.findIndex((r) => r.message_id === record.message_id);
      if (idx >= 0) list[idx] = record;
      else list.push(record);
      store.waStickerAudio = list;
      writeLocalStore(store);
      return record;
    }
    await ensureWaContactsSchema(sql);
    const rows = (await sql.query(
      `insert into wa_sticker_audio
         (message_id, conversation_id, wa_message_id, audio_mime, audio_data, audio_size, duration_sec)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (message_id) do update set
         wa_message_id = excluded.wa_message_id,
         audio_mime = excluded.audio_mime,
         audio_data = excluded.audio_data,
         audio_size = excluded.audio_size,
         duration_sec = excluded.duration_sec
       returning *`,
      [
        record.message_id,
        record.conversation_id,
        record.wa_message_id,
        record.audio_mime,
        record.audio_data,
        record.audio_size,
        record.duration_sec,
      ],
    )) as Array<Record<string, unknown>>;
    const r = rows[0] ?? {};
    return {
      message_id: String(r.message_id ?? record.message_id),
      conversation_id: String(r.conversation_id ?? record.conversation_id),
      wa_message_id: String(r.wa_message_id ?? record.wa_message_id),
      audio_mime: String(r.audio_mime ?? record.audio_mime),
      audio_data: String(r.audio_data ?? record.audio_data),
      audio_size: Number(r.audio_size ?? record.audio_size) || 0,
      duration_sec: Number(r.duration_sec ?? record.duration_sec) || 0,
      created_at: safeIso(r.created_at ?? record.created_at),
    };
  },

  async getWaStickerAudio(messageId: string): Promise<WaStickerAudioStoreRecord | null> {
    const cleanId = String(messageId ?? '').trim();
    if (!cleanId) return null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      return (store.waStickerAudio ?? []).find((r) => r.message_id === cleanId) ?? null;
    }
    try {
      await ensureWaContactsSchema(sql);
      const rows = (await sql.query(
        'select * from wa_sticker_audio where message_id = $1 limit 1',
        [cleanId],
      )) as Array<Record<string, unknown>>;
      const r = rows[0];
      if (!r) return null;
      return {
        message_id: String(r.message_id ?? ''),
        conversation_id: String(r.conversation_id ?? ''),
        wa_message_id: String(r.wa_message_id ?? ''),
        audio_mime: String(r.audio_mime ?? 'audio/ogg'),
        audio_data: String(r.audio_data ?? ''),
        audio_size: Number(r.audio_size ?? 0) || 0,
        duration_sec: Number(r.duration_sec ?? 0) || 0,
        created_at: safeIso(r.created_at ?? new Date().toISOString()),
      };
    } catch {
      return null;
    }
  },

  async listWaStickerAudioMetaByConversation(
    conversationId: string,
  ): Promise<WaStickerAudioMetaRecord[]> {
    const cleanId = String(conversationId ?? '').trim();
    if (!cleanId) return [];
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      return (store.waStickerAudio ?? [])
        .filter((r) => r.conversation_id === cleanId)
        .map((r) => ({
          message_id: r.message_id,
          wa_message_id: r.wa_message_id,
          audio_mime: r.audio_mime,
          audio_size: r.audio_size,
          duration_sec: r.duration_sec,
        }));
    }
    try {
      const rows = (await sql.query(
        `select message_id, wa_message_id, audio_mime, audio_size, duration_sec
         from wa_sticker_audio where conversation_id = $1`,
        [cleanId],
      )) as Array<Record<string, unknown>>;
      return rows.map((r) => ({
        message_id: String(r.message_id ?? ''),
        wa_message_id: String(r.wa_message_id ?? ''),
        audio_mime: String(r.audio_mime ?? 'audio/ogg'),
        audio_size: Number(r.audio_size ?? 0) || 0,
        duration_sec: Number(r.duration_sec ?? 0) || 0,
      }));
    } catch {
      return [];
    }
  },

  async createNotification(input: {
    recipientType: 'admin' | 'customer';
    recipientRef: string;
    kind: NotificationKind;
    title: string;
    body: string;
    resourceType?: string | null;
    resourceId?: string | null;
    dedupeKey?: string | null;
  }): Promise<{ notification: NotificationRecord; created: boolean }> {
    const recipientRef =
      input.recipientType === 'customer' ? normalizeWA(input.recipientRef) : input.recipientRef;
    const title = String(input.title ?? '').trim().slice(0, 160);
    const body = String(input.body ?? '').trim().slice(0, 500);
    const dedupeKey = String(input.dedupeKey ?? '').trim().slice(0, 200) || null;
    if (!recipientRef || !title) throw new Error('Notifikasi membutuhkan penerima dan judul.');
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      if (dedupeKey) {
        const existing = store.notifications.find((row) => row.dedupe_key === dedupeKey);
        if (existing) return { notification: existing, created: false };
      }
      const notification: NotificationRecord = {
        id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        recipient_type: input.recipientType,
        recipient_ref: recipientRef,
        kind: input.kind,
        title,
        body,
        resource_type: input.resourceType ?? null,
        resource_id: input.resourceId ?? null,
        dedupe_key: dedupeKey,
        read_at: null,
        created_at: new Date().toISOString(),
      };
      store.notifications = [notification, ...store.notifications].slice(0, 20_000);
      writeLocalStore(store);
      return { notification, created: true };
    }

    const rows = (await sql.query(
      `insert into notifications
         (recipient_type, recipient_ref, kind, title, body, resource_type, resource_id, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (dedupe_key) where dedupe_key is not null do nothing
       returning *`,
      [
        input.recipientType,
        recipientRef,
        input.kind,
        title,
        body,
        input.resourceType ?? null,
        input.resourceId ?? null,
        dedupeKey,
      ],
    )) as Array<Record<string, unknown>>;
    if (rows[0]) {
      return { notification: mapNotificationRow(rows[0]), created: true };
    }
    const existing = (await sql.query(
      'select * from notifications where dedupe_key = $1 limit 1',
      [dedupeKey],
    )) as Array<Record<string, unknown>>;
    return {
      notification: mapNotificationRow(existing[0] ?? {}),
      created: false,
    };
  },

  async listNotifications(
    recipientType: 'admin' | 'customer',
    recipientRef: string,
    options: { beforeId?: string | null; limit?: number } = {},
  ): Promise<NotificationPage> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const max = Math.max(1, Math.min(50, Math.floor(options.limit ?? 20)));
    const before = String(options.beforeId ?? '').trim();
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const ordered = store.notifications
        .filter(
          (row) => row.recipient_type === recipientType && row.recipient_ref === ref,
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
      const start = before
        ? (() => {
            const index = ordered.findIndex((row) => row.id === before);
            return index < 0 ? ordered.length : index + 1;
          })()
        : 0;
      const items = ordered.slice(start, start + max);
      return {
        items,
        next_cursor: start + max < ordered.length ? items[items.length - 1]?.id ?? null : null,
        has_more: start + max < ordered.length,
        unread: ordered.filter((row) => !row.read_at).length,
      };
    }
    const beforeNumeric = /^\d+$/.test(before) ? before : null;
    const rows = (await sql.query(
      `select * from notifications
       where recipient_type = $1 and recipient_ref = $2
         and ($3::bigint is null or id < $3::bigint)
       order by id desc limit $4`,
      [recipientType, ref, beforeNumeric, max + 1],
    )) as Array<Record<string, unknown>>;
    const unreadRows = (await sql.query(
      `select count(*)::int as total from notifications
       where recipient_type = $1 and recipient_ref = $2 and read_at is null`,
      [recipientType, ref],
    )) as Array<{ total: number }>;
    const hasMore = rows.length > max;
    const items = rows.slice(0, max).map((row) => mapNotificationRow(row));
    return {
      items,
      next_cursor: hasMore ? items[items.length - 1]?.id ?? null : null,
      has_more: hasMore,
      unread: Number(unreadRows[0]?.total ?? 0),
    };
  },

  async getUnreadNotificationCount(
    recipientType: 'admin' | 'customer',
    recipientRef: string,
  ): Promise<number> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().notifications.filter(
        (row) =>
          row.recipient_type === recipientType &&
          row.recipient_ref === ref &&
          !row.read_at,
      ).length;
    }
    const rows = (await sql.query(
      `select count(*)::int as total from notifications
       where recipient_type = $1 and recipient_ref = $2 and read_at is null`,
      [recipientType, ref],
    )) as Array<{ total: number }>;
    return Number(rows[0]?.total ?? 0);
  },

  async markNotificationRead(
    id: string,
    recipientType: 'admin' | 'customer',
    recipientRef: string,
  ): Promise<boolean> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const found = store.notifications.find(
        (row) =>
          row.id === id &&
          row.recipient_type === recipientType &&
          row.recipient_ref === ref,
      );
      if (!found) return false;
      if (!found.read_at) {
        found.read_at = new Date().toISOString();
        writeLocalStore(store);
      }
      return true;
    }
    const rows = (await sql.query(
      `update notifications set read_at = coalesce(read_at, now())
       where id = $1 and recipient_type = $2 and recipient_ref = $3
       returning id`,
      [id, recipientType, ref],
    )) as Array<{ id: number }>;
    return rows.length > 0;
  },

  async markAllNotificationsRead(
    recipientType: 'admin' | 'customer',
    recipientRef: string,
  ): Promise<number> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      let updated = 0;
      for (const row of store.notifications) {
        if (
          row.recipient_type === recipientType &&
          row.recipient_ref === ref &&
          !row.read_at
        ) {
          row.read_at = now;
          updated += 1;
        }
      }
      if (updated > 0) writeLocalStore(store);
      return updated;
    }
    const rows = (await sql.query(
      `update notifications set read_at = now()
       where recipient_type = $1 and recipient_ref = $2 and read_at is null
       returning id`,
      [recipientType, ref],
    )) as Array<{ id: number }>;
    return rows.length;
  },

  async markChatNotificationsRead(
    conversationId: string,
    recipientType: 'admin' | 'customer',
    recipientRef: string,
  ): Promise<number> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const now = new Date().toISOString();
      let updated = 0;
      for (const row of store.notifications) {
        if (
          row.recipient_type === recipientType &&
          row.recipient_ref === ref &&
          row.resource_type === 'chat' &&
          row.resource_id === conversationId &&
          !row.read_at
        ) {
          row.read_at = now;
          updated += 1;
        }
      }
      if (updated > 0) writeLocalStore(store);
      return updated;
    }
    const rows = (await sql.query(
      `update notifications set read_at = now()
       where recipient_type = $1 and recipient_ref = $2
         and resource_type = 'chat' and resource_id = $3 and read_at is null
       returning id`,
      [recipientType, ref, conversationId],
    )) as Array<{ id: number }>;
    return rows.length;
  },

  async getNotificationPreferences(
    recipientType: 'admin' | 'customer',
    recipientRef: string,
  ): Promise<NotificationPreferences> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const defaults: NotificationPreferences = {
      in_app_enabled: true,
      push_enabled: true,
      quiet_hours_enabled: false,
      quiet_start: '21:00',
      quiet_end: '07:00',
      timezone: 'Asia/Jakarta',
    };
    const sql = await getReadySql();
    if (!sql) {
      const found = readLocalStore().notificationPreferences.find(
        (row) => row.recipient_type === recipientType && row.recipient_ref === ref,
      );
      return {
        in_app_enabled: found?.in_app_enabled ?? defaults.in_app_enabled,
        push_enabled: found?.push_enabled ?? defaults.push_enabled,
        quiet_hours_enabled: found?.quiet_hours_enabled ?? defaults.quiet_hours_enabled,
        quiet_start: found?.quiet_start ?? defaults.quiet_start,
        quiet_end: found?.quiet_end ?? defaults.quiet_end,
        timezone: found?.timezone ?? defaults.timezone,
      };
    }
    const rows = (await sql.query(
      `select in_app_enabled, push_enabled,
              quiet_hours_enabled, quiet_start, quiet_end, timezone
       from notification_preferences
       where recipient_type = $1 and recipient_ref = $2`,
      [recipientType, ref],
    )) as Array<Record<string, unknown>>;
    const row = rows[0];
    return {
      in_app_enabled: (row?.in_app_enabled as boolean | undefined) ?? defaults.in_app_enabled,
      push_enabled: (row?.push_enabled as boolean | undefined) ?? defaults.push_enabled,
      quiet_hours_enabled:
        (row?.quiet_hours_enabled as boolean | undefined) ?? defaults.quiet_hours_enabled,
      quiet_start: String(row?.quiet_start ?? defaults.quiet_start),
      quiet_end: String(row?.quiet_end ?? defaults.quiet_end),
      timezone: String(row?.timezone ?? defaults.timezone),
    };
  },

  async saveNotificationPreferences(
    recipientType: 'admin' | 'customer',
    recipientRef: string,
    preferences: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    const ref = recipientType === 'customer' ? normalizeWA(recipientRef) : recipientRef;
    const previous = await this.getNotificationPreferences(recipientType, recipientRef);
    // Nilai jam/zona yang tidak dikirim dipertahankan, bukan diam-diam direset.
    const next: NotificationPreferences = {
      in_app_enabled: Boolean(preferences.in_app_enabled),
      push_enabled: Boolean(preferences.push_enabled),
      quiet_hours_enabled: Boolean(preferences.quiet_hours_enabled),
      quiet_start: parseClock(preferences.quiet_start) ? preferences.quiet_start : previous.quiet_start,
      quiet_end: parseClock(preferences.quiet_end) ? preferences.quiet_end : previous.quiet_end,
      timezone: isValidTimezone(preferences.timezone) ? preferences.timezone : previous.timezone,
    };
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const existing = store.notificationPreferences.find(
        (row) => row.recipient_type === recipientType && row.recipient_ref === ref,
      );
      if (existing) {
        Object.assign(existing, next, { updated_at: new Date().toISOString() });
      } else {
        store.notificationPreferences.push({
          recipient_type: recipientType,
          recipient_ref: ref,
          ...next,
          updated_at: new Date().toISOString(),
        } as (typeof store.notificationPreferences)[number]);
      }
      writeLocalStore(store);
      return next;
    }
    await sql.query(
      `insert into notification_preferences
         (recipient_type, recipient_ref, in_app_enabled, push_enabled,
          quiet_hours_enabled, quiet_start, quiet_end, timezone, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (recipient_type, recipient_ref) do update set
         in_app_enabled = excluded.in_app_enabled,
         push_enabled = excluded.push_enabled,
         quiet_hours_enabled = excluded.quiet_hours_enabled,
         quiet_start = excluded.quiet_start,
         quiet_end = excluded.quiet_end,
         timezone = excluded.timezone,
         updated_at = now()`,
      [
        recipientType,
        ref,
        next.in_app_enabled,
        next.push_enabled,
        next.quiet_hours_enabled,
        next.quiet_start,
        next.quiet_end,
        next.timezone,
      ],
    );
    return next;
  },

  async savePushSubscription(input: PushSubscriptionInput): Promise<PushSubscriptionRecord> {
    const now = new Date().toISOString();
    const customerWa =
      input.role === 'customer' ? normalizeWA(input.customerWa ?? '') || null : null;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const existing = store.pushSubscriptions.find((s) => s.endpoint === input.endpoint);
      const record: PushSubscriptionRecord = {
        endpoint: input.endpoint,
        p256dh: input.p256dh,
        auth: input.auth,
        role: input.role,
        customer_wa: customerWa,
        user_agent: String(input.userAgent ?? '').slice(0, 300),
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };
      store.pushSubscriptions = [
        record,
        ...store.pushSubscriptions.filter((s) => s.endpoint !== input.endpoint),
      ].slice(0, 2000);
      writeLocalStore(store);
      return record;
    }

    await sql.query(
      `insert into push_subscriptions (endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, now(), now())
       on conflict (endpoint) do update set
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         role = excluded.role,
         customer_wa = excluded.customer_wa,
         user_agent = excluded.user_agent,
         updated_at = now()`,
      [
        input.endpoint,
        input.p256dh,
        input.auth,
        input.role,
        customerWa,
        String(input.userAgent ?? '').slice(0, 300),
      ],
    );
    return {
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      role: input.role,
      customer_wa: customerWa,
      user_agent: String(input.userAgent ?? '').slice(0, 300),
      created_at: now,
      updated_at: now,
    };
  },

  async getPushSubscriptions(
    role: PushRole,
    customerWa?: string | null,
  ): Promise<PushSubscriptionRecord[]> {
    const cleanWa = role === 'customer' ? normalizeWA(customerWa ?? '') : '';
    if (role === 'customer' && !cleanWa) return [];
    const sql = await getReadySql();
    if (!sql) {
      return readLocalStore().pushSubscriptions.filter(
        (s) => s.role === role && (role === 'admin' || s.customer_wa === cleanWa),
      );
    }

    const rows = (await sql.query(
      role === 'customer'
        ? `select endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at
           from push_subscriptions where role = $1 and customer_wa = $2
           order by updated_at desc limit 2000`
        : `select endpoint, p256dh, auth, role, customer_wa, user_agent, created_at, updated_at
           from push_subscriptions where role = $1 order by updated_at desc limit 2000`,
      role === 'customer' ? [role, cleanWa] : [role],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      endpoint: String(row.endpoint),
      p256dh: String(row.p256dh),
      auth: String(row.auth),
      role: row.role === 'admin' ? 'admin' : 'customer',
      customer_wa: row.customer_wa ? String(row.customer_wa) : null,
      user_agent: String(row.user_agent ?? ''),
      created_at: new Date(String(row.created_at ?? Date.now())).toISOString(),
      updated_at: new Date(String(row.updated_at ?? Date.now())).toISOString(),
    }));
  },

  async deletePushSubscription(
    endpoint: string,
    role?: PushRole,
    customerWa?: string | null,
  ): Promise<number> {
    const cleanEndpoint = String(endpoint ?? '').trim();
    if (!cleanEndpoint) return 0;
    const cleanWa = role === 'customer' ? normalizeWA(customerWa ?? '') : '';
    if (role === 'customer' && !cleanWa) return 0;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = store.pushSubscriptions.length;
      store.pushSubscriptions = store.pushSubscriptions.filter((s) => {
        if (s.endpoint !== cleanEndpoint) return true;
        if (role && s.role !== role) return true;
        if (role === 'customer' && s.customer_wa !== cleanWa) return true;
        return false;
      });
      const removed = before - store.pushSubscriptions.length;
      if (removed > 0) writeLocalStore(store);
      return removed;
    }

    const clauses = ['endpoint = $1'];
    const params: unknown[] = [cleanEndpoint];
    if (role) {
      params.push(role);
      clauses.push(`role = $${params.length}`);
    }
    if (role === 'customer') {
      params.push(cleanWa);
      clauses.push(`customer_wa = $${params.length}`);
    }
    const rows = (await sql.query(
      `delete from push_subscriptions where ${clauses.join(' and ')} returning endpoint`,
      params,
    )) as Array<{ endpoint: string }>;
    return rows.length;
  },

  async countPushSubscriptions(role: PushRole): Promise<number> {
    const sql = await getReadySql();
    if (!sql) return readLocalStore().pushSubscriptions.filter((s) => s.role === role).length;
    const rows = (await sql.query(
      `select count(*)::int as total from push_subscriptions where role = $1`,
      [role],
    )) as Array<{ total: number }>;
    return Number(rows[0]?.total ?? 0);
  },

  async enqueueWaOutbox(to: string, content: string, idempotencyKey: string, ok: boolean, err?: string) {
    const sql = await getReadySql();
    if (!sql) return;
    await sql
      .query(
        `insert into wa_outbox (to_number, content, status, attempts, last_error, idempotency_key, sent_at)
         values ($1, $2, $3, 1, $4, $5, $6)
         on conflict (idempotency_key) where idempotency_key is not null do nothing`,
        [
          to,
          content.slice(0, 4000),
          ok ? 'sent' : 'pending',
          err ? err.slice(0, 500) : null,
          idempotencyKey,
          ok ? new Date().toISOString() : null,
        ],
      )
      .catch(() => undefined);
  },

  // ---------------------------------------------------------------------------
  // Antrean push yang ditahan jam tenang.
  //
  // Disimpan ringkas (bukan payload penuh) supaya antrean tidak jadi tempat
  // menyimpan data pribadi yang tidak perlu: hanya penerima, teks yang memang
  // akan ditampilkan, dan tautan.
  // ---------------------------------------------------------------------------

  async enqueueQuietPush(record: QuietPushQueueRecord): Promise<void> {
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const queue = store.quietPushQueue ?? [];
      // Satu entri per (penerima, tag): pembaruan terakhir menggantikan yang lama,
      // supaya 20 perubahan status tidak berubah menjadi 20 notifikasi sekaligus.
      // `suppressed_count` WAJIB diakumulasi. Tanpa itu, bukti bahwa tiga
      // perubahan status tertahan hilang dan penerima hanya melihat satu.
      const previous = queue.find(
        (r) =>
          r.recipient_type === record.recipient_type &&
          r.recipient_ref === record.recipient_ref &&
          r.tag === record.tag,
      );
      store.quietPushQueue = [
        ...queue.filter(
          (r) =>
            !(
              r.recipient_type === record.recipient_type &&
              r.recipient_ref === record.recipient_ref &&
              r.tag === record.tag
            ),
        ),
        {
          ...record,
          suppressed_count: (previous?.suppressed_count ?? 0) + record.suppressed_count,
        },
      ].slice(-500);
      writeLocalStore(store);
      return;
    }
    await sql
      .query(
        `insert into quiet_push_queue
           (recipient_type, recipient_ref, title, body, url, tag, suppressed_count, next_attempt_at)
         values ($1, $2, $3, $4, $5, $6, 1, $7)
         on conflict (recipient_type, recipient_ref, tag) do update set
           title = excluded.title,
           body = excluded.body,
           url = excluded.url,
           suppressed_count = quiet_push_queue.suppressed_count + 1,
           next_attempt_at = excluded.next_attempt_at`,
        [
          record.recipient_type,
          record.recipient_ref,
          record.title.slice(0, 120),
          record.body.slice(0, 500),
          record.url.slice(0, 300),
          record.tag,
          record.next_attempt_at,
        ],
      )
      .catch(() => undefined);
  },

  /**
   * Tunda entri yang sudah ada tanpa mengubah isi atau `suppressed_count`.
   * Dipakai saat jam tenang ternyata belum berakhir.
   */
  async deferQuietPush(
    entries: readonly QuietPushQueueRecord[],
    nextAttemptAt: string,
  ): Promise<number> {
    if (entries.length === 0) return 0;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      let changed = 0;
      store.quietPushQueue = (store.quietPushQueue ?? []).map((r) => {
        const match = entries.some(
          (e) =>
            e.recipient_type === r.recipient_type &&
            e.recipient_ref === r.recipient_ref &&
            e.tag === r.tag,
        );
        if (!match) return r;
        changed += 1;
        return { ...r, next_attempt_at: nextAttemptAt };
      });
      if (changed > 0) writeLocalStore(store);
      return changed;
    }
    let changed = 0;
    for (const entry of entries) {
      const rows = (await sql.query(
        `update quiet_push_queue
            set next_attempt_at = $4
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning id`,
        [entry.recipient_type, entry.recipient_ref, entry.tag, nextAttemptAt],
      )) as Array<{ id: number }>;
      changed += rows.length;
    }
    return changed;
  },

  async listDueQuietPush(now: Date, limit = 50): Promise<QuietPushQueueRecord[]> {
    const sql = await getReadySql();
    if (!sql) {
      return (readLocalStore().quietPushQueue ?? [])
        .filter((r) => new Date(r.next_attempt_at).getTime() <= now.getTime())
        .sort((a, b) => a.next_attempt_at.localeCompare(b.next_attempt_at))
        .slice(0, limit);
    }
    const rows = (await sql.query(
      `select recipient_type, recipient_ref, title, body, url, tag, suppressed_count, next_attempt_at
         from quiet_push_queue
        where next_attempt_at <= $1
        order by next_attempt_at asc
        limit $2`,
      [now.toISOString(), limit],
    )) as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      recipient_type: row.recipient_type === 'admin' ? 'admin' : 'customer',
      recipient_ref: String(row.recipient_ref),
      title: String(row.title),
      body: String(row.body),
      url: String(row.url),
      tag: String(row.tag),
      suppressed_count: Number(row.suppressed_count ?? 1),
      attempts: Number(row.attempts ?? 0),
      next_attempt_at: new Date(String(row.next_attempt_at)).toISOString(),
    }));
  },

  /**
   * Catat percobaan kirim yang gagal. Entri tetap disimpan supaya bisa dicoba
   * lagi, tetapi `attempts` dinaikkan agar antrean tidak berputar tanpa akhir
   * ketika endpoint-nya memang mati permanen (`drainQuietQueue` membuangnya
   * setelah beberapa percobaan).
   */
  async markQuietPushFailed(
    entries: readonly QuietPushQueueRecord[],
    retryAt: string,
  ): Promise<number> {
    if (entries.length === 0) return 0;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      let changed = 0;
      store.quietPushQueue = (store.quietPushQueue ?? []).map((r) => {
        const match = entries.some(
          (e) =>
            e.recipient_type === r.recipient_type &&
            e.recipient_ref === r.recipient_ref &&
            e.tag === r.tag,
        );
        if (!match) return r;
        changed += 1;
        return { ...r, attempts: (r.attempts ?? 0) + 1, next_attempt_at: retryAt };
      });
      if (changed > 0) writeLocalStore(store);
      return changed;
    }
    let changed = 0;
    for (const entry of entries) {
      const rows = (await sql.query(
        `update quiet_push_queue
            set attempts = attempts + 1, next_attempt_at = $4
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning id`,
        [entry.recipient_type, entry.recipient_ref, entry.tag, retryAt],
      )) as Array<{ id: number }>;
      changed += rows.length;
    }
    return changed;
  },

  async deleteQuietPush(entries: readonly QuietPushQueueRecord[]): Promise<number> {    if (entries.length === 0) return 0;
    const sql = await getReadySql();
    if (!sql) {
      const store = readLocalStore();
      const before = (store.quietPushQueue ?? []).length;
      store.quietPushQueue = (store.quietPushQueue ?? []).filter(
        (r) =>
          !entries.some(
            (e) =>
              e.recipient_type === r.recipient_type &&
              e.recipient_ref === r.recipient_ref &&
              e.tag === r.tag,
          ),
      );
      const removed = before - store.quietPushQueue.length;
      if (removed > 0) writeLocalStore(store);
      return removed;
    }
    let removed = 0;
    for (const entry of entries) {
      const rows = (await sql.query(
        `delete from quiet_push_queue
          where recipient_type = $1 and recipient_ref = $2 and tag = $3
          returning tag`,
        [entry.recipient_type, entry.recipient_ref, entry.tag],
      )) as Array<{ tag: string }>;
      removed += rows.length;
    }
    return removed;
  },
};
