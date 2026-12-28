/**
 * Deterministic Allowlist Business Rule Engine (Blueprint v4 Bab 51 & 60).
 *
 * TIDAK mendukung eval, dynamic code, SQL bebas, HTML bebas, atau URL API arbitrer.
 * Semua field, operator, dan aksi divalidasi terhadap allowlist eksplisit.
 */

export type RuleDomain = 'pricing' | 'order' | 'billing' | 'inventory' | 'attendance' | 'payroll' | 'qc' | 'notification';

export type RuleOperator = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'in' | 'contains';

export type RuleActionType =
  | 'create_collection_task'
  | 'queue_notification'
  | 'create_purchase_draft'
  | 'mark_attendance_late'
  | 'flag_hr_review'
  | 'flag_qc_rework'
  | 'assign_role'
  | 'hold_order_for_review';

export interface RuleCondition {
  field: string;
  operator: RuleOperator;
  value: string | number | boolean | readonly (string | number)[];
}

export interface RuleAction {
  type: RuleActionType;
  target?: string;
  template?: string;
  note?: string;
}

export interface BusinessRule {
  id: string;
  name: string;
  domain: RuleDomain;
  trigger: string;
  priority: number;
  enabled: boolean;
  conditions: readonly RuleCondition[];
  actions: readonly RuleAction[];
  cooldownMinutes?: number;
}

export interface RuleConflict {
  ruleA: string;
  ruleB: string;
  trigger: string;
  message: string;
}

export const ALLOWED_OPERATORS: readonly RuleOperator[] = ['=', '!=', '>', '>=', '<', '<=', 'in', 'contains'];

export const ALLOWED_FIELDS_BY_DOMAIN: Record<RuleDomain, readonly string[]> = {
  pricing: ['product.category', 'order.qty', 'order.area_m2', 'order.subtotal', 'order.express'],
  order: ['order.status', 'order.paid', 'order.total', 'order.hours_to_deadline', 'order.proof_approved', 'customer.tier'],
  billing: ['invoice.balance_due', 'invoice.days_overdue', 'invoice.disputed', 'customer.reminder_opt_in', 'customer.tier'],
  inventory: ['material.available_qty', 'material.min_qty', 'material.critical'],
  attendance: ['attendance.late_minutes', 'attendance.missing_clock_out', 'attendance.is_holiday'],
  payroll: ['employee.tenure_months', 'employee.grade', 'payroll.anomaly_flag'],
  qc: ['qc.defect_count', 'qc.status', 'product.category'],
  notification: ['event.severity', 'recipient.quiet_hours', 'recipient.opt_in'],
};

export const ALLOWED_ACTIONS: readonly RuleActionType[] = [
  'create_collection_task',
  'queue_notification',
  'create_purchase_draft',
  'mark_attendance_late',
  'flag_hr_review',
  'flag_qc_rework',
  'assign_role',
  'hold_order_for_review',
];

