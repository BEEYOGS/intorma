import { NextResponse } from 'next/server';
import { z } from 'zod';
import { opsRepo } from '../../../../../server/lib/ops-store';
import { authorizeNextAdmin } from '../../../../_lib/next-auth';

export const dynamic = 'force-dynamic';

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

export async function GET(req: Request) {
  const auth = await authorizeNextAdmin(req, ['hr:manage', 'payroll:view_all']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await opsRepo.getHrSnapshot(), { headers: { 'cache-control': 'no-store' } });
}

export async function POST(req: Request) {
  const auth = await authorizeNextAdmin(req, ['hr:manage']);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const raw = await req.json().catch(() => null);
  const parsed = employeeSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Data karyawan tidak valid.' }, { status: 400 });
  }
  const result = await opsRepo.createEmployee(parsed.data, auth.actor);
  if (!result.ok) return NextResponse.json({ error: result.error, code: result.code }, { status: result.status });
  return NextResponse.json(result, { status: 201 });
}
