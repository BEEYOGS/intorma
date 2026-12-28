# INTORMA — Configuration Test Matrix

| Skenario Blueprint v4 (Bab 60) | Cakupan Pengujian |
|---|---|
| Harga/setting berubah hanya berlaku untuk transaksi baru; snapshot lama utuh | `config-registry.test.ts` (`resolveEffectiveConfig` berdasarkan `at` + `simulateConfigImpact`) |
| Isolasi scope cabang (`location`) dari cabang lain | `config-registry.test.ts` (Mempawah vs Pontianak vs company default) |
| Label/workflow tidak melewati approval proof wajib | `next-security-gates.test.ts` (`PATCH /api/admin/orders/[code]` & `bulk`) |
| Perubahan aturan payroll efektif bulan depan tidak mengubah periode berjalan | `config-registry.test.ts` (`effective_from` future date) |
| UMK tanpa nomor SK / dokumen sumber ditolak status `verified` | `payroll-engine.test.ts` + constraint SQL `0019` di PGlite |
| Admin mencoba membuka `/api/admin/config/*` atau `payroll.*` ditolak | `config-api.test.ts` (`403`) + `config-registry.test.ts` |
| Owner mencoba menonaktifkan audit log / proof gate / legal minimum ditolak | `config-registry.test.ts` + `config-api.test.ts` (`403`) |
| Owner terakhir tidak bisa mencabut role OWNER miliknya | Diverifikasi di `storeRepo.setAdminAccountRoles` (terjaga) |
| Rollback memulihkan nilai lama sebagai versi baru tanpa hapus histori | `config-api.test.ts` + PGlite |
| Rule berulang tidak membuat aksi duplikat & tolak script/aksi terlarang | `rule-engine.test.ts` |
| Export konfigurasi tidak menyertakan key `sensitive` | `config-registry.test.ts` |
