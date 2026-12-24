import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLE_KEYS } from './rbac';
import {
  getAllowedWorkspaceRoles,
  getAvailableWorkspaces,
  getEffectiveWorkspaceRole,
  resolveLoginWorkspace,
} from './workspace-session';

test('OWNER boleh membuka semua workspace, role lain hanya miliknya', () => {
  assert.deepEqual(getAllowedWorkspaceRoles(['OWNER']), [...ROLE_KEYS]);
  assert.deepEqual(getAllowedWorkspaceRoles(['OWNER', 'ADMIN']), [...ROLE_KEYS]);
  assert.deepEqual(getAllowedWorkspaceRoles(['PRODUCTION']), ['PRODUCTION']);
  assert.deepEqual(getAllowedWorkspaceRoles(['INVENTORY_QC', 'ADMIN']), ['ADMIN', 'INVENTORY_QC']);
  assert.deepEqual(getAllowedWorkspaceRoles([]), ['OWNER']);

  const semua = getAvailableWorkspaces(getAllowedWorkspaceRoles(['OWNER']));
  assert.equal(semua.length, 6);
  assert.deepEqual(semua.map((ws) => ws.key), [...ROLE_KEYS]);
  assert.equal(semua.find((ws) => ws.key === 'PRODUCTION')?.href, '/admin');
  assert.equal(semua.find((ws) => ws.key === 'FIELD_TEAM')?.href, '/admin/lapangan');
  assert.deepEqual(getAvailableWorkspaces(['PRODUCTION']).map((ws) => ws.key), ['PRODUCTION']);
});

test('resolveLoginWorkspace: pilih Produksi pada akun OWNER masuk ke workspace Produksi, bukan Owner', () => {
  assert.deepEqual(resolveLoginWorkspace('PRODUCTION', ['OWNER']), {
    status: 'enter',
    role: 'PRODUCTION',
    href: '/admin',
  });
  assert.deepEqual(resolveLoginWorkspace('DESIGNER', ['OWNER']), {
    status: 'enter',
    role: 'DESIGNER',
    href: '/admin/studio',
  });
  assert.deepEqual(resolveLoginWorkspace('OWNER', ['OWNER']), {
    status: 'enter',
    role: 'OWNER',
    href: '/admin/pemilik',
  });
});

test('resolveLoginWorkspace menolak divisi yang tidak dimiliki dan menyebut role yang tersedia', () => {
  const tolakOwner = resolveLoginWorkspace('OWNER', ['PRODUCTION']);
  assert.equal(tolakOwner.status, 'denied');
  if (tolakOwner.status === 'denied') {
    assert.equal(tolakOwner.selected, 'OWNER');
    assert.deepEqual(tolakOwner.allowed, ['PRODUCTION']);
    assert.equal(tolakOwner.href, '/admin/login');
  }

  const tolakDesainer = resolveLoginWorkspace('DESIGNER', ['ADMIN', 'PRODUCTION']);
  assert.equal(tolakDesainer.status, 'denied');
  if (tolakDesainer.status === 'denied') {
    assert.equal(tolakDesainer.selected, 'DESIGNER');
    assert.deepEqual(tolakDesainer.allowed, ['ADMIN', 'PRODUCTION']);
  }
});

test('resolveLoginWorkspace mengikuti role server untuk akun multi-role dan tanpa pilihan divisi', () => {
  assert.deepEqual(resolveLoginWorkspace('PRODUCTION', ['ADMIN', 'PRODUCTION']), {
    status: 'enter',
    role: 'PRODUCTION',
    href: '/admin',
  });
  assert.deepEqual(resolveLoginWorkspace('ADMIN', ['ADMIN', 'PRODUCTION']), {
    status: 'enter',
    role: 'ADMIN',
    href: '/admin',
  });
  assert.deepEqual(resolveLoginWorkspace('PRODUCTION', ['production']), {
    status: 'enter',
    role: 'PRODUCTION',
    href: '/admin',
  });
  assert.deepEqual(resolveLoginWorkspace(null, ['PRODUCTION']), {
    status: 'enter',
    role: 'PRODUCTION',
    href: '/admin',
  });
  assert.deepEqual(resolveLoginWorkspace(null, ['ADMIN', 'PRODUCTION']), {
    status: 'choose',
    href: '/workspace',
  });
  assert.deepEqual(resolveLoginWorkspace(null, ['OWNER']), {
    status: 'enter',
    role: 'OWNER',
    href: '/admin/pemilik',
  });
});

test('getEffectiveWorkspaceRole menghormati workspace aktif OWNER dan menolak workspace asing', () => {
  const g = globalThis as { window?: unknown };
  const sebelumnya = g.window;
  const store = new Map<string, string>();
  g.window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  };
  try {
    // Akun OWNER yang memilih workspace Produksi harus benar-benar mendapat
    // role efektif PRODUCTION (sebelumnya jatuh kembali ke OWNER).
    store.set('intorma-admin-roles', JSON.stringify(['OWNER']));
    store.set('intorma-admin-workspace', 'PRODUCTION');
    assert.equal(getEffectiveWorkspaceRole(), 'PRODUCTION');

    // Role PRODUCTION tidak boleh naik menjadi OWNER lewat localStorage.
    store.set('intorma-admin-roles', JSON.stringify(['PRODUCTION']));
    store.set('intorma-admin-workspace', 'OWNER');
    assert.equal(getEffectiveWorkspaceRole(), 'PRODUCTION');

    // Tanpa pilihan aktif -> role server pertama.
    store.set('intorma-admin-roles', JSON.stringify(['OWNER']));
    store.delete('intorma-admin-workspace');
    assert.equal(getEffectiveWorkspaceRole(), 'OWNER');

    // Kompatibilitas role server kosong: workspace aktif tetap dihormati.
    store.delete('intorma-admin-roles');
    store.set('intorma-admin-workspace', 'DESIGNER');
    assert.equal(getEffectiveWorkspaceRole(), 'DESIGNER');
  } finally {
    g.window = sebelumnya;
  }
});
