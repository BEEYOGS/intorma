# INTORMA — Configuration Security

1. **Server-side RBAC fail-closed:** seluruh endpoint `/api/admin/config/*` memvalidasi `config:view`, `config:draft`, `config:publish`, `config:approve_critical`, `config:rollback`, atau `wage_rules:manage` dari sesi server (`resolveAdminRoles`). Role selain `OWNER` ditolak `403`.
2. **Guardrail tidak dapat dimatikan:** `security.audit_log.enabled`, `security.proof_approval_gate.enabled`, dan `payroll.enforce_legal_minimum` ditolak server pada `createDraft`, `publishVersion`, dan `rollbackToVersion`.
3. **Anti-code execution:** `validateConfigValue` dan `validateRule` menolak pola `<script`, `javascript:`, `eval(`, `new Function`, dan SQL berbahaya; tidak pernah memakai `eval`.
4. **Anti-secret leak:** API key, password, token, dan VAPID secret tidak boleh disimpan di `config_versions`; `extractNonSecretConfigExport` hanya mengekspor key non-secret.
5. **Anti-self-lockout:** `storeRepo.setAdminAccountRoles` menolak penghapusan `OWNER` terakhir yang aktif.
6. **Validasi sumber hukum:** constraint DB `wage_minimum_rules_verified_source_check` dan validator `validateWageMinimumRulePublish` menolak status `verified` tanpa `decree_number` dan `source_document_url`.
