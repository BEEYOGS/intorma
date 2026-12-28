# INTORMA — Owner Control Center

**Rute:** `/admin/pengaturan/control-center`  
**API:** `GET /api/admin/config`, `POST /api/admin/config/draft`, `POST /api/admin/config/:versionId/publish`, `POST /api/admin/config/:versionId/rollback`, `GET /api/admin/config/export`, `GET/POST /api/admin/config/wage-rules` (tersedia identik di Express `server/routes/config.ts` dan Next.js `app/api/admin/config/**`).

## Fitur yang Tersedia
- Filter per domain (`company`, `billing`, `order`, `design`, `production`, `inventory`, `notifications`, `hr`, `payroll`, `security`), pencarian key/label.
- Menampilkan **nilai aktif efektif**, asal nilai (`system_default` vs `override`), tingkat risiko (`LOW|MEDIUM|HIGH|CRITICAL|LOCKED`), dan riwayat versi.
- Siklus **Draft → Simulasi Dampak (read-only) → Publish → Rollback non-destruktif** dengan tanggal efektif dan alasan.
- Tab **Master UMK** menampilkan referensi Kalimantan Barat 2027 dengan status `NEEDS_VERIFICATION` sampai nomor SK dan dokumen sumber resmi diisi.
- Tab **Audit Log** append-only & tombol **Export Non-Secret** (tidak pernah memuat password/API key/secret).
- Tab **Perlu Dev** menampilkan secara jujur kapabilitas yang *Belum didukung — perlu pengembangan* (Bab 46.1).
