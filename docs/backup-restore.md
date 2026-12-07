# Backup & restore

## Kebijakan

| Item | Nilai |
| --- | --- |
| Sumber | Neon production (`DATABASE_URL` di Vercel) |
| Jadwal | Setiap hari 03:00 UTC / 10:00 WIB |
| Tempat | GitHub Actions artifact, di luar Vercel dan Neon |
| Enkripsi | AES-256 dengan GPG passphrase dari repository secret |
| Retensi | 14 hari |
| RPO | Maksimal 24 jam |
| RTO | 30–60 menit tergantung ukuran database |
| Restore drill otomatis | Setiap push CI, memakai Postgres sementara dan data dummy |
| Restore drill produksi | Kuartalan, manual, ke branch/database disposable |

## Repository secrets yang dibutuhkan

- `PROD_DATABASE_URL` — connection string Neon production.
- `BACKUP_PASSPHRASE` — passphrase GPG untuk enkripsi artifact.

Keduanya **tidak** disimpan di repository, chat, atau log. Workflow `db-backup.yml`
akan berhenti dengan pesan "backup dilewati" bila salah satu belum dikonfigurasi;
ia tidak akan mengirim backup yang tidak terenkripsi.

## Backup manual

```bash
npm run db:backup                 # pg_dump ke backups/intorma-<timestamp>.sql
npm run db:backup:logical         # alternatif JSON read-only untuk Neon
```

## Verifikasi restore (tanpa produksi)

CI menjalankan langkah ini otomatis pada setiap push:

```bash
SOURCE_DATABASE_URL=postgres://ci:ci@127.0.0.1:5432/intorma_ci \
RESTORE_DATABASE_URL=postgres://ci:ci@127.0.0.1:5432/intorma_restore \
npm run test:restore-drill
```

Script melakukan dump `SOURCE`, membuang GUC yang tidak dikenal server lama (misalnya
`transaction_timeout` dari `pg_dump` client yang lebih baru), memulihkan ke `RESTORE`
setelah `drop schema public`, lalu membandingkan jumlah baris setiap tabel. Ia menolak
target yang sama dengan sumber atau host Neon tanpa `ALLOW_NEON_RESTORE=1`, sehingga
tidak bisa menimpa produksi secara tidak sengaja. Kegagalan juga muncul sebagai anotasi
`::error::` di halaman job GitHub Actions.

## Restore produksi (butuh persetujuan)

1. Ambil backup terenkripsi dari GitHub Actions artifact dan verifikasi `BACKUP_SHA256`.
2. Dekripsi dengan `gpg --decrypt`.
3. Buat database Neon **baru/buangan**, bukan database produksi.
4. Pulihkan ke database buangan itu dan jalankan `npm run db:migrate:verify`.
5. Bandingkan jumlah baris dan checksum sebelum menghapus database buangan.

Jangan pernah menjalankan restore langsung ke database produksi tanpa persetujuan
eksplisit dan backup segar.

## Rollback migrasi (butuh persetujuan)

Setiap versi di `db/migrations/*.sql` memiliki pasangan `*.down.sql`. Perintah berikut
hanya membaca file dan tidak membutuhkan koneksi database:

```bash
npm run db:migrate:rollback-plan -- --version 2026-11-29-customer-session-version
```

Rollback sungguhan bersifat destruktif dan hanya boleh dijalankan pada branch Neon
buangan setelah backup segar dan persetujuan eksplisit:

```bash
npm run db:migrate:rollback -- --version 2026-11-29-customer-session-version --confirm-backup
```

Runner menolak target yang bukan migrasi sukses terakhir, host non-Neon, checksum drift,
atau tanpa `--confirm-backup`. Ia menghapus baris `schema_migrations` dan menulis
`audit_log` dalam satu transaksi yang sama dengan SQL rollback. Beberapa down file
menyimpan catatan bahwa data lama (misalnya byte upload atau status pembayaran
duplikat) tidak bisa dikembalikan otomatis; gunakan backup untuk itu.
