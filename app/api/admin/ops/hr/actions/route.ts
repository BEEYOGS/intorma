import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsRepo, PAYROLL_ADJUSTMENT_KINDS } from '../../../../../../server/lib/ops-store';
import { authorizeNextAdmin } from '../../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

const attendanceEventTypeEnum = z.enum(['clock_in', 'clock_out', 'break_start', 'break_end']);
const adjustedEventAtSchema = z
  .string()
  .trim()
  .min(8)
  .max(60)
  .refine((value) => Number.isFinite(Date.parse(value)), { message: 'Waktu koreksi absensi tidak valid.' });

const actionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('attendance'),
    employeeId: z.string().trim().min(2).max(80),
    eventType: attendanceEventTypeEnum,
    note: z.string().trim().max(200).optional(),
  }),
  z.object({
    kind: z.literal('attendance_adjustment'),
    employeeId: z.string().trim().min(2).max(80),
    originalEventId: z.string().trim().max(80).nullable().optional(),
    eventType: attendanceEventTypeEnum,
    adjustedEventAt: adjustedEventAtSchema,
    reason: z.string().trim().min(5).max(300),
  }),
  z.object({
    kind: z.literal('overtime'),
    employeeId: z.string().trim().min(2).max(80),
    workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    hours: z.number().positive().max(16),
    reason: z.string().trim().min(3).max(300),
    workerConsented: z.boolean(),
  }),
  z.object({
    kind: z.literal('overtime_decision'),
    id: z.string().trim().min(2).max(80),
    decision: z.enum(['APPROVED_AND_VERIFIED', 'REJECTED']),
  }),
  z.object({
    kind: z.literal('attendance_adjustment_decision'),
    id: z.string().trim().min(2).max(80),
    decision: z.enum(['APPROVED', 'REJECTED']),
  }),
  z.object({
    kind: z.literal('employee_schedule'),
    employeeId: z.string().trim().min(2).max(80),
    shiftStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    shiftEndTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    breakDurationMinutes: z.number().int().min(0).max(240),
    lateToleranceMinutes: z.number().int().min(0).max(60),
  }),
  z.object({
    kind: z.literal('employee_schedule_clear'),
    employeeId: z.string().trim().min(2).max(80),
  }),
  z.object({
    kind: z.literal('leave_request'),
    employeeId: z.string().trim().min(2).max(80),
    leaveType: z.enum(['annual', 'sick', 'permit', 'unpaid']),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    days: z.number().int().min(1).max(90),
    reason: z.string().trim().max(300).optional().default(''),
  }),
  z.object({
    kind: z.literal('leave_decision'),
    id: z.string().trim().min(2).max(80),
    decision: z.enum(['APPROVED', 'REJECTED']),
    note: z.string().trim().max(200).optional().default(''),
  }),
  z.object({
    kind: z.literal('leave_balance'),
    employeeId: z.string().trim().min(2).max(80),
    year: z.number().int().min(2000).max(2100),
    entitlementDays: z.number().int().min(0).max(365),
    carryoverDays: z.number().int().min(0).max(365).optional().default(0),
    note: z.string().trim().max(200).optional().default(''),
  }),
  z.object({
    kind: z.literal('salary_revision'),
    employeeId: z.string().trim().min(2).max(80),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    basicSalary: z.number().int().min(1).max(1_000_000_000),
    fixedAllowances: z.number().int().min(0).max(500_000_000).optional().default(0),
    nonFixedAllowances: z.number().int().min(0).max(500_000_000).optional().default(0),
    reason: z.string().trim().max(200).optional().default(''),
  }),
  z.object({
    kind: z.literal('salary_revision_clear'),
    id: z.string().trim().min(2).max(120),
  }),
  z.object({
    kind: z.literal('payroll_adjustment'),
    employeeId: z.string().trim().min(2).max(80),
    periodKey: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    adjustmentKind: z.enum(PAYROLL_ADJUSTMENT_KINDS),
    amount: z.number().int().min(1).max(500_000_000),
    note: z.string().trim().max(200).optional().default(''),
  }),
  z.object({
    kind: z.literal('payroll_adjustment_clear'),
    id: z.string().trim().min(2).max(120),
  }),
  z.object({
    kind: z.literal('payroll_preview'),
    periodKey: z.string().regex(/^\d{4}-\d{2}$/),
  }),
  z.object({
    kind: z.literal('payroll_status'),
    periodKey: z.string().regex(/^\d{4}-\d{2}$/),
    targetStatus: z.enum(['LOCKED', 'REOPENED_WITH_APPROVAL']),
    reason: z.string().trim().max(300).optional().default(''),
  }),
]);

