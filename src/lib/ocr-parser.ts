import type { ScannedReceipt, ScannedReceiptItem } from '../types/bill';

function toPositiveNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^\d.,-]/g, '').trim();
    if (!cleaned) return fallback;
    // Handle Indonesian thousands separators like "25.000" or "1.250.000"
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      const parsed = Number.parseInt(cleaned.replace(/\./g, ''), 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    }
    // Handle comma thousands like "25,000"
    if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
      const parsed = Number.parseInt(cleaned.replace(/,/g, ''), 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
    }
    const normalized = cleaned.replace(',', '.');
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  }
  return fallback;
}

function toIntRupiah(value: unknown, fallback = 0): number {
  return Math.round(toPositiveNumber(value, fallback));
}

/**
 * Normalizes raw JSON returned by Gemini or OpenRouter Vision into a validated `ScannedReceipt`.
 */
export function normalizeScannedReceipt(
  raw: unknown,
  provider: 'gemini' | 'openrouter' | 'sample'
): ScannedReceipt {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const rawMerchant =
    typeof obj.merchantName === 'string'
      ? obj.merchantName
      : typeof obj.merchant === 'string'
        ? obj.merchant
        : '';
  const merchantName = rawMerchant.trim() || 'Struk Makan Bareng';

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: ScannedReceiptItem[] = [];

  rawItems.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const row = entry as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name) return;

    const rawQty = toPositiveNumber(row.qty ?? row.quantity, 1);
    const qty = rawQty > 0 ? rawQty : 1;

    let unitPrice = toIntRupiah(row.unitPrice ?? row.unit_price ?? row.price, 0);
    let totalPrice = toIntRupiah(row.totalPrice ?? row.total_price ?? row.total, 0);

    if (unitPrice === 0 && totalPrice > 0) {
      unitPrice = Math.round(totalPrice / qty);
    } else if (totalPrice === 0 && unitPrice > 0) {
      totalPrice = Math.round(unitPrice * qty);
    }

    if (unitPrice <= 0 && totalPrice <= 0) return;

    items.push({
      id: `scan_item_${index + 1}`,
      name: name.slice(0, 80),
      qty,
      unitPrice,
      totalPrice,
    });
  });

  const computedItemsSum = items.reduce((acc, item) => acc + Math.round(item.qty * item.unitPrice), 0);
  const rawSubtotal = toIntRupiah(obj.subtotal, 0);
  const subtotal = rawSubtotal > 0 ? rawSubtotal : computedItemsSum;

  const serviceCharge = toIntRupiah(obj.serviceCharge ?? obj.service_charge ?? obj.service, 0);
  const tax = toIntRupiah(obj.tax ?? obj.pb1 ?? obj.ppn, 0);
  const discount = toIntRupiah(obj.discount ?? obj.diskon, 0);

  const fallbackGrandTotal = Math.max(0, subtotal + serviceCharge + tax - discount);
  const rawGrandTotal = toIntRupiah(obj.grandTotal ?? obj.grand_total ?? obj.total, 0);
  const grandTotal = rawGrandTotal > 0 ? rawGrandTotal : fallbackGrandTotal;

  const confidenceNotes =
    typeof obj.confidenceNotes === 'string' && obj.confidenceNotes.trim()
      ? obj.confidenceNotes.trim().slice(0, 200)
      : undefined;

  return {
    merchantName: merchantName.slice(0, 80),
    items,
    subtotal,
    serviceCharge,
    tax,
    discount,
    grandTotal,
    confidenceNotes,
    provider,
  };
}

export interface ReceiptReconciliation {
  itemsSum: number;
  computedGrandTotal: number;
  discrepancy: number;
  isMatched: boolean;
}

/**
 * Checks whether `sum(items) + service + tax - discount` matches the detected `grandTotal`.
 */
export function reconcileReceiptMath(receipt: ScannedReceipt): ReceiptReconciliation {
  const itemsSum = receipt.items.reduce(
    (sum, item) => sum + Math.round(Math.max(0, item.qty) * Math.max(0, item.unitPrice)),
    0
  );
  const computedGrandTotal = Math.max(
    0,
    itemsSum + Math.round(receipt.serviceCharge) + Math.round(receipt.tax) - Math.round(receipt.discount)
  );
  const discrepancy = Math.round(receipt.grandTotal) - computedGrandTotal;

  return {
    itemsSum,
    computedGrandTotal,
    discrepancy,
    isMatched: Math.abs(discrepancy) <= 100, // allow <= Rp 100 thermal receipt rounding
  };
}
