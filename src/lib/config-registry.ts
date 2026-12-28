/**
 * Configuration Registry & Lifecycle Engine (Blueprint v4 Bab 46–60).
 *
 * Semua modul murni: tidak memakai eval, dynamic code, SQL bebas, atau HTML bebas.
 * Guardrail keamanan, legal, dan integritas data dikunci (`lockedGuardrail: true`)
 * dan tidak dapat dinonaktifkan dari Owner Control Center.
 */
import { rolesHavePermission, type RoleKey } from './rbac';

export type ConfigDomain =
  | 'company'
  | 'billing'
  | 'order'
  | 'design'
  | 'production'
  | 'inventory'
  | 'notifications'
  | 'hr'
  | 'payroll'
  | 'security';

export type ConfigValueType =
  | 'string'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'enum'
  | 'time'
  | 'json'
  | 'string_list';

export type ConfigScopeType = 'global' | 'company' | 'location' | 'department' | 'grade';

export type ConfigRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ConfigVersionStatus = 'draft' | 'published' | 'superseded' | 'rolled_back';

export interface ConfigValidationRule {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  enumValues?: readonly string[];
  pattern?: string;
  requiredTrue?: boolean;
  maxItems?: number;
}

export interface ConfigDefinition {
  key: string;
  domain: ConfigDomain;
  label: string;
  valueType: ConfigValueType;
  defaultValue: unknown;
  validation: ConfigValidationRule;
  allowedScopes: readonly ConfigScopeType[];
  riskLevel: ConfigRiskLevel;
  requiresApproval: boolean;
  lockedGuardrail: boolean;
  sensitive: boolean;
  editableWithoutDeploy: boolean;
  description: string;
  helpText: string;
  unit?: string;
}

export interface ConfigVersionRecord {
  id: string;
  config_key: string;
  company_id: string;
  location_id: string;
  scope_type: ConfigScopeType;
  scope_id: string;
  value_json: unknown;
  version_number: number;
  status: ConfigVersionStatus;
  effective_from: string;
  effective_until: string | null;
  reason: string;
  source_document: string;
  diff_json: Record<string, unknown>;
  impact_summary_json: Record<string, unknown>;
  rolled_back_from_id: string | null;
  created_by: string;
  approved_by: string | null;
  published_by: string | null;
  created_at: string;
  approved_at: string | null;
  published_at: string | null;
}

export interface ConfigAuditLogRecord {
  id: string;
  config_key: string;
  version_id: string | null;
  action: string;
  actor: string;
  before_hash: string;
  after_hash: string;
  diff_json: Record<string, unknown>;
  reason: string;
  correlation_id: string;
  created_at: string;
}

export interface ConfigScopeContext {
  companyId?: string;
  locationId?: string;
  departmentId?: string;
  gradeId?: string;
  at?: string | Date;
}

export interface ConfigResolutionResult {
  key: string;
  value: unknown;
  source: 'system_default' | ConfigScopeType;
  versionId: string | null;
  versionNumber: number;
  effectiveFrom: string | null;
}

export interface UnsupportedCapability {
  id: string;
  area: string;
  title: string;
  reason: string;
}

export const CONFIG_DOMAIN_LABELS: Record<ConfigDomain, string> = {
  company: 'Profil Perusahaan & Cabang',
  billing: 'Billing, DP & Penagihan',
  order: 'Order & SLA',
  design: 'Desain & Approval Proof',
  production: 'Produksi, SPK & Shift',
  inventory: 'Persediaan & Gudang',
  notifications: 'Notifikasi & Jam Tenang',
  hr: 'HR & Kehadiran',
  payroll: 'Payroll, Kenaikan & Upah Minimum',
  security: 'Guardrail Keamanan & Legal',
};

/**
 * Daftar kapabilitas yang secara eksplisit memerlukan pengembangan kode,
 * bukan tombol palsu di Owner Control Center (Blueprint v4 Bab 46.1 & 48.1).
 */
