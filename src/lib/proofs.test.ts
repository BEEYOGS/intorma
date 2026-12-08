import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PROOF_FEEDBACK_MAX,
  formatProofDecisionWhatsApp,
  formatProofPublishedWhatsApp,
  latestProof,
  nextProofVersion,
  normalizeProofFeedback,
  normalizeProofLink,
  normalizeProofNote,
  proofFeedbackError,
  proofLinkError,
  proofNoteError,
} from './proofs';
import type { OrderProof } from './types';

function proof(version: number, status: OrderProof['status'] = 'menunggu'): OrderProof {
  return {
    id: `p${version}`,
    order_code: 'INT-011226001',
    version,
    file_link: 'https://drive.google.com/file/d/abc/view',
    note: '',
    status,
    feedback: '',
    decided_at: null,
    created_at: '2026-12-04T07:00:00.000Z',
  };
}

test('link proof dinormalisasi dan divalidasi sebagai http(s)', () => {
  assert.equal(normalizeProofLink(' <https://drive.google.com/file/d/abc/view> '), 'https://drive.google.com/file/d/abc/view');
  assert.equal(proofLinkError('https://drive.google.com/file/d/abc/view'), null);
  assert.match(proofLinkError('javascript:alert(1)') ?? '', /http/);
  assert.match(proofLinkError('drive.google.com/file') ?? '', /tidak valid/);
  assert.match(proofLinkError('') ?? '', /Tempel link/);
});

test('catatan proof opsional, feedback revisi wajib dan terbatas', () => {
  assert.equal(normalizeProofNote('  Revisi warna\r\n\r\nlogo  '), 'Revisi warna\n\nlogo');
  assert.equal(proofNoteError('ok'), null);
  assert.match(proofNoteError('x'.repeat(1201)) ?? '', /maksimal/);
  assert.match(proofFeedbackError('') ?? '', /minimal 3/);
  assert.equal(normalizeProofFeedback('  Hijau terlalu terang  '), 'Hijau terlalu terang');
  assert.match(proofFeedbackError('x'.repeat(PROOF_FEEDBACK_MAX + 1)) ?? '', /maksimal/);
});

test('versi proof berikutnya mengikuti versi tertinggi', () => {
  assert.equal(nextProofVersion([]), 1);
  assert.equal(nextProofVersion([proof(1), proof(3), proof(2)]), 4);
  assert.equal(latestProof([proof(1), proof(3), proof(2)])?.version, 3);
  assert.equal(latestProof([]), null);
});

test('pesan WhatsApp proof memuat kode, versi, link, dan keputusan', () => {
  const published = formatProofPublishedWhatsApp({
    code: 'INT-011226001',
    name: 'Raka',
    version: 2,
    link: 'https://drive.google.com/file/d/abc/view',
    note: 'Warna sudah diperbaiki',
    siteUrl: 'https://in.torma.id',
  });
  assert.match(published, /proof desain v2/);
  assert.match(published, /INT-011226001/);
  assert.match(published, /drive\.google\.com/);
  assert.match(published, /lacak\/INT-011226001/);
  const revise = formatProofDecisionWhatsApp({
    code: 'INT-011226001',
    name: 'Raka',
    version: 2,
    decision: 'revisi',
    feedback: 'Tolong ganti warna',
    siteUrl: 'https://in.torma.id',
  });
  assert.match(revise, /meminta revisi/);
  assert.match(revise, /Tolong ganti warna/);
});