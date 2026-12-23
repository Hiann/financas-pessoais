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
  paymentMethod: PaymentMethod | null;
  cardId: number | null;
  cardName: string | null;
  recurringId: number | null;
  receiptName: string | null;
  accountId: number | null;
  accountName: string | null;
  /** Data em que a despesa foi quitada; null = a pagar. */
  paidAt: string | null;
}
export type PaymentMethod = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto';
export interface TransactionInput {
  description: string;
  amount: number;
  categoryId: number;
  date: string;
  notes: string | null;
  paymentMethod?: PaymentMethod | null;
  cardId?: number | null;
  accountId?: number | null;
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
  from: string | null;
  to: string | null;
  cardId?: number | null;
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
  kind: RecurringKind;
  /** Cadastrada depois do vencimento deste mês: começa a cobrar no próximo. */
  startsLater: boolean;
}
export interface RecurringInput {
  description: string;
  amount: number;
  categoryId: number;
  dayOfMonth: number;
  kind?: RecurringKind;
}
export type RecurringKind = 'fixa' | 'assinatura';
export interface WeekSummary {
  from: string;
  to: string;
  total: number;
  count: number;
  previous: number;
  byCategory: { categoryId: number; name: string; color: string; total: number; count: number }[];
}

export interface PurchaseInput {
  description: string;
  totalAmount: number;
  installments: number;
  categoryId: number;
  date: string;
  firstCharge: 'same' | 'next';
  notes: string | null;
  cardId?: number | null;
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

export interface Card {
  id: number;
  name: string;
  closingDay: number;
  dueDay: number;
  color: string;
  creditLimit: number | null;
  invoice: { from: string; to: string; closing: string; due: string; total: number; count: number; status: 'aberta' | 'fechada' | 'paga'; paid: { paidAt: string; amount: number; accountName: string | null } | null };
  upcoming: { month: string; total: number }[];
}
export interface CardInput {
  name: string;
  closingDay: number;
  dueDay: number;
  color: string;
  creditLimit: number | null;
}
export interface Goal {
  id: number;
  name: string;
  targetAmount: number;
  deadline: string | null;
  color: string;
  saved: number;
  remaining: number;
  monthsLeft: number | null;
  perMonth: number | null;
  deposits: { id: number; goalId: number; amount: number; date: string }[];
}
export interface GoalInput {
  name: string;
  targetAmount: number;
  deadline: string | null;
  color: string;
}
export interface TrashItem {
  id: number;
  deletedAt: string;
  description: string;
  amount: number;
  type: EntryType;
  date: string;
  categoryName: string;
  categoryColor: string;
}
export interface Suggestion {
  description: string;
  categoryId: number;
  uses: number;
  lastAmount: number;
}
export interface BulkItem {
  description: string;
  amount: number;
  categoryId: number;
  date: string;
  notes?: string | null;
}

export type AccountKind = 'conta' | 'poupanca' | 'dinheiro';
export interface Account {
  id: number;
  name: string;
  kind: AccountKind;
  color: string;
  initialBalance: number;
  balance: number;
  count: number;
}
export interface AccountInput {
  name: string;
  kind: AccountKind;
  color: string;
  initialBalance: number;
}
export interface UpcomingItem {
  kind: 'recurring' | 'invoice' | 'scheduled';
  id: number;
  month: string;
  date: string;
  description: string;
  amount: number;
  type: EntryType;
  categoryName?: string;
  categoryColor?: string;
  color?: string;
}
