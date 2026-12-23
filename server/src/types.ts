export type EntryType = 'income' | 'expense';

export interface Category {
  id: number;
  name: string;
  type: EntryType;
  color: string;
  transactionCount: number;
}

export interface Transaction {
  id: number;
  description: string;
  amount: number;
  type: EntryType;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  date: string;
  notes: string | null;
  purchaseId: number | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  paymentMethod: string | null;
  cardId: number | null;
  cardName: string | null;
  recurringId: number | null;
  receiptName: string | null;
  accountId: number | null;
  accountName: string | null;
  /** Data em que a despesa foi quitada; null = a pagar. */
  paidAt: string | null;
}

export interface CategoryTotal {
  categoryId: number;
  name: string;
  color: string;
  type: EntryType;
  total: number;
  count: number;
  budget: number | null;
}

export interface MonthSummary {
  month: string;
  income: number;
  expense: number;
  balance: number;
  count: number;
  previous: { income: number; expense: number; balance: number };
  byCategory: CategoryTotal[];
}

export interface MonthTotals {
  month: string;
  income: number;
  expense: number;
}
