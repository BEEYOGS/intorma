import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWaOrderConfirmation,
  buildWaPaymentReminder,
  buildWaQuoteFollowup,
  buildWaReadyPickup,
} from './wa-quote-builder';

test('buildWaOrderConfirmation menyertakan kode pesanan, total, rekening bila belum lunas, dan URL lacak', () => {
  const msg = buildWaOrderConfirmation({
    customerName: 'Budi',
    orderCode: 'INT-1001',
    serviceLabel: 'Spanduk Flexi',
    price: 150000,
    paid: false,
    bankName: 'BCA',
    bankAccount: '1234567890',
    bankHolder: 'Studio In Torma',
    trackUrl: 'https://in-torma.vercel.app/lacak/INT-1001',
  });
  assert.match(msg, /Budi/);
  assert.match(msg, /INT-1001/);
  assert.match(msg, /150\.000/);
  assert.match(msg, /BCA 1234567890/);
  assert.match(msg, /https:\/\/in-torma\.vercel\.app\/lacak\/INT-1001/);
});

test('buildWaOrderConfirmation menyembunyikan info transfer saat sudah lunas', () => {
  const msg = buildWaOrderConfirmation({
    customerName: 'Siti',
    orderCode: 'INT-1002',
    serviceLabel: 'Logo',
    price: 250000,
    paid: true,
    bankName: 'BCA',
    bankAccount: '1234567890',
  });
  assert.match(msg, /Lunas/);
  assert.doesNotMatch(msg, /BCA 1234567890/);
});

test('buildWaReadyPickup menyebut SELESAI dan status bayar', () => {
  const msg = buildWaReadyPickup({
    customerName: 'Andi',
    orderCode: 'INT-1003',
    serviceLabel: 'Kaos DTF',
    price: 90000,
    paid: false,
  });
  assert.match(msg, /SELESAI/);
  assert.match(msg, /Sisa pembayaran/);
  assert.match(msg, /90\.000/);
});

test('buildWaPaymentReminder menyertakan kode pesanan dan ajakan konfirmasi', () => {
  const msg = buildWaPaymentReminder({
    customerName: 'Dina',
    orderCode: 'INT-1004',
    serviceLabel: 'Stiker Vinyl',
    price: 50000,
    bankName: 'BCA',
    bankAccount: '1234567890',
  });
  assert.match(msg, /INT-1004/);
  assert.match(msg, /bukti transfer/i);
});

test('buildWaQuoteFollowup menyertakan estimasi hari dan ajakan balas LANJUT', () => {
  const msg = buildWaQuoteFollowup({
    customerName: 'Rina',
    serviceLabel: 'Banner Toko',
    price: 120000,
    estimatedDays: 2,
  });
  assert.match(msg, /Rina/);
  assert.match(msg, /2 hari kerja/);
  assert.match(msg, /LANJUT/);
});
