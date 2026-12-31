import type {
  AdminIntegrationsStatus,
  AuditEntry,
  ChatConversation,
  ChatMessage,
  ChatMessagePage,
  WaContact,
  WaSyncSummary,
  CustomerFollowUp,
  CustomerFollowUpOutcome,
  CustomerLookupResult,
  CustomerProfile,
  CustomerSummary,
  DriveVerifyResult,
  GatewayFlags,
  IntegrationTestResult,
  InventoryItem,
  InventoryMovement,
  InventoryMovementType,
  MessagingCapabilitiesResponse,
  MidtransChargeResult,
  NotificationPage,
  NotificationPreferences,
  Order,
  OrderConversation,
  InboxThread,
  OrderMessage,
  OrderProof,
  OrderProofResult,
  OrderStatus,
  OrderWorkflow,
  ProofStatus,
  PaymentReviewStatus,
  PaymentSettings,
  PricingAuditResult,
  ProductionTask,
  PromoCode,
  PublicApprovalResponse,
  PublicTrackingResponse,
  QcRecord,
  PurchaseOrder,
  QuoteResponse,
  QuoteSelection,
  Review,
  Service,
  Supplier,
} from './types';
import type { StudioCapacity } from './capacity';
import type { LaporanMutasi } from './stok-audit';

export interface BuildMeta {
  bundler: string;
  version: string;
  commit: string;
  builtAt: string | null;
  mode: string;
  node: string;
  uptimeSec: number;
}

export interface HealthResponse {
  ok: boolean;
  db: 'postgres' | 'local-json';
  latencyMs: number;
  gateways: {
    midtrans: boolean;
    midtransEnv: string;
    wa: boolean;
    waProvider: string;
    drive: boolean;
  };
  build: BuildMeta;
  time: string;
}

export interface StudioCapacityResponse {
  capacity: StudioCapacity;
}

export interface BootstrapPolicies {
  dpMinPercent: number;
  slaWarningHours: number;
  slaCriticalHours: number;
  defaultRevisionQuota: number;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface BootstrapResponse {
  services: Service[];
  settings: PaymentSettings;
  reviews: Review[];
  activity: Array<{
    id: number;
    service: string;
    status: OrderStatus;
    created_at: string;
  }>;
  policies?: BootstrapPolicies;
  gateways?: GatewayFlags;
}

export interface SerializedPushSubscription {
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
}

export interface PushConfigResponse {
  configured: boolean;
  publicKey: string;
  subjectHost?: string;
  error?: string;
}

export interface AdminDashboardResponse {
  orders: Order[];
  services: Service[];
  promos: PromoCode[];
  reviews: Review[];
  customers: CustomerSummary[];
  /** Jurnal follow-up pelanggan; hanya terisi untuk role dengan izin customers:followup. */
  customerFollowUps?: CustomerFollowUp[];
  canFollowUpCustomers?: boolean;
  settings: PaymentSettings;
  audits: AuditEntry[];
  /** Jumlah pesan pelanggan yang belum dibaca studio, per kode pesanan. */
  messageUnread?: Record<string, number>;
  /** Status versi proof desain terbaru, per kode pesanan. */
  proofStatus?: Record<string, ProofStatus>;
}

export interface SupplierPayload {
  name: string;
  contact_name: string;
  wa: string;
  email: string;
  address: string;
  lead_days: number;
  materials: string;
  shop_url: string;
  notes: string;
}

export interface PurchaseOrderLinePayload {
  item_id: string;
  quantity: number;
  unit_cost: number;
}

export interface PurchaseOrderPayload {
  supplier_id: string;
  expected_at: string | null;
  note: string;
  lines: PurchaseOrderLinePayload[];
}

export interface PurchaseOrderReceiptPayload {
  item_id: string;
  quantity: number;
}

const CUSTOMER_STORAGE_KEY = 'intorma-customer-session';
const ADMIN_TOKEN_KEY = 'intorma-admin-token';
// sessionStorage menjaga sesi tetap hidup saat tab di-refresh, tetapi tidak
// dibagikan ke tab lain dan hilang ketika tab ditutup.
let memoryAdminToken: string | null =
  typeof window !== 'undefined' ? window.sessionStorage.getItem(ADMIN_TOKEN_KEY) : null;

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export function setAdminToken(token: string | null) {
  memoryAdminToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    else window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Mode privat atau storage penuh: sesi tetap bekerja di memori.
  }
}

