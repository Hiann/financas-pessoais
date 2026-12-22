export type EntryType = 'income' | 'expense';

export interface Category {
  id: number;
  name: string;
  type: EntryType;
  color: string;
  transactionCount: number;
}
export type CategoryInput = Pick<Category, 'name' | 'type' | 'color'>;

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
}
export interface TransactionInput {
  description: string;
  amount: number;
  categoryId: number;
  date: string;
  notes: string | null;
}
export interface TransactionPage {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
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

export interface Filters {
  type: EntryType | 'all';
  categoryId: number | null;
  search: string;
  date: string | null;
  page: number;
}
export interface RecurringBill {
  id: number;
  description: string;
  amount: number;
  categoryId: number;
  dayOfMonth: number;
  categoryName: string;
  categoryColor: string;
  type: EntryType;
  transactionId: number | null;
  launched: boolean;
}
export interface RecurringInput {
  description: string;
  amount: number;
  categoryId: number;
  dayOfMonth: number;
}

export interface PurchaseInput {
  description: string;
  totalAmount: number;
  installments: number;
  categoryId: number;
  date: string;
  firstCharge: 'same' | 'next';
  notes: string | null;
}
export interface DayTotal {
  date: string;
  income: number;
  expense: number;
}
export interface InstallmentPurchase {
  id: number;
  description: string;
  totalAmount: number;
  installments: number;
  purchaseDate: string;
  categoryName: string;
  categoryColor: string;
  charged: number;
  nextDate: string;
  nextAmount: number;
  lastDate: string;
}
export interface InstallmentsOverview {
  months: { month: string; total: number; count: number }[];
  purchases: InstallmentPurchase[];
}
