/**
 * Express routes untuk modul perusahaan Blueprint v4:
 * - HR, Absensi append-only, Lembur, Cuti, Payroll Preview & Lock (`/api/admin/ops/hr*`, `/api/admin/ops/payroll*`)
 * - Billing / AR Receivables & Collection (`/api/admin/ops/receivables*`)
 * - System Incidents & Staff Issue Reporter (`/api/admin/ops/incidents*`, `/api/admin/ops/issues`)
 */
import express from 'express';
import { z } from 'zod';
import { checkAdminAnyPermission, checkAdminPermission } from '../lib/middleware';
import { opsRepo, PAYROLL_ADJUSTMENT_KINDS } from '../lib/ops-store';
import { normalizeCode } from '../../src/lib/format';

const employeeSchema = z.object({
  employee_code: z.string().trim().min(2).max(40),
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().default(''),
  department: z.string().trim().max(60).optional().default('Produksi'),
  position_title: z.string().trim().max(80).optional().default('Operator'),
  job_grade: z.enum(['G1', 'G2', 'G3', 'G4', 'G5', 'G6']).default('G1'),
  work_location_id: z.string().trim().max(60).optional().default('default'),
  regency_code: z.string().trim().min(2).max(20).default('6172'),
  employment_type: z.enum(['PKWTT', 'PKWT', 'DAILY', 'APPRENTICESHIP']),
  employment_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  employment_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().default(null),
  has_probation_flag: z.boolean().optional().default(false),
  probation_months: z.number().int().min(0).max(12).optional().default(0),
  has_written_contract: z.boolean().optional().default(true),
  social_security_enrolled: z.boolean().optional().default(true),
  apprenticeship_agreement_ref: z.string().trim().max(120).optional().default(''),
  apprenticeship_mentor: z.string().trim().max(100).optional().default(''),
  apprenticeship_has_allowance: z.boolean().optional().default(false),
  apprenticeship_has_coverage: z.boolean().optional().default(false),
  apprenticeship_duration_months: z.number().int().min(0).max(12).optional().default(0),
  basic_salary: z.number().int().min(0).max(500_000_000),
  fixed_allowances: z.number().int().min(0).max(500_000_000).optional().default(0),
  non_fixed_allowances: z.number().int().min(0).max(500_000_000).optional().default(0),
});

const attendanceEventTypeEnum = z.enum(['clock_in', 'clock_out', 'break_start', 'break_end']);

// `new Date(x).toISOString()` melempar RangeError untuk tanggal tidak valid;
// validasi di sini agar permintaan buruk dibalas 400, bukan 500.
const eventAtSchema = z
  .string()
  .trim()
  .max(60)
  .refine((value) => value === '' || Number.isFinite(Date.parse(value)), { message: 'Waktu absensi tidak valid.' });

const adjustedEventAtSchema = z
  .string()
  .trim()
  .min(8)
  .max(60)
  .refine((value) => Number.isFinite(Date.parse(value)), { message: 'Waktu koreksi absensi tidak valid.' });

const attendanceSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  eventType: attendanceEventTypeEnum,
  eventAt: eventAtSchema.optional(),
  source: z.string().trim().max(40).optional(),
  note: z.string().trim().max(200).optional(),
});

const selfClockSchema = z.object({
  eventType: attendanceEventTypeEnum,
  note: z.string().trim().max(200).optional(),
});

const selfAdjustmentSchema = z.object({
  eventType: attendanceEventTypeEnum,
  adjustedEventAt: adjustedEventAtSchema,
  reason: z.string().trim().min(5).max(300),
});

const linkUserSchema = z.object({
  username: z.string().trim().max(60),
});

const adjustmentSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  originalEventId: z.string().trim().max(80).nullable().optional(),
  eventType: attendanceEventTypeEnum,
  adjustedEventAt: adjustedEventAtSchema,
  reason: z.string().trim().min(5).max(300),
});

const attendanceDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
});

const overtimeSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hours: z.number().positive().max(16),
  reason: z.string().trim().min(3).max(300),
  workerConsented: z.boolean(),
});

const overtimeDecisionSchema = z.object({
  decision: z.enum(['APPROVED_AND_VERIFIED', 'REJECTED']),
});

const leaveSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  leaveType: z.enum(['annual', 'sick', 'permit', 'unpaid']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.number().int().min(1).max(90),
  reason: z.string().trim().max(300).optional().default(''),
});

const leaveDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(200).optional().default(''),
});

const leaveBalanceSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  year: z.number().int().min(2000).max(2100),
  entitlementDays: z.number().int().min(0).max(365),
  carryoverDays: z.number().int().min(0).max(365).optional().default(0),
  note: z.string().trim().max(200).optional().default(''),
});

const salaryRevisionSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  basicSalary: z.number().int().min(1).max(1_000_000_000),
  fixedAllowances: z.number().int().min(0).max(500_000_000).optional().default(0),
  nonFixedAllowances: z.number().int().min(0).max(500_000_000).optional().default(0),
  reason: z.string().trim().max(200).optional().default(''),
});

const workScheduleSchema = z.object({
  shiftStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  shiftEndTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  breakDurationMinutes: z.number().int().min(0).max(240),
  lateToleranceMinutes: z.number().int().min(0).max(60),
});

const payrollPreviewSchema = z.object({
  periodKey: z.string().regex(/^\d{4}-\d{2}$/),
});

const payrollAdjustmentSchema = z.object({
  employeeId: z.string().trim().min(2).max(80),
  periodKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  kind: z.enum(PAYROLL_ADJUSTMENT_KINDS),
  amount: z.number().int().min(1).max(500_000_000),
  note: z.string().trim().max(200).optional().default(''),
});

const payrollStatusSchema = z.object({
  targetStatus: z.enum(['LOCKED', 'REOPENED_WITH_APPROVAL']),
  reason: z.string().trim().max(300).optional().default(''),
});

const collectionActivitySchema = z.object({
  orderCode: z.string().trim().min(4).max(40),
  channel: z.enum(['wa', 'call', 'email', 'visit', 'internal']),
  outcome: z.string().trim().min(2).max(120),
  note: z.string().trim().max(400).optional().default(''),
  status: z.enum(['not_due', 'due_soon', 'overdue', 'promise_to_pay', 'disputed', 'collection_hold', 'settled', 'written_off']).optional(),
  promiseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  disputeReason: z.string().trim().max(300).optional(),
});

const issueSchema = z.object({
  category: z.string().trim().min(2).max(60).default('bug'),
  module: z.string().trim().min(2).max(60).default('general'),
  description: z.string().trim().min(5).max(1000),
  severity: z.enum(['P0', 'P1', 'P2', 'P3']).optional(),
});

const incidentUpdateSchema = z.object({
  status: z.enum(['detected', 'acknowledged', 'assigned', 'investigating', 'mitigated', 'resolved', 'closed']),
  note: z.string().trim().max(500).optional().default(''),
  assignedTo: z.string().trim().max(80).optional(),
  rootCause: z.string().trim().max(500).optional(),
  mitigation: z.string().trim().max(500).optional(),
});