export function getSavedCustomer(): { name: string; wa: string } | null {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return null;
    const { name, wa } = parsed as { name?: unknown; wa?: unknown };
    return typeof name === 'string' && typeof wa === 'string' ? { name, wa } : null;
  } catch {
    return null;
  }
}

export function setSavedCustomer(customer: { name: string; wa: string } | null) {
  try {
    if (customer) window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customer));
    else window.localStorage.removeItem(CUSTOMER_STORAGE_KEY);
  } catch {}
}

export class ApiHttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
  }
}

export function isAdminAuthError(err: unknown): boolean {
  if (err instanceof ApiHttpError && err.status === 401) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    msg.includes('sesi') ||
    msg.includes('unauthorized') ||
    msg.includes('token admin') ||
    msg.includes('kedaluwarsa')
  );
}

/**
 * Wrapper fetch admin terpusat: tidak pernah mengirim `Bearer null`,
 * dan otomatis membersihkan sesi serta memanggil `onUnauthorized` pada HTTP 401.
 */
export async function adminFetch(
  input: string,
  init?: RequestInit,
  onUnauthorized?: () => void,
): Promise<Response> {
  const token = getAdminToken();
  if (!token) {
    onUnauthorized?.();
    return new Response(JSON.stringify({ error: 'Sesi admin belum aktif. Silakan masuk ulang.' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  const headers = new Headers(init?.headers ?? {});
  headers.set('authorization', `Bearer ${token}`);
  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    setAdminToken(null);
    onUnauthorized?.();
  }
  return res;
}

async function requestJson<T>(
  url: string,
  init?: RequestInit,
  options?: { acceptStatus?: number[] },
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !options?.acceptStatus?.includes(res.status)) {
    throw new ApiHttpError(data?.error || `Permintaan gagal (${res.status})`, res.status);
  }
  return data as T;
}

function adminHeaders(): HeadersInit {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const api = {
  bootstrap: () => requestJson<BootstrapResponse>('/api/bootstrap'),

  /** Health probe; status 503 tetap dikembalikan agar UI bisa menampilkan degradasi. */
  health: () => requestJson<HealthResponse>('/api/health', undefined, { acceptStatus: [503] }),

  studioCapacity: () => requestJson<StudioCapacityResponse>('/api/studio/capacity'),

  validatePromo: (code: string, subtotal: number) =>
    requestJson<{
      valid: boolean;
      promo: { code: string; description: string; type: 'percent' | 'fixed'; value: number };
      discount: number;
    }>('/api/promo/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),

  /**
   * Harga resmi dari server. Dipakai kalkulator, simulator admin, dan
   * pembuatan pesanan supaya total yang tampil sama dengan yang ditagih.
   */
  quote: (payload: {
    serviceId: string;
    qty?: string | number;
    widthCm?: string | number;
    heightCm?: string | number;
    selected?: QuoteSelection;
    promoCode?: string;
    includeInactive?: boolean;
  }) =>
    requestJson<{ quote: QuoteResponse }>('/api/quote', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  /** Temuan audit konfigurasi harga untuk seluruh layanan. */
  pricingAudit: () =>
    requestJson<PricingAuditResult>('/api/admin/pricing-audit', { headers: adminHeaders() }),

  createOrder: (payload: {
    serviceId: string;
    name: string;
    wa: string;
    brief: string;
    fileLink?: string;
    fileName?: string;
    qty?: string | number;
    widthCm?: string | number;
    heightCm?: string | number;
    selected?: QuoteSelection;
    promoCode?: string;
    deadlineAt?: string | null;
    designAck?: boolean;
  }) =>
    requestJson<{ order: Order; trackingToken?: string; trackingUrl?: string }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** Lacak publik read-only memakai token acak tanpa nomor WA (data pribadi disamarkan). */
  getPublicTracking: (token: string) =>
    requestJson<PublicTrackingResponse>(`/api/track/${encodeURIComponent(token)}`),

  /** Gerbang ACC publik bertoken: tinjau mockup & kuota revisi tanpa nomor WA. */
  getPublicApproval: (token: string) =>
    requestJson<PublicApprovalResponse>(`/api/acc/${encodeURIComponent(token)}`),

  submitPublicApprovalDecision: (
    token: string,
    payload: { decision: 'approve' | 'revisi'; feedback?: string },
  ) =>
    requestJson<PublicApprovalResponse>(`/api/acc/${encodeURIComponent(token)}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** `customerWa` membuktikan kepemilikan pesanan; admin cukup dengan tokennya. */
  getOrder: (code: string, customerWa?: string) =>
    requestJson<{
      order: Order;
      settings: PaymentSettings;
      customer?: CustomerProfile | null;
      midtransEnabled?: boolean;
    }>(`/api/orders/${encodeURIComponent(code)}`, {
      headers: customerWa
        ? { ...(adminHeaders() as Record<string, string>), 'x-customer-wa': customerWa }
        : adminHeaders(),
    }),

  /** Kotak masuk lintas-pesanan; pelanggan wajib menyertakan nomor WA pemilik. */
  inbox: (customerWa?: string) =>
    requestJson<{ viewer: 'studio' | 'customer'; threads: InboxThread[]; totalUnread: number }>(
      '/api/inbox',
      { headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders() },
    ),

  /** Percakapan pesanan; pelanggan wajib menyertakan nomor WA pemilik. */
  getOrderMessages: (code: string, customerWa?: string) =>
    requestJson<OrderConversation>(`/api/orders/${encodeURIComponent(code)}/messages`, {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  sendOrderMessage: (code: string, body: string, customerWa?: string, attachmentCode?: string) =>
    requestJson<{ message: OrderMessage }>(`/api/orders/${encodeURIComponent(code)}/messages`, {
      method: 'POST',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      body: JSON.stringify({ body, ...(attachmentCode ? { attachmentCode } : {}) }),
    }),

  markOrderMessagesRead: (code: string, customerWa?: string) =>
    requestJson<{ ok: boolean; updated: number }>(
      `/api/orders/${encodeURIComponent(code)}/messages/read`,
      {
        method: 'PATCH',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      },
    ),

  /** Versi proof desain beserta status persetujuan; pelanggan wajib menyertakan nomor WA. */
  getOrderProofs: (code: string, customerWa?: string) =>
    requestJson<OrderProofResult>(`/api/orders/${encodeURIComponent(code)}/proofs`, {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  createOrderProof: (code: string, fileLink: string, note: string) =>
    requestJson<{ proof: OrderProof; proofs: OrderProof[] }>(
      `/api/orders/${encodeURIComponent(code)}/proofs`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ fileLink, note }),
      },
    ),

  decideOrderProof: (
    code: string,
    proofId: string,
    decision: 'approve' | 'revisi',
    feedback: string,
    customerWa?: string,
  ) =>
    requestJson<{ proof: OrderProof; latest: OrderProof }>(
      `/api/orders/${encodeURIComponent(code)}/proofs/${encodeURIComponent(proofId)}/decision`,
      {
        method: 'POST',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
        body: JSON.stringify({ decision, feedback }),
      },
    ),

  createMidtransCharge: (
    code: string,
    method: 'qris' | 'bca_va' | 'bni_va' | 'bri_va' | 'permata_va',
    customerWa: string,
    forceNew = false,
  ) =>
    requestJson<MidtransChargeResult>('/api/payment/charge', {
      method: 'POST',
      headers: { 'x-customer-wa': customerWa },
      body: JSON.stringify({ code, method, ...(forceNew ? { forceNew: true } : {}) }),
    }),

  checkMidtransStatus: (code: string, customerWa: string) =>
    requestJson<{
      ok: boolean;
      paid: boolean;
      pending?: boolean;
      expired?: boolean;
      status: OrderStatus;
      expiresAt?: string;
      transactionStatus?: string;
      method?: MidtransChargeResult['method'];
      charge?: MidtransChargeResult;
    }>(`/api/payment/status?code=${encodeURIComponent(code)}`, {
      headers: { 'x-customer-wa': customerWa },
    }),

  // Sesi upload sekarang butuh identitas pemesan (lihat server/routes/drive.ts).
  // Tanpa nomor (untuk admin), identitas dibawa bearer token.
  getUploadSession: (customerWa?: string) =>
    requestJson<{ token: string; drive: boolean }>('/api/upload/session', {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  initDriveUpload: (
    token: string,
    payload: { fileName: string; mimeType: string; fileSize: number },
  ) =>
    requestJson<{ uploadUrl: string; formattedFileName: string }>('/api/drive/init-upload', {
      method: 'POST',
      headers: { 'x-upload-token': token },
      body: JSON.stringify(payload),
    }),

  finalizeDriveUpload: (token: string, driveFileId: string) =>
    requestJson<{
      id: number;
      code: string;
      url: string;
      proxyUrl: string;
      name: string;
      size: number;
      mime: string;
      storage: 'drive';
    }>('/api/drive/finalize-upload', {
      method: 'POST',
      headers: { 'x-upload-token': token },
      body: JSON.stringify({ driveFileId }),
    }),

  submitPaymentProof: (code: string, note: string, customerWa: string) =>
    requestJson<{ order: Order }>(
      `/api/orders/${encodeURIComponent(code)}/payment-proof`,
      {
        method: 'POST',
        headers: { 'x-customer-wa': customerWa },
        body: JSON.stringify({ note }),
      },
    ),

  requestOrderCancellation: (code: string, reason: string, customerWa: string) =>
    requestJson<{ order: Order }>(
      `/api/orders/${encodeURIComponent(code)}/cancel-request`,
      {
        method: 'POST',
        headers: { 'x-customer-wa': customerWa },
        body: JSON.stringify({ reason }),
      },
    ),

  submitReview: (payload: {
    orderCode?: string;
    name: string;
    role?: string;
    rating: number;
    comment: string;
    customerWa?: string;
  }) =>
    requestJson<{ review: Review }>('/api/reviews', {
      method: 'POST',
      headers: payload.customerWa ? { 'x-customer-wa': payload.customerWa } : {},
      body: JSON.stringify(payload),
    }),

  customerAuth: (wa: string) =>
    requestJson<{
      customer: { name: string; wa: string };
      orders: Order[];
      notice?: string;
    }>('/api/customer/auth', {
      method: 'POST',
      body: JSON.stringify({ wa }),
    }),

  lookupCustomer: (query: string) =>
    requestJson<CustomerLookupResult>('/api/customers/lookup', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  adminAuthStatus: () =>
    requestJson<{
      needsSetup: boolean;
      envPasswordConfigured: boolean;
      secretConfigured?: boolean;
      secretRequired?: boolean;
    }>('/api/admin/auth-status'),

  adminBootstrap: (password: string) =>
    requestJson<{ token: string; actor: string; roles?: string[] }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminLogin: (password: string) =>
    requestJson<{ token: string; actor?: string; roles?: string[] }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminMe: () =>
    requestJson<{ actor: string; roles: string[] }>('/api/admin/me', {
      headers: adminHeaders(),
    }),

  adminChangePassword: (current: string, next: string) =>
    requestJson<{ ok: boolean }>('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify({ current, next }),
    }),

  adminLogout: () =>
    requestJson<{ ok: boolean }>('/api/admin/logout', {
      method: 'POST',
      headers: adminHeaders(),
    }),

  adminDashboard: () =>
    requestJson<AdminDashboardResponse>('/api/admin/dashboard', {
      headers: adminHeaders(),
    }),

  adminCreateCustomerFollowUp: (payload: {
    customerWa: string;
    outcome: CustomerFollowUpOutcome;
    note: string;
    nextFollowUpAt: string | null;
  }) =>
    requestJson<{ followUp: CustomerFollowUp }>('/api/admin/customers/followups', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminCreateOrder: (payload: {
    name: string;
    wa: string;
    serviceId: string;
    brief: string;
    fileLink?: string;
    fileName?: string;
    orderType?: string;
    fileStatus?: string;
    specSummary?: string;
    deadlineAt?: string | null;
    qty?: number | null;
    widthCm?: number | null;
    heightCm?: number | null;
    price?: number | null;
  }) =>
    requestJson<{ order: Order }>('/api/admin/orders', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateOrder: (
    code: string,
    payload: {
      status?: OrderStatus;
      paid?: boolean;
      payment_status?: PaymentReviewStatus;
      price?: number | null;
      admin_note?: string;
      deadline_at?: string | null;
      production_tasks?: ProductionTask[];
      qc?: Partial<QcRecord>;
      workflow?: Partial<OrderWorkflow>;
      order_type?: string;
      file_status?: string;
      spec_summary?: string;
      priority?: 'normal' | 'urgent';
      customer_notified?: boolean;
      forceStatus?: boolean;
    },
  ) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateOrderProduction: (code: string, payload: { production_tasks?: ProductionTask[]; status?: OrderStatus }) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}/production`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateOrderQc: (code: string, payload: { qc: Partial<QcRecord> }) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}/qc`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateOrderPickup: (code: string, payload: { qty: number; note?: string }) =>
    requestJson<{ order: Order; pickup: Order['pickup'] }>(
      `/api/admin/orders/${encodeURIComponent(code)}/pickup`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  adminUpdateOrderDesign: (code: string, payload: { workflow: Partial<OrderWorkflow> }) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}/design`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateOrderField: (code: string, payload: { field: Partial<OrderWorkflow['field']> }) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}/field`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminGetInventory: () =>
    requestJson<{ items: InventoryItem[]; movements: InventoryMovement[]; audit: LaporanMutasi }>('/api/admin/inventory', {
      headers: adminHeaders(),
    }),

  adminCreateInventoryItem: (payload: {
    name: string;
    category: InventoryItem['category'];
    unit: string;
    minimum_quantity: number;
  }) =>
    requestJson<{ item: InventoryItem }>('/api/admin/inventory/items', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateInventoryItem: (id: string, payload: {
    name: string;
    category: InventoryItem['category'];
    unit: string;
    minimum_quantity: number;
    active: boolean;
  }) =>
    requestJson<{ item: InventoryItem }>(`/api/admin/inventory/items/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminRecordInventoryStocktake: (id: string, payload: { quantity: number; note: string }) =>
    requestJson<{ item: InventoryItem; movement: InventoryMovement | null; unchanged: boolean }>(
      `/api/admin/inventory/items/${encodeURIComponent(id)}/stocktake`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  adminRecordInventoryMovement: (id: string, payload: {
    type: InventoryMovementType;
    quantity: number;
    note: string;
    order_code?: string | null;
  }) =>
    requestJson<{ movement: InventoryMovement }>(
      `/api/admin/inventory/items/${encodeURIComponent(id)}/movements`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  adminSendPaymentReminder: (code: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/orders/${encodeURIComponent(code)}/payment-reminder`,
      {
        method: 'POST',
        headers: adminHeaders(),
      },
    ),

  adminResolveCancellation: (code: string, action: 'approve' | 'reject') =>
    requestJson<{ order: Order }>(
      `/api/admin/orders/${encodeURIComponent(code)}/cancel-request`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify({ action }),
      },
    ),

  adminBulkOrders: (codes: string[], payload: { status?: OrderStatus; paid?: boolean }) =>
    requestJson<{ updated: number }>('/api/admin/orders/bulk', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ codes, ...payload }),
    }),

  adminDeleteOrder: (code: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/orders/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    }),

  adminCreateService: (payload: Partial<Service>) =>
    requestJson<{ service: Service }>('/api/admin/services', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateService: (id: string, payload: Partial<Service>) =>
    requestJson<{ service: Service }>(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminDeleteService: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/services/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    }),

  adminCreatePromo: (payload: Partial<PromoCode>) =>
    requestJson<{ promo: PromoCode }>('/api/admin/promos', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdatePromo: (id: string, payload: Partial<PromoCode>) =>
    requestJson<{ promo: PromoCode }>(`/api/admin/promos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminDeletePromo: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/admin/promos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    }),

  adminModerateReview: (id: string, approved: boolean) =>
    requestJson<{ review: Review }>(`/api/admin/reviews/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify({ approved }),
    }),

  adminReplyReview: (id: string, reply: string) =>
    requestJson<{ review: Review }>(`/api/admin/reviews/${encodeURIComponent(id)}/reply`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify({ reply }),
    }),

  adminUpdateSettings: (payload: Partial<PaymentSettings>) =>
    requestJson<{ settings: PaymentSettings }>('/api/admin/settings', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminIntegrations: () =>
    requestJson<AdminIntegrationsStatus>('/api/admin/integrations', {
      headers: adminHeaders(),
    }),

  adminTestIntegration: (provider: string) =>
    requestJson<IntegrationTestResult>(
      `/api/admin/integrations/test/${encodeURIComponent(provider)}`,
      {
        method: 'POST',
        headers: adminHeaders(),
      },
    ),

  chatCapabilities: () =>
    requestJson<MessagingCapabilitiesResponse>('/api/chat/capabilities', {
      headers: adminHeaders(),
    }),

  adminUsers: () =>
    requestJson<{ users: Array<{ username: string; label: string; active: boolean; roles: string[]; lastLoginAt: string | null }> }>('/api/admin/users', {
      headers: adminHeaders(),
    }),

  adminSetUserRoles: (username: string, roles: string[]) =>
    requestJson<{ ok: boolean; username: string; roles: string[] }>(`/api/admin/users/${encodeURIComponent(username)}/roles`, {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ roles }),
    }),

  
  adminCreateUser: (payload: { username: string; password: string; label?: string; roles?: string[] }) =>
    requestJson<{ ok: boolean; username: string }>('/api/admin/users', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

adminVerifyDriveFile: (payload: {
    url?: string;
    fileId?: string;
    orderCode?: string;
  }) =>
    requestJson<DriveVerifyResult>('/api/admin/drive/verify', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminGetProcurement: () =>
    requestJson<{ suppliers: Supplier[]; purchaseOrders: PurchaseOrder[] }>(
      '/api/admin/procurement',
      { headers: adminHeaders() },
    ),

  adminCreateSupplier: (payload: SupplierPayload) =>
    requestJson<{ supplier: Supplier }>('/api/admin/suppliers', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdateSupplier: (id: string, payload: SupplierPayload & { active: boolean }) =>
    requestJson<{ supplier: Supplier }>(`/api/admin/suppliers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminCreatePurchaseOrder: (payload: PurchaseOrderPayload) =>
    requestJson<{ purchaseOrder: PurchaseOrder }>('/api/admin/purchase-orders', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

  adminUpdatePurchaseOrder: (id: string, payload: PurchaseOrderPayload) =>
    requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/admin/purchase-orders/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  adminMarkPurchaseOrderOrdered: (id: string) =>
    requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/admin/purchase-orders/${encodeURIComponent(id)}/order`,
      { method: 'POST', headers: adminHeaders() },
    ),

  adminReceivePurchaseOrder: (id: string, lines?: PurchaseOrderReceiptPayload[]) =>
    requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/admin/purchase-orders/${encodeURIComponent(id)}/receive`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ lines }),
      },
    ),

  adminCancelPurchaseOrder: (id: string) =>
    requestJson<{ purchaseOrder: PurchaseOrder }>(
      `/api/admin/purchase-orders/${encodeURIComponent(id)}/cancel`,
      { method: 'POST', headers: adminHeaders() },
    ),

  /** Kunci publik VAPID + status kesiapan server. Tidak berisi rahasia. */
  pushConfig: () => requestJson<PushConfigResponse>('/api/push/config'),

  pushSubscribe: (subscription: SerializedPushSubscription, customerWa?: string) =>
    requestJson<{
      ok: boolean;
      role: 'admin' | 'customer';
      customerWa: string | null;
      configured: boolean;
      total: number;
    }>('/api/push/subscribe', {
      method: 'POST',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      body: JSON.stringify(subscription),
    }),

  pushUnsubscribe: (subscription: SerializedPushSubscription, customerWa?: string) =>
    requestJson<{ ok: boolean; removed: number }>('/api/push/subscribe', {
      method: 'DELETE',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      body: JSON.stringify(subscription),
    }),

  pushTest: (customerWa?: string) =>
    requestJson<{ ok: boolean; sent: number; failed: number }>('/api/push/test', {
      method: 'POST',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  chatConversations: (customerWa?: string) =>
    requestJson<{ conversations: ChatConversation[] }>('/api/chat/conversations', {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  chatUnread: (customerWa?: string) =>
    requestJson<{ total: number }>('/api/chat/unread', {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  chatOpen: (options: { customerWa?: string; adminTargetWa?: string; subject?: string } = {}) =>
    requestJson<{ conversation: ChatConversation }>('/api/chat/conversations', {
      method: 'POST',
      headers: options.customerWa ? { 'x-customer-wa': options.customerWa } : adminHeaders(),
      body: JSON.stringify({
        customerWa: options.adminTargetWa,
        subject: options.subject,
      }),
    }),

  chatMessages: (
    id: string,
    options: { customerWa?: string; before?: string | null; limit?: number } = {},
  ) => {
    const query = new URLSearchParams();
    if (options.before) query.set('before', options.before);
    if (options.limit) query.set('limit', String(options.limit));
    const suffix = query.size > 0 ? `?${query.toString()}` : '';
    return requestJson<
      ChatMessagePage & { viewer: { role: 'admin' | 'customer'; name: string } }
    >(`/api/chat/conversations/${encodeURIComponent(id)}/messages${suffix}`, {
      headers: options.customerWa ? { 'x-customer-wa': options.customerWa } : adminHeaders(),
    });
  },

  chatUpdates: (id: string, customerWa?: string) =>
    requestJson<{ conversation: ChatConversation; messages: ChatMessage[] }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/updates`,
      {
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      },
    ),

  chatSend: (
    id: string,
    body: string,
    clientMessageId: string,
    customerWa?: string,
    attachmentCode?: string | null,
  ) =>
    requestJson<{ message: ChatMessage; created: boolean }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/messages`,
      {
        method: 'POST',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
        body: JSON.stringify(
          attachmentCode ? { body, clientMessageId, attachmentCode } : { body, clientMessageId },
        ),
      },
    ),

  chatMarkRead: (id: string, customerWa?: string) =>
    requestJson<{ ok: boolean; marked: number }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/read`,
      {
        method: 'POST',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      },
    ),

  chatWaContacts: (query = '') => {
    const q = query.trim();
    const suffix = q ? `?q=${encodeURIComponent(q)}` : '';
    return requestJson<{ contacts: WaContact[] }>(`/api/chat/wa/contacts${suffix}`, {
      headers: adminHeaders(),
    });
  },

  chatWaSync: (includeMessages = true) =>
    requestJson<WaSyncSummary>('/api/chat/wa/sync', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ includeMessages }),
    }),

  chatConversationWaSync: (id: string) =>
    requestJson<{ ok: boolean; imported: number; name: string; error?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-sync`,
      {
        method: 'POST',
        headers: adminHeaders(),
      },
    ),

  chatUpdateConversation: (
    id: string,
    patch: { customerName?: string; status?: 'open' | 'closed' },
  ) =>
    requestJson<{ conversation: ChatConversation | null }>(
      `/api/chat/conversations/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify(patch),
      },
    ),

  chatWaReact: (id: string, waMessageId: string, emoji: string, messageId?: string) =>
    requestJson<{ ok: boolean; error?: string; reaction?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-react`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ waMessageId, emoji, messageId }),
      },
    ),

  chatEditMessage: (id: string, messageId: string, body: string, customerWa?: string) =>
    requestJson<{ ok: boolean; message: ChatMessage }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
        body: JSON.stringify({ body }),
      },
    ),

  chatDeleteMessage: (
    id: string,
    messageId: string,
    forEveryone = false,
    customerWa?: string,
  ) =>
    requestJson<{ ok: boolean; message: ChatMessage }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}${
        forEveryone ? '?forEveryone=1' : ''
      }`,
      {
        method: 'DELETE',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      },
    ),

  chatMessageMeta: (
    id: string,
    messageId: string,
    patch: { starred?: boolean; pinned?: boolean },
    customerWa?: string,
  ) =>
    requestJson<{ ok: boolean; meta: { starred: boolean; pinned: boolean } }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/meta`,
      {
        method: 'POST',
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
        body: JSON.stringify(patch),
      },
    ),

  chatForwardMessage: (id: string, messageId: string, targetConversationId: string) =>
    requestJson<{ ok: boolean; message: ChatMessage }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/forward`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify({ targetConversationId }),
      },
    ),

  chatSendWaMedia: (
    id: string,
    payload: {
      base64: string;
      filename: string;
      mime: string;
      caption?: string;
      replyMessageId?: string;
      asSticker?: boolean;
      ptt?: boolean;
      audioBase64?: string;
      audioMime?: string;
      audioDurationSec?: number;
      sendAudioToWa?: boolean;
    },
  ) =>
    requestJson<{ ok: boolean; message: ChatMessage; error?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-media`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  chatSendWaContact: (id: string, payload: { contactName: string; contactPhone: string }) =>
    requestJson<{ ok: boolean; message: ChatMessage; error?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-contact`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  chatSendWaPoll: (
    id: string,
    payload: { question: string; options: string[]; maxAnswer?: number },
  ) =>
    requestJson<{ ok: boolean; message: ChatMessage; error?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-poll`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  chatSendWaLocation: (
    id: string,
    payload: { latitude: string; longitude: string; name?: string; address?: string },
  ) =>
    requestJson<{ ok: boolean; message: ChatMessage; error?: string }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/wa-location`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  chatSendTyping: (id: string, action: 'start' | 'recording' | 'stop') =>
    requestJson<{ ok: boolean }>(`/api/chat/conversations/${encodeURIComponent(id)}/typing`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ action }),
    }),

  chatWaStatuses: () =>
    requestJson<{ statuses: import('./types').WaStatus[] }>('/api/chat/wa/statuses', {
      headers: adminHeaders(),
    }),

  chatCreateWaStatus: (payload: {
    kind: 'text' | 'image' | 'video' | 'audio';
    text?: string;
    backgroundColor?: string;
    textColor?: string;
    base64?: string;
    filename?: string;
    mime?: string;
    caption?: string;
  }) =>
    requestJson<{ ok: boolean; status: import('./types').WaStatus; error?: string }>(
      '/api/chat/wa/statuses',
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      },
    ),

  chatDeleteWaStatus: (id: string) =>
    requestJson<{ ok: boolean; error?: string }>(
      `/api/chat/wa/statuses/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: adminHeaders(),
      },
    ),

  chatUpdateMeta: (
    id: string,
    patch: {
      archived?: boolean;
      mutedUntil?: string | null;
      pinned?: boolean;
      assignedTo?: string;
      manualUnread?: boolean;
      favorite?: boolean;
      listLabel?: string;
    },
  ) =>
    requestJson<{ ok: boolean; meta: Record<string, unknown> }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/meta`,
      {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(patch),
      },
    ),

  chatClearMessages: (id: string) =>
    requestJson<{ ok: boolean; deleted: number }>(
      `/api/chat/conversations/${encodeURIComponent(id)}/clear`,
      {
        method: 'POST',
        headers: adminHeaders(),
      },
    ),

  chatDeleteConversation: (id: string) =>
    requestJson<{ ok: boolean }>(
      `/api/chat/conversations/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: adminHeaders(),
      },
    ),

  notifications: (customerWa?: string, before?: string | null) => {
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    return requestJson<NotificationPage & { preferences: NotificationPreferences }>(
      `/api/notifications${query}`,
      {
        headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      },
    );
  },

  notificationUnread: (customerWa?: string) =>
    requestJson<{ total: number }>('/api/notifications/unread-count', {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  notificationRead: (id: string, customerWa?: string) =>
    requestJson<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  notificationsReadAll: (customerWa?: string) =>
    requestJson<{ ok: boolean; marked: number }>('/api/notifications/read-all', {
      method: 'POST',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  notificationPreferences: (customerWa?: string) =>
    requestJson<{ preferences: NotificationPreferences }>('/api/notifications/preferences', {
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
    }),

  saveNotificationPreferences: (
    preferences: Partial<NotificationPreferences>,
    customerWa?: string,
  ) =>
    requestJson<{ preferences: NotificationPreferences }>('/api/notifications/preferences', {
      method: 'PATCH',
      headers: customerWa ? { 'x-customer-wa': customerWa } : adminHeaders(),
      body: JSON.stringify(preferences),
    }),
};
