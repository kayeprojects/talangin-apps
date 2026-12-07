import type { Bill, BillCalculation, ParticipantBreakdown, PayerAccount } from '../types/bill';
import { formatRupiah } from './calculator';

export interface SharedBillSnapshot {
  v: 1;
  name: string;
  grandTotal: number;
  subtotal: number;
  serviceAmount: number;
  taxAmount: number;
  discountAmount: number;
  payerName: string;
  payerAccount?: PayerAccount;
  createdAt: string;
  participants: {
    name: string;
    total: number;
    paid: boolean;
    itemsSubtotal: number;
    serviceShare: number;
    taxShare: number;
    discountShare: number;
  }[];
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes a bill breakdown into a compact UTF-8 base64url string for `#share=...` links.
 */
export function encodeSharePayload(bill: Bill, calc: BillCalculation): string {
  const payer = bill.participants.find((p) => p.id === bill.payerId);
  const snapshot: SharedBillSnapshot = {
    v: 1,
    name: bill.name,
    grandTotal: calc.grandTotal,
    subtotal: calc.subtotal,
    serviceAmount: calc.serviceAmount,
    taxAmount: calc.taxAmount,
    discountAmount: calc.discountAmount,
    payerName: payer?.name ?? 'Yang Talangin',
    payerAccount: bill.payerAccount?.accountNumber ? bill.payerAccount : undefined,
    createdAt: bill.createdAt,
    participants: calc.breakdowns.map((b) => ({
      name: b.name,
      total: b.total,
      paid: b.paid,
      itemsSubtotal: b.itemsSubtotal,
      serviceShare: b.serviceShare,
      taxShare: b.taxShare,
      discountShare: b.discountShare,
    })),
  };

  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  return toBase64Url(bytes);
}

/**
 * Decodes a `#share=...` hash or raw encoded payload. Returns `null` if invalid.
 */
export function decodeSharePayload(hashOrPayload: string): SharedBillSnapshot | null {
  try {
    const cleaned = hashOrPayload.startsWith('#share=')
      ? hashOrPayload.slice('#share='.length)
      : hashOrPayload.startsWith('share=')
        ? hashOrPayload.slice('share='.length)
        : hashOrPayload;

    if (!cleaned) return null;

    const bytes = fromBase64Url(cleaned);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharedBillSnapshot>;

    if (
      parsed.v !== 1 ||
      typeof parsed.name !== 'string' ||
      typeof parsed.grandTotal !== 'number' ||
      !Array.isArray(parsed.participants)
    ) {
      return null;
    }

    return parsed as SharedBillSnapshot;
  } catch {
    return null;
  }
}

function formatPayerLines(bill: Bill): string[] {
  const payer = bill.participants.find((p) => p.id === bill.payerId);
  const lines: string[] = [];
  if (payer) {
    lines.push(`Yang talangin: *${payer.name}*`);
  }
  if (bill.payerAccount?.accountNumber) {
    const method = bill.payerAccount.method || 'Transfer';
    const holder = bill.payerAccount.accountName ? ` a.n. ${bill.payerAccount.accountName}` : '';
    lines.push(`Transfer ke: *${method} ${bill.payerAccount.accountNumber}*${holder}`);
  }
  return lines;
}

export function formatWhatsAppGroupMessage(
  bill: Bill,
  calc: BillCalculation,
  shareUrl?: string
): string {
  const lines: string[] = [
    `*Patungan: ${bill.name}*`,
    `Total tagihan: *${formatRupiah(calc.grandTotal)}*`,
    '',
    'Rincian per orang:',
  ];

  for (const b of calc.breakdowns) {
    const status = b.paid ? 'Lunas' : 'Belum';
    lines.push(`- ${b.name}: *${formatRupiah(b.total)}* (${status})`);
  }

  const payerLines = formatPayerLines(bill);
  if (payerLines.length > 0) {
    lines.push('', ...payerLines);
  }

  if (shareUrl) {
    lines.push('', `Cek detailnya di sini: ${shareUrl}`);
  }

  lines.push('', 'Dikirim via Talangin');
  return lines.join('\n');
}

export function formatWhatsAppReminder(
  bill: Bill,
  breakdown: ParticipantBreakdown,
  shareUrl?: string
): string {
  const lines: string[] = [
    `Hai ${breakdown.name}! 👋`,
    `Ingetin ya patungan *${bill.name}* bagian kamu sebesar *${formatRupiah(breakdown.total)}*.`,
  ];

  if (breakdown.items.length > 0) {
    lines.push(
      '',
      'Item kamu:',
      ...breakdown.items.map(
        (i) =>
          `- ${i.name}${i.sharedWithCount > 1 ? ` (patungan ${i.sharedWithCount} org)` : ''}: ${formatRupiah(i.shareAmount)}`
      )
    );
    if (breakdown.serviceShare > 0) lines.push(`- Service: ${formatRupiah(breakdown.serviceShare)}`);
    if (breakdown.taxShare > 0) lines.push(`- Pajak/PB1: ${formatRupiah(breakdown.taxShare)}`);
    if (breakdown.discountShare > 0) lines.push(`- Diskon: -${formatRupiah(breakdown.discountShare)}`);
  }

  const payerLines = formatPayerLines(bill);
  if (payerLines.length > 0) {
    lines.push('', ...payerLines);
  }

  if (shareUrl) {
    lines.push('', `Detail lengkap: ${shareUrl}`);
  }

  return lines.join('\n');
}
