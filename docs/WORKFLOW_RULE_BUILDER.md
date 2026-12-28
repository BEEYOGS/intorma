# INTORMA — Workflow & Rule Builder

## Business Rule Engine (`src/lib/rule-engine.ts`)
- **Allowlist operators:** `=`, `!=`, `>`, `>=`, `<`, `<=`, `in`, `contains`.
- **Allowlist fields per domain:** `pricing`, `order`, `billing`, `inventory`, `attendance`, `payroll`, `qc`, `notification` (traversal `__proto__`/`constructor` ditolak).
- **Allowlist actions:** `create_collection_task`, `queue_notification`, `create_purchase_draft`, `mark_attendance_late`, `flag_hr_review`, `flag_qc_rework`, `assign_role`, `hold_order_for_review`. Tidak ada aksi untuk melewati approval pembayaran, payroll, stok, atau audit log.
- **Anti-duplikasi & konflik:** setiap aksi menghasilkan `idempotencyKey` deterministik; `detectRuleConflicts()` menandai dua rule aktif dengan trigger dan kondisi identik.

## Workflow Builder Kanvas (Roadmap)
- Tahap ini menyiapkan mesin evaluasi rule dan penguncian mandatory gate pada `spk-engine.ts` + `workflow.ts`. Editor kanvas node drag-and-drop dan tabel `workflow_definitions`/`workflow_versions` dijadwalkan di Tahap D lanjutan.
