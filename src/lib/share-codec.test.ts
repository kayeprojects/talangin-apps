import { describe, expect, it } from 'vitest';
import type { Bill } from '../types/bill';
import { calculateBill } from './calculator';
import {
  decodeSharePayload,
  encodeSharePayload,
  formatWhatsAppGroupMessage,
} from './share-codec';

const sampleBill: Bill = {
  id: 'bill_share_1',
  name: 'Bukber Warung Padang 🍛',
  category: 'makan',
  splitMethod: 'equal',
  manualTotal: 150000,
  items: [],
  participants: [
    { id: 'p1', name: 'Kamu', paid: true, customAmount: 0 },
    { id: 'p2', name: 'Sari', paid: false, customAmount: 0 },
    { id: 'p3', name: 'Budi', paid: false, customAmount: 0 },
  ],
  payerId: 'p1',
  payerAccount: {
    method: 'BCA',
    accountNumber: '1234567890',
    accountName: 'Rifky',
  },
  serviceCharge: { mode: 'percent', value: 0 },
  tax: { mode: 'percent', value: 0 },
  taxIncludesService: true,
  discount: { mode: 'fixed', value: 0 },
  createdAt: '2026-12-07T05:00:00.000Z',
  updatedAt: '2026-12-07T05:00:00.000Z',
};

describe('share-codec', () => {
  it('round-trips UTF-8 and emoji bill payloads cleanly', () => {
    const calc = calculateBill(sampleBill);
    const encoded = encodeSharePayload(sampleBill, calc);
    const decoded = decodeSharePayload(`#share=${encoded}`);

    expect(decoded).not.toBeNull();
    expect(decoded?.name).toBe('Bukber Warung Padang 🍛');
    expect(decoded?.grandTotal).toBe(150000);
    expect(decoded?.payerAccount?.method).toBe('BCA');
    expect(decoded?.participants).toHaveLength(3);
  });

  it('returns null on corrupted or empty share hashes', () => {
    expect(decodeSharePayload('')).toBeNull();
    expect(decodeSharePayload('#share=not-valid-base64!!!')).toBeNull();
  });

  it('formats WhatsApp group message with transfer info and amounts', () => {
    const calc = calculateBill(sampleBill);
    const text = formatWhatsAppGroupMessage(sampleBill, calc, 'https://talangin.pages.dev/#share=abc');
    expect(text).toContain('Bukber Warung Padang');
    expect(text).toContain('Rp 150.000');
    expect(text).toContain('BCA 1234567890');
    expect(text).toContain('Sari: *Rp 50.000*');
  });
});
