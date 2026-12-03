import type {
  AdminIntegrationsStatus,
  AuditEntry,
  CustomerSummary,
  GatewayFlags,
  MidtransChargeResult,
  Order,
  OrderStatus,
  PaymentReviewStatus,
  PaymentSettings,
  PromoCode,
  QuoteSelection,
  Review,
  Service,
} from './types';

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
  gateways?: GatewayFlags;
}

export interface AdminDashboardResponse {
  orders: Order[];
  services: Service[];
  promos: PromoCode[];
  reviews: Review[];
  customers: CustomerSummary[];
  settings: PaymentSettings;
  audits: AuditEntry[];
}

const CUSTOMER_STORAGE_KEY = 'intorma-customer-session';
let memoryAdminToken: string | null = null;

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export function setAdminToken(token: string | null) {
  memoryAdminToken = token;
}

export function getSavedCustomer(): { name: string; wa: string } | null {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as { name: string; wa: string }) : null;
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

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

function adminHeaders(): HeadersInit {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const api = {
  bootstrap: () => requestJson<BootstrapResponse>('/api/bootstrap'),

  validatePromo: (code: string, subtotal: number) =>
    requestJson<{
      valid: boolean;
      promo: { code: string; description: string; type: 'percent' | 'fixed'; value: number };
      discount: number;
    }>('/api/promo/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),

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
    requestJson<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getOrder: (code: string) =>
    requestJson<{ order: Order; settings: PaymentSettings; midtransEnabled?: boolean }>(
      `/api/orders/${encodeURIComponent(code)}`,
    ),

  createMidtransCharge: (
    code: string,
    method: 'qris' | 'bca_va' | 'bni_va' | 'bri_va' | 'permata_va',
  ) =>
    requestJson<MidtransChargeResult>('/api/payment/charge', {
      method: 'POST',
      body: JSON.stringify({ code, method }),
    }),

  checkMidtransStatus: (code: string) =>
    requestJson<{
      ok: boolean;
      paid: boolean;
      pending?: boolean;
      status: OrderStatus;
      expiresAt?: string;
      transactionStatus?: string;
    }>(`/api/payment/status?code=${encodeURIComponent(code)}`),

  getUploadSession: () =>
    requestJson<{ token: string; drive: boolean }>('/api/upload/session'),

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

  submitPaymentProof: (code: string, note: string) =>
    requestJson<{ order: Order }>(
      `/api/orders/${encodeURIComponent(code)}/payment-proof`,
      {
        method: 'POST',
        body: JSON.stringify({ note }),
      },
    ),

  submitReview: (payload: {
    orderCode?: string;
    name: string;
    role?: string;
    rating: number;
    comment: string;
  }) =>
    requestJson<{ review: Review }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  customerAuth: (wa: string, name?: string) =>
    requestJson<{ customer: { name: string; wa: string }; orders: Order[] }>(
      '/api/customer/auth',
      {
        method: 'POST',
        body: JSON.stringify({ wa, name }),
      },
    ),

  adminAuthStatus: () =>
    requestJson<{ needsSetup: boolean; envPasswordConfigured: boolean }>('/api/admin/auth-status'),

  adminBootstrap: (password: string) =>
    requestJson<{ token: string; actor: string }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminLogin: (password: string) =>
    requestJson<{ token: string; actor?: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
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

  adminUpdateOrder: (
    code: string,
    payload: {
      status?: OrderStatus;
      paid?: boolean;
      payment_status?: PaymentReviewStatus;
      price?: number | null;
      admin_note?: string;
      deadline_at?: string | null;
      forceStatus?: boolean;
    },
  ) =>
    requestJson<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    }),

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
};
