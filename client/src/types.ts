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
  page: number;
}