export const UNSUPPORTED_CAPABILITIES: readonly UnsupportedCapability[] = [
  {
    id: 'new_payment_provider',
    area: 'Integrasi',
    title: 'Tambah payment gateway baru (di luar Midtrans / transfer manual)',
    reason: 'Belum didukung — perlu pengembangan adaptor API, verifikasi signature webhook, dan uji idempotency.',
  },
  {
    id: 'custom_code_formula',
    area: 'Rule Builder',
    title: 'Menjalankan JavaScript, SQL, HTML bebas, atau webhook arbitrer',
    reason: 'Dilarang demi keamanan. Gunakan Rule Builder allowlist deterministik.',
  },
  {
    id: 'fingerprint_hardware',
    area: 'HR & Absensi',
    title: 'Integrasi langsung mesin fingerprint merek tertentu',
    reason: 'Belum didukung — perlu pengembangan adaptor impor/API perangkat setelah modul absensi aktif.',
  },
  {
    id: 'auto_bank_payout',
    area: 'Payroll',
    title: 'Auto-transfer payroll langsung ke rekening karyawan',
    reason: 'Belum didukung — payroll tetap memerlukan preview, approval, lock periode, dan bukti transfer manual.',
  },
  {
    id: 'wa_business_webhook_auto',
    area: 'Notifikasi',
    title: 'Template resmi Meta WhatsApp Business & automasi penuh multi-kanal',
    reason: 'Belum didukung penuh — perlu persetujuan template Meta dan secret provider di server.',
  },
];

