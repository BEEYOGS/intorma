-- Destruktif: seluruh akun admin berbasis database akan dihapus.
-- Hanya jalankan setelah backup segar dan dengan persetujuan eksplisit.
drop table if exists admin_accounts;
