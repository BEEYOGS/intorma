import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearOrderDraft,
  formatDraftAge,
  isOrderDraftMeaningful,
  loadOrderDraft,
  ORDER_DRAFT_KEY,
  ORDER_DRAFT_TTL_MS,
  sanitizeOrderDraft,
  saveOrderDraft,
} from './order-draft';
import type { QuoteSelection } from './types';

class MemoryStorage {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const NOW = new Date('2026-02-01T10:00:00.000Z').getTime();

const input = {
  serviceId: 'logo',
  qty: '2',
  widthCm: '300',
  heightCm: '100',
  selected: { paket: ['premium'], jumlah: '3' } as QuoteSelection,
  brief: 'Latar hitam doff',
  fileLink: '',
  fileName: '',
  name: 'Uji QA',
  wa: '6281234567890',
  deadlineDate: '2026-02-05',
  deadlineTime: '17:00',
  designAck: false,
};

test('save then load returns the same draft', () => {
  const storage = new MemoryStorage();
  assert.equal(saveOrderDraft(input, storage, NOW), true);
  const loaded = loadOrderDraft(storage, NOW);
  assert.equal(loaded?.serviceId, 'logo');
  assert.equal(loaded?.brief, 'Latar hitam doff');
  assert.deepEqual(loaded?.selected, input.selected);
  assert.equal(loaded?.savedAt, NOW);
});

test('drafts older than the TTL are discarded', () => {
  const storage = new MemoryStorage();
  saveOrderDraft(input, storage, NOW - ORDER_DRAFT_TTL_MS - 1000);
  assert.equal(loadOrderDraft(storage, NOW), null);
});

test('malformed or foreign payloads are ignored', () => {
  const storage = new MemoryStorage();
  storage.setItem(ORDER_DRAFT_KEY, 'not json');
  assert.equal(loadOrderDraft(storage, NOW), null);
  storage.setItem(ORDER_DRAFT_KEY, JSON.stringify({ version: 99, savedAt: NOW, serviceId: 'x' }));
  assert.equal(loadOrderDraft(storage, NOW), null);
  assert.equal(sanitizeOrderDraft(null), null);
  assert.equal(sanitizeOrderDraft({ version: 1, savedAt: NOW }), null);
});

test('sanitize drops bad selection entries and trims long text', () => {
  const draft = sanitizeOrderDraft(
    {
      version: 1,
      savedAt: NOW,
      serviceId: ' banner ',
      qty: 5,
      selected: { a: ['x', 2, null], b: 3, c: 'y' },
      brief: 'z'.repeat(9000),
      designAck: 'yes',
    },
    NOW,
  );
  assert.equal(draft?.serviceId, 'banner');
  assert.equal(draft?.qty, '1');
  assert.deepEqual(draft?.selected, { a: ['x'], c: 'y' });
  assert.equal(draft?.brief.length, 4000);
  assert.equal(draft?.designAck, false);
});

test('clearOrderDraft removes the stored payload', () => {
  const storage = new MemoryStorage();
  saveOrderDraft(input, storage, NOW);
  clearOrderDraft(storage);
  assert.equal(storage.getItem(ORDER_DRAFT_KEY), null);
});

test('storage failures are reported instead of thrown', () => {
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
    removeItem() {
      throw new Error('denied');
    },
  };
  assert.equal(loadOrderDraft(broken, NOW), null);
  assert.equal(saveOrderDraft(input, broken, NOW), false);
  assert.doesNotThrow(() => clearOrderDraft(broken));
});

test('only meaningful drafts are advertised', () => {
  assert.equal(isOrderDraftMeaningful({}), false);
  assert.equal(isOrderDraftMeaningful({ brief: '   ', name: '' }), false);
  assert.equal(isOrderDraftMeaningful({ brief: 'halo' }), true);
});

test('formatDraftAge renders short relative labels', () => {
  assert.equal(formatDraftAge(NOW, NOW + 5_000), 'baru saja');
  assert.equal(formatDraftAge(NOW, NOW + 5 * 60_000), '5 menit lalu');
  assert.equal(formatDraftAge(NOW, NOW + 3 * 3_600_000), '3 jam lalu');
  assert.equal(formatDraftAge(NOW, NOW + 2 * 86_400_000), '2 hari lalu');
});