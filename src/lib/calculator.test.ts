import { describe, expect, it } from 'vitest';
import type { Bill } from '../types/bill';
import {
  calculateBill,
  distributeInteger,
  formatRupiah,
  parseCurrencyInput,
} from './calculator';

function makeBaseBill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: 'bill_1',
    name: 'Nongkrong Kopi',
    category: 'ngopi',
    splitMethod: 'equal',
    manualTotal: 0,
    items: [],
    participants: [
      { id: 'p1', name: 'Kamu', paid: true, customAmount: 0 },
      { id: 'p2', name: 'Raka', paid: false, customAmount: 0 },
      { id: 'p3', name: 'Nadia', paid: false, customAmount: 0 },
    ],
    payerId: 'p1',
    serviceCharge: { mode: 'percent', value: 0 },
    tax: { mode: 'percent', value: 0 },
    taxIncludesService: true,
    discount: { mode: 'fixed', value: 0 },
    createdAt: '2026-12-07T05:00:00.000Z',
    updatedAt: '2026-12-07T05:00:00.000Z',
    ...overrides,
  };
}

describe('formatRupiah & parseCurrencyInput', () => {
  it('formats positive, zero, and negative integers in id-ID style', () => {
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(150000)).toBe('Rp 150.000');
    expect(formatRupiah(-12500)).toBe('-Rp 12.500');
  });

  it('parses formatted strings and strips negative signs cleanly', () => {
    expect(parseCurrencyInput('Rp 150.000')).toBe(150000);
    expect(parseCurrencyInput('')).toBe(0);
    expect(parseCurrencyInput('abc')).toBe(0);
    expect(parseCurrencyInput('-50000')).toBe(50000);
  });
});

describe('distributeInteger', () => {
  it('distributes non-divisible total with zero lost Rupiah', () => {
    const shares = distributeInteger(100000, [1, 1, 1]);
    expect(shares).toEqual([33334, 33333, 33333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100000);
  });

  it('handles weighted distribution cleanly', () => {
    const shares = distributeInteger(10000, [1, 2]);
    expect(shares).toEqual([3333, 6667]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
  });
});

describe('calculateBill', () => {
  it('splits equally with exact remainder reconciliation', () => {
    const bill = makeBaseBill({
      splitMethod: 'equal',
      manualTotal: 100000,
    });

    const calc = calculateBill(bill);
    expect(calc.isValid).toBe(true);
    expect(calc.grandTotal).toBe(100000);
    expect(calc.breakdowns.map((b) => b.total)).toEqual([33334, 33333, 33333]);
    expect(calc.breakdowns.reduce((a, b) => a + b.total, 0)).toBe(100000);
  });

  it('calculates itemized split with shared dishes, Service 5%, PB1 10% on (subtotal+service), and discount', () => {
    const bill = makeBaseBill({
      splitMethod: 'itemized',
      items: [
        { id: 'i1', name: 'Kopi Susu', qty: 1, unitPrice: 30000, assigneeIds: ['p1'] },
        { id: 'i2', name: 'Matcha Latte', qty: 1, unitPrice: 40000, assigneeIds: ['p2'] },
        { id: 'i3', name: 'French Fries', qty: 1, unitPrice: 30000, assigneeIds: ['p1', 'p2', 'p3'] },
      ],
      serviceCharge: { mode: 'percent', value: 5 },
      tax: { mode: 'percent', value: 10 },
      taxIncludesService: true,
      discount: { mode: 'fixed', value: 10000 },
    });

    const calc = calculateBill(bill);
    // Subtotal = 100.000
    // Service 5% = 5.000
    // PB1 10% on (100.000 + 5.000) = 10.500
    // Discount = 10.000
    // Grand total = 105.500
    expect(calc.subtotal).toBe(100000);
    expect(calc.serviceAmount).toBe(5000);
    expect(calc.taxAmount).toBe(10500);
    expect(calc.discountAmount).toBe(10000);
    expect(calc.grandTotal).toBe(105500);
    expect(calc.isValid).toBe(true);

    const sumTotals = calc.breakdowns.reduce((sum, b) => sum + b.total, 0);
    expect(sumTotals).toBe(calc.grandTotal);
  });

  it('respects taxIncludesService = false when PB1 is only on subtotal', () => {
    const bill = makeBaseBill({
      splitMethod: 'equal',
      manualTotal: 100000,
      serviceCharge: { mode: 'percent', value: 5 },
      tax: { mode: 'percent', value: 10 },
      taxIncludesService: false,
    });

    const calc = calculateBill(bill);
    expect(calc.serviceAmount).toBe(5000);
    expect(calc.taxAmount).toBe(10000);
    expect(calc.grandTotal).toBe(115000);
  });

  it('flags unassigned items in itemized mode', () => {
    const bill = makeBaseBill({
      splitMethod: 'itemized',
      items: [
        { id: 'i1', name: 'Ramen', qty: 1, unitPrice: 65000, assigneeIds: [] },
      ],
    });

    const calc = calculateBill(bill);
    expect(calc.isValid).toBe(false);
    expect(calc.unassignedItemsTotal).toBe(65000);
  });

  it('validates custom nominal allocation mismatch and exact match', () => {
    const mismatchBill = makeBaseBill({
      splitMethod: 'custom',
      manualTotal: 100000,
      participants: [
        { id: 'p1', name: 'Kamu', paid: true, customAmount: 40000 },
        { id: 'p2', name: 'Raka', paid: false, customAmount: 40000 },
      ],
    });

    const mismatch = calculateBill(mismatchBill);
    expect(mismatch.isValid).toBe(false);
    expect(mismatch.customUnallocated).toBe(20000);

    const validBill = makeBaseBill({
      splitMethod: 'custom',
      manualTotal: 100000,
      participants: [
        { id: 'p1', name: 'Kamu', paid: true, customAmount: 60000 },
        { id: 'p2', name: 'Raka', paid: false, customAmount: 40000 },
      ],
    });

    const valid = calculateBill(validBill);
    expect(valid.isValid).toBe(true);
    expect(valid.customUnallocated).toBe(0);
  });

  it('handles Rp 0 edge case safely without NaN', () => {
    const bill = makeBaseBill({
      splitMethod: 'equal',
      manualTotal: 0,
    });
    const calc = calculateBill(bill);
    expect(calc.grandTotal).toBe(0);
    expect(calc.isValid).toBe(false);
    expect(calc.breakdowns.every((b) => b.total === 0)).toBe(true);
  });
});