export const CONFIG_DEFINITIONS: readonly ConfigDefinition[] = [
  // Company
  {
    key: 'company.name',
    domain: 'company',
    label: 'Nama Badan Usaha / Studio',
    valueType: 'string',
    defaultValue: 'in.torma',
    validation: { minLength: 2, maxLength: 100 },
    allowedScopes: ['company'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Nama resmi studio yang muncul pada nota, invoice, dan portal pelanggan.',
    helpText: 'Perubahan berlaku langsung untuk dokumen baru; snapshot lama tidak berubah.',
  },
  {
    key: 'company.timezone',
    domain: 'company',
    label: 'Zona Waktu Operasional',
    valueType: 'enum',
    defaultValue: 'Asia/Pontianak',
    validation: { enumValues: ['Asia/Pontianak', 'Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Zona waktu tampilan deadline, absensi, dan laporan cabang.',
    helpText: 'Database tetap menyimpan timestamp dalam UTC.',
  },
  {
    key: 'company.operating_hours_label',
    domain: 'company',
    label: 'Jam Operasional Studio',
    valueType: 'string',
    defaultValue: 'Senin–Sabtu, 08:30–17:30 WIB',
    validation: { minLength: 4, maxLength: 120 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Teks jam buka yang ditampilkan ke pelanggan.',
    helpText: 'Dapat diatur berbeda per cabang.',
  },
  // Billing & DP
  {
    key: 'billing.dp_min_percent',
    domain: 'billing',
    label: 'Persentase DP Minimum',
    valueType: 'integer',
    defaultValue: 50,
    validation: { min: 0, max: 100 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Persentase uang muka minimum sebelum pesanan dapat dilepas ke produksi.',
    unit: '%',
    helpText: '0% hanya berlaku bila perusahaan mengizinkan termin kredit yang disetujui.',
  },
  {
    key: 'billing.payment_terms_days',
    domain: 'billing',
    label: 'Termin Jatuh Tempo Default',
    valueType: 'integer',
    defaultValue: 7,
    validation: { min: 0, max: 90 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jumlah hari jatuh tempo invoice untuk pelanggan termin.',
    unit: 'hari',
    helpText: 'Invoice yang sudah terbit tetap menyimpan tanggal jatuh tempo aslinya.',
  },
  {
    key: 'billing.reminder_days_before_due',
    domain: 'billing',
    label: 'Reminder Sebelum Jatuh Tempo',
    valueType: 'integer',
    defaultValue: 2,
    validation: { min: 0, max: 30 },
    allowedScopes: ['company'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'H-berapa hari reminder penagihan sopan dibuat sebelum jatuh tempo.',
    unit: 'hari',
    helpText: 'Perubahan tidak langsung mengirim ulang reminder lama secara massal.',
  },
  {
    key: 'billing.max_discount_percent_admin',
    domain: 'billing',
    label: 'Batas Diskon Maksimum Admin',
    valueType: 'integer',
    defaultValue: 10,
    validation: { min: 0, max: 50 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'high',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Diskon di atas batas ini memerlukan persetujuan Owner.',
    unit: '%',
    helpText: 'Perubahan berisiko tinggi: wajib alasan & audit.',
  },
  // Order & SLA
  {
    key: 'order.sla_warning_hours',
    domain: 'order',
    label: 'Ambang Peringatan SLA',
    valueType: 'integer',
    defaultValue: 72,
    validation: { min: 6, max: 720 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Batas jam menjelang deadline ketika desain belum siap diberi peringatan.',
    unit: 'jam',
    helpText: 'Contoh: 72 jam = 3 hari sebelum target selesai.',
  },
  {
    key: 'order.sla_critical_hours',
    domain: 'order',
    label: 'Ambang Kritis Verifikasi SLA',
    valueType: 'integer',
    defaultValue: 24,
    validation: { min: 1, max: 168 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Batas jam menjelang deadline ketika antrean verifikasi masuk prioritas kritis.',
    unit: 'jam',
    helpText: 'Harus lebih kecil dari ambang peringatan SLA.',
  },
  // Design & Approval
  {
    key: 'design.default_revision_quota',
    domain: 'design',
    label: 'Kuota Revisi Proof Default',
    valueType: 'integer',
    defaultValue: 3,
    validation: { min: 0, max: 20 },
    allowedScopes: ['company'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jumlah revisi desain default pada tautan ACC baru.',
    unit: 'kali',
    helpText: 'Proof yang sudah terbit tetap memakai kuota snapshot awalnya.',
  },
  // Production
  {
    key: 'production.daily_capacity',
    domain: 'production',
    label: 'Kapasitas Pesanan Harian Studio',
    valueType: 'integer',
    defaultValue: 6,
    validation: { min: 1, max: 500 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Acuan jumlah pesanan/SPK per hari untuk estimasi antrean & express.',
    unit: 'order/hari',
    helpText: 'Dapat dibedakan per cabang.',
  },
  // Inventory
  {
    key: 'inventory.reorder_lead_days',
    domain: 'inventory',
    label: 'Lead Time Restock Default',
    valueType: 'integer',
    defaultValue: 3,
    validation: { min: 0, max: 60 },
    allowedScopes: ['company', 'location'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Estimasi waktu kedatangan bahan default bila pemasok belum memiliki nilai sendiri.',
    unit: 'hari',
    helpText: 'Dipakai untuk saran restock dan peringatan stok menipis.',
  },
  // Notifications
  {
    key: 'notifications.quiet_hours_start',
    domain: 'notifications',
    label: 'Mulai Jam Tenang Notifikasi',
    valueType: 'time',
    defaultValue: '21:00',
    validation: { pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
    allowedScopes: ['company', 'location'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jam mulai penahanan push/pengingat non-darurat.',
    helpText: 'Format 24 jam HH:mm.',
  },
  {
    key: 'notifications.quiet_hours_end',
    domain: 'notifications',
    label: 'Selesai Jam Tenang Notifikasi',
    valueType: 'time',
    defaultValue: '07:00',
    validation: { pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
    allowedScopes: ['company', 'location'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jam berakhirnya penahanan notifikasi.',
    helpText: 'Format 24 jam HH:mm.',
  },
  // HR
  {
    key: 'hr.shift_start_time',
    domain: 'hr',
    label: 'Jam Masuk Kerja Standar',
    valueType: 'string',
    defaultValue: '08:00',
    validation: { pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
    allowedScopes: ['company', 'location', 'department'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jam mulai kerja harian (WIB) sebagai acuan status tepat waktu dan keterlambatan.',
    unit: 'WIB',
    helpText: 'Format 24 jam HH:mm, misalnya 08:00 atau 09:00.',
  },
  {
    key: 'hr.shift_end_time',
    domain: 'hr',
    label: 'Jam Pulang Kerja Standar',
    valueType: 'string',
    defaultValue: '17:00',
    validation: { pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
    allowedScopes: ['company', 'location', 'department'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jam selesai kerja harian (WIB) sebagai acuan pulang lebih awal.',
    unit: 'WIB',
    helpText: 'Format 24 jam HH:mm, misalnya 17:00 atau 18:00.',
  },
  {
    key: 'hr.break_duration_minutes',
    domain: 'hr',
    label: 'Durasi Istirahat Standar',
    valueType: 'integer',
    defaultValue: 90,
    validation: { min: 0, max: 240 },
    allowedScopes: ['company', 'location', 'department'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jatah waktu istirahat harian karyawan (bawaan 90 menit / 1,5 jam). Fleksibel saat karyawan mencatat istirahat aktual.',
    unit: 'menit',
    helpText: 'Set 0 bila tidak memakai batas istirahat, atau 90 untuk 1,5 jam.',
  },
  {
    key: 'hr.late_tolerance_minutes',
    domain: 'hr',
    label: 'Toleransi Keterlambatan Absensi',
    valueType: 'integer',
    defaultValue: 10,
    validation: { min: 0, max: 60 },
    allowedScopes: ['company', 'location', 'department'],
    riskLevel: 'medium',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Batas menit toleransi sebelum status kehadiran ditandai terlambat.',
    unit: 'menit',
    helpText: 'Keterlambatan tidak otomatis menjadi potongan gaji.',
  },
  {
    key: 'hr.annual_leave_days',
    domain: 'hr',
    label: 'Jatah Cuti Tahunan Bawaan',
    valueType: 'integer',
    defaultValue: 12,
    validation: { min: 0, max: 365 },
    allowedScopes: ['company', 'department'],
    riskLevel: 'low',
    requiresApproval: false,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Jatah cuti tahunan bawaan per karyawan bila belum ada saldo khusus di menu Cuti.',
    unit: 'hari',
    helpText: 'Saldo khusus per karyawan/tahun di menu HR & Payroll → Cuti akan mengalahkan nilai bawaan ini.',
  },
  {
    key: 'hr.salary_review_cycle_months',
    domain: 'hr',
    label: 'Siklus Review Gaji Berkala',
    valueType: 'integer',
    defaultValue: 12,
    validation: { min: 3, max: 24 },
    allowedScopes: ['company'],
    riskLevel: 'high',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Interval peninjauan struktur & skala upah, masa kerja, dan performa.',
    unit: 'bulan',
    helpText: 'Hanya menghasilkan usulan review; perubahan gaji tetap butuh approval.',
  },
  // Payroll
  {
    key: 'payroll.tenure_increase_rate_pct',
    domain: 'payroll',
    label: 'Tarif Kenaikan Masa Kerja / Tahun',
    valueType: 'decimal',
    defaultValue: 1.5,
    validation: { min: 0, max: 10 },
    allowedScopes: ['company', 'grade'],
    riskLevel: 'high',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Contoh kebijakan internal untuk usulan kenaikan per tahun masa kerja penuh.',
    unit: '%',
    helpText: 'Bukan angka wajib UU; berlaku sebagai usulan dan hanya untuk periode baru.',
  },
  {
    key: 'payroll.tenure_increase_cap_pct',
    domain: 'payroll',
    label: 'Batas Akumulasi Kenaikan Masa Kerja',
    valueType: 'decimal',
    defaultValue: 10,
    validation: { min: 0, max: 50 },
    allowedScopes: ['company', 'grade'],
    riskLevel: 'high',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Batas akumulasi kenaikan masa kerja dalam grade yang sama.',
    unit: '%',
    helpText: 'Mencegah gaji keluar dari rentang grade tanpa promosi.',
  },
  {
    key: 'payroll.max_cycle_increase_pct',
    domain: 'payroll',
    label: 'Batas Maksimal Kenaikan per Siklus',
    valueType: 'decimal',
    defaultValue: 5,
    validation: { min: 0, max: 30 },
    allowedScopes: ['company'],
    riskLevel: 'high',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Batas gabungan usulan kenaikan masa kerja + merit sebelum promosi/penyesuaian hukum.',
    unit: '%',
    helpText: 'Penyesuaian upah minimum wajib diproses terpisah.',
  },
  {
    key: 'payroll.overtime_divisor',
    domain: 'payroll',
    label: 'Pembagi Upah Sejam Lembur',
    valueType: 'integer',
    defaultValue: 173,
    validation: { min: 100, max: 250 },
    allowedScopes: ['company'],
    riskLevel: 'critical',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Pembagi bulanan (upah pokok + tunjangan tetap) untuk menghitung upah lembur sejam.',
    helpText: 'Acuan UU 27/2026: 173. Perubahan wajib menyertakan nomor/URL dasar hukum resmi.',
  },
  {
    key: 'payroll.micro_small_exception_verified',
    domain: 'payroll',
    label: 'Pengecualian Usaha Mikro/Kecil (Terverifikasi)',
    valueType: 'boolean',
    defaultValue: false,
    validation: {},
    allowedScopes: ['company'],
    riskLevel: 'critical',
    requiresApproval: true,
    lockedGuardrail: false,
    sensitive: false,
    editableWithoutDeploy: true,
    description: 'Default nonaktif. Hanya boleh diaktifkan setelah klasifikasi usaha & kesepakatan tertulis diverifikasi ahli.',
    helpText: 'Jangan mengaktifkan hanya karena badan usaha berbentuk CV.',
  },
  // Locked guardrails (cannot be turned off even by Owner)
  {
    key: 'security.audit_log.enabled',
    domain: 'security',
    label: 'Audit Log Wajib',
    valueType: 'boolean',
    defaultValue: true,
    validation: { requiredTrue: true },
    allowedScopes: ['global'],
    riskLevel: 'critical',
    requiresApproval: true,
    lockedGuardrail: true,
    sensitive: false,
    editableWithoutDeploy: false,
    description: 'Mencatat seluruh aksi sensitif (harga, pembayaran, proof, QC, stok, role, konfigurasi).',
    helpText: 'Dikunci sistem — tidak dapat dinonaktifkan oleh siapa pun.',
  },
  {
    key: 'security.proof_approval_gate.enabled',
    domain: 'security',
    label: 'Gerbang Persetujuan Proof Wajib',
    valueType: 'boolean',
    defaultValue: true,
    validation: { requiredTrue: true },
    allowedScopes: ['global'],
    riskLevel: 'critical',
    requiresApproval: true,
    lockedGuardrail: true,
    sensitive: false,
    editableWithoutDeploy: false,
    description: 'Menolak penyelesaian SPK bila proof terbaru masih menunggu atau revisi.',
    helpText: 'Dikunci sistem — tidak dapat dinonaktifkan melalui workflow/settings.',
  },
  {
    key: 'payroll.enforce_legal_minimum',
    domain: 'security',
    label: 'Validasi Upah Minimum Wajib',
    valueType: 'boolean',
    defaultValue: true,
    validation: { requiredTrue: true },
    allowedScopes: ['global'],
    riskLevel: 'critical',
    requiresApproval: true,
    lockedGuardrail: true,
    sensitive: false,
    editableWithoutDeploy: false,
    description: 'Memblokir payroll yang berada di bawah UMK/UMP lokasi kerja yang berlaku.',
    helpText: 'Dikunci sistem — tidak dapat dimatikan dari Owner Control Center.',
  },
];

const DEFINITIONS_BY_KEY = new Map(CONFIG_DEFINITIONS.map((def) => [def.key, def]));

export function getConfigDefinition(key: string): ConfigDefinition | undefined {
  return DEFINITIONS_BY_KEY.get(key);
}

/**
 * Kontrol akses domain konfigurasi di backend.
 * Saat ini hanya OWNER yang memegang config:view/config:draft/config:publish.
 */
export function canAccessConfigDomain(
  roles: readonly RoleKey[],
  domain: ConfigDomain,
): boolean {
  if (rolesHavePermission(roles, 'config:view') || rolesHavePermission(roles, 'settings:manage')) {
    return true;
  }
  if (domain === 'payroll' || domain === 'hr') {
    return rolesHavePermission(roles, 'payroll:manage') || rolesHavePermission(roles, 'hr:manage');
  }
  return false;
}

const FORBIDDEN_SCRIPT_PATTERN = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b/i;

export function validateConfigValue(
  def: ConfigDefinition,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (def.lockedGuardrail && def.validation.requiredTrue && value !== true) {
    return {
      ok: false,
      error: `Guardrail wajib "${def.label}" (${def.key}) dikunci sistem dan tidak dapat dinonaktifkan.`,
    };
  }

  switch (def.valueType) {
    case 'boolean':
      if (typeof value !== 'boolean') return { ok: false, error: 'Nilai harus berupa boolean (true/false).' };
      if (def.validation.requiredTrue && value !== true) {
        return { ok: false, error: 'Pengaturan wajib ini tidak boleh bernilai false.' };
      }
      return { ok: true, value };

    case 'integer': {
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n) || !Number.isInteger(n)) {
        return { ok: false, error: 'Nilai harus berupa bilangan bulat.' };
      }
      if (def.validation.min !== undefined && n < def.validation.min) {
        return { ok: false, error: `Nilai minimal ${def.validation.min}.` };
      }
      if (def.validation.max !== undefined && n > def.validation.max) {
        return { ok: false, error: `Nilai maksimal ${def.validation.max}.` };
      }
      return { ok: true, value: n };
    }

    case 'decimal': {
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n)) {
        return { ok: false, error: 'Nilai harus berupa angka valid.' };
      }
      if (def.validation.min !== undefined && n < def.validation.min) {
        return { ok: false, error: `Nilai minimal ${def.validation.min}.` };
      }
      if (def.validation.max !== undefined && n > def.validation.max) {
        return { ok: false, error: `Nilai maksimal ${def.validation.max}.` };
      }
      return { ok: true, value: Math.round(n * 10_000) / 10_000 };
    }

    case 'string':
    case 'time': {
      if (typeof value !== 'string') return { ok: false, error: 'Nilai harus berupa teks.' };
      const trimmed = value.trim();
      if (FORBIDDEN_SCRIPT_PATTERN.test(trimmed)) {
        return { ok: false, error: 'Input mengandung pola skrip berbahaya yang ditolak sistem.' };
      }
      if (def.validation.minLength !== undefined && trimmed.length < def.validation.minLength) {
        return { ok: false, error: `Minimal ${def.validation.minLength} karakter.` };
      }
      if (def.validation.maxLength !== undefined && trimmed.length > def.validation.maxLength) {
        return { ok: false, error: `Maksimal ${def.validation.maxLength} karakter.` };
      }
      if (def.validation.pattern) {
        const re = new RegExp(def.validation.pattern);
        if (!re.test(trimmed)) {
          return { ok: false, error: 'Format nilai tidak sesuai ketentuan.' };
        }
      }
      return { ok: true, value: trimmed };
    }

    case 'enum': {
      if (typeof value !== 'string' || !def.validation.enumValues?.includes(value)) {
        return {
          ok: false,
          error: `Pilihan tidak valid. Nilai yang diizinkan: ${(def.validation.enumValues ?? []).join(', ')}.`,
        };
      }
      return { ok: true, value };
    }

    case 'string_list': {
      if (!Array.isArray(value)) return { ok: false, error: 'Nilai harus berupa daftar teks.' };
      const maxItems = def.validation.maxItems ?? 100;
      if (value.length > maxItems) return { ok: false, error: `Maksimal ${maxItems} item.` };
      const cleaned: string[] = [];
      for (const item of value) {
        if (typeof item !== 'string') return { ok: false, error: 'Setiap item harus berupa teks.' };
        const trimmed = item.trim();
        if (FORBIDDEN_SCRIPT_PATTERN.test(trimmed)) {
          return { ok: false, error: 'Daftar mengandung pola skrip berbahaya.' };
        }
        if (trimmed) cleaned.push(trimmed.slice(0, 200));
      }
      return { ok: true, value: cleaned };
    }

    case 'json':
      return { ok: false, error: 'Tipe json bebas tidak didukung tanpa skema khusus.' };
  }
}

const SCOPE_PRECEDENCE: readonly ConfigScopeType[] = [
  'grade',
  'department',
  'location',
  'company',
  'global',
];

function matchesScope(version: ConfigVersionRecord, ctx: ConfigScopeContext): boolean {
  const companyId = ctx.companyId ?? 'default';
  if (version.scope_type === 'global') return true;
  if (version.company_id !== companyId) return false;
  if (version.scope_type === 'company') return true;
  if (version.scope_type === 'location') return Boolean(ctx.locationId) && version.location_id === ctx.locationId;
  if (version.scope_type === 'department') return Boolean(ctx.departmentId) && version.scope_id === ctx.departmentId;
  if (version.scope_type === 'grade') return Boolean(ctx.gradeId) && version.scope_id === ctx.gradeId;
  return false;
}

/**
 * Resolusi konfigurasi deterministik:
 * system_default -> company -> location -> department -> grade
 * hanya memakai versi berstatus `published` dan aktif pada tanggal `at`.
 */
export function resolveEffectiveConfig(
  key: string,
  versions: readonly ConfigVersionRecord[],
  ctx: ConfigScopeContext = {},
): ConfigResolutionResult {
  const def = getConfigDefinition(key);
  if (!def) {
    throw new Error(`Config key tidak terdaftar di registry: ${key}`);
  }
  const atMs = ctx.at ? new Date(ctx.at).getTime() : Date.now();
  const candidates = versions.filter((v) => {
    if (v.config_key !== key || v.status !== 'published') return false;
    const fromMs = new Date(v.effective_from).getTime();
    const untilMs = v.effective_until ? new Date(v.effective_until).getTime() : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(fromMs) || fromMs > atMs || atMs >= untilMs) return false;
    return matchesScope(v, ctx);
  });

  for (const scope of SCOPE_PRECEDENCE) {
    const matched = candidates
      .filter((v) => v.scope_type === scope)
      .sort((a, b) => {
        const diffFrom = new Date(b.effective_from).getTime() - new Date(a.effective_from).getTime();
        return diffFrom !== 0 ? diffFrom : b.version_number - a.version_number;
      })[0];
    if (matched) {
      return {
        key,
        value: matched.value_json,
        source: matched.scope_type,
        versionId: matched.id,
        versionNumber: matched.version_number,
        effectiveFrom: matched.effective_from,
      };
    }
  }

  return {
    key,
    value: def.defaultValue,
    source: 'system_default',
    versionId: null,
    versionNumber: 0,
    effectiveFrom: null,
  };
}

function fnv1a32(input: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Hash deterministik 64-bit murni JS agar config-registry aman di browser & server. */
export function hashConfigValue(value: unknown): string {
  const serialized = JSON.stringify(value ?? null);
  return `${fnv1a32(serialized, 0x811c9dc5)}${fnv1a32(serialized, 0x9e3779b9)}`;
}

export function computeConfigDiff(before: unknown, after: unknown): {
  changed: boolean;
  before: unknown;
  after: unknown;
  beforeHash: string;
  afterHash: string;
} {
  const beforeHash = hashConfigValue(before);
  const afterHash = hashConfigValue(after);
  return {
    changed: beforeHash !== afterHash,
    before,
    after,
    beforeHash,
    afterHash,
  };
}

export function checkEffectiveWindowOverlap(
  candidate: Pick<ConfigVersionRecord, 'config_key' | 'company_id' | 'location_id' | 'scope_type' | 'scope_id' | 'effective_from' | 'effective_until' | 'id'>,
  existingPublished: readonly ConfigVersionRecord[],
): ConfigVersionRecord | null {
  const cStart = new Date(candidate.effective_from).getTime();
  const cEnd = candidate.effective_until ? new Date(candidate.effective_until).getTime() : Number.POSITIVE_INFINITY;
  for (const row of existingPublished) {
    if (row.id === candidate.id || row.status !== 'published') continue;
    if (
      row.config_key !== candidate.config_key ||
      row.company_id !== candidate.company_id ||
      row.location_id !== candidate.location_id ||
      row.scope_type !== candidate.scope_type ||
      row.scope_id !== candidate.scope_id
    ) {
      continue;
    }
    const rStart = new Date(row.effective_from).getTime();
    const rEnd = row.effective_until ? new Date(row.effective_until).getTime() : Number.POSITIVE_INFINITY;
    // Hanya bentrok bila kedua jendela bertanggal mulai sama persis atau beririsan tertutup.
    if (rStart === cStart || (rStart > cStart && rStart < cEnd) || (cStart > rStart && cStart < rEnd)) {
      return row;
    }
  }
  return null;
}

export function checkPublishEligibility(input: {
  def: ConfigDefinition;
  draft: ConfigVersionRecord;
  roles: readonly RoleKey[];
  existingPublished: readonly ConfigVersionRecord[];
  actor: string;
  secondApprover?: string | null;
}): { ok: true } | { ok: false; status: number; error: string } {
  const { def, draft, roles, existingPublished } = input;
  if (def.lockedGuardrail) {
    return {
      ok: false,
      status: 403,
      error: `Pengaturan "${def.label}" adalah guardrail wajib sistem dan tidak boleh diubah dari Control Center.`,
    };
  }
  if (!def.allowedScopes.includes(draft.scope_type)) {
    return {
      ok: false,
      status: 400,
      error: `Scope "${draft.scope_type}" tidak diizinkan untuk ${def.key}.`,
    };
  }
  const valueCheck = validateConfigValue(def, draft.value_json);
  if (!valueCheck.ok) {
    return { ok: false, status: 400, error: valueCheck.error };
  }
  if (def.riskLevel === 'critical') {
    if (!rolesHavePermission(roles, 'config:approve_critical')) {
      return {
        ok: false,
        status: 403,
        error: 'Konfigurasi berisiko CRITICAL memerlukan izin config:approve_critical.',
      };
    }
    if (!draft.reason.trim() || draft.reason.trim().length < 5) {
      return {
        ok: false,
        status: 400,
        error: 'Perubahan CRITICAL wajib menyertakan alasan minimal 5 karakter.',
      };
    }
    if (!draft.source_document.trim()) {
      return {
        ok: false,
        status: 400,
        error: 'Perubahan CRITICAL wajib menyertakan nomor/URL dokumen sumber resmi.',
      };
    }
  } else if (def.riskLevel === 'high') {
    if (!rolesHavePermission(roles, 'config:publish')) {
      return { ok: false, status: 403, error: 'Izin config:publish diperlukan.' };
    }
    if (!draft.reason.trim() || draft.reason.trim().length < 5) {
      return {
        ok: false,
        status: 400,
        error: 'Perubahan HIGH wajib menyertakan alasan minimal 5 karakter.',
      };
    }
  } else if (!rolesHavePermission(roles, 'config:publish')) {
    return { ok: false, status: 403, error: 'Izin config:publish diperlukan.' };
  }

  const overlap = checkEffectiveWindowOverlap(draft, existingPublished);
  if (overlap && new Date(overlap.effective_from).getTime() === new Date(draft.effective_from).getTime()) {
    return {
      ok: false,
      status: 409,
      error: `Tanggal efektif bertabrakan dengan versi aktif v${overlap.version_number} (${overlap.effective_from}). Gunakan tanggal efektif berbeda.`,
    };
  }
  return { ok: true };
}

/**
 * Simulasi dampak read-only sebelum publish (Bab 57).
 * Tidak pernah mengubah pesanan, invoice, stok, atau payroll nyata.
 */
export function simulateConfigImpact(input: {
  key: string;
  before: unknown;
  after: unknown;
  sampleOrderTotal?: number;
  sampleBaseSalary?: number;
  activeOrderCount?: number;
}): {
  summary: string;
  appliesToExistingTransactions: boolean;
  examples: Array<{ label: string; before: string; after: string }>;
} {
  const sampleOrder = input.sampleOrderTotal ?? 500_000;
  const sampleSalary = input.sampleBaseSalary ?? 3_533_412;
  const examples: Array<{ label: string; before: string; after: string }> = [];
  let summary = 'Perubahan berlaku untuk transaksi/proses baru sesuai tanggal efektif.';

  if (input.key === 'billing.dp_min_percent') {
    const bPct = Number(input.before) || 0;
    const aPct = Number(input.after) || 0;
    examples.push({
      label: `DP minimum untuk order Rp${sampleOrder.toLocaleString('id-ID')}`,
      before: `Rp${Math.round((sampleOrder * bPct) / 100).toLocaleString('id-ID')} (${bPct}%)`,
      after: `Rp${Math.round((sampleOrder * aPct) / 100).toLocaleString('id-ID')} (${aPct}%)`,
    });
    summary = 'Hanya memengaruhi order baru; order & DP yang sudah tercatat tidak berubah.';
  } else if (input.key === 'payroll.overtime_divisor') {
    const bDiv = Math.max(1, Number(input.before) || 173);
    const aDiv = Math.max(1, Number(input.after) || 173);
    examples.push({
      label: `Upah sejam lembur (gaji dasar Rp${sampleSalary.toLocaleString('id-ID')})`,
      before: `Rp${Math.round(sampleSalary / bDiv).toLocaleString('id-ID')}/jam`,
      after: `Rp${Math.round(sampleSalary / aDiv).toLocaleString('id-ID')}/jam`,
    });
    summary = 'Hanya berlaku untuk periode payroll baru sesuai tanggal efektif; payroll terkunci tetap utuh.';
  } else if (input.key === 'payroll.tenure_increase_rate_pct') {
    const bRate = Number(input.before) || 0;
    const aRate = Number(input.after) || 0;
    examples.push({
      label: `Usulan kenaikan 1 tahun masa kerja (gaji Rp${sampleSalary.toLocaleString('id-ID')})`,
      before: `+Rp${Math.round((sampleSalary * bRate) / 100).toLocaleString('id-ID')} (${bRate}%)`,
      after: `+Rp${Math.round((sampleSalary * aRate) / 100).toLocaleString('id-ID')} (${aRate}%)`,
    });
    summary = 'Menjadi usulan pada siklus review berikutnya dan tetap memerlukan persetujuan manusia.';
  } else if (input.key === 'billing.reminder_days_before_due') {
    examples.push({
      label: 'Jadwal reminder otomatis',
      before: `H-${String(input.before)} sebelum jatuh tempo`,
      after: `H-${String(input.after)} sebelum jatuh tempo`,
    });
    summary = 'Tidak langsung mengirim ulang reminder lama secara massal tanpa preview & konfirmasi.';
  } else {
    examples.push({
      label: input.key,
      before: String(input.before ?? '-'),
      after: String(input.after ?? '-'),
    });
  }

  return {
    summary,
    appliesToExistingTransactions: false,
    examples,
  };
}

/** Export backup konfigurasi non-secret saja (Bab 56). */
export function extractNonSecretConfigExport(
  definitions: readonly ConfigDefinition[],
  versions: readonly ConfigVersionRecord[],
): {
  exportedAt: string;
  definitions: ConfigDefinition[];
  publishedVersions: ConfigVersionRecord[];
} {
  const safeDefKeys = new Set(definitions.filter((d) => !d.sensitive).map((d) => d.key));
  return {
    exportedAt: new Date().toISOString(),
    definitions: definitions.filter((d) => !d.sensitive),
    publishedVersions: versions.filter((v) => safeDefKeys.has(v.config_key) && v.status === 'published'),
  };
}

/** Cache in-memory ringan berbasis config_version (Bab 49.4). */
export class VersionedConfigCache {
  private epoch = 0;
  private entries = new Map<string, { epoch: number; result: ConfigResolutionResult }>();

  getVersionEpoch(): number {
    return this.epoch;
  }

  invalidate(): void {
    this.epoch += 1;
    this.entries.clear();
  }

  resolve(
    key: string,
    versions: readonly ConfigVersionRecord[],
    ctx: ConfigScopeContext = {},
  ): ConfigResolutionResult {
    const cacheKey = JSON.stringify({
      key,
      companyId: ctx.companyId ?? 'default',
      locationId: ctx.locationId ?? '',
      departmentId: ctx.departmentId ?? '',
      gradeId: ctx.gradeId ?? '',
      at: ctx.at ? new Date(ctx.at).toISOString().slice(0, 13) : 'now',
    });
    const hit = this.entries.get(cacheKey);
    if (hit && hit.epoch === this.epoch) return hit.result;
    const result = resolveEffectiveConfig(key, versions, ctx);
    this.entries.set(cacheKey, { epoch: this.epoch, result });
    return result;
  }
}
