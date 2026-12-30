/**
 * Payment route handlers — integrasi Midtrans:
 * - POST /api/payment/charge — buat tagihan baru (atau pakai ulang yang pending)
 * - GET  /api/payment/status — polling status tagihan
 * - POST /api/payment/webhook — callback Midtrans
 */
import express from 'express';
import { getEnv } from '../env';
import { storeRepo } from '../store';
import { logger } from '../logger';
import { notifyCustomer } from '../gateways/notifications';
import {
  MidtransApiError,
  createMidtransCharge,
  getMidtransStatus,
  isMidtransFailed,
  isMidtransSettled,
  qrDataUrlFromString,
  verifyMidtransSignature,
} from '../gateways/midtrans';
import {
  orderCodeFromMidtransId,
  matchesMidtransInvoice,
  type GatewayPaymentMethod,
} from '../../src/lib/gateway-config';
import { isValidCode, normalizeCode } from '../../src/lib/format';
import { kunciEventMidtrans } from '../../src/lib/idempotency';
import { isOrderOwnedBy } from '../../src/lib/customer';
import { verifyAdminHeader } from '../lib/middleware';
import { resolveCustomerCaller } from '../lib/customer-session';
import { orderLookupLimiter, writeLimiter, webhookLimiter } from '../lib/rate-limit';
import { midtransWebhookRequestSchema, paymentChargeRequestSchema } from '../lib/request-schemas';

