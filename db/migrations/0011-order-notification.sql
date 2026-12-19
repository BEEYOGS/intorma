-- Additive: notification confirmation for ready-for-pickup orders.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_notified_by text;

CREATE INDEX IF NOT EXISTS orders_customer_notified_at_idx ON orders (customer_notified_at);
