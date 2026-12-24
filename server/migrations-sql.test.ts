/**
 * Eksekusi nyata berkas migrasi terhadap Postgres asli (PGlite/WASM).
 *
 * Sebelum ini, `server/migrations.test.ts` hanya memeriksa invarian statis
 * karena tidak ada Postgres di mesin pengembangan. Berkas ini menutup celah
 * itu: SQL-nya benar-benar dijalankan, dua kali (idempoten), dan data lama
 * dipastikan tidak terhapus.
 *
 * PGlite adalah devDependency; tidak ikut ke produksi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations');
const baselineName = '0001-baseline-skema.sql';
const downName = '0001-baseline-skema.down.sql';

async function freshDb(): Promise<PGlite> {
  return PGlite.create();
}

test('baseline dieksekusi Postgres dan idempoten', async () => {
  const db = await freshDb();
  const baseline = readFileSync(path.join(dir, baselineName), 'utf8');
  try {
    await db.exec(baseline);
    // Idempoten: menjalankan kedua kali tidak boleh melempar.
    await db.exec(baseline);

    const { rows } = await db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
    );
    const tables = rows.map((r) => r.table_name);

    for (const required of [
      'orders',
      'customers',
      'admin_accounts',
      'order_messages',
      'order_proofs',
      'push_subscriptions',
      'schema_migrations',
    ]) {
      assert.ok(tables.includes(required), `tabel ${required} harus dibuat`);
    }
    assert.equal(tables.filter((t) => t === 'schema_migrations').length, 1);
    assert.ok(tables.length >= 20, `baseline harus membuat 20+ tabel, ditemukan ${tables.length}`);
  } finally {
    await db.close();
  }
});

test('kolom yang dipakai aplikasi benar-benar ada', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, baselineName), 'utf8'));

    async function columns(table: string) {
      const { rows } = await db.query<{ column_name: string }>(
        'select column_name from information_schema.columns where table_name = $1',
        [table],
      );
      return rows.map((r) => r.column_name);
    }

    const orders = await columns('orders');
    for (const col of ['code', 'name', 'wa', 'brief', 'status', 'created_at']) {
      assert.ok(orders.includes(col), `orders.${col} wajib ada`);
    }

    const messages = await columns('order_messages');
    for (const col of ['order_code', 'studio', 'body', 'read_at', 'created_at']) {
      assert.ok(messages.includes(col), `order_messages.${col} wajib ada`);
    }

    const subscriptions = await columns('push_subscriptions');
    for (const col of ['role', 'wa', 'endpoint', 'p256dh', 'auth']) {
      assert.ok(subscriptions.includes(col), `push_subscriptions.${col} wajib ada`);
    }
  } finally {
    await db.close();
  }
});

test('menjalankan baseline ulang tidak menghapus data', async () => {
  const db = await freshDb();
  const baseline = readFileSync(path.join(dir, baselineName), 'utf8');
  try {
    await db.exec(baseline);
    await db.query(
      "insert into orders (code, name, wa, brief) values ('INT-TEST001','Uji','6281234567890','brief')",
    );
    await db.exec(baseline);

    const { rows } = await db.query<{ n: number }>('select count(*)::int as n from orders');
    assert.equal(rows[0].n, 1, 'baseline tidak boleh menghapus data');
  } finally {
    await db.close();
  }
});

test('rollback 0001 melepas catatan versi tanpa menghapus tabel', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, baselineName), 'utf8'));
    await db.query(
      "insert into schema_migrations (version, checksum, applied_by) values ('0001','uji','test')",
    );
    await db.exec(readFileSync(path.join(dir, downName), 'utf8'));

    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from schema_migrations where version = '0001'",
    );
    assert.equal(rows[0].n, 0, 'catatan versi harus terlepas');

    const { rows: t } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='orders'",
    );
    assert.equal(t[0].n, 1, 'tabel orders harus tetap ada');
  } finally {
    await db.close();
  }
});

test('setiap berkas migrasi dapat dieksekusi berurutan', async () => {
  const ups = readdirSync(dir).filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql')).sort();
  const db = await freshDb();
  try {
    for (const name of ups) {
      await db.exec(readFileSync(path.join(dir, name), 'utf8'));
    }
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema='public'",
    );
    assert.ok(rows[0].n >= 20, `migrasi berurutan harus menghasilkan skema, ditemukan ${rows[0].n} tabel`);
  } finally {
    await db.close();
  }
});

/**
 * 0004 harus menjalankan kueri yang benar-benar dipakai `storeRepo`.
 *
 * Membuat tabel saja tidak cukup: `enqueueQuietPush` memakai `on conflict
 * (recipient_type, recipient_ref, tag)` yang **butuh unique index persis** pada
 * kolom itu. Tanpa uji ini, kegagalannya baru terlihat di produksi saat
 * pelanggan pertama kena jam tenang.
 */