export function mountPaymentRoutes(app: express.Express): void {
  // Midtrans Payment Charge (QRIS / Virtual Account)
  app.post('/api/payment/charge', writeLimiter(), async (req, res) => {
    const env = getEnv();
    if (!env.midtrans.enabled) {
      return res.status(503).json({ error: 'Payment gateway Midtrans belum diaktifkan.' });
    }
    const parsedBody = paymentChargeRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0]?.message ?? 'Permintaan pembayaran tidak valid.' });
    }
    const code = normalizeCode(parsedBody.data.code);
    if (!isValidCode(code)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    const method: GatewayPaymentMethod = parsedBody.data.method;
    const forceNew = Boolean(parsedBody.data.forceNew);
    const order = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    if (!order || (!isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa))) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    if (order.paid) return res.status(400).json({ error: 'Pesanan ini sudah lunas.' });
    if (!order.price || order.price < 1000) {
      return res.status(400).json({ error: 'Nominal pesanan belum ditetapkan admin.' });
    }

    try {
      // Pakai ulang tagihan pending yang belum kedaluwarsa (misal setelah reload halaman).
      const pending = await storeRepo.getPendingMidtransCharge(order);
      const reusable =
        !forceNew &&
        pending &&
        pending.method === method &&
        pending.amount === order.price &&
        pending.expires_at &&
        Date.parse(pending.expires_at) > Date.now() + 60_000 &&
        (pending.redirect_url || (method === 'qris' ? pending.qr_string : pending.va_number));
      if (pending && reusable) {
        return res.json({
          method,
          transactionId: pending.snap_token || pending.order_id_used,
          orderIdUsed: pending.order_id_used,
          status: 'pending',
          expiresAt: pending.expires_at,
          qrString: pending.qr_string,
          qrDataUrl: pending.qr_string ? await qrDataUrlFromString(pending.qr_string) : undefined,
          vaNumber: pending.va_number,
          bank: pending.bank,
          snapToken: pending.snap_token,
          redirectUrl: pending.redirect_url,
          viaSnap: Boolean(pending.redirect_url),
        });
      }

      // Nonce unik per tagihan baru: Midtrans menolak order_id yang sama (duplicate order ID).
      const charge = await createMidtransCharge(
        { code: order.code, price: order.price, name: order.name, wa: order.wa },
        method,
        Date.now(),
      );
      await storeRepo.saveMidtransCharge(order.id, {
        order_code: order.code,
        provider: 'midtrans',
        method: charge.method,
        amount: order.price,
        status: 'pending',
        order_id_used: charge.orderIdUsed,
        expires_at: charge.expiresAt,
        qr_string: charge.qrString,
        va_number: charge.vaNumber,
        bank: charge.bank,
        snap_token: charge.snapToken,
        redirect_url: charge.redirectUrl,
      });
      await storeRepo.addAudit(
        'pelanggan',
        charge.viaSnap ? 'MIDTRANS_SNAP_CREATED' : 'MIDTRANS_CHARGE_CREATED',
        order.code,
        `${charge.method} · ${charge.orderIdUsed}`,
      );
      res.json(charge);
    } catch (err) {
      const httpStatus = err instanceof MidtransApiError && err.channelNotActivated ? 422 : 502;
      res.status(httpStatus).json({
        error: err instanceof Error ? err.message : 'Gagal membuat tagihan Midtrans.',
        ...(err instanceof MidtransApiError && err.channelNotActivated
          ? { code: 'MIDTRANS_CHANNEL_NOT_ACTIVATED' }
          : {}),
      });
    }
  });

  // Midtrans Payment Status Polling. Polling yang sukses (200) tidak dihitung
  // limiter; hanya percobaan dengan kode/nomor salah yang dihitung.
  app.get('/api/payment/status', orderLookupLimiter(), async (req, res) => {
    const code = normalizeCode(String(req.query.code ?? ''));
    if (!isValidCode(code)) {
      return res.status(400).json({ ok: false, error: 'Kode pesanan tidak valid.' });
    }
    const order = await storeRepo.getOrderByCode(code);
    const isAdmin = verifyAdminHeader(req).ok;
    if (!order || (!isAdmin && !isOrderOwnedBy(order, resolveCustomerCaller(req).wa))) {
      return res.status(404).json({ ok: false, error: 'Pesanan tidak ditemukan atau akses tidak sesuai.' });
    }
    res.set('Cache-Control', 'no-store');
    if (order.paid) return res.json({ ok: true, paid: true, status: order.status });

    const pending = await storeRepo.getPendingMidtransCharge(order);
    if (!pending?.order_id_used) {
      return res.json({ ok: true, paid: false, pending: false, status: order.status });
    }

    const status = await getMidtransStatus(pending.order_id_used).catch(
      logger.swallow(null, { msg: 'midtrans status check failed (reusable charge)', fields: { txId: pending.order_id_used } }),
    );
    const amountMatches = Boolean(status && matchesMidtransInvoice({
      receivedOrderId: pending.order_id_used,
      expectedOrderId: pending.order_id_used,
      notificationAmount: pending.amount,
      transactionAmount: status.grossAmount,
      invoiceAmount: pending.amount,
      orderAmount: order.price,
    }));
    if (status && amountMatches && isMidtransSettled(status.transactionStatus, status.fraudStatus)) {
      const settlement = await storeRepo.settleMidtransOrder(order.code, pending.order_id_used);
      if (!settlement) return res.status(409).json({ ok: false, error: 'Invoice tidak lagi cocok dengan pesanan.' });
      if (settlement.newlySettled) {
        await storeRepo.addAudit('midtrans', 'PAYMENT_SETTLED', order.code, pending.order_id_used);
        await notifyCustomer(settlement.order.wa, {
          title: `Pembayaran ${order.code} lunas`,
          body: 'Pembayaran terverifikasi. Pesanan siap dilanjutkan ke produksi.',
          url: `/lacak/${order.code}`,
          tag: `paid-${order.code}`,
          data: { kind: 'payment-settled', orderCode: order.code },
        });
      }
      return res.json({ ok: true, paid: true, status: settlement.order.status });
    }

    const transactionStatus = status?.transactionStatus ?? 'pending';
    const expired = Boolean(
      isMidtransFailed(transactionStatus) ||
      (pending.expires_at && Date.parse(pending.expires_at) <= Date.now()),
    );

    // Sertakan detail tagihan agar halaman pelacakan bisa memulihkan QR/VA setelah reload.
    const pendingCharge = {
      method: pending.method,
      transactionId: pending.order_id_used,
      orderIdUsed: pending.order_id_used,
      status: transactionStatus,
      expiresAt: pending.expires_at,
      qrString: pending.qr_string,
      qrDataUrl: pending.qr_string ? await qrDataUrlFromString(pending.qr_string) : undefined,
      vaNumber: pending.va_number,
      bank: pending.bank,
      snapToken: pending.snap_token,
      redirectUrl: pending.redirect_url,
      viaSnap: Boolean(pending.redirect_url),
    };

    res.json({
      ok: true,
      paid: false,
      pending: !expired,
      expired,
      status: order.status,
      transactionStatus,
      charge: pendingCharge,
      method: pending.method,
      expiresAt: pending.expires_at,
    });
  });

  // Midtrans Webhook
  app.post('/api/payment/webhook', webhookLimiter(), async (req, res) => {
    const env = getEnv();
    if (!env.midtrans.enabled) return res.status(503).json({ ok: false });
    const parsedBody = midtransWebhookRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ ok: false, error: parsedBody.error.issues[0]?.message ?? 'Payload tidak valid.' });
    }
    const { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: signature } = parsedBody.data;
    if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signature)) {
      return res.status(403).json({ ok: false, error: 'Signature tidak cocok.' });
    }
    if (!/^INT-\d{9,12}(?:-P[A-Z0-9-]+)?$/i.test(orderId)) {
      return res.status(400).json({ ok: false, error: 'ID transaksi tidak valid.' });
    }

    const orderCode = orderCodeFromMidtransId(orderId);
    if (!isValidCode(orderCode)) return res.status(400).json({ ok: false, error: 'Referensi transaksi tidak valid.' });
    const eventKey = kunciEventMidtrans({ orderCode, orderId, statusCode, grossAmount });
    if (!eventKey) return res.status(400).json({ ok: false, error: 'Referensi transaksi tidak valid.' });

    // Replay notifikasi yang sudah diproses: balas 200 tanpa memanggil Midtrans
    // lagi dan tanpa menyentuh settlement/audit/notifikasi.
    try {
      const seen = await storeRepo.findWebhookEvent('midtrans', eventKey);
      if (seen) {
        return res.json({
          ok: true,
          code: orderCode,
          transactionStatus: seen.transaction_status || 'unknown',
          deduped: true,
        });
      }
    } catch (err) {
      logger.warn('midtrans webhook dedupe lookup failed', {
        orderCode,
        error: err instanceof Error ? err.message.slice(0, 200) : 'unknown',
      });
    }

    const fresh = await getMidtransStatus(orderId).catch(
      logger.swallow(null, { msg: 'midtrans status check failed (webhook)', fields: { txId: orderId } }),
    );
    if (!fresh) return res.status(503).json({ ok: false, error: 'Status transaksi belum dapat diverifikasi.' });
    const txStatus = fresh.transactionStatus;
    const order = await storeRepo.getOrderByCode(orderCode);
    const pending = order ? await storeRepo.getPendingMidtransCharge(order) : null;
    const expectedAmount = Number(grossAmount);
    const freshAmount = Number(fresh.grossAmount);
    const invoiceMatches = Boolean(order && pending && matchesMidtransInvoice({
      receivedOrderId: orderId,
      expectedOrderId: pending.order_id_used,
      notificationAmount: expectedAmount,
      transactionAmount: freshAmount,
      invoiceAmount: pending.amount,
      orderAmount: order.price,
    }));
    let shouldRecordEvent = true;
    if (isMidtransSettled(txStatus, fresh.fraudStatus) && invoiceMatches) {
      const settlement = await storeRepo.settleMidtransOrder(orderCode, orderId);
      if (!settlement) {
        // Keadaan berubah di antara pembacaan dan settlement: biarkan replay
        // memeriksa ulang daripada mengunci event tanpa hasil pasti.
        shouldRecordEvent = false;
      } else if (settlement.newlySettled) {
        await storeRepo.addAudit('midtrans', 'WEBHOOK_SETTLED', orderCode, orderId);
        await notifyCustomer(settlement.order.wa, {
          title: `Pembayaran ${orderCode} lunas`,
          body: 'Pembayaran terverifikasi. Pesanan siap dilanjutkan ke produksi.',
          url: `/lacak/${orderCode}`,
          tag: `paid-${orderCode}`,
          data: { kind: 'payment-settled', orderCode },
        });
      }
    } else if (isMidtransSettled(txStatus, fresh.fraudStatus) && !invoiceMatches) {
      // Bisa transien (mis. data pesanan/charge belum sinkron). Jangan kunci
      // event agar notifikasi ulang masih bisa menyelesaikan pembayaran.
      shouldRecordEvent = false;
      logger.warn('midtrans webhook settled but invoice mismatch', {
        orderCode,
        txId: orderId,
        expectedAmount,
        freshAmount,
        pendingAmount: pending?.amount ?? null,
        orderAmount: order?.price ?? null,
      });
    } else if (txStatus === 'capture' || txStatus === 'authorize') {
      // Fraud challenge belum final dan notifikasi penerimaannya bisa memakai
      // status_code sama; jangan kunci event agar settlement tetap bisa masuk.
      shouldRecordEvent = false;
    }
    if (shouldRecordEvent) {
      try {
        await storeRepo.recordWebhookEvent({
          provider: 'midtrans',
          eventKey,
          orderCode,
          orderIdUsed: orderId,
          statusCode: String(statusCode),
          transactionStatus: txStatus,
        });
      } catch (err) {
        // Dedupe tidak boleh menggagalkan pembayaran; replay tetap aman karena
        // settleMidtransOrder idempoten.
        logger.warn('midtrans webhook dedupe record failed', {
          orderCode,
          error: err instanceof Error ? err.message.slice(0, 200) : 'unknown',
        });
      }
    }
    res.json({ ok: true, code: orderCode, transactionStatus: txStatus });
  });
}
