# INTORMA — Peta Database (Existing + Migrasi 0019)

**Diperbarui:** 28 Desember 2026  
**Sumber:** `db/migrations/0001`–`0019` dan `ensureNeonSchema()` di `server/store.ts`.  
**Catatan:** `db/schema.sql` berstatus `DEPRECATED`; kebenaran skema adalah rangkaian migrasi aditif + `ensureNeonSchema()`.

## 1. Tabel Existing (`0001`–`0018`)

| Kelompok | Tabel | Migrasi | Catatan |
|---|---|---|---|
| Skema | `schema_migrations` | `0001` | Riwayat migrasi & checksum |
| Identitas & RBAC | `admin_accounts`, `admin_sessions`, `admin_account_roles` | `0001`, `0008`, `0009`, `0014` | Role: `OWNER`, `ADMIN`, `DESIGNER`, `PRODUCTION`, `INVENTORY_QC`, `FIELD_TEAM` |
| Katalog | `services`, `service_option_groups`, `service_options`, `promo_codes` | `0001` | Harga, satuan, opsi pilihan/count/breakdown |
| Pelanggan & Pesanan | `customers`, `orders`, `order_code_counters`, `reviews` | `0001`, `0010`, `0011`, `0012`, `0015`, `0016` | Menyimpan snapshot harga (`options`), `workflow` JSONB, `qc` JSONB, `pickup` JSONB, `dp_amount`, `remaining_amount` |
| Proof & File | `order_proofs`, `uploads` | `0001`, `0005`, `0015` | `approval_token`, `revision_quota`, `locked_file_url`; klaim upload sekali pakai |
| Pembayaran & Webhook | `payments`, `webhook_events` | `0001`, `0013` | Dedupe replay Midtrans `(provider, event_key)` |
| Persediaan & PO | `inventory_items`, `inventory_movements`, `suppliers`, `purchase_orders` | `0001` | Saldo & mutasi stok, penerimaan PO parsial |
| Komunikasi & Notifikasi | `order_messages`, `conversations`, `conversation_members`, `chat_conversations`, `chat_conversation_members`, `chat_messages`, `push_subscriptions`, `quiet_push_queue`, `notifications`, `notification_preferences`, `notification_queue`, `wa_outbox` | `0001`–`0004`, `0006`, `0017`, `0018` | Lampiran pesan memakai metadata snapshot `uploads` |
| Sistem & Pengaturan | `app_settings`, `audit_log`, `rate_limit_hits` | `0001`, `0007` | `app_settings` juga menyimpan rahasia server seperti VAPID (`getOrCreateSecret`) — **jangan** diekspos via Control Center |

## 2. Tabel Baru — Migrasi `0019-config-registry.sql` (Blueprint v4)

| Tabel | Tujuan | Guardrail / Constraint |
|---|---|---|
| `config_definitions` | Registry metadata kebijakan bisnis yang didukung | `key` PK, `risk_level` CHECK, `value_type` CHECK, `locked_guardrail` flag |
| `config_versions` | Nilai berversi dengan scope (`global`/`company`/`location`/`department`/`grade`) & tanggal efektif | `status` CHECK (`draft`/`published`/`superseded`/`rolled_back`), `version_number` unik per `(config_key, company_id, location_id, scope_type, scope_id)`, tidak menimpa riwayat |
| `config_change_requests` | Draft pengajuan, diff, ringkasan dampak, alasan | FK ke `config_versions` |
| `config_approvals` | Persetujuan untuk setting `high`/`critical` | FK ke `config_change_requests`, `decision` CHECK (`approved`/`rejected`) |
| `config_publish_events` | Log publish & rollback atomik | FK ke `config_versions` |
| `config_audit_logs` | Audit konfigurasi append-only (before/after hash & diff, alasan, correlation ID) | Tidak ada operasi DELETE/UPDATE di jalur normal |
| `wage_minimum_rules` | Master UMK/UMP/UMSP/UMSK berversi per wilayah (Addendum v3 Bab 32) | `amount BIGINT CHECK (amount >= 0)`, `verification_status` CHECK (`draft`/`verified`/`superseded`), `decree_number` & `source_document_url` wajib saat `verified` |

## 3. Gap ke Target Blueprint v4 (Belum Dimigrasi)

- **Multi-item & Invoice/AR:** `order_items`, `quotations`, `quotation_items`, `invoices`, `payment_allocations`, `refunds`, `credit_notes`, `collection_cases`, `collection_activities`, `customer_credit_profiles`.
- **Produksi & Reservasi Stok:** `work_orders`, `work_order_items`, `work_steps`, `machines`, `machine_schedules`, `production_logs`, `rework_jobs`, `stock_reservations`, `qc_templates`, `qc_inspections`.
- **HR & Payroll Operasional:** `employees`, `employment_records`, `departments`, `job_positions`, `job_grades`, `salary_bands`, `salary_assignments`, `salary_reviews`, `attendance_events` (append-only), `leave_requests`, `overtime_requests`, `payroll_periods`, `payroll_runs`, `payroll_items`, `payslips`, `training_programs`, `competencies`, `employee_competencies`, `apprenticeship_agreements`.
- **Purchasing/Kas/Costing/Aset:** `goods_receipts`, `supplier_invoices`, `cash_accounts`, `cash_transactions`, `expense_requests`, `reimbursements`, `cash_closings`, `job_cost_entries`, `assets`, `maintenance_plans`, `maintenance_tickets`, `machine_downtime`.
- **System Health:** `system_errors`, `system_incidents`, `incident_updates`, `dead_letter_events`, `backup_runs`, `restore_tests`.
- **Builder Metadata Lanjutan:** `custom_field_definitions`, `custom_field_values`, `workflow_definitions`, `workflow_versions`, `workflow_instances`, `business_rules`, `business_rule_versions`, `notification_templates`, `document_templates`, `feature_flags`.

## 4. Aturan Konsistensi Data

- Uang Rupiah disimpan sebagai integer (`BIGINT` pada tabel baru; tidak memakai float).
- Timestamp UTC (`timestamptz`), ditampilkan sesuai zona waktu konfigurasi (default `Asia/Pontianak` untuk lokasi Kalbar / `Asia/Jakarta` untuk referensi payroll nasional).
- Tidak ada migrasi destruktif (`DROP TABLE`, `TRUNCATE`, `ALTER COLUMN ... TYPE`). Semua perubahan aditif dengan `.down.sql`.
