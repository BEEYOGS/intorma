# Audit Inbox & WhatsApp `in.torma`

Tanggal audit: 2026-12-31  
Basis kode: `062d759` + pembaruan Blood WASM, Inbox Studio UX, Capability Registry, dan Integration Center.

## Ringkasan Temuan

| Area | Kondisi Awal (`062d759`) | Status Setelah Pembaruan |
| --- | --- | --- |
| Route & UI Inbox | `/admin/pesan` (`ChatWorkspace.tsx`, 8.973 baris) sudah memiliki pencarian, filter, semat, arsip, favorit, label, draf per utas, balasan kutipan, outbox idempoten, polling 10 detik, media, PTT suara, video, lokasi, kontak, polling, stiker suara, Status/Snap, ekspor `.txt`. | Diperbaiki & diperkaya dengan pratinjau tautan aman (nol SSRF), wallpaper `.oc-chat-wallpaper`, pemisah tanggal pill mengambang, dan panel kapabilitas. |
| Bug pemisah tanggal (Screenshot 3) | Strip `sticky top-0` memakai latar solid penuh lebar (`bg-[var(--v2-bg-deep)]/95`) dengan garis horizontal yang memotong bubble pesan di belakangnya. | Diganti menjadi pill terpusat mengambang (`pointer-events-none sticky top-2 z-10 flex justify-center`) dengan elevasi halus. |
| Radius & kontras bubble | Bubble masih memakai radius asimetris `rounded-tr-[4px]` / `rounded-tl-[4px]` dan latar netral mirip antara masuk & keluar. | Diganti radius simetris v2 (`rounded-[8px]`), bubble keluar `#121929` bertepi biru lembut `--v2-info-border`, dan spasi timestamp lebih lega (`tabular-nums`). |
| Blood Lang WASM | `blood/` sudah berisi 29 file `.blood` + `public/wasm/intorma_core.wasm`, namun `bloodWaReceiptCode()` belum dipanggil di jalur runtime receipt webhook. | Ditambah `wa_receipt_transition_allowed` & `inbox_can_send_remote`, dikompilasi ulang ke `public/wasm/intorma_core.wasm` (5.554 B), dan dihubungkan langsung ke `storeRepo.applyWaReceipt()`. |
| Kapabilitas provider | Belum ada endpoint registri kapabilitas resmi yang membedakan fitur `app_native`, `provider_native`, `hybrid`, dan `platform_limited`. | Ditambahkan `server/lib/messaging-capabilities.ts` dan `GET /api/chat/capabilities`. |
| Integration Center | `GET /api/admin/integrations` hanya mengembalikan objek ringkas tanpa daftar provider rekomendasi, tanpa endpoint uji koneksi per provider, dan tanpa halaman UI khusus. | Diperluas dengan array `providers` (jujur, tanpa secret), `POST /api/admin/integrations/test/:provider`, tipe `'gowa'` diperbaiki pada `AdminIntegrationsStatus`, serta halaman `/admin/integrations`. |
| Type bug | `src/lib/types.ts` mendefinisikan `AdminIntegrationsStatus.whatsapp.provider` tanpa `'gowa'`. | Diperbaiki menjadi `'gowa' | 'fonnte' | 'cloud' | 'openwa'`. |

## Batasan yang Tidak Diubah

- Fitur panggilan suara/video WhatsApp dan kunci E2EE perangkat pribadi tetap tidak dapat ditiru oleh aplikasi web inbox (`platform_limited`).
- Kredensial pihak ketiga (Biteship, WhatsApp Cloud API, Cloudflare R2, Resend, Google Cloud Vision, Sentry) tidak dipalsukan: semuanya tampil jujur sebagai `Belum diatur` hingga env produksi diisi.
- Tidak ada rahasia/token/password yang ditulis ke kode sumber atau dokumentasi ini.