export async function POST(req: Request) {
  const raw = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Permintaan HR/Payroll tidak valid.' }, { status: 400 });
  }
  const body = parsed.data;
  if (body.kind === 'attendance_adjustment' || body.kind === 'attendance_adjustment_decision') {
    const auth = await authorizeNextAdmin(req, ['hr:manage']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'attendance_adjustment_decision') {
      const r = await opsRepo.decideAttendanceAdjustment({ id: body.id, decision: body.decision, actor: auth.actor });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.requestAttendanceAdjustment({
      employeeId: body.employeeId,
      originalEventId: body.originalEventId ?? null,
      eventType: body.eventType,
      adjustedEventAt: body.adjustedEventAt,
      reason: body.reason,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }

  if (body.kind === 'employee_schedule' || body.kind === 'employee_schedule_clear') {
    const auth = await authorizeNextAdmin(req, ['hr:manage']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'employee_schedule_clear') {
      const r = await opsRepo.clearEmployeeWorkSchedule({ employeeId: body.employeeId, actor: auth.actor });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.setEmployeeWorkSchedule({
      employeeId: body.employeeId,
      shiftStartTime: body.shiftStartTime,
      shiftEndTime: body.shiftEndTime,
      breakDurationMinutes: body.breakDurationMinutes,
      lateToleranceMinutes: body.lateToleranceMinutes,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  if (body.kind === 'leave_request' || body.kind === 'leave_decision' || body.kind === 'leave_balance') {
    const auth = await authorizeNextAdmin(req, ['hr:manage']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'leave_request') {
      const r = await opsRepo.createLeaveRequest({
        employeeId: body.employeeId,
        leaveType: body.leaveType,
        startDate: body.startDate,
        endDate: body.endDate,
        days: body.days,
        reason: body.reason,
        actor: auth.actor,
      });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r, { status: 201 });
    }
    if (body.kind === 'leave_decision') {
      const r = await opsRepo.decideLeaveRequest({
        id: body.id,
        decision: body.decision,
        note: body.note,
        actor: auth.actor,
      });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.upsertLeaveBalance({
      employeeId: body.employeeId,
      year: body.year,
      entitlementDays: body.entitlementDays,
      carryoverDays: body.carryoverDays,
      note: body.note,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  if (body.kind === 'overtime_decision' || body.kind === 'payroll_status') {
    const auth = await authorizeNextAdmin(req, ['payroll:approve']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'overtime_decision') {
      const r = await opsRepo.decideOvertime({ id: body.id, decision: body.decision, actor: auth.actor });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.setPayrollPeriodStatus({
      periodKey: body.periodKey,
      targetStatus: body.targetStatus,
      reason: body.reason,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  if (body.kind === 'salary_revision' || body.kind === 'salary_revision_clear') {
    const auth = await authorizeNextAdmin(req, ['hr:manage']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'salary_revision_clear') {
      const r = await opsRepo.clearSalaryRevision({ id: body.id, actor: auth.actor });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.setSalaryRevision({
      employeeId: body.employeeId,
      effectiveDate: body.effectiveDate,
      basicSalary: body.basicSalary,
      fixedAllowances: body.fixedAllowances,
      nonFixedAllowances: body.nonFixedAllowances,
      reason: body.reason,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  if (body.kind === 'payroll_adjustment' || body.kind === 'payroll_adjustment_clear') {
    const auth = await authorizeNextAdmin(req, ['payroll:manage', 'payroll:approve']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    if (body.kind === 'payroll_adjustment_clear') {
      const r = await opsRepo.clearPayrollAdjustment({ id: body.id, actor: auth.actor });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      return NextResponse.json(r);
    }
    const r = await opsRepo.setPayrollAdjustment({
      employeeId: body.employeeId,
      periodKey: body.periodKey,
      kind: body.adjustmentKind,
      amount: body.amount,
      note: body.note,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  if (body.kind === 'payroll_preview') {
    const auth = await authorizeNextAdmin(req, ['payroll:manage', 'payroll:approve']);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const r = await opsRepo.generatePayrollPreview(body.periodKey, auth.actor);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r);
  }

  const auth = await authorizeNextAdmin(req, ['hr:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (body.kind === 'attendance') {
    const r = await opsRepo.recordAttendance({
      employeeId: body.employeeId,
      eventType: body.eventType,
      note: body.note,
      actor: auth.actor,
    });
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(r, { status: 201 });
  }
  const overtime = await opsRepo.createOvertimeRequest({
    employeeId: body.employeeId,
    workDate: body.workDate,
    hours: body.hours,
    reason: body.reason,
    workerConsented: body.workerConsented,
    actor: auth.actor,
  });
  return NextResponse.json({ overtime }, { status: 201 });
}