test('0004 quiet_push_queue: upsert, unggah, dan hapus seperti yang dipakai store', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, '0004-quiet-push-queue.sql'), 'utf8'));
    // Idempoten: dijalankan ulang tidak boleh melempar.
    await db.exec(readFileSync(path.join(dir, '0004-quiet-push-queue.sql'), 'utf8'));

    const insert = `insert into quiet_push_queue
        (recipient_type, recipient_ref, title, body, url, tag, suppressed_count, next_attempt_at)
      values ($1, $2, $3, $4, $5, $6, 1, $7)
      on conflict (recipient_type, recipient_ref, tag) do update set
        title = excluded.title,
        body = excluded.body,
        url = excluded.url,
        suppressed_count = quiet_push_queue.suppressed_count + 1,
        next_attempt_at = excluded.next_attempt_at`;
    const due = new Date(Date.now() - 1000).toISOString();

    await db.query(insert, ['customer', '6281200000011', 't', 'Pesanan diproses', '/', 'order-x', due]);
    await db.query(insert, ['customer', '6281200000011', 't', 'Pesanan dicetak', '/', 'order-x', due]);

    const { rows } = await db.query<{ n: number; body: string; suppressed_count: number }>(
      'select count(*)::int as n, max(body) as body, max(suppressed_count)::int as suppressed_count from quiet_push_queue',
    );
    assert.equal(rows[0].n, 1, 'kunci (penerima, tag) harus menggabungkan, bukan menggandakan');
    assert.equal(rows[0].suppressed_count, 2, 'hitungan tertahan harus terakumulasi');
    assert.equal(rows[0].body, 'Pesanan dicetak', 'teks terbaru yang menang');

    const { rows: listing } = await db.query<{ tag: string }>(
      'select tag from quiet_push_queue where next_attempt_at <= $1 order by next_attempt_at asc limit $2',
      [new Date().toISOString(), 50],
    );
    assert.equal(listing.length, 1, 'entri yang sudah jatuh tempo harus muncul');

    const { rows: deferred } = await db.query<{ id: number }>(
      'update quiet_push_queue set next_attempt_at = $4 where recipient_type = $1 and recipient_ref = $2 and tag = $3 returning id',
      ['customer', '6281200000011', 'order-x', new Date(Date.now() + 86_400_000).toISOString()],
    );
    assert.equal(deferred.length, 1, 'penjadwalan ulang harus mengenai tepat satu baris');

    const { rows: failed } = await db.query<{ attempts: number }>(
      'update quiet_push_queue set attempts = attempts + 1, next_attempt_at = $4 where recipient_type = $1 and recipient_ref = $2 and tag = $3 returning attempts',
      ['customer', '6281200000011', 'order-x', due],
    );
    assert.equal(failed[0].attempts, 1, 'kolom attempts harus ada dan bertambah');

    const { rows: deleted } = await db.query<{ tag: string }>(
      'delete from quiet_push_queue where recipient_type = $1 and recipient_ref = $2 and tag = $3 returning tag',
      ['customer', '6281200000011', 'order-x'],
    );
    assert.equal(deleted.length, 1, 'hapus harus berhasil');

    // Penerima yang tidak dikenal harus ditolak oleh check constraint.
    await assert.rejects(
      db.query(insert, ['robot', 'x', 't', 'b', '/', 'z', due]),
      /check constraint|violates/i,
      'recipient_type selain admin/customer harus ditolak',
    );
  } finally {
    await db.close();
  }
});

