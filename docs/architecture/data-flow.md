# in.torma — Alur Data

> Dokumen Fase 0. Menjelaskan bagaimana data bergerak dari browser → API → store →
> database dan kembali, serta di mana aturan bisnis ditegakkan.

## 1. Prinsip

1. **Server adalah sumber kebenaran** untuk harga, izin, status pembayaran, dan stok.
   Angka dari browser adalah *usulan*, bukan keputusan.
2. **Satu mesin harga** dipakai bersama: `src/lib/pricing.ts` diimpor oleh klien
   (`CalculatorPage`, `PriceSimulator`) dan server (`routes/quote.ts`, `routes/orders.ts`).
3. **Snapshot menyertai pesanan**: harga yang disetujui pelanggan disimpan di
   `orders.snapshot` sehingga perubahan katalog tidak mengubah tagihan lama.
4. **Semua akses data lewat `storeRepo`** (`server/store.ts`). Route tidak menulis SQL.

## 2. Alur Katalog (baca)

```
Browser  --GET /api/bootstrap-->  routes/public.ts
                                      |-- storeRepo.getServices(active only)
                                      |-- storeRepo.getSettings()
                                      |-- storeRepo.getReviews() / getActivity()
                                      '-- getEnv().gateways
         <-- { services, settings, reviews, activity, gateways } --
```

`bootstrap` dipanggil sekali saat aplikasi dimuat lalu disimpan di context (`useApp`).
Katalog admin memakai `GET /api/admin/dashboard` yang mengembalikan semua layanan
(termasuk nonaktif) setelah token diverifikasi.

## 3. Alur Harga

Tiga jalur memakai fungsi yang sama, dengan tingkat kepercayaan berbeda:

| Jalur | Pemanggil | Sifat |
| --- | --- | --- |
| Pratinjau instan | `CalculatorPage`, `PriceSimulator` (`calculateQuote`) | UX; boleh salah sementara |
| Harga resmi | `POST /api/quote` → `calculateQuote` + promo di server | Dapat diverifikasi lewat HTTP |
| Tagihan final | `POST /api/orders` → `calculateQuote` + promo, lalu `snapshot` disimpan | Mengikat |

```
calculateQuote(service, { qty, widthCm, heightCm, selected })
  1. normalisasi pilihan (single = 1, multi = banyak, count = jumlah pcs, breakdown = rincian ukuran)
  2. area : area = w*h/10000, multiplier = max(min_area_m2, area)
     unit : multiplier = qty, divalidasi min_qty .. max_qty
     flat : multiplier = 1
  3. base = round(rate * multiplier)
  4. opsi: delta_basis 'unit' dikali multiplier, 'order'/flat dihitung sekali
  5. minimum order: bila total < min_price, tambah baris penyesuaian
  6. pembulatan: ceil(total / round_to) * round_to
  -> { price, subtotal, unitRate, area, qty, lines, options, snapshot }
```

Promo dihitung terpisah (`calculatePromoDiscount`): persen dengan plafon, atau nominal,
dengan syarat `min_order`. `POST /api/quote` mengembalikan `discount`, `total`, dan
`promoError` bila kode tidak berlaku; `POST /api/orders` menyimpan `promo_code` dan
`discount_amount`.

**Kontrak penting:** `total = max(0, price - discount)` dan `snapshot.total` harus sama
dengan `price` sebelum diskon. Uji integrasi `server/routes/api.integration.test.ts`
menjaga paritas klien-server.

## 4. Alur Pembuatan Pesanan

```
OrderPage --POST /api/orders--> routes/orders.ts (writeLimiter)
   validasi: layanan aktif, nama >= 2, WA valid, designAck (layanan desain),
             file/brief (layanan cetak yang requires_file)
   harga   : calculateQuote -> subtotal; promo -> discount; total
   tulis   : storeRepo.createOrder({ snapshot, accessToken, ... })
             -> orders (+ snapshot JSON) + order_code_counters
   efek    : upsertCustomer, addAudit(ORDER_CREATED), WA ke pelanggan & admin
             (dicatat di wa_outbox), notifyAdmins (push)
   balas   : 201 { order }
```

Kegagalan efek samping (WA/push/upsert pelanggan) tidak membatalkan pesanan: masing-masing
dibungkus `.catch(logger.swallow(...))` dan dicatat terpisah.

## 5. Alur Pelacakan Pesanan

```
TrackPage --GET /api/orders/:code (orderLookupLimiter, header x-customer-wa)-->
   normalizeCode + isValidCode            -> 400 bila format salah
   verifyAdminHeader (opsional)           -> admin boleh lihat semua
   tanpa WA & bukan admin                 -> 401 { needsWa: true }
   order tidak ada ATAU WA tidak cocok    -> 404 pesan seragam (anti-enumerasi)
   sukses                                 -> 200 { order, settings, customer, midtransEnabled }
                                             Cache-Control: no-store
```

