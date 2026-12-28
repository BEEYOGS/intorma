/**
 * Payroll, UMK/UMP, Employment & Salary Review Engine (Blueprint v4 Addendum v3, Bab 31–42).
 *
 * Prinsip:
 * - Aritmetika integer rupiah (tanpa floating-point pada nilai uang).
 * - Tanggal efektif memakai zona Asia/Jakarta untuk penentuan masa kerja & periode.
 * - Contoh data UMK Kalimantan Barat 2027 disimpan dengan status `draft` / NEEDS_VERIFICATION
 *   dan wajib dicocokkan ke salinan SK Gubernur resmi sebelum dipakai payroll produksi.
 * - Seluruh rate kebijakan bersifat parameter input (tidak ditanam di UI).
 */

export type MinimumWageType = 'UMP' | 'UMK' | 'UMSP' | 'UMSK';
export type WageVerificationStatus = 'draft' | 'verified' | 'superseded';
export type EmploymentType = 'PKWTT' | 'PKWT' | 'DAILY' | 'APPRENTICESHIP';
export type PerformanceRating = 'A' | 'B' | 'C' | 'D';
export type PayrollPeriodStatus =
  | 'DRAFT'
  | 'CALCULATED'
  | 'HR_REVIEW'
  | 'FINANCE_REVIEW'
  | 'OWNER_APPROVED'
  | 'LOCKED'
  | 'PAYMENT_PROCESSING'
  | 'PAID'
  | 'REOPENED_WITH_APPROVAL';

export interface WageMinimumRule {
  id: string;
  country_code: string;
  province_code: string;
  province_name: string;
  regency_code: string;
  regency_name: string;
  minimum_type: MinimumWageType;
  sector_code: string;
  amount: number;
  valid_from: string;
  valid_to: string | null;
  decree_number: string;
  source_document_url: string;
  verification_status: WageVerificationStatus;
  verified_by?: string | null;
  verified_at?: string | null;
}

/**
 * Data referensi awal Kalimantan Barat 2027 dari Blueprint Bab 32.2.
 * Status SENGAJA `draft` (NEEDS_VERIFICATION) sampai HR mencocokkan SK Gubernur resmi.
 */
