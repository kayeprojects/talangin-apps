import type {
  Bill,
  BillCalculation,
  ChargeConfig,
  ParticipantBreakdown,
} from '../types/bill';

/**
 * Formats an integer Rupiah amount using Indonesian dot separators (e.g. Rp 150.000).
 */
export function formatRupiah(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  if (rounded < 0) {
    return `-Rp ${Math.abs(rounded).toLocaleString('id-ID')}`;
  }
  return `Rp ${rounded.toLocaleString('id-ID')}`;
}

/**
 * Parses a numeric/formatted string into a non-negative integer Rupiah amount.
 */
export function parseCurrencyInput(raw: string): number {
  const digitsOnly = raw.replace(/[^\d]/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Distributes an integer `total` across buckets proportionally to `weights`
 * using the Largest Remainder (Hamilton) method so sum(result) === total always.
 */
export function distributeInteger(total: number, weights: number[]): number[] {
  const count = weights.length;
  if (count === 0) return [];

  const target = Math.round(total);
  if (target === 0) return new Array<number>(count).fill(0);

  const sanitizedWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = sanitizedWeights.reduce((acc, w) => acc + w, 0);

  // If all weights are zero, fall back to equal distribution.
  const effectiveWeights =
    weightSum > 0 ? sanitizedWeights : new Array<number>(count).fill(1);
  const effectiveSum =
    weightSum > 0 ? weightSum : count;

  const sign = target < 0 ? -1 : 1;
  const absTotal = Math.abs(target);

  const exactShares = effectiveWeights.map((w) => (absTotal * w) / effectiveSum);
  const floors = exactShares.map((s) => Math.floor(s));
  let remainder = absTotal - floors.reduce((acc, f) => acc + f, 0);

  const indexedRemainders = exactShares.map((s, idx) => ({
    idx,
    frac: s - floors[idx],
  }));

  indexedRemainders.sort((a, b) => {
    if (b.frac !== a.frac) return b.frac - a.frac;
    return a.idx - b.idx;
  });

  for (let i = 0; i < remainder; i++) {
    floors[indexedRemainders[i % count].idx] += 1;
  }

  return floors.map((v) => (v === 0 ? 0 : sign * v));
}

function resolveCharge(config: ChargeConfig, baseAmount: number): number {
  const val = Number.isFinite(config.value) && config.value > 0 ? config.value : 0;
  if (val === 0) return 0;
  if (config.mode === 'fixed') return Math.round(val);
  return Math.round((baseAmount * val) / 100);
}

/**
 * Computes exact per-participant breakdowns for Equal, Itemized, and Custom splits,
 * including Indonesian Service Charge, PB1/PPN tax (with PB1-on-service toggle), and discounts.
 */
export function calculateBill(bill: Bill): BillCalculation {
  const participants = bill.participants;

  const subtotal =
    bill.splitMethod === 'itemized'
      ? bill.items.reduce((sum, item) => {
          const qty = Math.max(0, item.qty);
          const unitPrice = Math.max(0, Math.round(item.unitPrice));
          return sum + Math.round(qty * unitPrice);
        }, 0)
      : Math.max(0, Math.round(bill.manualTotal));

  const serviceAmount = resolveCharge(bill.serviceCharge, subtotal);
  const taxBase = bill.taxIncludesService ? subtotal + serviceAmount : subtotal;
  const taxAmount = resolveCharge(bill.tax, taxBase);

  const rawDiscount = resolveCharge(bill.discount, subtotal);
  const maxDiscountable = subtotal + serviceAmount + taxAmount;
  const discountAmount = Math.min(rawDiscount, maxDiscountable);

  const grandTotal = Math.max(0, maxDiscountable - discountAmount);

  if (participants.length === 0) {
    return {
      subtotal,
      serviceAmount,
      taxAmount,
      discountAmount,
      grandTotal,
      unassignedItemsTotal: bill.splitMethod === 'itemized' ? subtotal : 0,
      customUnallocated: bill.splitMethod === 'custom' ? grandTotal : 0,
      isValid: false,
      validationMessage: 'Tambahkan minimal 1 orang dulu.',
      breakdowns: [],
    };
  }

  if (bill.splitMethod === 'equal') {
    const equalWeights = participants.map(() => 1);
    const subtotalShares = distributeInteger(subtotal, equalWeights);
    const serviceShares = distributeInteger(serviceAmount, equalWeights);
    const taxShares = distributeInteger(taxAmount, equalWeights);
    const discountShares = distributeInteger(discountAmount, equalWeights);
    const totalShares = distributeInteger(grandTotal, equalWeights);

    const breakdowns: ParticipantBreakdown[] = participants.map((p, idx) => ({
      participantId: p.id,
      name: p.name,
      paid: p.id === bill.payerId ? true : p.paid,
      itemsSubtotal: subtotalShares[idx],
      serviceShare: serviceShares[idx],
      taxShare: taxShares[idx],
      discountShare: discountShares[idx],
      total: totalShares[idx],
      items: [],
    }));

    return {
      subtotal,
      serviceAmount,
      taxAmount,
      discountAmount,
      grandTotal,
      unassignedItemsTotal: 0,
      customUnallocated: 0,
      isValid: grandTotal > 0,
      validationMessage: grandTotal <= 0 ? 'Total tagihan harus lebih dari Rp 0.' : undefined,
      breakdowns,
    };
  }

  if (bill.splitMethod === 'custom') {
    const customAmounts = participants.map((p) => Math.max(0, Math.round(p.customAmount)));
    const allocatedSum = customAmounts.reduce((a, b) => a + b, 0);
    const customUnallocated = grandTotal - allocatedSum;

    const breakdowns: ParticipantBreakdown[] = participants.map((p, idx) => ({
      participantId: p.id,
      name: p.name,
      paid: p.id === bill.payerId ? true : p.paid,
      itemsSubtotal: customAmounts[idx],
      serviceShare: 0,
      taxShare: 0,
      discountShare: 0,
      total: customAmounts[idx],
      items: [],
    }));

    let validationMessage: string | undefined;
    if (grandTotal <= 0) {
      validationMessage = 'Total tagihan harus lebih dari Rp 0.';
    } else if (customUnallocated !== 0) {
      validationMessage =
        customUnallocated > 0
          ? `Masih ada sisa ${formatRupiah(customUnallocated)} yang belum dibagi.`
          : `Kelebihan alokasi ${formatRupiah(Math.abs(customUnallocated))}.`;
    }

    return {
      subtotal,
      serviceAmount,
      taxAmount,
      discountAmount,
      grandTotal,
      unassignedItemsTotal: 0,
      customUnallocated,
      isValid: grandTotal > 0 && customUnallocated === 0,
      validationMessage,
      breakdowns,
    };
  }

  // Itemized split
  const participantIndex = new Map<string, number>();
  participants.forEach((p, idx) => participantIndex.set(p.id, idx));

  const itemsSubtotals = new Array<number>(participants.length).fill(0);
  const participantItems: ParticipantBreakdown['items'][] = participants.map(() => []);
  let unassignedItemsTotal = 0;

  for (const item of bill.items) {
    const lineTotal = Math.max(0, Math.round(Math.max(0, item.qty) * Math.max(0, Math.round(item.unitPrice))));
    if (lineTotal === 0) continue;

    const validAssignees = item.assigneeIds.filter((id) => participantIndex.has(id));
    if (validAssignees.length === 0) {
      unassignedItemsTotal += lineTotal;
      continue;
    }

    const itemShares = distributeInteger(
      lineTotal,
      validAssignees.map(() => 1)
    );

    validAssignees.forEach((assigneeId, pos) => {
      const pIdx = participantIndex.get(assigneeId)!;
      const share = itemShares[pos];
      itemsSubtotals[pIdx] += share;
      participantItems[pIdx].push({
        itemId: item.id,
        name: item.name,
        qty: item.qty,
        shareAmount: share,
        sharedWithCount: validAssignees.length,
      });
    });
  }

  const assignedSubtotal = itemsSubtotals.reduce((a, b) => a + b, 0);

  // Distribute extras proportionally to assigned item subtotals.
  // If any items are unassigned, compute proportional extras only on the assigned ratio
  // so people don't pay tax for unassigned items before assigning them.
  const assignedRatio = subtotal > 0 ? assignedSubtotal / subtotal : 0;
  const assignableService =
    unassignedItemsTotal === 0 ? serviceAmount : Math.round(serviceAmount * assignedRatio);
  const assignableTax =
    unassignedItemsTotal === 0 ? taxAmount : Math.round(taxAmount * assignedRatio);
  const assignableDiscount =
    unassignedItemsTotal === 0 ? discountAmount : Math.round(discountAmount * assignedRatio);

  const serviceShares = distributeInteger(assignableService, itemsSubtotals);
  const taxShares = distributeInteger(assignableTax, itemsSubtotals);
  const discountShares = distributeInteger(assignableDiscount, itemsSubtotals);

  const rawTotals = participants.map((_, idx) =>
    Math.max(0, itemsSubtotals[idx] + serviceShares[idx] + taxShares[idx] - discountShares[idx])
  );

  // Guarantee exact integer reconciliation when all items are assigned.
  const targetAssignedGrandTotal =
    unassignedItemsTotal === 0
      ? grandTotal
      : Math.max(0, assignedSubtotal + assignableService + assignableTax - assignableDiscount);

  const rawSum = rawTotals.reduce((a, b) => a + b, 0);
  const diff = targetAssignedGrandTotal - rawSum;
  if (diff !== 0 && assignedSubtotal > 0) {
    const adjustment = distributeInteger(diff, itemsSubtotals);
    for (let i = 0; i < rawTotals.length; i++) {
      rawTotals[i] = Math.max(0, rawTotals[i] + adjustment[i]);
    }
  }

  const breakdowns: ParticipantBreakdown[] = participants.map((p, idx) => ({
    participantId: p.id,
    name: p.name,
    paid: p.id === bill.payerId ? true : p.paid,
    itemsSubtotal: itemsSubtotals[idx],
    serviceShare: serviceShares[idx],
    taxShare: taxShares[idx],
    discountShare: discountShares[idx],
    total: rawTotals[idx],
    items: participantItems[idx],
  }));

  let validationMessage: string | undefined;
  if (bill.items.length === 0 || grandTotal <= 0) {
    validationMessage = 'Tambahkan minimal 1 item menu dengan harga valid.';
  } else if (unassignedItemsTotal > 0) {
    validationMessage = `Ada ${formatRupiah(unassignedItemsTotal)} item yang belum di-assign ke siapa pun.`;
  }

  return {
    subtotal,
    serviceAmount,
    taxAmount,
    discountAmount,
    grandTotal,
    unassignedItemsTotal,
    customUnallocated: 0,
    isValid: bill.items.length > 0 && grandTotal > 0 && unassignedItemsTotal === 0,
    validationMessage,
    breakdowns,
  };
}