test('0005 uploads: klaim sekali pakai dan batas kedaluwarsa (SQL nyata)', async () => {
  const db = await freshDb();
  try {
    for (const name of readdirSync(dir)
      .filter((n) => n.endsWith('.sql') && !n.endsWith('.down.sql'))
      .sort()) {
      await db.exec(readFileSync(path.join(dir, name), 'utf8'));
    }

    const insert = `insert into uploads (code, file_name, mime, size, claimable_until)
                    values ($1, 'x.png', 'image/png', 10, $2)`;
    const claim = `update uploads
                      set claimed_by_order = $2
                    where code = $1
                      and claimed_by_order is null
                      and claimable_until is not null
                      and claimable_until >= $3
                    returning code`;

    const now = new Date();
    const past = new Date(now.getTime() - 60_000).toISOString();
    const future = new Date(now.getTime() + 60 * 60_000).toISOString();
    await db.query(insert, ['fresh01', future]);
    await db.query(insert, ['old0001', past]);
    await db.query(insert, ['admin001', null]);

    const ok = await db.query(claim, ['fresh01', 'INT-A', now.toISOString()]);
    assert.equal(ok.rows.length, 1, 'berkas dalam jendela harus bisa diklaim');

    const again = await db.query(claim, ['fresh01', 'INT-B', now.toISOString()]);
    assert.equal(again.rows.length, 0, 'berkas yang sudah diklaim tidak boleh dipakai lagi');

    const expired = await db.query(claim, ['old0001', 'INT-C', now.toISOString()]);
    assert.equal(expired.rows.length, 0, 'berkas kedaluwarsa tidak boleh diklaim');

    const noWindow = await db.query(claim, ['admin001', 'INT-D', now.toISOString()]);
    assert.equal(noWindow.rows.length, 0, 'berkas tanpa tanda claimable tidak boleh diklaim');

    // Pemilik pertama tidak boleh berubah.
    const owner = await db.query<{ claimed_by_order: string }>(
      `select claimed_by_order from uploads where code = 'fresh01'`,
    );
    assert.equal(owner.rows[0].claimed_by_order, 'INT-A');
  } finally {
    await db.close();
  }
});

test('0013 webhook_events: kunci unik menolak event ganda dan lookup sesuai kueri store (SQL nyata)', async () => {
  const db = await freshDb();
  try {
    const migration = readFileSync(path.join(dir, '0013-webhook-events.sql'), 'utf8');
    await db.exec(migration);
    // Idempoten: menjalankan ulang tidak boleh melempar.
    await db.exec(migration);

    // Bentuk kueri harus sama dengan server/store.ts recordWebhookEvent.
    const insert = `insert into webhook_events
         (provider, event_key, order_code, order_id_used, status_code, transaction_status)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (provider, event_key) do nothing
       returning event_key`;
    const lookup = `select provider, event_key, order_code, order_id_used, status_code, transaction_status, received_at
         from webhook_events
        where provider = $1 and event_key = $2
        limit 1`;
    const keyA = 'midtrans:int-011226001:int-011226001-pabc12345|200|150000.00';
    const keyB = 'midtrans:int-011226001:int-011226001-pabc12345|201|150000.00';

    const first = await db.query(insert, [
      'midtrans', keyA, 'INT-011226001', 'INT-011226001-PABC12345', '200', 'settlement',
    ]);
    assert.equal(first.rows.length, 1, 'event pertama harus tercatat');

    const replay = await db.query(insert, [
      'midtrans', keyA, 'INT-011226001', 'INT-011226001-PABC12345', '200', 'settlement',
    ]);
    assert.equal(replay.rows.length, 0, 'event yang sama tidak boleh tercatat dua kali');

    const otherStatus = await db.query(insert, [
      'midtrans', keyB, 'INT-011226001', 'INT-011226001-PABC12345', '201', 'pending',
    ]);
    assert.equal(otherStatus.rows.length, 1, 'status berbeda harus punya kunci berbeda');

    const found = await db.query<{ order_code: string; transaction_status: string }>(lookup, ['midtrans', keyA]);
    assert.equal(found.rows.length, 1);
    assert.equal(found.rows[0].order_code, 'INT-011226001');
    assert.equal(found.rows[0].transaction_status, 'settlement');

    // Provider lain dengan event_key sama tidak saling menimpa.
    const otherProvider = await db.query(insert, [
      'wa', keyA, 'INT-011226001', '', '200', 'delivered',
    ]);
    assert.equal(otherProvider.rows.length, 1, 'primary key gabungan provider + event_key');
  } finally {
    await db.close();
  }
});

