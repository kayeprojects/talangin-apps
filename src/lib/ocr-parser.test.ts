import { describe, expect, it } from 'vitest';
import { normalizeScannedReceipt, reconcileReceiptMath } from './ocr-parser';

describe('normalizeScannedReceipt', () => {
  it('parses messy Indonesian currency strings and defaults missing qty', () => {
    const result = normalizeScannedReceipt(
      {
        merchantName: 'Kopi Kenangan Senopati',
        items: [
          { name: 'Kopi Kenangan Mantan', qty: '2', unitPrice: '22.000' },
          { name: 'Roti Coklat', totalPrice: '18.000' },
          { name: '', unitPrice: 10000 }, // ignored
        ],
        serviceCharge: '3.100',
        tax: '6.510',
        discount: '5.000',
        grandTotal: '66.610',
      },
      'gemini'
    );

    expect(result.merchantName).toBe('Kopi Kenangan Senopati');
    expect(result.provider).toBe('gemini');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      name: 'Kopi Kenangan Mantan',
      qty: 2,
      unitPrice: 22000,
      totalPrice: 44000,
    });
    expect(result.items[1]).toMatchObject({
      name: 'Roti Coklat',
      qty: 1,
      unitPrice: 18000,
      totalPrice: 18000,
    });
    expect(result.grandTotal).toBe(66610);
  });
});

describe('reconcileReceiptMath', () => {
  it('reports matched when items + service + tax - discount equals grandTotal', () => {
    const receipt = normalizeScannedReceipt(
      {
        merchantName: 'Bakmi GM',
        items: [{ name: 'Bakmi Spesial', qty: 2, unitPrice: 40000 }],
        serviceCharge: 4000,
        tax: 8400,
        discount: 0,
        grandTotal: 92400,
      },
      'openrouter'
    );

    const rec = reconcileReceiptMath(receipt);
    expect(rec.isMatched).toBe(true);
    expect(rec.discrepancy).toBe(0);
  });

  it('reports exact discrepancy when OCR misses an item or misreads total', () => {
    const receipt = normalizeScannedReceipt(
      {
        merchantName: 'Sushi Tei',
        items: [{ name: 'Salmon Nigiri', qty: 1, unitPrice: 45000 }],
        serviceCharge: 0,
        tax: 4500,
        discount: 0,
        grandTotal: 75000,
      },
      'gemini'
    );

    const rec = reconcileReceiptMath(receipt);
    expect(rec.isMatched).toBe(false);
    expect(rec.computedGrandTotal).toBe(49500);
    expect(rec.discrepancy).toBe(25500);
  });
});
