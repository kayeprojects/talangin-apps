import type { Bill, PayerAccount } from '../types/bill';
import { generateId } from './dom';

const BILLS_KEY = 'talangin:v1:bills';
const PAYER_ACCOUNT_KEY = 'talangin:v1:payerAccount';

export function getBills(): Bill[] {
  try {
    const raw = localStorage.getItem(BILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as Bill[];
  } catch {
    return [];
  }
}

export function saveBills(bills: Bill[]): void {
  localStorage.setItem(BILLS_KEY, JSON.stringify(bills));
}

export function getBillById(id: string): Bill | undefined {
  return getBills().find((b) => b.id === id);
}

export function upsertBill(bill: Bill): Bill[] {
  const bills = getBills();
  const idx = bills.findIndex((b) => b.id === bill.id);
  const updated: Bill = {
    ...bill,
    updatedAt: new Date().toISOString(),
  };

  if (idx >= 0) {
    bills[idx] = updated;
  } else {
    bills.unshift(updated);
  }
  saveBills(bills);
  return bills;
}

export function deleteBill(id: string): Bill[] {
  const filtered = getBills().filter((b) => b.id !== id);
  saveBills(filtered);
  return filtered;
}

export function getSavedPayerAccount(): PayerAccount {
  try {
    const raw = localStorage.getItem(PAYER_ACCOUNT_KEY);
    if (!raw) return { method: 'BCA', accountNumber: '', accountName: '' };
    const parsed = JSON.parse(raw) as Partial<PayerAccount>;
    return {
      method: typeof parsed.method === 'string' && parsed.method ? parsed.method : 'BCA',
      accountNumber: typeof parsed.accountNumber === 'string' ? parsed.accountNumber : '',
      accountName: typeof parsed.accountName === 'string' ? parsed.accountName : '',
    };
  } catch {
    return { method: 'BCA', accountNumber: '', accountName: '' };
  }
}

export function savePayerAccount(account: PayerAccount): void {
  localStorage.setItem(PAYER_ACCOUNT_KEY, JSON.stringify(account));
}

/**
 * Creates a realistic Indonesian sample bill only when explicitly requested by the user.
 */
export function buildSampleBill(): Bill {
  const now = new Date().toISOString();
  const p1 = generateId('p');
  const p2 = generateId('p');
  const p3 = generateId('p');

  return {
    id: generateId('bill'),
    name: 'Ngopi Sore di Kopi Tuku',
    category: 'ngopi',
    splitMethod: 'itemized',
    manualTotal: 0,
    participants: [
      { id: p1, name: 'Kamu', paid: true, customAmount: 0 },
      { id: p2, name: 'Raka', paid: false, customAmount: 0 },
      { id: p3, name: 'Nadia', paid: true, customAmount: 0 },
    ],
    payerId: p1,
    payerAccount: getSavedPayerAccount().accountNumber
      ? getSavedPayerAccount()
      : { method: 'BCA', accountNumber: '8820192831', accountName: 'Kamu' },
    items: [
      { id: generateId('it'), name: 'Es Kopi Susu Tetangga', qty: 2, unitPrice: 20000, assigneeIds: [p1, p2] },
      { id: generateId('it'), name: 'Iced Matcha Oat', qty: 1, unitPrice: 34000, assigneeIds: [p3] },
      { id: generateId('it'), name: 'Donat Kampung (Sharing)', qty: 2, unitPrice: 12000, assigneeIds: [p1, p2, p3] },
    ],
    serviceCharge: { mode: 'percent', value: 5 },
    tax: { mode: 'percent', value: 10 },
    taxIncludesService: true,
    discount: { mode: 'fixed', value: 0 },
    createdAt: now,
    updatedAt: now,
  };
}
