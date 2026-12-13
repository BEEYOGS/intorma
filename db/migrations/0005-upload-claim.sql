-- 0005: selaraskan tabel `uploads` dengan skema yang benar-benar dipakai
-- kode, lalu tambahkan kolom klaim berkas.
--
-- TEMUAN (audit F-1 belum tuntas): migrasi 0001 membuat `uploads` dengan
--   (id, order_code, file_id, file_name, created_at)
-- sedangkan `ensureNeonSchema()` dan seluruh kode memakai
--   (id, code, file_name, mime, size, storage, drive_file_id, drive_web_link, created_at)
-- Di lingkungan yang dibangun dari migrasi, `/api/drive/finalize-upload` gagal
-- karena kolom `code` tidak ada. Di produksi hal ini tidak terlihat karena
-- `ensureNeonSchema()` yang membuat tabelnya — tetapi itu berarti riwayat
-- migrasi berbohong tentang bentuk skema.
--
-- Semua pernyataan di bawah ADITIF (`add column if not exists`), jadi aman
-- dijalankan pada database produksi yang sudah memakai bentuk yang benar.
-- Kolom lama (`order_code`, `file_id`) dibiarkan; menghapusnya destruktif dan
-- kode tidak membacanya.

alter table uploads add column if not exists code text;
alter table uploads add column if not exists mime text;
alter table uploads add column if not exists size bigint;
alter table uploads add column if not exists storage text not null default 'drive';
alter table uploads add column if not exists drive_file_id text;
alter table uploads add column if not exists drive_web_link text;

-- Indeks unik `code` hanya bisa dibuat bila tidak ada baris lama dengan kode
-- kosong/ganda. Baris lama (dari 0001) tidak punya kode, jadi diberi kode
-- turunan agar indeks tetap bisa dibuat tanpa menghapus data.
update uploads set code = 'legacy-' || id where code is null;

do $$
begin
  if not exists (
    select 1 from pg_indexes where tablename = 'uploads' and indexname = 'uploads_code_key'
  ) then
    begin
      create unique index uploads_code_key on uploads (code);
    exception when others then
      -- Kode duplikat pada data lama: lewati indeks unik, jangan hentikan migrasi.
      raise notice 'uploads_code_key dilewati: %', sqlerrm;
    end;
  end if;
end $$;

-- Kolom klaim berkas: berkas pelanggan boleh dipakai pada pesanan baru selama
-- jendela singkat, lalu diklaim SEKALI PAKAI.
--
-- Latar belakang: pada pesanan PERTAMA, pelanggan memilih berkas cetak
-- SEBELUM pesanan ada. Tanpa kolom ini, server tidak punya cara membuktikan
-- bahwa berkas yang dirujuk memang berasal dari sesi unggah pelanggan itu,
-- sehingga pilihannya hanya: (a) buka unggahan untuk siapa saja, atau
-- (b) larang pelanggan baru mengunggah (regresi).
alter table uploads add column if not exists claimable_until timestamptz;
alter table uploads add column if not exists claimed_by_order text;

-- Pemilik unggahan (nomor WA ternormalisasi, atau 'admin'). Dipakai untuk
-- KUOTA per nomor: tanpa ini, nomor valid mana pun bisa memakai Drive studio
-- sebagai penyimpanan gratis.
alter table uploads add column if not exists owner_wa text;

create index if not exists uploads_owner_created_idx
  on uploads (owner_wa, created_at);

create index if not exists uploads_claimable_idx
  on uploads (claimable_until)
  where claimed_by_order is null;
