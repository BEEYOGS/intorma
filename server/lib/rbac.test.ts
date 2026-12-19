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
  assert.equal(canUseCreativeTools(['ADMIN', 'DESIGNER']), true);
});

test('role permissions are defined for every role key', () => {
  for (const role of ROLE_KEYS) {
    assert.ok(Array.isArray(ROLE_PERMISSIONS[role]));
    assert.ok(ROLE_PERMISSIONS[role].length > 0);
    assert.equal(roleHasPermission(role, 'dashboard:own'), true);
  }
});

test('admin/production/qc do not get creative or user-management permissions', () => {
  for (const role of ['ADMIN', 'PRODUCTION', 'INVENTORY_QC'] as const) {
    assert.equal(rolesHavePermission([role], 'tools:creative'), false);
    assert.equal(rolesHavePermission([role], 'users:manage'), false);
    assert.equal(rolesHavePermission([role], 'settings:manage'), false);
  }
});

test('owner keeps full management permissions', () => {
  assert.equal(rolesHavePermission(['OWNER'], 'users:manage'), true);
  assert.equal(rolesHavePermission(['OWNER'], 'settings:manage'), true);
  assert.equal(rolesHavePermission(['OWNER'], 'tools:creative'), true);
});
