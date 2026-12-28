import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG_DEFINITIONS,
  VersionedConfigCache,
  canAccessConfigDomain,
  checkPublishEligibility,
  extractNonSecretConfigExport,
  getConfigDefinition,
  resolveEffectiveConfig,
  simulateConfigImpact,
  validateConfigValue,
  type ConfigVersionRecord,
} from './config-registry';

function makeVersion(overrides: Partial<ConfigVersionRecord>): ConfigVersionRecord {
  return {
    id: overrides.id ?? 'cfg-1',
    config_key: overrides.config_key ?? 'billing.dp_min_percent',
    company_id: overrides.company_id ?? 'default',
    location_id: overrides.location_id ?? '',
    scope_type: overrides.scope_type ?? 'company',
    scope_id: overrides.scope_id ?? 'default',
    value_json: overrides.value_json ?? 50,
    version_number: overrides.version_number ?? 1,
    status: overrides.status ?? 'published',
    effective_from: overrides.effective_from ?? '2026-01-01T00:00:00.000Z',
    effective_until: overrides.effective_until ?? null,
    reason: overrides.reason ?? 'Uji kebijakan',
    source_document: overrides.source_document ?? '',
    diff_json: overrides.diff_json ?? {},
    impact_summary_json: overrides.impact_summary_json ?? {},
    rolled_back_from_id: overrides.rolled_back_from_id ?? null,
    created_by: overrides.created_by ?? 'admin',
    approved_by: overrides.approved_by ?? 'admin',
    published_by: overrides.published_by ?? 'admin',
    created_at: overrides.created_at ?? '2026-01-01T00:00:00.000Z',
    approved_at: overrides.approved_at ?? '2026-01-01T00:00:00.000Z',
    published_at: overrides.published_at ?? '2026-01-01T00:00:00.000Z',
  };
}

test('resolusi scope mengisolasi cabang dan fallback ke company/system_default', () => {
  const versions = [
    makeVersion({ id: 'v-co', scope_type: 'company', value_json: 40 }),
    makeVersion({ id: 'v-mpw', scope_type: 'location', location_id: 'mempawah', scope_id: 'mempawah', value_json: 60 }),
    makeVersion({ id: 'v-ptk', scope_type: 'location', location_id: 'pontianak', scope_id: 'pontianak', value_json: 30 }),
  ];

  assert.equal(resolveEffectiveConfig('billing.dp_min_percent', versions, { locationId: 'mempawah' }).value, 60);
  assert.equal(resolveEffectiveConfig('billing.dp_min_percent', versions, { locationId: 'pontianak' }).value, 30);
  assert.equal(resolveEffectiveConfig('billing.dp_min_percent', versions, { locationId: 'singkawang' }).value, 40);
  assert.equal(resolveEffectiveConfig('billing.dp_min_percent', [], {}).source, 'system_default');
});

test('effective_from masa depan tidak mengubah nilai periode berjalan', () => {
  const versions = [
    makeVersion({ id: 'v1', config_key: 'payroll.tenure_increase_rate_pct', value_json: 1.5, version_number: 1, effective_from: '2026-01-01T00:00:00.000Z' }),
    makeVersion({ id: 'v2', config_key: 'payroll.tenure_increase_rate_pct', value_json: 2.0, version_number: 2, effective_from: '2027-02-01T00:00:00.000Z' }),
  ];

  const jan = resolveEffectiveConfig('payroll.tenure_increase_rate_pct', versions, { at: '2027-01-15T00:00:00.000Z' });
  const feb = resolveEffectiveConfig('payroll.tenure_increase_rate_pct', versions, { at: '2027-02-01T00:00:00.000Z' });
  assert.equal(jan.value, 1.5);
  assert.equal(jan.versionNumber, 1);
  assert.equal(feb.value, 2.0);
  assert.equal(feb.versionNumber, 2);
});

