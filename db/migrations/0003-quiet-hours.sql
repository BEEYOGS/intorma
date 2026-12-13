-- 0003 — Jam tenang (quiet hours) untuk notifikasi push
--
-- Aditif saja: tidak ada data yang diubah. `quiet_hours_enabled` default false,
-- jadi setelah migrasi ini perilaku notifikasi tetap sama sampai penerima
-- menyalakannya sendiri.
--
-- Kenapa tabelnya dibuat ulang di sini: `notification_preferences` sebelumnya
-- hanya dibuat oleh `ensureNeonSchema()` saat runtime, tidak pernah masuk
-- migrasi. Migrasi harus mandiri — kalau hanya menambah kolom, migrasi gagal
-- pada database yang belum pernah menjalankan aplikasi.
--
-- `timezone` disimpan per penerima karena Vercel berjalan di UTC. Memakai jam
-- server akan membuat "jam tenang 21.00–07.00" meleset 7 jam untuk pelanggan
-- di WIB. Format jam `HH:MM` 24 jam; batasnya divalidasi di aplikasi.

create table if not exists notification_preferences (
  recipient_type text not null check (recipient_type in ('admin', 'customer')),
  recipient_ref text not null,
  in_app_enabled boolean not null default true,
  push_enabled boolean not null default true,
  quiet_hours_enabled boolean not null default false,
  quiet_start text not null default '21:00',
  quiet_end text not null default '07:00',
  timezone text not null default 'Asia/Jakarta',
  updated_at timestamptz not null default now(),
  primary key (recipient_type, recipient_ref)
);

alter table notification_preferences
  add column if not exists quiet_hours_enabled boolean not null default false;

alter table notification_preferences
  add column if not exists quiet_start text not null default '21:00';

alter table notification_preferences
  add column if not exists quiet_end text not null default '07:00';

alter table notification_preferences
  add column if not exists timezone text not null default 'Asia/Jakarta';
