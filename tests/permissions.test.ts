import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_ROLES, can, normalizeAdminRole, permissionsFor } from "../src/lib/permissions";

test("normalizes legacy and super-admin role names", () => {
  assert.equal(normalizeAdminRole(" owner "), "owner");
  assert.equal(normalizeAdminRole("SUPER_ADMIN"), "owner");
  assert.equal(normalizeAdminRole("super-admin"), "owner");
  assert.equal(normalizeAdminRole("Operator"), "operator");
  assert.equal(normalizeAdminRole("unknown"), null);
  assert.equal(normalizeAdminRole(null), null);
});

test("owner has every permission", () => {
  for (const permission of permissionsFor("owner")) {
    assert.equal(can("owner", permission), true);
  }
  assert.equal(can("owner", "accounts.manage"), true);
  assert.equal(can("owner", "settings.manage"), true);
  assert.equal(can("owner", "orders.delete"), true);
});

test("dev.console is owner-only", () => {
  assert.equal(can("owner", "dev.console"), true);
  assert.equal(can("super_admin", "dev.console"), true);
  for (const role of ADMIN_ROLES) {
    if (role === "owner") continue;
    assert.equal(can(role, "dev.console"), false, `${role} tidak boleh mengakses console dev`);
    assert.equal(permissionsFor(role).includes("dev.console"), false);
  }
});

test("legacy operator keeps day-to-day permissions but not owner-only actions", () => {
  assert.equal(can("operator", "orders.update"), true);
  assert.equal(can("operator", "catalog.manage"), true);
  assert.equal(can("operator", "finance.manage"), true);
  assert.equal(can("operator", "accounts.manage"), false);
  assert.equal(can("operator", "settings.manage"), false);
  assert.equal(can("operator", "orders.delete"), false);
  assert.equal(can("operator", "catalog.delete"), false);
});

test("specialist roles are least-privilege", () => {
  assert.equal(can("cs", "orders.update"), true);
  assert.equal(can("cs", "promos.manage"), false);
  assert.equal(can("designer", "orders.update"), true);
  assert.equal(can("designer", "finance.manage"), false);
  assert.equal(can("production", "orders.update"), true);
  assert.equal(can("finance", "finance.manage"), true);
  assert.equal(can("finance", "catalog.manage"), false);
});

test("unknown roles fail closed", () => {
  assert.equal(can("hacker", "orders.update"), false);
  assert.equal(can("", "orders.update"), false);
  assert.deepEqual(permissionsFor("hacker"), []);
});
