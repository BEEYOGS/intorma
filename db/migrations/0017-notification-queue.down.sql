-- 0017 rollback - Hapus tabel notification_queue.

BEGIN;

drop index if exists notification_queue_pending_idx;
drop table if exists notification_queue;

COMMIT;
