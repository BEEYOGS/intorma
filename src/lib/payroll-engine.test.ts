/**
 * Seluruh 15 skenario wajib Payroll & UMK Engine dari Blueprint v4 Addendum v3 Bab 42.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_KALBAR_UMK_2027,
  assertPayrollEditable,
  calculateLegalOvertime,
  calculatePayrollItem,
  calculateThrAllowance,
  proposeSalaryIncrease,
  resolveMinimumWageRule,
  validateEmploymentRules,
  validateMinimumWage,
  validateWageMinimumRulePublish,
} from './payroll-engine';

const mempawahDraft = SAMPLE_KALBAR_UMK_2027.find((r) => r.regency_code === '6102')!;
const ketapangDraft = SAMPLE_KALBAR_UMK_2027.find((r) => r.regency_code === '6104')!;

test('TC-1: pekerja baru Mempawah Jan 2027, tunjangan tidak tetap tidak boleh menutup kekurangan UMK', () => {
  const res = validateMinimumWage({
    tenureMonths: 3,
    basicSalary: 3_100_000,
    fixedAllowances: 0,
    nonFixedAllowances: 600_000,
    minimumRule: mempawahDraft,
  });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'UPAH_MINIMUM_SHORTFALL');
  assert.equal(res.shortfall, 433_412);
  assert.match(res.verificationWarning ?? '', /NEEDS_VERIFICATION/);
});

test('TC-2: pekerja baru dengan pokok + tunjangan tetap di atas UMK lolos validasi', () => {
  const res = validateMinimumWage({
    tenureMonths: 2,
    basicSalary: 3_100_000,
    fixedAllowances: 500_000,
    nonFixedAllowances: 0,
    minimumRule: mempawahDraft,
  });
  assert.equal(res.ok, true);
  assert.equal(res.countedAmount, 3_600_000);
});

test('TC-3: pekerja masa kerja 1 tahun wajib dipetakan ke grade & struktur skala upah', () => {
  const noGrade = validateMinimumWage({
    tenureMonths: 12,
    basicSalary: 3_600_000,
    fixedAllowances: 0,
    nonFixedAllowances: 0,
    minimumRule: mempawahDraft,
  });
  assert.equal(noGrade.ok, false);
  assert.equal(noGrade.validationType, 'INTERNAL_PAY_SCALE_VALIDATION');
  assert.equal(noGrade.code, 'SALARY_GRADE_REQUIRED');

  const withGrade = validateMinimumWage({
    tenureMonths: 12,
    basicSalary: 4_000_000,
    fixedAllowances: 0,
    nonFixedAllowances: 0,
    minimumRule: mempawahDraft,
    grade: 'G3',
  });
  assert.equal(withGrade.ok, true);
});

test('TC-4: pindah lokasi kerja Mempawah -> Ketapang mengubah aturan UMK sejak tanggal efektif', () => {
  const before = resolveMinimumWageRule(SAMPLE_KALBAR_UMK_2027, '6102', '2027-01-15');
  const after = resolveMinimumWageRule(SAMPLE_KALBAR_UMK_2027, '6104', '2027-03-01');
  assert.equal(before.rule?.amount, 3_533_412);
  assert.equal(after.rule?.amount, 3_837_128);
  assert.equal(ketapangDraft.amount, 3_837_128);
});

test('TC-5: UMK tahun baru naik tidak mengubah payroll terkunci dan wajib SK resmi untuk verified', () => {
  assert.equal(
    validateWageMinimumRulePublish({ ...mempawahDraft, verification_status: 'verified' }).ok,
    false,
  );
  assert.equal(
    validateWageMinimumRulePublish({
      ...mempawahDraft,
      verification_status: 'verified',
      decree_number: 'SK-GUB-123/2026',
      source_document_url: 'https://jdih.kalbarprov.go.id/sk-123',
    }).ok,
    true,
  );
  assert.equal(assertPayrollEditable('LOCKED').ok, false);
});

test('TC-6: PKWT dengan flag probation ditolak secara hukum', () => {
  const res = validateEmploymentRules({
    employmentType: 'PKWT',
    hasProbationFlag: true,
    hasWrittenContract: true,
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, 'PKWT_PROBATION_FORBIDDEN');
});

test('TC-7: PKWTT probation memeriksa durasi, tertulis, 75%, UMK, dan jaminan sosial', () => {
  const tooLong = validateEmploymentRules({
    employmentType: 'PKWTT',
    hasProbationFlag: true,
    probationMonths: 4,
    hasWrittenContract: true,
  });
  assert.equal(tooLong.ok, false);

  const below75 = validateEmploymentRules({
    employmentType: 'PKWTT',
    hasProbationFlag: true,
    probationMonths: 3,
    hasWrittenContract: true,
    positionSalary: 5_000_000,
    probationSalary: 3_600_000,
    applicableMinimumWage: 3_533_412,
    socialSecurityEnrolled: true,
  });
  assert.equal(below75.ok, false);

  const valid = validateEmploymentRules({
    employmentType: 'PKWTT',
    hasProbationFlag: true,
    probationMonths: 3,
    hasWrittenContract: true,
    positionSalary: 5_000_000,
    probationSalary: 3_800_000,
    applicableMinimumWage: 3_533_412,
    socialSecurityEnrolled: true,
  });
  assert.equal(valid.ok, true);
});

test('TC-8: peserta magang tanpa perjanjian tertulis tidak boleh disahkan', () => {
  const missingDoc = validateEmploymentRules({
    employmentType: 'APPRENTICESHIP',
    hasProbationFlag: false,
    hasWrittenContract: false,
    apprenticeship: {
      hasWrittenAgreement: false,
      hasMentor: true,
      hasAllowance: true,
      hasWorkAccidentAndDeathCoverage: true,
      durationMonths: 3,
    },
  });
  assert.equal(missingDoc.ok, false);
  if (!missingDoc.ok) assert.equal(missingDoc.code, 'APPRENTICESHIP_AGREEMENT_MISSING');
});

test('TC-9: lembur tanpa persetujuan digital tidak masuk payroll final', () => {
  const res = calculateLegalOvertime({
    basicSalary: 3_533_412,
    fixedAllowances: 0,
    entries: [
      { hours: 2, status: 'PENDING' },
      { hours: 1, status: 'APPROVED_AND_VERIFIED' },
      { hours: 3, status: 'REJECTED' },
    ],
  });
  assert.equal(res.eligibleHours, 1);
  assert.equal(res.excludedHours, 5);
  assert.equal(res.hourlyRate, 20_424);
  assert.equal(res.firstHourPay, 30_636);
});

test('TC-10: absensi sakit/cuti berhak dibayar tidak dipotong otomatis', () => {
  const item = calculatePayrollItem({
    employeeId: 'emp-1',
    periodKey: '2027-01',
    periodStatus: 'DRAFT',
    basicSalary: 3_600_000,
    fixedAllowances: 400_000,
    nonFixedAllowancesEarned: 0,
    overtimePay: 0,
    approvedCommission: 0,
    approvedBonus: 0,
    employeeSocialSecurityShare: 120_000,
    incomeTaxWithholding: 0,
    authorizedLoanRepayment: 0,
    employerSocialSecurityShare: 250_000,
    paidLeaveDays: 2,
    unpaidAbsentDaysVerified: 0,
  });
  assert.equal(item.paidLeaveDeducted, false);
  assert.equal(item.unpaidAbsenceDeduction, 0);
  assert.equal(item.takeHomePay, 3_880_000);
  assert.equal(item.employerTotalCost, 4_250_000);
});

test('TC-11: kenaikan berkala dalam siklus yang sama tidak dihitung dua kali', () => {
  const first = proposeSalaryIncrease({
    employeeId: 'emp-1',
    cycleKey: '2027-annual',
    appliedCycles: [],
    currentBaseSalary: 4_000_000,
    tenureYearsInGrade: 1,
    rating: 'B',
    grade: 'G3',
    minimumWageAmount: 3_533_412,
  });
  assert.equal(first.skipped, false);
  assert.equal(first.appliedPct, 4);
  assert.equal(first.proposedBaseSalary, 4_160_000);

  const dup = proposeSalaryIncrease({
    employeeId: 'emp-1',
    cycleKey: '2027-annual',
    appliedCycles: ['2027-annual'],
    currentBaseSalary: 4_160_000,
    tenureYearsInGrade: 1,
    rating: 'B',
    grade: 'G3',
    minimumWageAmount: 3_533_412,
  });
  assert.equal(dup.skipped, true);
  assert.equal(dup.proposedBaseSalary, 4_160_000);
});

test('TC-12 & TC-13: THR terpisah dari bonus, dan periode LOCKED menolak edit langsung', () => {
  const thrFull = calculateThrAllowance({
    tenureMonths: 14,
    monthlyFixedWage: 4_000_000,
    holidayDate: '2027-03-10',
  });
  const thrProrata = calculateThrAllowance({
    tenureMonths: 6,
    monthlyFixedWage: 4_000_000,
    holidayDate: '2027-03-10',
  });
  assert.equal(thrFull.amount, 4_000_000);
  assert.equal(thrFull.paymentDeadlineDate, '2027-03-03');
  assert.equal(thrProrata.amount, 2_000_000);

  const item = calculatePayrollItem({
    employeeId: 'emp-1',
    periodKey: '2027-03',
    periodStatus: 'LOCKED',
    basicSalary: 4_000_000,
    fixedAllowances: 0,
    nonFixedAllowancesEarned: 0,
    overtimePay: 0,
    approvedCommission: 0,
    approvedBonus: 500_000,
    thrSeparateAmount: thrFull.amount,
    employeeSocialSecurityShare: 0,
    incomeTaxWithholding: 0,
    authorizedLoanRepayment: 0,
    employerSocialSecurityShare: 0,
  });
  assert.equal(item.bonusAmount, 500_000);
  assert.equal(item.thrSeparateAmount, 4_000_000);
  assert.equal(assertPayrollEditable('LOCKED').ok, false);
  assert.equal(assertPayrollEditable('PAID').ok, false);
  assert.equal(assertPayrollEditable('REOPENED_WITH_APPROVAL').ok, true);
});

test('TC-14 & TC-15: data UMK memiliki valid_from dan status draft membutuhkan verifikasi', () => {
  const pontianak = resolveMinimumWageRule(SAMPLE_KALBAR_UMK_2027, '6171', '2027-01-01');
  assert.equal(pontianak.status, 'NEEDS_VERIFICATION');
  assert.equal(pontianak.rule?.amount, 3_481_574);
  const strict = resolveMinimumWageRule(SAMPLE_KALBAR_UMK_2027, '6171', '2027-01-01', { requireVerified: true });
  assert.equal(strict.rule, null);
  assert.equal(strict.status, 'NEEDS_VERIFICATION');
});
