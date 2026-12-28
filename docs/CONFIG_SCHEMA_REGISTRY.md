# INTORMA — Configuration Schema Registry

Sumber kebenaran: `CONFIG_DEFINITIONS` di [config-registry.ts](file:///C:/Users/Deskprint/.gemini/antigravity/scratch/intorma-upgrade/src/lib/config-registry.ts).

Seluruh 24 definisi awal dikelompokkan dalam 10 domain:
- `company`: `company.name`, `company.timezone`, `company.operating_hours_label`
- `billing`: `billing.dp_min_percent`, `billing.payment_terms_days`, `billing.reminder_days_before_due`, `billing.max_discount_percent_admin`
- `order`: `order.sla_warning_hours`, `order.sla_critical_hours`
- `design`: `design.default_revision_quota`
- `production`: `production.daily_capacity`
- `inventory`: `inventory.reorder_lead_days`
- `notifications`: `notifications.quiet_hours_start`, `notifications.quiet_hours_end`
- `hr`: `hr.late_tolerance_minutes`, `hr.salary_review_cycle_months`
- `payroll`: `payroll.tenure_increase_rate_pct`, `payroll.tenure_increase_cap_pct`, `payroll.max_cycle_increase_pct`, `payroll.overtime_divisor`, `payroll.micro_small_exception_verified`
- `security` (**lockedGuardrail = true**): `security.audit_log.enabled`, `security.proof_approval_gate.enabled`, `payroll.enforce_legal_minimum`

Urutan resolusi deterministik: `system_default → company → location → department → grade`.  
Tipe `json` bebas ditolak oleh `validateConfigValue` sampai skema khususnya didaftarkan.
