import type { Category, CategoryInput, DayTotal, RecurringBill, RecurringInput, Filters, InstallmentsOverview, PurchaseInput, MonthSummary, MonthTotals, Transaction, TransactionInput, TransactionPage } from '../types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? `Erro ${response.status}`);
  return body as T;
}

const json = (method: string, data: unknown): RequestInit => ({ method, body: JSON.stringify(data) });

export function transactionQuery(month: string, filters: Filters, limit = 15) {
  const params = new URLSearchParams({ month, page: String(filters.page), limit: String(limit) });
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.categoryId) params.set('categoryId', String(filters.categoryId));
  if (filters.date) params.set('date', filters.date);
  if (filters.search.trim()) params.set('q', filters.search.trim());
  return params;
}

export const api = {
  categories: () => request<Category[]>('/categories'),
  createCategory: (data: CategoryInput) => request<Category>('/categories', json('POST', data)),
  updateCategory: (id: number, data: CategoryInput) => request<Category>(`/categories/${id}`, json('PUT', data)),
  deleteCategory: (id: number) => request<void>(`/categories/${id}`, { method: 'DELETE' }),

  transactions: (month: string, filters: Filters) => request<TransactionPage>(`/transactions?${transactionQuery(month, filters)}`),
  createTransaction: (data: TransactionInput) => request<Transaction>('/transactions', json('POST', data)),
  updateTransaction: (id: number, data: TransactionInput) => request<Transaction>(`/transactions/${id}`, json('PUT', data)),
  createPurchase: (data: PurchaseInput) => request<{ purchaseId: number; installments: Transaction[] }>('/transactions/installments', json('POST', data)),
  deletePurchase: (id: number) => request<void>(`/purchases/${id}`, { method: 'DELETE' }),
  daily: (month: string) => request<DayTotal[]>(`/summary/daily?month=${month}`),
  installments: (month: string) => request<InstallmentsOverview>(`/installments?month=${month}`),
  deleteTransaction: (id: number) => request<void>(`/transactions/${id}`, { method: 'DELETE' }),
  exportUrl: (month: string, filters: Filters) => {
    const params = transactionQuery(month, filters);
    params.delete('page');
    params.delete('limit');
    return `/api/transactions/export.csv?${params}`;
  },

  recurring: (month: string) => request<RecurringBill[]>(`/recurring?month=${month}`),
  createRecurring: (data: RecurringInput) => request<unknown>('/recurring', json('POST', data)),
  updateRecurring: (id: number, data: RecurringInput) => request<unknown>(`/recurring/${id}`, json('PUT', data)),
  deleteRecurring: (id: number) => request<void>(`/recurring/${id}`, { method: 'DELETE' }),
  launchRecurring: (month: string, ids?: number[]) => request<{ launched: number }>('/recurring/launch', json('POST', { month, ids })),
  summary: (month: string) => request<MonthSummary>(`/summary?month=${month}`),
  monthly: (end: string, months = 12) => request<MonthTotals[]>(`/summary/monthly?end=${end}&months=${months}`),
  setBudget: (categoryId: number, month: string, amount: number) => request<unknown>('/budgets', json('PUT', { categoryId, month, amount })),
  copyBudgets: (month: string) => request<{ copied: number }>('/budgets/copy', json('POST', { month })),
};
