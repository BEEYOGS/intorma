-- Additive: order priority for production scheduling.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal';

CREATE INDEX IF NOT EXISTS orders_priority_idx ON orders (priority);
