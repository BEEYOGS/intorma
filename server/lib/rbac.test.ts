import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_KEYS,
  ROLE_PERMISSIONS,
  canUseCreativeTools,
  normalizeRole,
  roleHasPermission,
  rolesHavePermission,
} from '../../src/lib/rbac.ts';

test('normalizeRole maps known roles and rejects unknown', () => {
  assert.equal(normalizeRole('owner'), 'OWNER');
  assert.equal(normalizeRole('ADMIN'), 'ADMIN');
  assert.equal(normalizeRole('designer'), 'DESIGNER');
  assert.equal(normalizeRole('production'), 'PRODUCTION');
  assert.equal(normalizeRole('inventory_qc'), 'INVENTORY_QC');
  assert.equal(normalizeRole('field_team'), 'FIELD_TEAM');
  assert.equal(normalizeRole('staff'), 'ADMIN');
  assert.equal(normalizeRole('unknown'), null);
  assert.equal(normalizeRole(''), null);
});

test('only owner and designer can use creative tools', () => {
  assert.equal(canUseCreativeTools(['OWNER']), true);
  assert.equal(canUseCreativeTools(['DESIGNER']), true);
  assert.equal(canUseCreativeTools(['ADMIN']), false);
  assert.equal(canUseCreativeTools(['PRODUCTION']), false);
  assert.equal(canUseCreativeTools(['INVENTORY_QC']), false);
  assert.equal(canUseCreativeTools(['FIELD_TEAM']), false);
  assert.equal(canUseCreativeTools(['ADMIN', 'DESIGNER']), true);
});

test('role permissions are defined for every role key', () => {
  for (const role of ROLE_KEYS) {
    assert.ok(Array.isArray(ROLE_PERMISSIONS[role]));
    assert.ok(ROLE_PERMISSIONS[role].length > 0);
    assert.equal(roleHasPermission(role, 'dashboard:own'), true);
  }
});

test('admin/production/qc/field_team do not get creative or user-management permissions', () => {
  for (const role of ['ADMIN', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'] as const) {
    assert.equal(rolesHavePermission([role], 'tools:creative'), false);
    assert.equal(rolesHavePermission([role], 'users:manage'), false);
    assert.equal(rolesHavePermission([role], 'settings:manage'), false);
  }
});

test('FIELD_TEAM follows least privilege (field only, no payment/review/design/inventory)', () => {
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'field:view'), true);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'field:update'), true);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'payment:confirm'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'order:review'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'design:final_check'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'inventory:manage'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'production:update'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'qc:manage'), false);
  assert.equal(rolesHavePermission(['FIELD_TEAM'], 'pickup:manage'), false);
});

test('owner keeps full management permissions', () => {
  assert.equal(rolesHavePermission(['OWNER'], 'users:manage'), true);
  assert.equal(rolesHavePermission(['OWNER'], 'settings:manage'), true);
  assert.equal(rolesHavePermission(['OWNER'], 'tools:creative'), true);
});

test('hanya owner dan admin yang boleh mencatat follow-up pelanggan', () => {
  assert.equal(rolesHavePermission(['OWNER'], 'customers:followup'), true);
  assert.equal(rolesHavePermission(['ADMIN'], 'customers:followup'), true);
  assert.equal(rolesHavePermission(['OWNER', 'DESIGNER'], 'customers:followup'), true);
  for (const role of ['DESIGNER', 'PRODUCTION', 'INVENTORY_QC', 'FIELD_TEAM'] as const) {
    assert.equal(
      rolesHavePermission([role], 'customers:followup'),
      false,
      `${role} tidak boleh mencatat follow-up pelanggan`,
    );
  }
});
