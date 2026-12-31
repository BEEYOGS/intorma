# Arsitektur Inbox Studio `in.torma`

Dokumen ini memetakan lapisan arsitektur aktual Inbox Studio `/admin/pesan` dan pusat integrasi `/admin/integrations`.

## Alur Data

```mermaid
flowchart LR
  WA["WhatsApp Provider (GoWA / Cloud / Fonnte / OpenWA)"] -->|Webhook HMAC / secret| RouteWA["server/routes/wa.ts"]
  RouteWA --> Store["server/store.ts (applyWaReceipt)"]
  Store -->|Monotonic receipt guard| Blood["public/wasm/intorma_core.wasm (Blood Lang)"]
  AdminUI["ChatWorkspace.tsx (/admin/pesan)"] -->|REST + polling 10 dtk| RouteChat["server/routes/chat.ts"]
  AdminUI -->|GET /api/chat/capabilities| Cap["server/lib/messaging-capabilities.ts"]
  Cap --> Blood
  Cap --> WAStatus["lookupWhatsAppStatus()"]
  IntUI["AdminIntegrationsPage.tsx (/admin/integrations)"] -->|GET/POST /api/admin/integrations*| RouteAdmin["server/routes/admin.ts"]
  RouteAdmin --> Reg["server/lib/integrations-registry.ts"]
  Reg --> WAStatus
  Reg --> DB["storeRepo.checkHealth()"]
```

## Modul Utama

- **Mesin aturan Blood Lang (`blood/` -> `public/wasm/intorma_core.wasm`):**
  - `intorma_wa_name_update_code`: mencegah nama asli tertimpa placeholder `"Pelanggan WA"`.
  - `intorma_wa_receipt_code`: resolusi kode centang `0=pending`, `1=sent`, `2=delivered`, `3=read`.
  - `intorma_wa_receipt_transition_allowed`: penjaga monotonik agar receipt webhook terlambat tidak pernah menurunkan `read` ke `delivered`/`sent`.
  - `inbox_can_send_remote`: memastikan catatan internal tim tidak pernah dikirim ke provider WhatsApp.
  - Berjalan di sisi server Node.js sehingga CSP browser tetap ketat tanpa `'wasm-unsafe-eval'`.
- **Logika murni klien (`src/lib/chat-inbox.ts`):**
  - Pencarian nomor WA lintas format (`0`, `8`, `62`, `+62`), filter, semat, draf per utas, balasan kutipan, pemisah pesan belum dibaca, format teks WhatsApp tanpa `dangerouslySetInnerHTML`, ekspor `.txt`, dan `extractLinkPreview()` (nol SSRF, hanya skema `http/https` ke host publik).
- **Registri kapabilitas (`server/lib/messaging-capabilities.ts`):**
  - Sumber kebenaran bagi UI admin mengenai fitur `app_native`, `provider_native`, `hybrid`, dan `platform_limited`.
- **Integration Center (`server/lib/integrations-registry.ts` & `src/pages/admin/AdminIntegrationsPage.tsx`):**
  - Memeriksa keberadaan env var (boolean saja, nilai rahasia tidak pernah dikirim ke browser) dan menyediakan pengujian kesehatan non-destruktif untuk PostgreSQL/JSON, WhatsApp Gateway, Midtrans, Google Drive, dan Web Push.

## Keamanan

- Semua endpoint `/api/chat/*` dan `/api/admin/integrations*` wajib lolos pemeriksaan sesi (`resolveChatCaller` / `checkAdminPermission(..., 'settings:manage')`).
- URL lampiran memakai token HMAC bertanda tangan (`?t=...`).
- Pratinjau tautan tidak melakukan `fetch` server-side sehingga bebas dari celah SSRF.
- Tautan eksternal selalu dibuka dengan `target="_blank" rel="noopener noreferrer"`.