const FORBIDDEN_PATTERN = /<\s*script\b|javascript:|eval\s*\(|new\s+Function\b|drop\s+table|select\s+\*/i;

export function validateRule(rule: BusinessRule): { ok: true } | { ok: false; error: string } {
  if (!rule.id || !rule.name || rule.name.trim().length < 3) {
    return { ok: false, error: 'Nama rule minimal 3 karakter.' };
  }
  if (FORBIDDEN_PATTERN.test(rule.name) || FORBIDDEN_PATTERN.test(rule.trigger)) {
    return { ok: false, error: 'Rule mengandung pola skrip/SQL terlarang.' };
  }
  const allowedFields = ALLOWED_FIELDS_BY_DOMAIN[rule.domain];
  if (!allowedFields) return { ok: false, error: `Domain rule "${rule.domain}" tidak didukung.` };
  if (!Array.isArray(rule.conditions) || rule.conditions.length === 0) {
    return { ok: false, error: 'Rule wajib memiliki minimal satu kondisi.' };
  }
  for (const cond of rule.conditions) {
    if (cond.field.includes('__proto__') || cond.field.includes('constructor') || !allowedFields.includes(cond.field)) {
      return { ok: false, error: `Field kondisi "${cond.field}" tidak terdaftar pada allowlist domain ${rule.domain}.` };
    }
    if (!ALLOWED_OPERATORS.includes(cond.operator)) {
      return { ok: false, error: `Operator "${cond.operator}" tidak diizinkan.` };
    }
    if (typeof cond.value === 'string' && FORBIDDEN_PATTERN.test(cond.value)) {
      return { ok: false, error: 'Nilai kondisi mengandung pola skrip terlarang.' };
    }
  }
  if (!Array.isArray(rule.actions) || rule.actions.length === 0) {
    return { ok: false, error: 'Rule wajib memiliki minimal satu aksi.' };
  }
  for (const action of rule.actions) {
    if (!ALLOWED_ACTIONS.includes(action.type)) {
      return {
        ok: false,
        error: `Aksi "${String(action.type)}" tidak diizinkan. Rule otomatis tidak boleh melewati approval pembayaran/payroll/stok.`,
      };
    }
    if (action.note && FORBIDDEN_PATTERN.test(action.note)) {
      return { ok: false, error: 'Catatan aksi mengandung pola skrip terlarang.' };
    }
  }
  if (rule.cooldownMinutes !== undefined && (rule.cooldownMinutes < 0 || rule.cooldownMinutes > 43_200)) {
    return { ok: false, error: 'Cooldown harus antara 0 sampai 43.200 menit.' };
  }
  return { ok: true };
}

function readFlatField(facts: Readonly<Record<string, unknown>>, field: string): unknown {
  return Object.prototype.hasOwnProperty.call(facts, field) ? facts[field] : undefined;
}

function evalCondition(cond: RuleCondition, facts: Readonly<Record<string, unknown>>): boolean {
  const actual = readFlatField(facts, cond.field);
  switch (cond.operator) {
    case '=':
      return actual === cond.value;
    case '!=':
      return actual !== cond.value;
    case '>':
      return typeof actual === 'number' && typeof cond.value === 'number' && actual > cond.value;
    case '>=':
      return typeof actual === 'number' && typeof cond.value === 'number' && actual >= cond.value;
    case '<':
      return typeof actual === 'number' && typeof cond.value === 'number' && actual < cond.value;
    case '<=':
      return typeof actual === 'number' && typeof cond.value === 'number' && actual <= cond.value;
    case 'in':
      return Array.isArray(cond.value) && (cond.value as readonly unknown[]).includes(actual);
    case 'contains':
      return typeof actual === 'string' && typeof cond.value === 'string' && actual.toLowerCase().includes(cond.value.toLowerCase());
  }
}

export interface EvaluatedRuleAction {
  ruleId: string;
  ruleName: string;
  action: RuleAction;
  idempotencyKey: string;
}

export function evaluateRules(input: {
  rules: readonly BusinessRule[];
  trigger: string;
  entityId: string;
  facts: Readonly<Record<string, unknown>>;
  executedKeys?: ReadonlySet<string>;
  bucketKey?: string;
}): { actions: EvaluatedRuleAction[]; skippedDuplicates: string[] } {
  const bucket = input.bucketKey ?? new Date().toISOString().slice(0, 10);
  const matching = [...input.rules]
    .filter((r) => r.enabled && r.trigger === input.trigger && validateRule(r).ok)
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));

  const actions: EvaluatedRuleAction[] = [];
  const skippedDuplicates: string[] = [];

  for (const rule of matching) {
    if (!rule.conditions.every((c) => evalCondition(c, input.facts))) continue;
    for (let idx = 0; idx < rule.actions.length; idx += 1) {
      const action = rule.actions[idx];
      const idempotencyKey = `${rule.id}:${input.trigger}:${input.entityId}:${action.type}:${idx}:${bucket}`;
      if (input.executedKeys?.has(idempotencyKey)) {
        skippedDuplicates.push(idempotencyKey);
        continue;
      }
      actions.push({ ruleId: rule.id, ruleName: rule.name, action, idempotencyKey });
    }
  }
  return { actions, skippedDuplicates };
}

export function detectRuleConflicts(rules: readonly BusinessRule[]): RuleConflict[] {
  const conflicts: RuleConflict[] = [];
  const enabled = rules.filter((r) => r.enabled);
  for (let i = 0; i < enabled.length; i += 1) {
    for (let j = i + 1; j < enabled.length; j += 1) {
      const a = enabled[i];
      const b = enabled[j];
      if (a.trigger !== b.trigger) continue;
      const sameConditions = JSON.stringify(a.conditions) === JSON.stringify(b.conditions);
      if (sameConditions) {
        conflicts.push({
          ruleA: a.id,
          ruleB: b.id,
          trigger: a.trigger,
          message: `Rule "${a.name}" dan "${b.name}" memiliki trigger dan kondisi identik — berisiko aksi ganda.`,
        });
      }
    }
  }
  return conflicts;
}
