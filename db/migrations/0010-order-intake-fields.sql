-- Phase 2 (roadmap PMS): field intake order minimum, additive.
-- Aman untuk order lama: kolom nullable/default.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type text NOT NULL DEFAULT 'ONLINE';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS file_status text NOT NULL DEFAULT 'belum_ada';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS spec_summary text NOT NULL DEFAULT '';
