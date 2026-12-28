# INTORMA — Configuration Versioning & Rollback

1. Setiap perubahan masuk sebagai **draft** (`status='draft'`) di `config_versions` dengan `version_number` menaik per `(config_key, company_id, location_id, scope_type, scope_id)`.
2. Saat **publish**, server memvalidasi nilai, scope, level risiko (`reason` wajib untuk `high`/`critical`, `source_document` wajib untuk `critical`), serta bentrok `effective_from`.
3. Publikasi dilakukan dalam transaksi DB dan menulis `config_publish_events` + `config_audit_logs` (before/after hash deterministik 64-bit, diff, alasan, correlation ID), lalu meng-invalidate `VersionedConfigCache`.
4. **Rollback** membuat **versi baru** (`rolled_back_from_id` merujuk versi lama) — histori tidak pernah dihapus, dan transaksi/quotation/payroll lama tidak pernah berubah diam-diam.
