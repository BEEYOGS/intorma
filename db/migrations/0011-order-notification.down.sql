ALTER TABLE orders
  DROP COLUMN IF EXISTS customer_notified_at,
  DROP COLUMN IF EXISTS customer_notified_by;
