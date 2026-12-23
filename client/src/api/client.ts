import type { WeekSummary, Account, AccountInput, UpcomingItem, BulkItem, Card, CardInput, Goal, GoalInput, Suggestion, TrashItem, Category, CategoryInput, DayTotal, RecurringBill, RecurringInput, Filters, InstallmentsOverview, PurchaseInput, MonthSummary, MonthTotals, Transaction, TransactionInput, TransactionPage } from '../types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (response.status === 401 && !path.startsWith('/login')) window.dispatchEvent(new Event('financas:auth'));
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
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.cardId) params.set('cardId', String(filters.cardId));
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
  deleteTransaction: (id: number) => request<{ trashId: number }>(`/transactions/${id}`, { method: 'DELETE' }),
  receiptUrl: (id: number) => `/api/transactions/${id}/receipt`,
  uploadReceipt: (id: number, data: { name: string; mime: string; data: string }) => request<unknown>(`/transactions/${id}/receipt`, json('PUT', data)),
  deleteReceipt: (id: number) => request<void>(`/transactions/${id}/receipt`, { method: 'DELETE' }),
  bulk: (items: BulkItem[], accountId: number | null = null) => request<{ created: number }>('/transactions/bulk', json('POST', { items, accountId })),
  suggest: (q: string) => request<Suggestion[]>(`/suggest?q=${encodeURIComponent(q)}`),

  accounts: () => request<Account[]>('/accounts'),
  saveAccount: (id: number | null, data: AccountInput) => request<{ id: number }>(id ? `/accounts/${id}` : '/accounts', json(id ? 'PUT' : 'POST', data)),
  deleteAccount: (id: number) => request<void>(`/accounts/${id}`, { method: 'DELETE' }),
  adjustAccount: (id: number, balance: number) => request<{ diff: number }>(`/accounts/${id}/adjust`, json('POST', { balance })),
  upcoming: (days = 7) => request<UpcomingItem[]>(`/upcoming?days=${days}`),
  payInvoice: (cardId: number, month: string, accountId: number | null) => request<{ amount: number }>(`/cards/${cardId}/pay`, json('POST', { month, accountId })),
  unpayInvoice: (cardId: number, month: string) => request<void>(`/cards/${cardId}/pay?month=${month}`, { method: 'DELETE' }),
  payRecurring: (id: number, month: string, accountId: number | null) => request<{ launched: number }>(`/recurring/${id}/pay`, json('POST', { month, accountId })),

  cards: (month: string) => request<Card[]>(`/cards?month=${month}`),
  saveCard: (id: number | null, data: CardInput) => request<{ id: number }>(id ? `/cards/${id}` : '/cards', json(id ? 'PUT' : 'POST', data)),
  deleteCard: (id: number) => request<void>(`/cards/${id}`, { method: 'DELETE' }),

  goals: () => request<Goal[]>('/goals'),
  saveGoal: (id: number | null, data: GoalInput) => request<{ id: number }>(id ? `/goals/${id}` : '/goals', json(id ? 'PUT' : 'POST', data)),
  deleteGoal: (id: number) => request<void>(`/goals/${id}`, { method: 'DELETE' }),
  deposit: (goalId: number, amount: number, date: string) => request<unknown>(`/goals/${goalId}/deposits`, json('POST', { amount, date })),
  deleteDeposit: (id: number) => request<void>(`/deposits/${id}`, { method: 'DELETE' }),

  trash: () => request<TrashItem[]>('/trash'),
  restore: (id: number) => request<unknown>(`/trash/${id}/restore`, json('POST', {})),
  deleteForever: (id: number) => request<void>(`/trash/${id}`, { method: 'DELETE' }),
  emptyTrash: () => request<{ removed: number }>('/trash', { method: 'DELETE' }),

  backupUrl: '/api/backup',
  restoreBackup: (data: unknown) => request<{ restored: number }>('/backup', json('POST', data)),
  loadDemo: () => request<{ created: number }>('/demo', json('POST', {})),
  reset: () => request<unknown>('/reset', json('POST', { confirm: 'APAGAR' })),

  session: () =>
    request<{ required: boolean; authenticated: boolean; google?: boolean; password?: boolean; user?: { email: string; name: string | null; picture: string | null } | null }>('/session'),
  me: () => request<{ user: { email: string; name: string | null } | null; mcpPath: string | null }>('/me'),
  login: (password: string) => request<unknown>('/login', json('POST', { password })),
  logout: () => request<void>('/logout', { method: 'POST' }),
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
  setPaid: (id: number, date?: string) => request<Transaction>(`/transactions/${id}/paid`, json('POST', date ? { date } : {})),
  unsetPaid: (id: number) => request<Transaction>(`/transactions/${id}/paid`, { method: 'DELETE' }),
  summary: (month: string) => request<MonthSummary>(`/summary?month=${month}`),
  week: (date?: string) => request<WeekSummary>(`/summary/week${date ? `?date=${date}` : ''}`),
  trend: (end: string, months = 6) =>
    request<{ months: string[]; categories: { categoryId: number; name: string; color: string; totals: number[] }[] }>(`/summary/trend?end=${end}&months=${months}`),
  monthly: (end: string, months = 12) => request<MonthTotals[]>(`/summary/monthly?end=${end}&months=${months}`),
  setBudget: (categoryId: number, month: string, amount: number) => request<unknown>('/budgets', json('PUT', { categoryId, month, amount })),
  copyBudgets: (month: string) => request<{ copied: number }>('/budgets/copy', json('POST', { month })),
};