`TrackPage` juga memanggil `GET /api/payment/status` tiap 8 detik. Karena itu limiter
pencarian memakai `skipSuccessfulRequests`: hanya percobaan gagal yang dihitung,
sehingga polling sah tidak diblokir tetapi tebakan kode beruntun berhenti.

## 6. Alur Pembayaran

**Midtrans (bila dikonfigurasi)**

```
OrderPage --POST /api/payment/charge (writeLimiter)--> midtrans.charge
   -> payments (pending) + order.payment_status
   -> { token/redirect_url }
Midtrans --POST /api/payment/webhook (webhookLimiter)--> verifyMidtransSignature
   -> storeRepo.settleMidtransOrder(order_code, status, ...) -> order lunas + event
Browser  --GET /api/payment/status--> status terkini (no-store)
```

**Transfer manual**

```
OrderPage --POST /api/orders/:code/payment-proof (writeLimiter)--> upload/proof
   -> order.payment_proof_* = pending
Admin    --PATCH /api/admin/orders/:code/payment--> setujui/tolak
   -> status pembayaran, event, WA notifikasi, push
```

## 7. Alur Produksi

Status pesanan mengikuti `src/lib/status.ts` (`canTransition`). Admin memindahkan status
lewat `PATCH /api/admin/orders/:code/status`; setiap perubahan menulis `order_events`,
`audit_log`, dan (bila dikonfigurasi) mengirim WA + push. Checklist produksi disimpan
di `orders.production_tasks` dan diperbarui lewat endpoint admin khusus.

## 8. Alur WhatsApp

```
kirim WA --> gateways/whatsapp.ts (Fonnte | Meta | OpenWA)
         '-- storeRepo.enqueueWaOutbox(no, pesan, ref, ok, error)
webhook  --> routes/wa.ts (verifikasi secret provider)
         |-- simpan pesan masuk / balasan admin
         '-- teruskan ke pelanggan bila perlu
```
Membalas dari konsol admin memakai `POST /api/admin/orders/:code/reply`; pesan keluar
selalu tercatat di `wa_outbox` meski provider tidak dikonfigurasi.

## 9. Alur Terjadwal

- `GET /api/cron/reminders` (harian 02:00 di `vercel.json`) memilih pesanan yang belum
  dibayar dan layak diingatkan (`isPaymentReminderEligible`), mengirim WA, mencatat audit.
- Proteksi: header `Authorization: Bearer CRON_SECRET` atau `ALLOW_LOCAL_CRON=1` di lokal.
- Web push dikirim lewat `gateways/push.ts`; langganan disimpan di `push_subscriptions`.

## 10. Alur Admin

```
AdminLoginPage --POST /api/admin/login (authLimiter)--> verifyAdminPassword
   sukses -> signAdminToken(actor) (7 hari) -> token di sessionStorage tab
   gagal  -> 401 + audit ADMIN_LOGIN_FAILED (tanpa menyimpan password)
setiap route /api/admin/* -> verifyAdminHeader -> 401 bila tidak valid
operasi tulis -> storeRepo.* + addAudit(actor, AKSI, target, detail)
```

## 11. Di Mana Konsistensi Bisa Lepas

| Risiko | Mitigasi saat ini | Sisa pekerjaan |
| --- | --- | --- |
| Klien menampilkan harga lama | Server menghitung ulang saat pesanan dibuat; `POST /api/quote` untuk verifikasi | Kalkulator belum memanggil server otomatis (P1) |
| Katalog berubah saat pesanan berjalan | `orders.snapshot` menyimpan rincian | — |
| Dua pesanan dibuat karena klik ganda | `client_request_id` sudah ada kolomnya | Belum dipakai di route (P1) |
| Webhook Midtrans terkirim ganda | `payments_one_pending_midtrans` + status idempoten | Belum ada tabel dedupe event (P1) |
| Stok berkurang ganda | Mutasi inventori lewat method store | Belum ada penguncian transaksional (P2) |
| Pelanggan membuka pesanan orang lain | Cek kepemilikan WA + 404 seragam + limiter | OTP/portal token (P1/P2) |

## 12. Aturan untuk Fitur Baru

1. Hitung uang hanya di server; klien boleh mempratinjau dengan mesin yang sama.
2. Tulis lewat `storeRepo` dan tambahkan method di sana, bukan query di route.
3. Setiap endpoint tulis: validasi → otorisasi → efek → audit.
4. Kirim `Cache-Control: no-store` untuk respons yang memuat data pribadi.
5. Jangan pernah mengirim `internal_note` atau kolom internal lain ke klien.
