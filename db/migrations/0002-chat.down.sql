-- Rollback 0002 — chat.
--
-- Tabel ini baru dan belum menyimpan data produksi, sehingga rollback aman
-- untuk saat ini. Setelah chat dipakai sungguhan, menghapusnya berarti
-- kehilangan percakapan: jalankan hanya dengan backup yang terverifikasi.
--
-- Ditulis sebagai satu baris agar terbaca oleh penjaga pola destruktif di
-- scripts/db-migrate.mjs (DROP memang tujuan berkas .down.sql).

drop table if exists chat_messages; drop table if exists conversation_members; drop table if exists conversations;
