-- Nama layanan pada riwayat pesanan akan hilang.
alter table orders drop column if exists service_label;