export const SAMPLE_KALBAR_UMK_2027: readonly WageMinimumRule[] = [
  {
    id: 'umk-6102-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6102',
    regency_name: 'Kabupaten Mempawah',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_533_412,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
  {
    id: 'umk-6104-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6104',
    regency_name: 'Kabupaten Ketapang',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_837_128,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
  {
    id: 'umk-6171-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6171',
    regency_name: 'Kota Pontianak',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_481_574,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
  {
    id: 'umk-6112-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6112',
    regency_name: 'Kabupaten Kubu Raya',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_367_918,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
  {
    id: 'umk-6101-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6101',
    regency_name: 'Kabupaten Sambas',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_455_833,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
  {
    id: 'umk-6172-2027',
    country_code: 'ID',
    province_code: '61',
    province_name: 'Kalimantan Barat',
    regency_code: '6172',
    regency_name: 'Kota Singkawang',
    minimum_type: 'UMK',
    sector_code: '',
    amount: 3_563_682,
    valid_from: '2027-01-01',
    valid_to: '2027-12-31',
    decree_number: '',
    source_document_url: '',
    verification_status: 'draft',
  },
];

export interface GradeBandRule {
  grade: string;
  label: string;
  minMultiplier: number;
  maxMultiplier: number;
}

/** Rentang internal awal dari Blueprint Bab 34 (bukan ketentuan wajib pemerintah). */
export const DEFAULT_GRADE_BANDS: readonly GradeBandRule[] = [
  { grade: 'G1', label: 'Support', minMultiplier: 1.0, maxMultiplier: 1.05 },
  { grade: 'G2', label: 'Junior', minMultiplier: 1.05, maxMultiplier: 1.12 },
  { grade: 'G3', label: 'Skilled', minMultiplier: 1.12, maxMultiplier: 1.22 },
  { grade: 'G4', label: 'Senior/Specialist', minMultiplier: 1.22, maxMultiplier: 1.4 },
  { grade: 'G5', label: 'Team Lead', minMultiplier: 1.4, maxMultiplier: 1.6 },
  { grade: 'G6', label: 'Supervisor/Manager', minMultiplier: 1.6, maxMultiplier: 1.9 },
];

export interface SalaryPolicyConfig {
  tenureRatePerYearPct: number;
  tenureCapPct: number;
  performanceRatesPct: Record<PerformanceRating, number>;
  maxCycleIncreasePct: number;
  overtimeDivisor: number;
  overtimeFirstHourMultiplier: number;
  overtimeNextHourMultiplier: number;
}

export const DEFAULT_SALARY_POLICY: SalaryPolicyConfig = {
  tenureRatePerYearPct: 1.5,
  tenureCapPct: 10,
  performanceRatesPct: { A: 3.5, B: 2.5, C: 0.5, D: 0 },
  maxCycleIncreasePct: 5,
  overtimeDivisor: 173,
  overtimeFirstHourMultiplier: 1.5,
  overtimeNextHourMultiplier: 2.0,
};

function toIntRupiah(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/** Pilih aturan UMK/UMP aktif berdasarkan lokasi kerja & tanggal efektif. */
export function resolveMinimumWageRule(
  rules: readonly WageMinimumRule[],
  regencyCode: string,
  effectiveDate: string,
  options?: { requireVerified?: boolean; sectorCode?: string },
): { rule: WageMinimumRule | null; status: 'OK' | 'NEEDS_VERIFICATION' | 'MISSING' } {
  const sectorCode = options?.sectorCode ?? '';
  const candidates = rules
    .filter((r) => {
      if (r.regency_code !== regencyCode) return false;
      if (r.sector_code && r.sector_code !== sectorCode) return false;
      if (r.verification_status === 'superseded') return false;
      if (r.valid_from > effectiveDate) return false;
      if (r.valid_to && r.valid_to < effectiveDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.verification_status !== b.verification_status) {
        return a.verification_status === 'verified' ? -1 : 1;
      }
      return b.valid_from.localeCompare(a.valid_from);
    });

  const chosen = candidates[0] ?? null;
  if (!chosen) return { rule: null, status: 'MISSING' };
  if (chosen.verification_status !== 'verified') {
    return {
      rule: options?.requireVerified ? null : chosen,
      status: 'NEEDS_VERIFICATION',
    };
  }
  return { rule: chosen, status: 'OK' };
}

/** Validasi aturan hukum UMK/UMP sebelum dipublikasikan sebagai `verified`. */
export function validateWageMinimumRulePublish(rule: Partial<WageMinimumRule>): { ok: true } | { ok: false; error: string } {
  if (!rule.regency_code?.trim() || !rule.regency_name?.trim()) {
    return { ok: false, error: 'Kode dan nama kabupaten/kota wajib diisi.' };
  }
  if (!Number.isInteger(rule.amount) || (rule.amount ?? -1) < 0) {
    return { ok: false, error: 'Nominal upah minimum harus berupa integer rupiah (>= 0).' };
  }
  if (!rule.valid_from || !/^\d{4}-\d{2}-\d{2}$/.test(rule.valid_from)) {
    return { ok: false, error: 'Tanggal mulai berlaku wajib format YYYY-MM-DD.' };
  }
  if (rule.valid_to && rule.valid_to < rule.valid_from) {
    return { ok: false, error: 'Tanggal akhir berlaku tidak boleh lebih awal dari valid_from.' };
  }
  if (rule.verification_status === 'verified') {
    if (!rule.decree_number?.trim()) {
      return { ok: false, error: 'Status verified wajib menyertakan nomor SK Gubernur (decree_number).' };
    }
    if (!rule.source_document_url?.trim()) {
      return { ok: false, error: 'Status verified wajib menyertakan tautan/referensi dokumen sumber resmi.' };
    }
  }
  return { ok: true };
}

export function completedMonthsBetween(startDate: string, asOfDate: string): number {
  const s = new Date(`${startDate}T00:00:00+07:00`);
  const a = new Date(`${asOfDate}T00:00:00+07:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(a.getTime()) || a < s) return 0;
  let months = (a.getUTCFullYear() - s.getUTCFullYear()) * 12 + (a.getUTCMonth() - s.getUTCMonth());
  if (a.getUTCDate() < s.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

export interface EmploymentValidationInput {
  employmentType: EmploymentType;
  hasProbationFlag: boolean;
  probationMonths?: number;
  hasWrittenContract: boolean;
  probationSalary?: number;
  positionSalary?: number;
  applicableMinimumWage?: number;
  socialSecurityEnrolled?: boolean;
  apprenticeship?: {
    hasWrittenAgreement: boolean;
    hasMentor: boolean;
    hasAllowance: boolean;
    hasWorkAccidentAndDeathCoverage: boolean;
    durationMonths: number;
  };
}

export function validateEmploymentRules(
  input: EmploymentValidationInput,
): { ok: true } | { ok: false; code: string; error: string } {
  if (input.employmentType === 'PKWT' && input.hasProbationFlag) {
    return {
      ok: false,
      code: 'PKWT_PROBATION_FORBIDDEN',
      error: 'PKWT tidak boleh memiliki masa percobaan (batal demi hukum).',
    };
  }
  if (input.employmentType === 'PKWTT' && input.hasProbationFlag) {
    if (!input.hasWrittenContract) {
      return {
        ok: false,
        code: 'PROBATION_DOC_MISSING',
        error: 'Masa percobaan PKWTT wajib dicantumkan secara tertulis.',
      };
    }
    if ((input.probationMonths ?? 0) > 3) {
      return {
        ok: false,
        code: 'PROBATION_DURATION_EXCEEDED',
        error: 'Masa percobaan PKWTT maksimal 3 bulan.',
      };
    }
    if (input.positionSalary && input.probationSalary !== undefined) {
      const min75 = Math.ceil(input.positionSalary * 0.75);
      if (input.probationSalary < min75) {
        return {
          ok: false,
          code: 'PROBATION_SALARY_BELOW_75PCT',
          error: `Upah masa percobaan minimal 75% dari upah jabatan (Rp${min75.toLocaleString('id-ID')}).`,
        };
      }
    }
    if (
      input.applicableMinimumWage !== undefined &&
      input.probationSalary !== undefined &&
      input.probationSalary < input.applicableMinimumWage
    ) {
      return {
        ok: false,
        code: 'PROBATION_SALARY_BELOW_UMK',
        error: `Upah masa percobaan tidak boleh di bawah upah minimum (Rp${input.applicableMinimumWage.toLocaleString('id-ID')}).`,
      };
    }
    if (input.socialSecurityEnrolled === false) {
      return {
        ok: false,
        code: 'PROBATION_BPJS_MISSING',
        error: 'Pekerja dalam masa percobaan tetap wajib terdaftar jaminan sosial.',
      };
    }
  }
  if (input.employmentType === 'APPRENTICESHIP') {
    const app = input.apprenticeship;
    if (!app || !app.hasWrittenAgreement) {
      return {
        ok: false,
        code: 'APPRENTICESHIP_AGREEMENT_MISSING',
        error: 'Status pemagangan tidak boleh disahkan tanpa perjanjian pemagangan tertulis.',
      };
    }
    if (!app.hasMentor) {
      return { ok: false, code: 'APPRENTICESHIP_MENTOR_MISSING', error: 'Program pemagangan wajib memiliki mentor.' };
    }
    if (!app.hasAllowance) {
      return { ok: false, code: 'APPRENTICESHIP_ALLOWANCE_MISSING', error: 'Peserta pemagangan wajib menerima uang saku.' };
    }
    if (!app.hasWorkAccidentAndDeathCoverage) {
      return {
        ok: false,
        code: 'APPRENTICESHIP_COVERAGE_MISSING',
        error: 'Peserta pemagangan wajib dilindungi jaminan kecelakaan kerja & kematian.',
      };
    }
    if (app.durationMonths > 6) {
      return {
        ok: false,
        code: 'APPRENTICESHIP_DURATION_EXCEEDED',
        error: 'Durasi pemagangan maksimal 6 bulan sesuai ketentuan acuan.',
      };
    }
  }
  return { ok: true };
}

export interface MinimumWageCheckResult {
  validationType: 'LEGAL_MINIMUM_VALIDATION' | 'INTERNAL_PAY_SCALE_VALIDATION';
  ok: boolean;
  code: string;
  countedAmount: number;
  minimumRequired: number;
  shortfall: number;
  message: string;
  verificationWarning?: string;
}

/**
 * Validasi kelayakan upah minimum:
 * - Masa kerja < 12 bulan: hanya upah pokok + tunjangan tetap yang dihitung.
 *   Tunjangan tidak tetap (uang makan/transport hadir) TIDAK boleh menutup kekurangan UMK.
 * - Jika ada komponen tidak tetap dan aturan UU mengharuskan pokok >= UMK,
 *   set `requireBasicAtLeastMinimum: true`.
 * - Masa kerja >= 12 bulan: mengarahkan ke struktur & skala upah (grade band).
 */
export function validateMinimumWage(input: {
  tenureMonths: number;
  basicSalary: number;
  fixedAllowances: number;
  nonFixedAllowances: number;
  minimumRule: WageMinimumRule | null;
  grade?: string;
  gradeBands?: readonly GradeBandRule[];
  microSmallVerifiedException?: boolean;
  requireBasicAtLeastMinimum?: boolean;
}): MinimumWageCheckResult {
  if (!input.minimumRule) {
    return {
      validationType: 'LEGAL_MINIMUM_VALIDATION',
      ok: false,
      code: 'UMK_RULE_MISSING',
      countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
      minimumRequired: 0,
      shortfall: 0,
      message: 'Aturan UMK/UMP untuk lokasi kerja dan periode ini belum tersedia.',
    };
  }

  const verificationWarning =
    input.minimumRule.verification_status !== 'verified'
      ? 'NEEDS_VERIFICATION: nilai UMK masih draft dan wajib dicocokkan dengan SK Gubernur resmi.'
      : undefined;

  if (input.tenureMonths >= 12) {
    if (!input.grade) {
      return {
        validationType: 'INTERNAL_PAY_SCALE_VALIDATION',
        ok: false,
        code: 'SALARY_GRADE_REQUIRED',
        countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
        minimumRequired: input.minimumRule.amount,
        shortfall: 0,
        message: 'Pekerja masa kerja >= 1 tahun wajib dipetakan ke grade & struktur/skala upah perusahaan.',
        verificationWarning,
      };
    }
    const bands = input.gradeBands ?? DEFAULT_GRADE_BANDS;
    const band = bands.find((b) => b.grade === input.grade);
    if (!band) {
      return {
        validationType: 'INTERNAL_PAY_SCALE_VALIDATION',
        ok: false,
        code: 'SALARY_GRADE_UNKNOWN',
        countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
        minimumRequired: input.minimumRule.amount,
        shortfall: 0,
        message: `Grade "${input.grade}" tidak terdaftar dalam struktur skala upah.`,
        verificationWarning,
      };
    }
    const minBand = toIntRupiah(input.minimumRule.amount * band.minMultiplier);
    const maxBand = toIntRupiah(input.minimumRule.amount * band.maxMultiplier);
    const base = toIntRupiah(input.basicSalary + input.fixedAllowances);
    if (base < minBand) {
      return {
        validationType: 'INTERNAL_PAY_SCALE_VALIDATION',
        ok: false,
        code: 'PAY_SCALE_BELOW_BAND',
        countedAmount: base,
        minimumRequired: minBand,
        shortfall: minBand - base,
        message: `Upah tetap di bawah batas bawah band ${band.grade} (kurang Rp${(minBand - base).toLocaleString('id-ID')}).`,
        verificationWarning,
      };
    }
    if (base > maxBand) {
      return {
        validationType: 'INTERNAL_PAY_SCALE_VALIDATION',
        ok: true,
        code: 'PAY_SCALE_ABOVE_BAND_WARN',
        countedAmount: base,
        minimumRequired: minBand,
        shortfall: 0,
        message: `Upah tetap melampaui batas atas band ${band.grade} (Rp${maxBand.toLocaleString('id-ID')}); tinjau promosi grade.`,
        verificationWarning,
      };
    }
    return {
      validationType: 'INTERNAL_PAY_SCALE_VALIDATION',
      ok: true,
      code: 'OK',
      countedAmount: base,
      minimumRequired: minBand,
      shortfall: 0,
      message: `Sesuai struktur skala upah band ${band.grade}.`,
      verificationWarning,
    };
  }

  if (input.microSmallVerifiedException) {
    return {
      validationType: 'LEGAL_MINIMUM_VALIDATION',
      ok: true,
      code: 'MICRO_SMALL_EXCEPTION_VERIFIED',
      countedAmount: toIntRupiah(input.basicSalary + input.fixedAllowances),
      minimumRequired: input.minimumRule.amount,
      shortfall: 0,
      message: 'Menggunakan pengecualian usaha mikro/kecil yang telah diverifikasi tertulis.',
      verificationWarning,
    };
  }

  // Tunjangan tidak tetap tidak pernah dihitung untuk menutup UMK.
  const counted =
    input.requireBasicAtLeastMinimum && input.nonFixedAllowances > 0
      ? toIntRupiah(input.basicSalary)
      : toIntRupiah(input.basicSalary + input.fixedAllowances);

  if (counted < input.minimumRule.amount) {
    const shortfall = input.minimumRule.amount - counted;
    return {
      validationType: 'LEGAL_MINIMUM_VALIDATION',
      ok: false,
      code: 'UPAH_MINIMUM_SHORTFALL',
      countedAmount: counted,
      minimumRequired: input.minimumRule.amount,
      shortfall,
      message: `UPAH_MINIMUM_SHORTFALL: ${
        input.requireBasicAtLeastMinimum && input.nonFixedAllowances > 0
          ? 'upah pokok'
          : 'upah pokok + tunjangan tetap'
      } kurang Rp${shortfall.toLocaleString('id-ID')} dari ${input.minimumRule.minimum_type} ${input.minimumRule.regency_name} yang berlaku.`,
      verificationWarning,
    };
  }

  return {
    validationType: 'LEGAL_MINIMUM_VALIDATION',
    ok: true,
    code: 'OK',
    countedAmount: counted,
    minimumRequired: input.minimumRule.amount,
    shortfall: 0,
    message: `Memenuhi ${input.minimumRule.minimum_type} ${input.minimumRule.regency_name}.`,
    verificationWarning,
  };
}

/** Usulan kenaikan gaji berkala berbasis masa kerja & merit (mencegah double count). */
export function proposeSalaryIncrease(input: {
  employeeId: string;
  cycleKey: string;
  appliedCycles: readonly string[];
  currentBaseSalary: number;
  tenureYearsInGrade: number;
  rating: PerformanceRating;
  grade: string;
  minimumWageAmount: number;
  policy?: SalaryPolicyConfig;
  gradeBands?: readonly GradeBandRule[];
}): {
  skipped: boolean;
  reason: string;
  proposedBaseSalary: number;
  tenureIncreasePct: number;
  performanceIncreasePct: number;
  appliedPct: number;
} {
  if (input.appliedCycles.includes(input.cycleKey)) {
    return {
      skipped: true,
      reason: `Siklus ${input.cycleKey} sudah pernah diterapkan untuk karyawan ${input.employeeId}.`,
      proposedBaseSalary: toIntRupiah(input.currentBaseSalary),
      tenureIncreasePct: 0,
      performanceIncreasePct: 0,
      appliedPct: 0,
    };
  }
  const policy = input.policy ?? DEFAULT_SALARY_POLICY;
  const band = (input.gradeBands ?? DEFAULT_GRADE_BANDS).find((b) => b.grade === input.grade);
  const rawTenure = Math.max(0, Math.min(input.tenureYearsInGrade, 1) * policy.tenureRatePerYearPct);
  const tenurePct = Math.min(rawTenure, policy.tenureCapPct);
  const perfPct = policy.performanceRatesPct[input.rating] ?? 0;
  const appliedPct = Math.min(tenurePct + perfPct, policy.maxCycleIncreasePct);

  let candidate = toIntRupiah(input.currentBaseSalary * (1 + appliedPct / 100));
  if (band) {
    const minBand = toIntRupiah(input.minimumWageAmount * band.minMultiplier);
    const maxBand = toIntRupiah(input.minimumWageAmount * band.maxMultiplier);
    candidate = Math.max(minBand, Math.min(maxBand, candidate));
  }
  candidate = Math.max(candidate, toIntRupiah(input.minimumWageAmount));

  return {
    skipped: false,
    reason: 'Usulan kenaikan dihitung; menunggu review HR/Finance & persetujuan Owner.',
    proposedBaseSalary: candidate,
    tenureIncreasePct: tenurePct,
    performanceIncreasePct: perfPct,
    appliedPct,
  };
}

/** Lembur sesuai UU 27/2026: hanya jam berstatus APPROVED_AND_VERIFIED. */
export function calculateLegalOvertime(input: {
  basicSalary: number;
  fixedAllowances: number;
  entries: ReadonlyArray<{ hours: number; status: 'PENDING' | 'APPROVED_AND_VERIFIED' | 'REJECTED' }>;
  policy?: SalaryPolicyConfig;
}): {
  hourlyRate: number;
  eligibleHours: number;
  excludedHours: number;
  firstHourPay: number;
  extraHoursPay: number;
  totalOvertimePay: number;
  warning?: string;
} {
  const policy = input.policy ?? DEFAULT_SALARY_POLICY;
  const monthlyFixed = Math.max(0, toIntRupiah(input.basicSalary + input.fixedAllowances));
  const hourlyRate = toIntRupiah(monthlyFixed / Math.max(1, policy.overtimeDivisor));

  let eligibleHours = 0;
  let excludedHours = 0;
  let firstHourPay = 0;
  let extraHoursPay = 0;
  let dailyOverLimit = false;

  for (const entry of input.entries) {
    const h = Math.max(0, Number(entry.hours) || 0);
    if (entry.status !== 'APPROVED_AND_VERIFIED') {
      excludedHours += h;
      continue;
    }
    if (h > 4) dailyOverLimit = true;
    eligibleHours += h;
    const first = Math.min(1, h);
    const rest = Math.max(0, h - 1);
    firstHourPay += toIntRupiah(first * hourlyRate * policy.overtimeFirstHourMultiplier);
    extraHoursPay += toIntRupiah(rest * hourlyRate * policy.overtimeNextHourMultiplier);
  }

  let warning: string | undefined;
  if (dailyOverLimit) warning = 'Terdapat entri lembur > 4 jam/hari; periksa batas ketentuan lembur.';
  else if (eligibleHours > 18) warning = 'Total lembur > 18 jam/minggu; periksa batas ketentuan lembur.';

  return {
    hourlyRate,
    eligibleHours,
    excludedHours,
    firstHourPay,
    extraHoursPay,
    totalOvertimePay: firstHourPay + extraHoursPay,
    warning,
  };
}

/** THR terpisah dari bonus performa (SE Menaker acuan: 12+ bln = 1 bulan; 1–<12 bln prorata). */
export function calculateThrAllowance(input: {
  tenureMonths: number;
  monthlyFixedWage: number;
  holidayDate: string;
}): {
  eligible: boolean;
  amount: number;
  formulaNote: string;
  paymentDeadlineDate: string;
} {
  const fixed = Math.max(0, toIntRupiah(input.monthlyFixedWage));
  const holiday = new Date(`${input.holidayDate}T00:00:00Z`);
  const deadline = new Date(holiday.getTime() - 7 * 86_400_000);
  const paymentDeadlineDate = Number.isNaN(deadline.getTime())
    ? ''
    : deadline.toISOString().slice(0, 10);

  if (input.tenureMonths < 1) {
    return {
      eligible: false,
      amount: 0,
      formulaNote: 'Masa kerja < 1 bulan belum memenuhi acuan THR proporsional.',
      paymentDeadlineDate,
    };
  }
  if (input.tenureMonths >= 12) {
    return {
      eligible: true,
      amount: fixed,
      formulaNote: 'Masa kerja >= 12 bulan: 1 bulan upah penuh (wajib dibayar penuh, bukan dicicil).',
      paymentDeadlineDate,
    };
  }
  const amount = toIntRupiah((input.tenureMonths / 12) * fixed);
  return {
    eligible: true,
    amount,
    formulaNote: `Prorata masa kerja ${input.tenureMonths}/12 × 1 bulan upah.`,
    paymentDeadlineDate,
  };
}

export interface PayrollItemInput {
  employeeId: string;
  periodKey: string;
  periodStatus: PayrollPeriodStatus;
  basicSalary: number;
  fixedAllowances: number;
  nonFixedAllowancesEarned: number;
  overtimePay: number;
  approvedCommission: number;
  approvedBonus: number;
  otherEarnings?: number;
  approvedAdjustments?: number;
  employeeSocialSecurityShare: number;
  incomeTaxWithholding: number;
  authorizedLoanRepayment: number;
  otherLawfulDeductions?: number;
  employerSocialSecurityShare: number;
  otherEmployerCosts?: number;
  paidLeaveDays?: number;
  unpaidAbsentDaysVerified?: number;
  workingDaysInPeriod?: number;
  thrSeparateAmount?: number;
  policyVersion?: string;
}

export interface PayrollItemResult {
  employeeId: string;
  periodKey: string;
  grossPay: number;
  employeeDeductions: number;
  takeHomePay: number;
  employerTotalCost: number;
  bonusAmount: number;
  thrSeparateAmount: number;
  unpaidAbsenceDeduction: number;
  paidLeaveDeducted: false;
  policyVersion: string;
}

/**
 * Hitung komponen payroll satu karyawan (tanpa auto-deduct cuti/sakit berhak upah).
 * Porsi iuran pemberi kerja dipisahkan dari potongan pekerja.
 */
export function calculatePayrollItem(input: PayrollItemInput): PayrollItemResult {
  const workDays = Math.max(1, input.workingDaysInPeriod ?? 25);
  const unpaidDays = Math.max(0, input.unpaidAbsentDaysVerified ?? 0);
  const unpaidAbsenceDeduction =
    unpaidDays > 0
      ? toIntRupiah(((input.basicSalary + input.fixedAllowances) / workDays) * unpaidDays)
      : 0;

  const grossPay = toIntRupiah(
    input.basicSalary +
      input.fixedAllowances +
      input.nonFixedAllowancesEarned +
      input.overtimePay +
      input.approvedCommission +
      input.approvedBonus +
      (input.otherEarnings ?? 0) +
      (input.approvedAdjustments ?? 0),
  );

  const employeeDeductions = toIntRupiah(
    input.employeeSocialSecurityShare +
      input.incomeTaxWithholding +
      input.authorizedLoanRepayment +
      (input.otherLawfulDeductions ?? 0) +
      unpaidAbsenceDeduction,
  );

  const takeHomePay = grossPay - employeeDeductions;
  const employerTotalCost = toIntRupiah(
    grossPay + input.employerSocialSecurityShare + (input.otherEmployerCosts ?? 0),
  );

  return {
    employeeId: input.employeeId,
    periodKey: input.periodKey,
    grossPay,
    employeeDeductions,
    takeHomePay,
    employerTotalCost,
    bonusAmount: toIntRupiah(input.approvedBonus),
    thrSeparateAmount: toIntRupiah(input.thrSeparateAmount ?? 0),
    unpaidAbsenceDeduction,
    paidLeaveDeducted: false,
    policyVersion: input.policyVersion ?? 'v3-default',
  };
}

/** Lindungi periode payroll yang sudah dikunci dari perubahan langsung (Bab 36.6). */
export function assertPayrollEditable(status: PayrollPeriodStatus): { ok: true } | { ok: false; error: string } {
  if (status === 'LOCKED' || status === 'PAYMENT_PROCESSING' || status === 'PAID') {
    return {
      ok: false,
      error: `Periode payroll berstatus ${status} terkunci. Gunakan adjustment periode berikutnya atau proses REOPENED_WITH_APPROVAL dengan audit.`,
    };
  }
  return { ok: true };
}