export function mountOpsRoutes(app: express.Express): void {
  app.get('/api/admin/ops/hr', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['hr:manage', 'payroll:view_all']);
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await opsRepo.getHrSnapshot());
  });

  app.post('/api/admin/ops/hr/employees', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = employeeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data karyawan tidak valid.' });
    const result = await opsRepo.createEmployee(parsed.data, auth.actor);
    if (!result.ok) return res.status(result.status).json({ error: result.error, code: result.code });
    res.status(201).json(result);
  });

  app.patch('/api/admin/ops/hr/employees/:id/link-user', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = linkUserSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Username akun tidak valid.' });
    const result = await opsRepo.linkEmployeeUsername(String(req.params.id), parsed.data.username, auth.actor);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.put('/api/admin/ops/hr/employees/:id/schedule', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = workScheduleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Jadwal kerja karyawan tidak valid.' });
    const result = await opsRepo.setEmployeeWorkSchedule({
      employeeId: String(req.params.id),
      ...parsed.data,
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/admin/ops/hr/employees/:id/schedule', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const result = await opsRepo.clearEmployeeWorkSchedule({
      employeeId: String(req.params.id),
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get('/api/admin/ops/me/attendance', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await opsRepo.getMyAttendance(auth.actor));
  });

  app.post('/api/admin/ops/me/attendance', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const parsed = selfClockSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data absensi tidak valid.' });
    const result = await opsRepo.selfClock({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result);
  });

  app.post('/api/admin/ops/me/attendance/adjustments', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const parsed = selfAdjustmentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Koreksi absensi tidak valid.' });
    const result = await opsRepo.selfRequestAdjustment({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result);
  });

  app.post('/api/admin/ops/hr/attendance', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = attendanceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data absensi tidak valid.' });
    const result = await opsRepo.recordAttendance({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json(result);
  });

  app.post('/api/admin/ops/hr/attendance/adjustments', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = adjustmentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Koreksi absensi tidak valid.' });
    const result = await opsRepo.requestAttendanceAdjustment({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json({ adjustment: result.adjustment });
  });

  app.patch('/api/admin/ops/hr/attendance/adjustments/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = attendanceDecisionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Keputusan koreksi absensi tidak valid.' });
    const result = await opsRepo.decideAttendanceAdjustment({
      id: String(req.params.id),
      decision: parsed.data.decision,
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/ops/hr/overtime', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = overtimeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Pengajuan lembur tidak valid.' });
    const overtime = await opsRepo.createOvertimeRequest({ ...parsed.data, actor: auth.actor });
    res.status(201).json({ overtime });
  });

  app.patch('/api/admin/ops/hr/overtime/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'payroll:approve');
    if (!auth) return;
    const parsed = overtimeDecisionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Keputusan lembur tidak valid.' });
    const result = await opsRepo.decideOvertime({ id: String(req.params.id), decision: parsed.data.decision, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/ops/hr/leave', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = leaveSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Pengajuan cuti tidak valid.' });
    const result = await opsRepo.createLeaveRequest({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.status(201).json({ leave: result.leave });
  });

  app.patch('/api/admin/ops/hr/leave/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = leaveDecisionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Keputusan cuti tidak valid.' });
    const result = await opsRepo.decideLeaveRequest({
      id: String(req.params.id),
      decision: parsed.data.decision,
      note: parsed.data.note,
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.put('/api/admin/ops/hr/leave/balances', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = leaveBalanceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Saldo cuti tidak valid.' });
    const result = await opsRepo.upsertLeaveBalance({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.put('/api/admin/ops/hr/salary-revisions', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const parsed = salaryRevisionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Revisi gaji tidak valid.' });
    const result = await opsRepo.setSalaryRevision({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/admin/ops/hr/salary-revisions/:id', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'hr:manage');
    if (!auth) return;
    const result = await opsRepo.clearSalaryRevision({
      id: String(req.params.id),
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.put('/api/admin/ops/payroll/adjustments', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['payroll:manage', 'payroll:approve']);
    if (!auth) return;
    const parsed = payrollAdjustmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Penyesuaian payroll tidak valid.' });
    }
    const result = await opsRepo.setPayrollAdjustment({ ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.delete('/api/admin/ops/payroll/adjustments/:id', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['payroll:manage', 'payroll:approve']);
    if (!auth) return;
    const result = await opsRepo.clearPayrollAdjustment({
      id: String(req.params.id),
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/ops/payroll/preview', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['payroll:manage', 'payroll:approve']);
    if (!auth) return;
    const parsed = payrollPreviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Format periode harus YYYY-MM.' });
    const result = await opsRepo.generatePayrollPreview(parsed.data.periodKey, auth.actor);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/admin/ops/payroll/periods/:periodKey/status', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'payroll:approve');
    if (!auth) return;
    const parsed = payrollStatusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Status periode tidak valid.' });
    const result = await opsRepo.setPayrollPeriodStatus({
      periodKey: String(req.params.periodKey),
      targetStatus: parsed.data.targetStatus,
      reason: parsed.data.reason,
      actor: auth.actor,
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });

  app.get('/api/admin/ops/receivables', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['billing:collect', 'payment:confirm']);
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await opsRepo.getReceivables());
  });

  app.post('/api/admin/ops/receivables/activity', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['billing:collect', 'payment:confirm']);
    if (!auth) return;
    const parsed = collectionActivitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Aktivitas penagihan tidak valid.' });
    const result = await opsRepo.logCollectionActivity({
      ...parsed.data,
      orderCode: normalizeCode(parsed.data.orderCode),
      actor: auth.actor,
    });
    res.status(201).json(result);
  });

  app.post('/api/admin/ops/issues', async (req, res) => {
    const auth = await checkAdminPermission(req, res, 'dashboard:own');
    if (!auth) return;
    const parsed = issueSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Laporan masalah tidak valid.' });
    const result = await opsRepo.createIssueAndIncident({ ...parsed.data, actor: auth.actor });
    res.status(201).json(result);
  });

  app.get('/api/admin/ops/incidents', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'dashboard:all']);
    if (!auth) return;
    res.setHeader('Cache-Control', 'no-store');
    res.json(await opsRepo.getIncidentsSnapshot());
  });

  app.patch('/api/admin/ops/incidents/:id', async (req, res) => {
    const auth = await checkAdminAnyPermission(req, res, ['settings:manage', 'dashboard:all']);
    if (!auth) return;
    const parsed = incidentUpdateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Pembaruan insiden tidak valid.' });
    const result = await opsRepo.updateIncident({ id: String(req.params.id), ...parsed.data, actor: auth.actor });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    res.json(result);
  });
}