test('0014 admin_account_roles mendukung FIELD_TEAM dan rollback aman', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, '0009-admin-rbac.sql'), 'utf8'));
    const up = readFileSync(path.join(dir, '0014-field-team-rbac.sql'), 'utf8');
    const down = readFileSync(path.join(dir, '0014-field-team-rbac.down.sql'), 'utf8');

    await db.exec(up);
    await db.exec(up);

    await db.query(
      "insert into admin_account_roles (account_id, role_key) values (99, 'FIELD_TEAM')",
    );
    await assert.rejects(
      db.query("insert into admin_account_roles (account_id, role_key) values (99, 'HACKER')"),
      /check constraint|violates/i,
    );
    // Rollback harus menolak bila masih ada akun FIELD_TEAM.
    await assert.rejects(db.exec(down), /FIELD_TEAM/);
    await db.exec('ROLLBACK;');

    await db.query("delete from admin_account_roles where account_id = 99 and role_key = 'FIELD_TEAM'");
    await db.exec(down);
    await assert.rejects(
      db.query("insert into admin_account_roles (account_id, role_key) values (99, 'FIELD_TEAM')"),
      /check constraint|violates/i,
    );
  } finally {
    await db.close();
  }
});

test('0015 proof approval gate & folder kerja SPK idempoten dan rollback bersih', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, '0001-baseline-skema.sql'), 'utf8'));
    const up = readFileSync(path.join(dir, '0015-proof-approval-gate.sql'), 'utf8');
    const down = readFileSync(path.join(dir, '0015-proof-approval-gate.down.sql'), 'utf8');

    await db.exec(up);
    await db.exec(up);

    const proofCols = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'order_proofs'",
      )
    ).rows.map((r) => r.column_name);
    assert.ok(proofCols.includes('approval_token'));
    assert.ok(proofCols.includes('revision_quota'));
    assert.ok(proofCols.includes('locked_file_url'));

    const orderCols = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'orders'",
      )
    ).rows.map((r) => r.column_name);
    assert.ok(orderCols.includes('designer_code'));
    assert.ok(orderCols.includes('drive_folder_name'));

    await db.exec(down);
    const afterDown = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'order_proofs'",
      )
    ).rows.map((r) => r.column_name);
    assert.equal(afterDown.includes('approval_token'), false);
  } finally {
    await db.close();
  }
});

test('0016 kolom pembayaran DP idempoten dan rollback bersih', async () => {
  const db = await freshDb();
  try {
    await db.exec(readFileSync(path.join(dir, '0001-baseline-skema.sql'), 'utf8'));
    const up = readFileSync(path.join(dir, '0016-dp-payment.sql'), 'utf8');
    const down = readFileSync(path.join(dir, '0016-dp-payment.down.sql'), 'utf8');

    await db.exec(up);
    await db.exec(up);

    const cols = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'orders'",
      )
    ).rows.map((r) => r.column_name);
    assert.ok(cols.includes('dp_amount'));
    assert.ok(cols.includes('remaining_amount'));

    await db.exec(down);
    const after = (
      await db.query<{ column_name: string }>(
        "select column_name from information_schema.columns where table_name = 'orders'",
      )
    ).rows.map((r) => r.column_name);
    assert.equal(after.includes('dp_amount'), false);
  } finally {
    await db.close();
  }
});
