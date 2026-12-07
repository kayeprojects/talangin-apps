export type SplitMethod = 'itemized' | 'equal' | 'custom';

export type BillCategory = 'makan' | 'ngopi' | 'trip' | 'langganan' | 'lainnya';

export interface ChargeConfig {
  mode: 'percent' | 'fixed';
  value: number;
}

export interface BillItem {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  assigneeIds: string[];
}

export interface Participant {
  id: string;
  name: string;
  paid: boolean;
  customAmount: number;
}

export interface PayerAccount {
  method: string;
  accountNumber: string;
  accountName: string;
}

export interface Bill {
  id: string;
  name: string;
  category: BillCategory;
  splitMethod: SplitMethod;
  manualTotal: number;
  items: BillItem[];
  participants: Participant[];
  payerId: string;
  payerAccount?: PayerAccount;
  serviceCharge: ChargeConfig;
  tax: ChargeConfig;
  taxIncludesService: boolean;
  discount: ChargeConfig;
  createdAt: string;
  updatedAt: string;
}

export interface ParticipantBreakdown {
  participantId: string;
  name: string;
  paid: boolean;
  itemsSubtotal: number;
  serviceShare: number;
  taxShare: number;
  discountShare: number;
  total: number;
  items: {
    itemId: string;
    name: string;
    qty: number;
    shareAmount: number;
    sharedWithCount: number;
  }[];
}

export interface BillCalculation {
  subtotal: number;
  serviceAmount: number;
  taxAmount: number;
  discountAmount: number;
  grandTotal: number;
  unassignedItemsTotal: number;
  customUnallocated: number;
  isValid: boolean;
  validationMessage?: string;
  breakdowns: ParticipantBreakdown[];
}

export interface ScannedReceiptItem {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ScannedReceipt {
  merchantName: string;
  items: ScannedReceiptItem[];
  subtotal: number;
  serviceCharge: number;
  tax: number;
  discount: number;
  grandTotal: number;
  confidenceNotes?: string;
  provider: 'gemini' | 'openrouter' | 'sample';
}
