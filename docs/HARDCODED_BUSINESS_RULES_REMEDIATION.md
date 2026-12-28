# INTORMA — Hardcoded Business Rules Remediation

Status pemindahan konstanta kebijakan dari kode ke Configuration Registry (acuan: `CONFIGURATION_AUDIT.md`):

- **Dipindahkan ke Registry & siap dikelola di Control Center (`0019`):** `company.name`, `company.timezone`, `company.operating_hours_label`, `billing.dp_min_percent`, `billing.payment_terms_days`, `billing.reminder_days_before_due`, `billing.max_discount_percent_admin`, `order.sla_warning_hours`, `order.sla_critical_hours`, `design.default_revision_quota`, `production.daily_capacity`, `inventory.reorder_lead_days`, `notifications.quiet_hours_start`, `notifications.quiet_hours_end`, `hr.late_tolerance_minutes`, `hr.salary_review_cycle_months`, `payroll.tenure_increase_rate_pct`, `payroll.tenure_increase_cap_pct`, `payroll.max_cycle_increase_pct`, `payroll.overtime_divisor`, `payroll.micro_small_exception_verified`.
- **Dikunci sebagai guardrail (tidak boleh dinonaktifkan Owner):** `security.audit_log.enabled`, `security.proof_approval_gate.enabled`, `payroll.enforce_legal_minimum`.
- **Sudah tersambung ke consumer runtime:**
  - `design.default_revision_quota` → `server/routes/orders.ts` & `app/api/admin/orders/[code]/proofs/route.ts`.
  - `production.daily_capacity` → `server/routes/public.ts` & `app/api/studio/capacity/route.ts` (`dailyCapacity` eksplisit).
  - `payroll.overtime_divisor` → `server/lib/ops-store.ts`.
  - `order.sla_warning_hours` & `order.sla_critical_hours` → `workflowAlerts(orders, now, { warningHours, criticalHours })` (`src/lib/workflow.ts`) + diekspos non-rahasia melalui `GET /api/bootstrap` (`policies`).
  - `billing.dp_min_percent`, `notifications.quiet_hours_start`, `notifications.quiet_hours_end` → diekspos non-rahasia melalui `GET /api/bootstrap` (`policies`).
  - `billing.max_discount_percent_admin` → ditegakkan server-side pada `POST /api/admin/promos` (`server/routes/admin.ts`) untuk setiap peran non-`OWNER` yang kelak diberi izin kelola promo (`settings:manage` saat ini khusus `OWNER`).
  - `inventory.reorder_lead_days` → menjadi fallback otomatis `lead_days` pada `POST /api/admin/suppliers` (`server/routes/admin.ts`) bila input kosong.
  - `billing.payment_terms_days` → dibaca langsung oleh `opsRepo.getReceivables()` (`server/lib/ops-store.ts`).
  - `hr.late_tolerance_minutes` → dibaca langsung oleh `opsRepo.recordAttendance()` (`server/lib/ops-store.ts`) untuk menghitung `attendanceCheck` (`lateMinutes`, `isLate`, `lateToleranceMinutes`) terhadap `08:00 WIB`.
- **Tahap berikutnya (consumer lanjutan):** menyambungkan diskon grosir/referral/rush surcharge lintas modul kalkulator publik.
