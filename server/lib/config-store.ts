/**
 * Versioned Configuration Registry & UMK Repository (Blueprint v4 Bab 49, 53, 55, 56).
 *
 * - Mendukung PostgreSQL (termasuk PGlite uji via sqlOverride) dan cadangan JSON lokal.
 * - Tidak pernah menyimpan secret/password/token ke JSON konfigurasi.
 * - Setiap publish/rollback menulis `config_publish_events` dan `config_audit_logs`
 *   secara append-only lalu meng-invalidate VersionedConfigCache.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { RoleKey } from '../../src/lib/rbac';
import {
  CONFIG_DEFINITIONS,
  UNSUPPORTED_CAPABILITIES,
  VersionedConfigCache,
  canAccessConfigDomain,
  checkPublishEligibility,
  computeConfigDiff,
  extractNonSecretConfigExport,
  getConfigDefinition,
  hashConfigValue,
  resolveEffectiveConfig,
  simulateConfigImpact,
  validateConfigValue,
  type ConfigAuditLogRecord,
  type ConfigDefinition,
  type ConfigResolutionResult,
  type ConfigScopeContext,
  type ConfigScopeType,
  type ConfigVersionRecord,
} from '../../src/lib/config-registry';
import {
  SAMPLE_KALBAR_UMK_2027,
  validateWageMinimumRulePublish,
  type WageMinimumRule,
} from '../../src/lib/payroll-engine';
import { getReadyPgSql, type PgCompatSql } from '../store';

interface LocalConfigState {
  versions: ConfigVersionRecord[];
  publishEvents: Array<{
    id: string;
    version_id: string;
    config_key: string;
    event_type: 'published' | 'rollback' | 'superseded';
    actor: string;
    environment: string;
    outcome: string;
    created_at: string;
  }>;
  auditLogs: ConfigAuditLogRecord[];
  wageRules: WageMinimumRule[];
}

const configCache = new VersionedConfigCache();

export async function ensureConfigSchema(sql: PgCompatSql): Promise<void> {
  await sql.query(`create table if not exists config_definitions (
    key text primary key,
    domain text not null,
    value_type text not null check (
      value_type in ('string', 'integer', 'decimal', 'boolean', 'enum', 'time', 'json', 'string_list')
    ),
    default_json jsonb not null default 'null'::jsonb,
    validation_json jsonb not null default '{}'::jsonb,
    allowed_scopes jsonb not null default '["global","company"]'::jsonb,
    risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
    requires_approval boolean not null default false,
    locked_guardrail boolean not null default false,
    sensitive boolean not null default false,
    editable_without_deploy boolean not null default true,
    description text not null default '',
    help_text text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await sql.query(`create index if not exists config_definitions_domain_idx on config_definitions (domain)`);

  await sql.query(`create table if not exists config_versions (
    id text primary key,
    config_key text not null references config_definitions(key),
    company_id text not null default 'default',
    location_id text not null default '',
    scope_type text not null default 'company' check (
      scope_type in ('global', 'company', 'location', 'department', 'grade')
    ),
    scope_id text not null default 'default',
    value_json jsonb not null,
    version_number integer not null check (version_number >= 1),
    status text not null default 'draft' check (
      status in ('draft', 'published', 'superseded', 'rolled_back')
    ),
    effective_from timestamptz not null default now(),
    effective_until timestamptz,
    reason text not null default '',
    source_document text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    impact_summary_json jsonb not null default '{}'::jsonb,
    rolled_back_from_id text,
    created_by text not null,
    approved_by text,
    published_by text,
    created_at timestamptz not null default now(),
    approved_at timestamptz,
    published_at timestamptz,
    constraint config_versions_effective_window_check
      check (effective_until is null or effective_until > effective_from)
  )`);
  await sql.query(
    `create unique index if not exists config_versions_scope_number_key
      on config_versions (config_key, company_id, location_id, scope_type, scope_id, version_number)`,
  );
  await sql.query(
    `create index if not exists config_versions_lookup_idx
      on config_versions (company_id, config_key, status, effective_from desc)`,
  );

  await sql.query(`create table if not exists config_change_requests (
    id text primary key,
    version_id text not null references config_versions(id),
    config_key text not null references config_definitions(key),
    status text not null default 'draft' check (
      status in ('draft', 'pending_approval', 'approved', 'rejected', 'published', 'cancelled')
    ),
    reason text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    impact_summary_json jsonb not null default '{}'::jsonb,
    requested_by text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);

  await sql.query(`create table if not exists config_approvals (
    id text primary key,
    change_request_id text not null references config_change_requests(id),
    approver text not null,
    decision text not null check (decision in ('approved', 'rejected')),
    comment text not null default '',
    auth_context text not null default 'session',
    created_at timestamptz not null default now()
  )`);

  await sql.query(`create table if not exists config_publish_events (
    id text primary key,
    version_id text not null references config_versions(id),
    config_key text not null references config_definitions(key),
    event_type text not null check (event_type in ('published', 'rollback', 'superseded')),
    actor text not null,
    environment text not null default 'development',
    outcome text not null default 'ok',
    created_at timestamptz not null default now()
  )`);

  await sql.query(`create table if not exists config_audit_logs (
    id bigserial primary key,
    config_key text not null,
    version_id text,
    action text not null,
    actor text not null,
    before_hash text not null default '',
    after_hash text not null default '',
    diff_json jsonb not null default '{}'::jsonb,
    reason text not null default '',
    correlation_id text not null default '',
    created_at timestamptz not null default now()
  )`);
  await sql.query(
    `create index if not exists config_audit_logs_key_created_idx on config_audit_logs (config_key, created_at desc)`,
  );

  await sql.query(`create table if not exists wage_minimum_rules (
    id text primary key,
    country_code text not null default 'ID',
    province_code text not null,
    province_name text not null,
    regency_code text not null,
    regency_name text not null,
    minimum_type text not null check (minimum_type in ('UMP', 'UMK', 'UMSP', 'UMSK')),
    sector_code text not null default '',
    amount bigint not null check (amount >= 0),
    valid_from date not null,
    valid_to date,
    decree_number text not null default '',
    source_document_url text not null default '',
    verification_status text not null default 'draft' check (
      verification_status in ('draft', 'verified', 'superseded')
    ),
    verified_by text,
    verified_at timestamptz,
    created_by text not null default 'system',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint wage_minimum_rules_window_check
      check (valid_to is null or valid_to >= valid_from),
    constraint wage_minimum_rules_verified_source_check
      check (
        verification_status <> 'verified'
        or (length(btrim(decree_number)) > 0 and length(btrim(source_document_url)) > 0)
      )
  )`);
  await sql.query(
    `create index if not exists wage_minimum_rules_lookup_idx
      on wage_minimum_rules (regency_code, minimum_type, verification_status, valid_from desc)`,
  );
}

async function seedConfigDefinitions(sql: PgCompatSql): Promise<void> {
  for (const def of CONFIG_DEFINITIONS) {
    await sql.query(
      `insert into config_definitions (
         key, domain, value_type, default_json, validation_json, allowed_scopes,
         risk_level, requires_approval, locked_guardrail, sensitive, editable_without_deploy,
         description, help_text
       ) values ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11,$12,$13)
       on conflict (key) do update set
         domain = excluded.domain,
         value_type = excluded.value_type,
         default_json = excluded.default_json,
         validation_json = excluded.validation_json,
         allowed_scopes = excluded.allowed_scopes,
         risk_level = excluded.risk_level,
         requires_approval = excluded.requires_approval,
         locked_guardrail = excluded.locked_guardrail,
         sensitive = excluded.sensitive,
         editable_without_deploy = excluded.editable_without_deploy,
         description = excluded.description,
         help_text = excluded.help_text,
         updated_at = now()`,
      [
        def.key,
        def.domain,
        def.valueType,
        JSON.stringify(def.defaultValue),
        JSON.stringify(def.validation),
        JSON.stringify(def.allowedScopes),
        def.riskLevel,
        def.requiresApproval,
        def.lockedGuardrail,
        def.sensitive,
        def.editableWithoutDeploy,
        def.description,
        def.helpText,
      ],
    );
  }
}

function resolveLocalConfigPath(): string {
  const overrideDir = (process.env.INTORMA_DATA_DIR || '').trim();
  const dir = overrideDir ? path.resolve(overrideDir) : path.resolve(process.cwd(), '.data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'intorma-config.json');
}

function readLocalConfig(): LocalConfigState {
  const file = resolveLocalConfigPath();
  if (!fs.existsSync(file)) {
    return {
      versions: [],
      publishEvents: [],
      auditLogs: [],
      wageRules: SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r })),
    };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<LocalConfigState>;
    return {
      versions: Array.isArray(parsed.versions) ? parsed.versions : [],
      publishEvents: Array.isArray(parsed.publishEvents) ? parsed.publishEvents : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      wageRules:
        Array.isArray(parsed.wageRules) && parsed.wageRules.length > 0
          ? parsed.wageRules
          : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r })),
    };
  } catch {
    return {
      versions: [],
      publishEvents: [],
      auditLogs: [],
      wageRules: SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r })),
    };
  }
}

function writeLocalConfig(state: LocalConfigState): void {
  const file = resolveLocalConfigPath();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

function mapVersionRow(row: Record<string, unknown>): ConfigVersionRecord {
  return {
    id: String(row.id),
    config_key: String(row.config_key),
    company_id: String(row.company_id ?? 'default'),
    location_id: String(row.location_id ?? ''),
    scope_type: (row.scope_type as ConfigScopeType) ?? 'company',
    scope_id: String(row.scope_id ?? 'default'),
    value_json: row.value_json,
    version_number: Number(row.version_number ?? 1),
    status: row.status as ConfigVersionRecord['status'],
    effective_from: new Date(String(row.effective_from)).toISOString(),
    effective_until: row.effective_until ? new Date(String(row.effective_until)).toISOString() : null,
    reason: String(row.reason ?? ''),
    source_document: String(row.source_document ?? ''),
    diff_json: (row.diff_json as Record<string, unknown>) ?? {},
    impact_summary_json: (row.impact_summary_json as Record<string, unknown>) ?? {},
    rolled_back_from_id: row.rolled_back_from_id ? String(row.rolled_back_from_id) : null,
    created_by: String(row.created_by ?? ''),
    approved_by: row.approved_by ? String(row.approved_by) : null,
    published_by: row.published_by ? String(row.published_by) : null,
    created_at: new Date(String(row.created_at)).toISOString(),
    approved_at: row.approved_at ? new Date(String(row.approved_at)).toISOString() : null,
    published_at: row.published_at ? new Date(String(row.published_at)).toISOString() : null,
  };
}

function mapAuditRow(row: Record<string, unknown>): ConfigAuditLogRecord {
  return {
    id: String(row.id),
    config_key: String(row.config_key),
    version_id: row.version_id ? String(row.version_id) : null,
    action: String(row.action),
    actor: String(row.actor),
    before_hash: String(row.before_hash ?? ''),
    after_hash: String(row.after_hash ?? ''),
    diff_json: (row.diff_json as Record<string, unknown>) ?? {},
    reason: String(row.reason ?? ''),
    correlation_id: String(row.correlation_id ?? ''),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

function mapWageRow(row: Record<string, unknown>): WageMinimumRule {
  return {
    id: String(row.id),
    country_code: String(row.country_code ?? 'ID'),
    province_code: String(row.province_code),
    province_name: String(row.province_name),
    regency_code: String(row.regency_code),
    regency_name: String(row.regency_name),
    minimum_type: row.minimum_type as WageMinimumRule['minimum_type'],
    sector_code: String(row.sector_code ?? ''),
    amount: Number(row.amount),
    valid_from:
      row.valid_from instanceof Date
        ? row.valid_from.toISOString().slice(0, 10)
        : String(row.valid_from).slice(0, 10),
    valid_to: row.valid_to
      ? row.valid_to instanceof Date
        ? row.valid_to.toISOString().slice(0, 10)
        : String(row.valid_to).slice(0, 10)
      : null,
    decree_number: String(row.decree_number ?? ''),
    source_document_url: String(row.source_document_url ?? ''),
    verification_status: row.verification_status as WageMinimumRule['verification_status'],
    verified_by: row.verified_by ? String(row.verified_by) : null,
    verified_at: row.verified_at ? new Date(String(row.verified_at)).toISOString() : null,
  };
}

async function listAllVersions(): Promise<ConfigVersionRecord[]> {
  const sql = await getReadyPgSql();
  if (!sql) return readLocalConfig().versions;
  await ensureConfigSchema(sql);
  const rows = (await sql.query(
    'select * from config_versions order by config_key asc, version_number desc',
  )) as Array<Record<string, unknown>>;
  return rows.map(mapVersionRow);
}

export const configRepo = {
  getCacheEpoch(): number {
    return configCache.getVersionEpoch();
  },

  invalidateCache(): void {
    configCache.invalidate();
  },

  async resolveValue(key: string, ctx: ConfigScopeContext = {}): Promise<ConfigResolutionResult> {
    const versions = await listAllVersions();
    return configCache.resolve(key, versions, ctx);
  },

  async getSnapshot(
    roles: readonly RoleKey[],
    ctx: ConfigScopeContext = {},
  ): Promise<{
    cacheEpoch: number;
    definitions: ConfigDefinition[];
    effective: Record<string, ConfigResolutionResult>;
    versions: ConfigVersionRecord[];
    auditLogs: ConfigAuditLogRecord[];
    wageRules: WageMinimumRule[];
    unsupportedCapabilities: typeof UNSUPPORTED_CAPABILITIES;
  }> {
    const visibleDefs = CONFIG_DEFINITIONS.filter((d) => canAccessConfigDomain(roles, d.domain));
    const visibleKeys = new Set(visibleDefs.map((d) => d.key));
    const sql = await getReadyPgSql();

    let allVersions: ConfigVersionRecord[];
    let auditLogs: ConfigAuditLogRecord[];
    let wageRules: WageMinimumRule[];

    if (!sql) {
      const local = readLocalConfig();
      allVersions = local.versions;
      auditLogs = local.auditLogs.slice(0, 100);
      wageRules = local.wageRules;
    } else {
      await ensureConfigSchema(sql);
      await seedConfigDefinitions(sql);
      const [vRows, aRows, wRows] = await Promise.all([
        sql.query('select * from config_versions order by created_at desc limit 500') as Promise<Array<Record<string, unknown>>>,
        sql.query('select * from config_audit_logs order by created_at desc limit 100') as Promise<Array<Record<string, unknown>>>,
        sql.query('select * from wage_minimum_rules order by regency_code asc, valid_from desc') as Promise<Array<Record<string, unknown>>>,
      ]);
      allVersions = vRows.map(mapVersionRow);
      auditLogs = aRows.map(mapAuditRow);
      wageRules =
        wRows.length > 0
          ? wRows.map(mapWageRow)
          : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }));
    }

    const effective: Record<string, ConfigResolutionResult> = {};
    for (const def of visibleDefs) {
      effective[def.key] = resolveEffectiveConfig(def.key, allVersions, ctx);
    }

    return {
      cacheEpoch: configCache.getVersionEpoch(),
      definitions: visibleDefs,
      effective,
      versions: allVersions.filter((v) => visibleKeys.has(v.config_key)),
      auditLogs: auditLogs.filter((a) => visibleKeys.has(a.config_key) || a.config_key.startsWith('wage_rule.')),
      wageRules,
      unsupportedCapabilities: UNSUPPORTED_CAPABILITIES,
    };
  },

  async createDraft(input: {
    key: string;
    value: unknown;
    companyId?: string;
    locationId?: string;
    scopeType?: ConfigScopeType;
    scopeId?: string;
    effectiveFrom?: string;
    effectiveUntil?: string | null;
    reason?: string;
    sourceDocument?: string;
    actor: string;
    roles: readonly RoleKey[];
  }): Promise<
    | { ok: true; draft: ConfigVersionRecord; impact: ReturnType<typeof simulateConfigImpact> }
    | { ok: false; status: number; error: string }
  > {
    const def = getConfigDefinition(input.key);
    if (!def) {
      return {
        ok: false,
        status: 400,
        error: `Konfigurasi "${input.key}" belum didukung — perlu pengembangan schema registry.`,
      };
    }
    if (!canAccessConfigDomain(input.roles, def.domain)) {
      return { ok: false, status: 403, error: 'Akses ditolak untuk domain konfigurasi ini.' };
    }
    if (def.lockedGuardrail) {
      return {
        ok: false,
        status: 403,
        error: `Guardrail wajib "${def.label}" dikunci sistem dan tidak dapat diubah dari Owner Control Center.`,
      };
    }
    const scopeType: ConfigScopeType = input.scopeType ?? def.allowedScopes[0] ?? 'company';
    if (!def.allowedScopes.includes(scopeType)) {
      return {
        ok: false,
        status: 400,
        error: `Scope "${scopeType}" tidak diizinkan untuk ${def.key}.`,
      };
    }
    const valueCheck = validateConfigValue(def, input.value);
    if (!valueCheck.ok) {
      return { ok: false, status: 400, error: valueCheck.error };
    }
    const companyId = (input.companyId ?? 'default').trim() || 'default';
    const locationId = scopeType === 'location' ? (input.locationId ?? '').trim() : '';
    const scopeId =
      scopeType === 'location'
        ? locationId || 'default'
        : (input.scopeId ?? companyId).trim() || 'default';
    if (scopeType === 'location' && !locationId) {
      return { ok: false, status: 400, error: 'locationId wajib diisi untuk scope location.' };
    }

    const effectiveFrom = input.effectiveFrom
      ? new Date(input.effectiveFrom).toISOString()
      : new Date().toISOString();
    const effectiveUntil = input.effectiveUntil ? new Date(input.effectiveUntil).toISOString() : null;
    if (Number.isNaN(new Date(effectiveFrom).getTime())) {
      return { ok: false, status: 400, error: 'Tanggal efektif tidak valid.' };
    }
    if (effectiveUntil && new Date(effectiveUntil).getTime() <= new Date(effectiveFrom).getTime()) {
      return { ok: false, status: 400, error: 'effectiveUntil harus setelah effectiveFrom.' };
    }

    const versions = await listAllVersions();
    const currentResolved = resolveEffectiveConfig(def.key, versions, {
      companyId,
      locationId: locationId || undefined,
      departmentId: scopeType === 'department' ? scopeId : undefined,
      gradeId: scopeType === 'grade' ? scopeId : undefined,
      at: effectiveFrom,
    });
    const diff = computeConfigDiff(currentResolved.value, valueCheck.value);
    const impact = simulateConfigImpact({
      key: def.key,
      before: currentResolved.value,
      after: valueCheck.value,
    });
    const maxVersion = versions
      .filter(
        (v) =>
          v.config_key === def.key &&
          v.company_id === companyId &&
          v.location_id === locationId &&
          v.scope_type === scopeType &&
          v.scope_id === scopeId,
      )
      .reduce((m, v) => Math.max(m, v.version_number), 0);

    const now = new Date().toISOString();
    const id = `cfg-${crypto.randomUUID()}`;
    const draft: ConfigVersionRecord = {
      id,
      config_key: def.key,
      company_id: companyId,
      location_id: locationId,
      scope_type: scopeType,
      scope_id: scopeId,
      value_json: valueCheck.value,
      version_number: maxVersion + 1,
      status: 'draft',
      effective_from: effectiveFrom,
      effective_until: effectiveUntil,
      reason: String(input.reason ?? '').trim().slice(0, 500),
      source_document: String(input.sourceDocument ?? '').trim().slice(0, 500),
      diff_json: { before: diff.before, after: diff.after, changed: diff.changed },
      impact_summary_json: impact,
      rolled_back_from_id: null,
      created_by: input.actor,
      approved_by: null,
      published_by: null,
      created_at: now,
      approved_at: null,
      published_at: null,
    };

    const auditEntry: ConfigAuditLogRecord = {
      id: `ca-${crypto.randomUUID()}`,
      config_key: def.key,
      version_id: draft.id,
      action: 'CONFIG_DRAFT_CREATED',
      actor: input.actor,
      before_hash: diff.beforeHash,
      after_hash: diff.afterHash,
      diff_json: draft.diff_json,
      reason: draft.reason,
      correlation_id: crypto.randomBytes(6).toString('hex'),
      created_at: now,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const local = readLocalConfig();
      local.versions.unshift(draft);
      local.auditLogs.unshift(auditEntry);
      writeLocalConfig(local);
      return { ok: true, draft, impact };
    }

    await ensureConfigSchema(sql);
    await seedConfigDefinitions(sql);
    await sql.transaction(async (tx) => {
      await tx.query(
        `insert into config_versions (
           id, config_key, company_id, location_id, scope_type, scope_id,
           value_json, version_number, status, effective_from, effective_until,
           reason, source_document, diff_json, impact_summary_json, created_by
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'draft',$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15)`,
        [
          draft.id,
          draft.config_key,
          draft.company_id,
          draft.location_id,
          draft.scope_type,
          draft.scope_id,
          JSON.stringify(draft.value_json),
          draft.version_number,
          draft.effective_from,
          draft.effective_until,
          draft.reason,
          draft.source_document,
          JSON.stringify(draft.diff_json),
          JSON.stringify(draft.impact_summary_json),
          draft.created_by,
        ],
      );
      await tx.query(
        `insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)`,
        [
          auditEntry.config_key,
          auditEntry.version_id,
          auditEntry.action,
          auditEntry.actor,
          auditEntry.before_hash,
          auditEntry.after_hash,
          JSON.stringify(auditEntry.diff_json),
          auditEntry.reason,
          auditEntry.correlation_id,
        ],
      );
    });

    return { ok: true, draft, impact };
  },

  async publishVersion(input: {
    versionId: string;
    actor: string;
    roles: readonly RoleKey[];
    environment?: string;
  }): Promise<{ ok: true; published: ConfigVersionRecord; cacheEpoch: number } | { ok: false; status: number; error: string }> {
    const versions = await listAllVersions();
    const draft = versions.find((v) => v.id === input.versionId);
    if (!draft) return { ok: false, status: 404, error: 'Versi konfigurasi tidak ditemukan.' };
    if (draft.status !== 'draft') {
      return { ok: false, status: 409, error: `Hanya versi draft yang dapat dipublikasikan (status saat ini: ${draft.status}).` };
    }
    const def = getConfigDefinition(draft.config_key);
    if (!def) return { ok: false, status: 400, error: 'Definisi konfigurasi tidak dikenal.' };

    const check = checkPublishEligibility({
      def,
      draft,
      roles: input.roles,
      existingPublished: versions.filter((v) => v.status === 'published'),
      actor: input.actor,
    });
    if (!check.ok) return check;

    const now = new Date().toISOString();
    const updated: ConfigVersionRecord = {
      ...draft,
      status: 'published',
      approved_by: input.actor,
      approved_at: now,
      published_by: input.actor,
      published_at: now,
    };
    const diff = computeConfigDiff(draft.diff_json.before, draft.value_json);

    const sql = await getReadyPgSql();
    if (!sql) {
      const local = readLocalConfig();
      local.versions = local.versions.map((v) => (v.id === updated.id ? updated : v));
      local.publishEvents.unshift({
        id: `pe-${crypto.randomUUID()}`,
        version_id: updated.id,
        config_key: updated.config_key,
        event_type: 'published',
        actor: input.actor,
        environment: input.environment ?? process.env.NODE_ENV ?? 'development',
        outcome: 'ok',
        created_at: now,
      });
      local.auditLogs.unshift({
        id: `ca-${crypto.randomUUID()}`,
        config_key: updated.config_key,
        version_id: updated.id,
        action: 'CONFIG_PUBLISHED',
        actor: input.actor,
        before_hash: diff.beforeHash,
        after_hash: diff.afterHash,
        diff_json: draft.diff_json,
        reason: updated.reason,
        correlation_id: crypto.randomBytes(6).toString('hex'),
        created_at: now,
      });
      writeLocalConfig(local);
      configCache.invalidate();
      return { ok: true, published: updated, cacheEpoch: configCache.getVersionEpoch() };
    }

    await ensureConfigSchema(sql);
    await sql.transaction(async (tx) => {
      await tx.query(
        `update config_versions
            set status = 'published', approved_by = $2, approved_at = $3,
                published_by = $2, published_at = $3
          where id = $1 and status = 'draft'`,
        [updated.id, input.actor, now],
      );
      await tx.query(
        `insert into config_publish_events (id, version_id, config_key, event_type, actor, environment, outcome)
         values ($1,$2,$3,'published',$4,$5,'ok')`,
        [
          `pe-${crypto.randomUUID()}`,
          updated.id,
          updated.config_key,
          input.actor,
          input.environment ?? process.env.NODE_ENV ?? 'development',
        ],
      );
      await tx.query(
        `insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,'CONFIG_PUBLISHED',$3,$4,$5,$6::jsonb,$7,$8)`,
        [
          updated.config_key,
          updated.id,
          input.actor,
          diff.beforeHash,
          diff.afterHash,
          JSON.stringify(draft.diff_json),
          updated.reason,
          crypto.randomBytes(6).toString('hex'),
        ],
      );
    });

    configCache.invalidate();
    return { ok: true, published: updated, cacheEpoch: configCache.getVersionEpoch() };
  },

  /**
   * Rollback non-destruktif: membuat versi BARU yang mengembalikan nilai lama,
   * tanpa menghapus histori perubahan dan tanpa mengubah transaksi lama.
   */
  async rollbackToVersion(input: {
    versionId: string;
    actor: string;
    roles: readonly RoleKey[];
    reason: string;
  }): Promise<{ ok: true; restored: ConfigVersionRecord; cacheEpoch: number } | { ok: false; status: number; error: string }> {
    const versions = await listAllVersions();
    const target = versions.find((v) => v.id === input.versionId);
    if (!target) return { ok: false, status: 404, error: 'Versi target rollback tidak ditemukan.' };
    if (target.status !== 'published' && target.status !== 'superseded') {
      return { ok: false, status: 409, error: 'Rollback hanya dapat memulihkan versi yang pernah dipublikasikan.' };
    }
    const def = getConfigDefinition(target.config_key);
    if (!def || def.lockedGuardrail) {
      return { ok: false, status: 403, error: 'Pengaturan guardrail wajib tidak dapat di-rollback.' };
    }
    if (!canAccessConfigDomain(input.roles, def.domain)) {
      return { ok: false, status: 403, error: 'Akses ditolak untuk rollback domain konfigurasi ini.' };
    }
    const reason = input.reason.trim();
    if (reason.length < 5) {
      return { ok: false, status: 400, error: 'Alasan rollback wajib diisi minimal 5 karakter.' };
    }

    const maxVersion = versions
      .filter(
        (v) =>
          v.config_key === target.config_key &&
          v.company_id === target.company_id &&
          v.location_id === target.location_id &&
          v.scope_type === target.scope_type &&
          v.scope_id === target.scope_id,
      )
      .reduce((m, v) => Math.max(m, v.version_number), 0);

    const now = new Date().toISOString();
    const restored: ConfigVersionRecord = {
      ...target,
      id: `cfg-${crypto.randomUUID()}`,
      version_number: maxVersion + 1,
      status: 'published',
      effective_from: now,
      effective_until: null,
      reason: `Rollback ke v${target.version_number}: ${reason}`,
      rolled_back_from_id: target.id,
      created_by: input.actor,
      approved_by: input.actor,
      published_by: input.actor,
      created_at: now,
      approved_at: now,
      published_at: now,
      diff_json: { restoredFromVersion: target.version_number, value: target.value_json },
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const local = readLocalConfig();
      local.versions.unshift(restored);
      local.publishEvents.unshift({
        id: `pe-${crypto.randomUUID()}`,
        version_id: restored.id,
        config_key: restored.config_key,
        event_type: 'rollback',
        actor: input.actor,
        environment: process.env.NODE_ENV ?? 'development',
        outcome: 'ok',
        created_at: now,
      });
      local.auditLogs.unshift({
        id: `ca-${crypto.randomUUID()}`,
        config_key: restored.config_key,
        version_id: restored.id,
        action: 'CONFIG_ROLLED_BACK',
        actor: input.actor,
        before_hash: '',
        after_hash: hashConfigValue(restored.value_json),
        diff_json: restored.diff_json,
        reason: restored.reason,
        correlation_id: crypto.randomBytes(6).toString('hex'),
        created_at: now,
      });
      writeLocalConfig(local);
      configCache.invalidate();
      return { ok: true, restored, cacheEpoch: configCache.getVersionEpoch() };
    }

    await ensureConfigSchema(sql);
    await sql.transaction(async (tx) => {
      await tx.query(
        `insert into config_versions (
           id, config_key, company_id, location_id, scope_type, scope_id,
           value_json, version_number, status, effective_from, effective_until,
           reason, source_document, diff_json, impact_summary_json, rolled_back_from_id,
           created_by, approved_by, published_by, approved_at, published_at
         ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'published',$9,null,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$15,$15,$9,$9)`,
        [
          restored.id,
          restored.config_key,
          restored.company_id,
          restored.location_id,
          restored.scope_type,
          restored.scope_id,
          JSON.stringify(restored.value_json),
          restored.version_number,
          now,
          restored.reason,
          restored.source_document,
          JSON.stringify(restored.diff_json),
          JSON.stringify(restored.impact_summary_json),
          restored.rolled_back_from_id,
          input.actor,
        ],
      );
      await tx.query(
        `insert into config_publish_events (id, version_id, config_key, event_type, actor, environment, outcome)
         values ($1,$2,$3,'rollback',$4,$5,'ok')`,
        [`pe-${crypto.randomUUID()}`, restored.id, restored.config_key, input.actor, process.env.NODE_ENV ?? 'development'],
      );
      await tx.query(
        `insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,'CONFIG_ROLLED_BACK',$3,'',$4,$5::jsonb,$6,$7)`,
        [
          restored.config_key,
          restored.id,
          input.actor,
          hashConfigValue(restored.value_json),
          JSON.stringify(restored.diff_json),
          restored.reason,
          crypto.randomBytes(6).toString('hex'),
        ],
      );
    });

    configCache.invalidate();
    return { ok: true, restored, cacheEpoch: configCache.getVersionEpoch() };
  },

  async listWageRules(): Promise<WageMinimumRule[]> {
    const sql = await getReadyPgSql();
    if (!sql) return readLocalConfig().wageRules;
    await ensureConfigSchema(sql);
    const rows = (await sql.query(
      'select * from wage_minimum_rules order by regency_code asc, valid_from desc',
    )) as Array<Record<string, unknown>>;
    return rows.length > 0 ? rows.map(mapWageRow) : SAMPLE_KALBAR_UMK_2027.map((r) => ({ ...r }));
  },

  async upsertWageRule(
    input: WageMinimumRule,
    actor: string,
  ): Promise<{ ok: true; rule: WageMinimumRule } | { ok: false; status: number; error: string }> {
    const check = validateWageMinimumRulePublish(input);
    if (!check.ok) return { ok: false, status: 400, error: check.error };
    const now = new Date().toISOString();
    const saved: WageMinimumRule = {
      ...input,
      id: input.id?.trim() || `umk-${input.regency_code}-${input.valid_from.slice(0, 4)}`,
      verified_by: input.verification_status === 'verified' ? actor : input.verified_by ?? null,
      verified_at: input.verification_status === 'verified' ? now : input.verified_at ?? null,
    };

    const sql = await getReadyPgSql();
    if (!sql) {
      const local = readLocalConfig();
      const idx = local.wageRules.findIndex((r) => r.id === saved.id);
      if (idx >= 0) local.wageRules[idx] = saved;
      else local.wageRules.push(saved);
      local.auditLogs.unshift({
        id: `ca-${crypto.randomUUID()}`,
        config_key: `wage_rule.${saved.regency_code}`,
        version_id: saved.id,
        action: saved.verification_status === 'verified' ? 'WAGE_RULE_VERIFIED' : 'WAGE_RULE_SAVED',
        actor,
        before_hash: '',
        after_hash: hashConfigValue(saved),
        diff_json: { amount: saved.amount, status: saved.verification_status, decree_number: saved.decree_number },
        reason: saved.decree_number || 'Draft UMK',
        correlation_id: crypto.randomBytes(6).toString('hex'),
        created_at: now,
      });
      writeLocalConfig(local);
      return { ok: true, rule: saved };
    }

    await ensureConfigSchema(sql);
    await sql.transaction(async (tx) => {
      await tx.query(
        `insert into wage_minimum_rules (
           id, country_code, province_code, province_name, regency_code, regency_name,
           minimum_type, sector_code, amount, valid_from, valid_to, decree_number,
           source_document_url, verification_status, verified_by, verified_at, created_by
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         on conflict (id) do update set
           amount = excluded.amount,
           valid_from = excluded.valid_from,
           valid_to = excluded.valid_to,
           decree_number = excluded.decree_number,
           source_document_url = excluded.source_document_url,
           verification_status = excluded.verification_status,
           verified_by = excluded.verified_by,
           verified_at = excluded.verified_at,
           updated_at = now()`,
        [
          saved.id,
          saved.country_code || 'ID',
          saved.province_code,
          saved.province_name,
          saved.regency_code,
          saved.regency_name,
          saved.minimum_type,
          saved.sector_code || '',
          saved.amount,
          saved.valid_from,
          saved.valid_to,
          saved.decree_number || '',
          saved.source_document_url || '',
          saved.verification_status,
          saved.verified_by ?? null,
          saved.verified_at ?? null,
          actor,
        ],
      );
      await tx.query(
        `insert into config_audit_logs (
           config_key, version_id, action, actor, before_hash, after_hash, diff_json, reason, correlation_id
         ) values ($1,$2,$3,$4,'',$5,$6::jsonb,$7,$8)`,
        [
          `wage_rule.${saved.regency_code}`,
          saved.id,
          saved.verification_status === 'verified' ? 'WAGE_RULE_VERIFIED' : 'WAGE_RULE_SAVED',
          actor,
          hashConfigValue(saved),
          JSON.stringify({ amount: saved.amount, status: saved.verification_status, decree_number: saved.decree_number }),
          saved.decree_number || 'Draft UMK',
          crypto.randomBytes(6).toString('hex'),
        ],
      );
    });
    return { ok: true, rule: saved };
  },

  async exportNonSecretConfig(): Promise<ReturnType<typeof extractNonSecretConfigExport>> {
    const versions = await listAllVersions();
    return extractNonSecretConfigExport(CONFIG_DEFINITIONS, versions);
  },
};
