# INTORMA — Hardcoded Business Rules Remediation

Status pemindahan konstanta kebijakan dari kode ke Configuration Registry (acuan: `CONFIGURATION_AUDIT.md`):

- **Dipindahkan ke Registry & siap dikelola di Control Center (`0019`):** `company.name`, `company.timezone`, `company.operating_hours_label`, `billing.dp_min_percent`, `billing.payment_terms_days`, `billing.reminder_days_before_due`, `billing.max_discount_percent_admin`, `order.sla_warning_hours`, `order.sla_critical_hours`, `design.default_revision_quota`, `production.daily_capacity`, `inventory.reorder_lead_days`, `notifications.quiet_hours_start`, `notifications.quiet_hours_end`, `hr.late_tolerance_minutes`, `hr.salary_review_cycle_months`, `payroll.tenure_increase_rate_pct`, `payroll.tenure_increase_cap_pct`, `payroll.max_cycle_increase_pct`, `payroll.overtime_divisor`, `payroll.micro_small_exception_verified`.
- **Dikunci sebagai guardrail (tidak boleh dinonaktifkan Owner):** `security.audit_log.enabled`, `security.proof_approval_gate.enabled`, `payroll.enforce_legal_minimum`.
- **Tahap berikutnya (integrasi consumer):** menyambungkan kalkulasi SLA di `workflow.ts`, default kuota revisi di `orders.ts`, kapasitas harian di `env.ts`, serta diskon grosir/referral/rush surcharge agar langsung membaca `configRepo.resolveValue()` dengan fallback aman bila offline.
