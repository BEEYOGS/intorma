-- Fase 5 (pusat notifikasi). Sepenuhnya aditif: kolom baru punya default aman,
-- tidak ada kolom/tabel lama yang diubah atau dihapus, jadi build sebelumnya
-- tetap berjalan terhadap skema ini.

-- Preferensi privasi push. Default false = pratinjau generik ("Pesan baru"),
-- sesuai spesifikasi §9.6: jangan bocorkan isi pesan ke layar kunci sebelum
-- pengguna memilih sendiri.
alter table notification_preferences
  add column if not exists show_message_preview boolean not null default false;

-- Kategori baru dipakai untuk pengumuman admin dan peringatan keamanan.
-- Tidak perlu CHECK karena kategori di app_notifications berupa text biasa.
alter table notification_preferences
  add column if not exists announcement_push boolean not null default true;
alter table notification_preferences
  add column if not exists security_push boolean not null default true;

-- Arsip per pengguna (hapus dari daftar tanpa menghapus riwayat untuk admin).
alter table app_notifications
  add column if not exists archived_at timestamptz;

-- Daftar notifikasi terbaru dan hitungan unread memakai (recipient, id desc).
-- Index lama memuat read_at di kolom ketiga sehingga tidak membantu sort murni.
create index if not exists app_notifications_recipient_idx
  on app_notifications(recipient_kind, recipient_id, id desc)
  where archived_at is null;

-- Pendataan perangkat untuk daftar "perangkat aktif" memakai kolom opsional.
alter table web_push_subscriptions add column if not exists device_label text;
alter table web_push_subscriptions add column if not exists platform text;