test('guardrail wajib menolak dinonaktifkan dan input script berbahaya ditolak', () => {
  for (const key of ['security.audit_log.enabled', 'security.proof_approval_gate.enabled', 'payroll.enforce_legal_minimum']) {
    const def = getConfigDefinition(key)!;
    assert.equal(def.lockedGuardrail, true);
    const valCheck = validateConfigValue(def, false);
    assert.equal(valCheck.ok, false);
    const pubCheck = checkPublishEligibility({
      def,
      draft: makeVersion({ config_key: key, value_json: true, scope_type: 'global' }),
      roles: ['OWNER'],
      existingPublished: [],
      actor: 'admin',
    });
    assert.equal(pubCheck.ok, false);
  }

  const nameDef = getConfigDefinition('company.name')!;
  const xss = validateConfigValue(nameDef, '<script>alert(1)</script>');
  assert.equal(xss.ok, false);
  const evalStr = validateConfigValue(nameDef, 'eval("hack")');
  assert.equal(evalStr.ok, false);
});

test('config CRITICAL wajib alasan dan dokumen sumber serta izin config:approve_critical', () => {
  const def = getConfigDefinition('payroll.overtime_divisor')!;
  const noDoc = checkPublishEligibility({
    def,
    draft: makeVersion({ config_key: def.key, value_json: 173, reason: 'Ubah dasar hukum', source_document: '' }),
    roles: ['OWNER'],
    existingPublished: [],
    actor: 'admin',
  });
  assert.equal(noDoc.ok, false);

  const nonOwner = checkPublishEligibility({
    def,
    draft: makeVersion({ config_key: def.key, value_json: 173, reason: 'Ubah dasar hukum', source_document: 'UU 27/2026' }),
    roles: ['ADMIN'],
    existingPublished: [],
    actor: 'kasir',
  });
  assert.equal(nonOwner.ok, false);

  const valid = checkPublishEligibility({
    def,
    draft: makeVersion({ config_key: def.key, value_json: 173, reason: 'Sesuai UU terbaru', source_document: 'UU 27/2026' }),
    roles: ['OWNER'],
    existingPublished: [],
    actor: 'admin',
  });
  assert.equal(valid.ok, true);
});

test('canAccessConfigDomain menolak ADMIN untuk payroll/hr/security', () => {
  assert.equal(canAccessConfigDomain(['ADMIN'], 'payroll'), false);
  assert.equal(canAccessConfigDomain(['ADMIN'], 'hr'), false);
  assert.equal(canAccessConfigDomain(['ADMIN'], 'billing'), false);
  assert.equal(canAccessConfigDomain(['OWNER'], 'payroll'), true);
});

test('simulasi dampak read-only, cache invalidation, dan export non-secret', () => {
  const impact = simulateConfigImpact({
    key: 'billing.dp_min_percent',
    before: 50,
    after: 70,
    sampleOrderTotal: 1_000_000,
  });
  assert.equal(impact.appliesToExistingTransactions, false);
  assert.match(impact.examples[0].after, /700\.000/);

  const cache = new VersionedConfigCache();
  const v1 = [makeVersion({ id: 'v1', value_json: 50 })];
  assert.equal(cache.resolve('billing.dp_min_percent', v1).value, 50);
  cache.invalidate();
  assert.equal(cache.getVersionEpoch(), 1);
  const v2 = [makeVersion({ id: 'v2', value_json: 65, version_number: 2 })];
  assert.equal(cache.resolve('billing.dp_min_percent', v2).value, 65);

  const exported = extractNonSecretConfigExport(
    [...CONFIG_DEFINITIONS, { ...CONFIG_DEFINITIONS[0], key: 'secret.api_key', sensitive: true }],
    [makeVersion({ config_key: 'secret.api_key', value_json: 'RAHASIA' }), v1[0]],
  );
  assert.equal(exported.definitions.some((d) => d.key === 'secret.api_key'), false);
  assert.equal(exported.publishedVersions.some((v) => v.config_key === 'secret.api_key'), false);
});
