import type { ResultSetHeader, RowDataPacket, Pool } from './connection.ts';
import type { Category, CategoryTotal, EntryType, MonthSummary, MonthTotals, Transaction } from '../types.ts';
import { addMonths, monthRange, todayBr } from '../utils/month.ts';
import { moveToTrash } from './extras.ts';

export interface CategoryInput {
  name: string;
  type: EntryType;
  color: string;
}

export interface TransactionInput {
  description: string;
  amount: number;
  categoryId: number;
  date: string;
  notes?: string | null;
  paymentMethod?: PaymentMethod | null;
  cardId?: number | null;
  accountId?: number | null;
}

export type PaymentMethod = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto';
export const PAYMENT_METHODS: PaymentMethod[] = ['pix', 'debito', 'credito', 'dinheiro', 'boleto'];

export interface PurchaseInput {
  description: string;
  totalAmount: number;
  installments: number;
  categoryId: number;
  date: string;
  /** Mês da primeira parcela: o mesmo da compra ou o seguinte (ex.: fatura já fechada). */
  firstCharge: 'same' | 'next';
  notes?: string | null;
  cardId?: number | null;
}

/** Divide o total em parcelas de centavos inteiros; a diferença do arredondamento fica na primeira. */
export function splitInstallments(total: number, count: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / count);
  const parts = Array.from({ length: count }, () => base);
  parts[0] += cents - base * count;
  return parts.map((c) => c / 100);
}

/** Mesma data em outro mês; se o dia não existir (ex.: 31), usa o último dia do mês. */
export function shiftDate(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

export interface RecurringInput {
  description: string;
  amount: number;
  categoryId: number;
  dayOfMonth: number;
  kind?: 'fixa' | 'assinatura';
}

export interface TransactionFilter {
  month?: string;
  date?: string;
  from?: string;
  to?: string;
  cardId?: number;
  type?: EntryType;
  categoryId?: number;
  search?: string;
  page?: number;
  limit?: number;
}

/** Erro de regra de negócio, devolvido ao cliente com o status indicado. */
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const TRANSACTION_SELECT = `
  SELECT t.id, t.description, t.amount, t.type, t.category_id AS categoryId,
         c.name AS categoryName, c.color AS categoryColor, t.date, t.notes,
         t.purchase_id AS purchaseId, t.installment_number AS installmentNumber, p.installments AS installmentTotal,
         t.payment_method AS paymentMethod, t.card_id AS cardId, k.name AS cardName,
         t.recurring_id AS recurringId, t.receipt_name AS receiptName,
         t.account_id AS accountId, a.name AS accountName, t.paid_at AS paidAt
  FROM transactions t
  JOIN categories c ON c.id = t.category_id
  LEFT JOIN purchases p ON p.id = t.purchase_id
  LEFT JOIN cards k ON k.id = t.card_id
  LEFT JOIN accounts a ON a.id = t.account_id`;

const round = (n: number) => Math.round(n * 100) / 100;
/** Data de hoje no horário de Brasília (AAAA-MM-DD). */
const brToday = todayBr;

export function createRepository(pool: Pool) {
  async function getCategory(id: number): Promise<Category | null> {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.id, c.name, c.type, c.color, COUNT(t.id) AS transactionCount
       FROM categories c LEFT JOIN transactions t ON t.category_id = c.id
       WHERE c.id = ? GROUP BY c.id`,
      [id],
    );
    return (rows[0] as Category) ?? null;
  }

  async function getTransaction(id: number): Promise<Transaction | null> {
    const [rows] = await pool.query<RowDataPacket[]>(`${TRANSACTION_SELECT} WHERE t.id = ?`, [id]);
    return (rows[0] as Transaction) ?? null;
  }

  /** O tipo do lançamento vem sempre da categoria, assim os dois nunca ficam diferentes. */
  async function typeOfCategory(categoryId: number): Promise<EntryType> {
    const category = await getCategory(categoryId);
    if (!category) throw new AppError(400, 'Categoria não encontrada');
    return category.type;
  }

  /** Cartão só faz sentido no crédito; escolher um cartão já marca a forma como crédito. */
  /** Forma de pagamento, cartão e conta. No crédito o dinheiro sai da conta só quando a fatura é paga. */
  function payment(input: { paymentMethod?: PaymentMethod | null; cardId?: number | null; accountId?: number | null }) {
    const cardId = input.cardId ?? null;
    const method = cardId ? 'credito' : (input.paymentMethod ?? null);
    return [method, method === 'credito' ? cardId : null, method === 'credito' ? null : (input.accountId ?? null)] as const;
  }

  async function monthTotals(month: string) {
    const [start, end] = monthRange(month);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense,
         COUNT(*) AS count
       FROM transactions WHERE date >= ? AND date < ?`,
      [start, end],
    );
    const { income, expense, count } = rows[0] as { income: number; expense: number; count: number };
    return { income: round(income), expense: round(expense), balance: round(income - expense), count };
  }

  return {
    // ---------- Categorias ----------
    async listCategories(): Promise<Category[]> {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT c.id, c.name, c.type, c.color, COUNT(t.id) AS transactionCount
         FROM categories c LEFT JOIN transactions t ON t.category_id = c.id
         GROUP BY c.id ORDER BY c.type, c.name`,
      );
      return rows as Category[];
    },

    getCategory,

    async createCategory(input: CategoryInput): Promise<Category> {
      try {
        const [result] = await pool.query<ResultSetHeader>(
          'INSERT INTO categories (name, type, color) VALUES (?, ?, ?)',
          [input.name, input.type, input.color],
        );
        return (await getCategory(result.insertId))!;
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw new AppError(409, 'Já existe uma categoria com esse nome');
        throw err;
      }
    },

    async updateCategory(id: number, input: CategoryInput): Promise<Category | null> {
      const current = await getCategory(id);
      if (!current) return null;
      if (current.type !== input.type && current.transactionCount > 0) {
        throw new AppError(409, 'Não dá para mudar o tipo de uma categoria que já tem lançamentos');
      }
      try {
        await pool.query('UPDATE categories SET name = ?, type = ?, color = ? WHERE id = ?', [
          input.name,
          input.type,
          input.color,
          id,
        ]);
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw new AppError(409, 'Já existe uma categoria com esse nome');
        throw err;
      }
      return getCategory(id);
    },

    async deleteCategory(id: number): Promise<boolean> {
      const current = await getCategory(id);
      if (!current) return false;
      if (current.transactionCount > 0) {
        throw new AppError(409, `A categoria tem ${current.transactionCount} lançamento(s). Mova ou apague os lançamentos antes.`);
      }
      await pool.query('DELETE FROM categories WHERE id = ?', [id]);
      return true;
    },

    // ---------- Lançamentos ----------
    async listTransactions(filter: TransactionFilter = {}) {
      const where: string[] = [];
      const params: unknown[] = [];
      if (filter.month) {
        where.push('t.date >= ? AND t.date < ?');
        params.push(...monthRange(filter.month));
      }
      if (filter.date) {
        where.push('t.date = ?');
        params.push(filter.date);
      }
      if (filter.from) {
        where.push('t.date >= ?');
        params.push(filter.from);
      }
      if (filter.to) {
        where.push('t.date <= ?');
        params.push(filter.to);
      }
      if (filter.cardId) {
        where.push('t.card_id = ?');
        params.push(filter.cardId);
      }
      if (filter.type) {
        where.push('t.type = ?');
        params.push(filter.type);
      }
      if (filter.categoryId) {
        where.push('t.category_id = ?');
        params.push(filter.categoryId);
      }
      if (filter.search) {
        where.push('(t.description ILIKE ? OR t.notes ILIKE ?)');
        const term = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
        params.push(term, term);
      }
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const limit = Math.min(filter.limit ?? 20, 100);
      const page = Math.max(filter.page ?? 1, 1);

      const [[countRow]] = await pool.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM transactions t ${clause}`,
        params,
      );
      const [rows] = await pool.query<RowDataPacket[]>(
        `${TRANSACTION_SELECT} ${clause} ORDER BY t.date DESC, t.id DESC LIMIT ? OFFSET ?`,
        [...params, limit, (page - 1) * limit],
      );
      return { items: rows as Transaction[], total: countRow.total as number, page, limit };
    },

    getTransaction,

    async createTransaction(input: TransactionInput): Promise<Transaction> {
      const type = await typeOfCategory(input.categoryId);
      const [result] = await pool.query<ResultSetHeader>(
        'INSERT INTO transactions (description, amount, type, category_id, date, notes, payment_method, card_id, account_id, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        // Despesa com data de hoje ou passada já nasce quitada; com data futura, fica a pagar.
        [input.description, input.amount, type, input.categoryId, input.date, input.notes ?? null, ...payment(input),
          type === 'expense' && input.date <= brToday() ? input.date : null],
      );
      return (await getTransaction(result.insertId))!;
    },

    /** Marca a despesa como quitada (na data dada ou hoje) ou, com null, volta para "a pagar". */
    async setPaid(id: number, paidAt: string | null): Promise<Transaction | null> {
      const t = await getTransaction(id);
      if (!t) return null;
      if (t.type !== 'expense') throw new AppError(400, 'Só despesas podem ser quitadas');
      await pool.query('UPDATE transactions SET paid_at = ? WHERE id = ?', [paidAt, id]);
      return getTransaction(id);
    },

    async updateTransaction(id: number, input: TransactionInput): Promise<Transaction | null> {
      if (!(await getTransaction(id))) return null;
      const type = await typeOfCategory(input.categoryId);
      await pool.query(
        'UPDATE transactions SET description = ?, amount = ?, type = ?, category_id = ?, date = ?, notes = ?, payment_method = ?, card_id = ?, account_id = ? WHERE id = ?',
        [input.description, input.amount, type, input.categoryId, input.date, input.notes ?? null, ...payment(input), id],
      );
      return getTransaction(id);
    },

    /** Cria a compra e um lançamento para cada parcela, tudo numa transação do banco. */
    async createPurchase(input: PurchaseInput) {
      if ((await typeOfCategory(input.categoryId)) !== 'expense') throw new AppError(400, 'Parcelamento só vale para despesas');
      const parts = splitInstallments(input.totalAmount, input.installments);
      if (parts.some((p) => p <= 0)) throw new AppError(400, 'Valor pequeno demais para tantas parcelas');
      const offset = input.firstCharge === 'next' ? 1 : 0;
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [result] = await conn.query<ResultSetHeader>(
          'INSERT INTO purchases (description, total_amount, installments, category_id, purchase_date) VALUES (?, ?, ?, ?, ?)',
          [input.description, input.totalAmount, input.installments, input.categoryId, input.date],
        );
        const purchaseId = result.insertId;
        for (let i = 0; i < parts.length; i++) {
          await conn.query(
            `INSERT INTO transactions (description, amount, type, category_id, date, notes, purchase_id, installment_number, payment_method, card_id)
             VALUES (?, ?, 'expense', ?, ?, ?, ?, ?, 'credito', ?)`,
            [input.description, parts[i], input.categoryId, shiftDate(input.date, i + offset), input.notes ?? null, purchaseId, i + 1, input.cardId ?? null],
          );
        }
        await conn.commit();
        const [rows] = await pool.query<RowDataPacket[]>(`${TRANSACTION_SELECT} WHERE t.purchase_id = ? ORDER BY t.installment_number`, [purchaseId]);
        return { purchaseId, installments: rows as Transaction[] };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },

    /** Apaga a compra parcelada inteira (todas as parcelas). */
    /** Apaga a compra parcelada; as parcelas vão para a lixeira. */
    async deletePurchase(id: number): Promise<boolean> {
      await moveToTrash(pool, 'purchase_id = ?', [id]);
      const [result] = await pool.query<ResultSetHeader>('DELETE FROM purchases WHERE id = ?', [id]);
      return result.affectedRows > 0;
    },

    /** Total de receitas e despesas de cada dia do mês (dias sem lançamento ficam de fora). */
    async dailyTotals(month: string) {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT date,
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
         FROM transactions WHERE date >= ? AND date < ? GROUP BY date ORDER BY date`,
        monthRange(month),
      );
      return (rows as { date: string; income: number; expense: number }[]).map((r) => ({ ...r, income: round(r.income), expense: round(r.expense) }));
    },

    /**
     * Parcelas a partir do mês informado: quanto já está comprometido em cada um dos próximos meses
     * e as compras que ainda têm parcelas a cobrar.
     */
    async installmentsOverview(month: string, months = 6) {
      const [start] = monthRange(month);
      const [end] = monthRange(addMonths(month, months));
      const [byMonth] = await pool.query<RowDataPacket[]>(
        `SELECT to_char(date, 'YYYY-MM') AS month, SUM(amount) AS total, COUNT(*) AS count
         FROM transactions WHERE purchase_id IS NOT NULL AND date >= ? AND date < ?
         GROUP BY month`,
        [start, end],
      );
      const totals = new Map((byMonth as { month: string; total: number; count: number }[]).map((r) => [r.month, r]));
      const [purchases] = await pool.query<RowDataPacket[]>(
        `SELECT p.id, p.description, p.total_amount AS totalAmount, p.installments, p.purchase_date AS purchaseDate,
                c.name AS categoryName, c.color AS categoryColor,
                SUM(CASE WHEN t.date < ? THEN 1 ELSE 0 END) AS charged,
                MIN(CASE WHEN t.date >= ? THEN t.date END) AS nextDate,
                MIN(CASE WHEN t.date >= ? THEN t.amount END) AS nextAmount,
                MAX(t.date) AS lastDate
         FROM purchases p
         JOIN categories c ON c.id = p.category_id
         JOIN transactions t ON t.purchase_id = p.id
         GROUP BY p.id, c.name, c.color
         HAVING MIN(CASE WHEN t.date >= ? THEN t.date END) IS NOT NULL
         ORDER BY "nextDate", p.id`,
        [start, start, start, start],
      );
      return {
        months: Array.from({ length: months }, (_, i) => {
          const m = addMonths(month, i);
          const row = totals.get(m);
          return { month: m, total: round(row?.total ?? 0), count: row?.count ?? 0 };
        }),
        purchases: (purchases as RowDataPacket[]).map((p) => ({
          id: p.id as number,
          description: p.description as string,
          totalAmount: p.totalAmount as number,
          installments: p.installments as number,
          purchaseDate: p.purchaseDate as string,
          categoryName: p.categoryName as string,
          categoryColor: p.categoryColor as string,
          charged: Number(p.charged),
          nextDate: p.nextDate as string,
          nextAmount: p.nextAmount as number,
          lastDate: p.lastDate as string,
        })),
      };
    },

    /** Contas fixas, dizendo para cada uma se já foi lançada no mês informado. */
    async listRecurring(month: string) {
      const [start, end] = monthRange(month);
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT r.id, r.description, r.amount, r.category_id AS categoryId, r.day_of_month AS dayOfMonth, r.kind, to_char(r.created_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS since,
                c.name AS categoryName, c.color AS categoryColor, c.type,
                (SELECT t.id FROM transactions t WHERE t.recurring_id = r.id AND t.date >= ? AND t.date < ? LIMIT 1) AS transactionId
         FROM recurring_bills r JOIN categories c ON c.id = r.category_id
         ORDER BY r.day_of_month, r.description`,
        [start, end],
      );
      const [y, m] = month.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      // Cadastrada depois do vencimento deste mês (ou num mês posterior): só começa a cobrar no próximo.
      return (rows as RowDataPacket[]).map(({ since, ...r }) => {
        const due = `${month}-${String(Math.min(r.dayOfMonth, last)).padStart(2, '0')}`;
        return { ...r, launched: r.transactionId !== null, startsLater: r.transactionId === null && due < since };
      }) as {
        id: number; description: string; amount: number; categoryId: number; dayOfMonth: number;
        categoryName: string; categoryColor: string; type: EntryType; transactionId: number | null; launched: boolean; kind: 'fixa' | 'assinatura'; startsLater: boolean;
      }[];
    },

    async createRecurring(input: RecurringInput) {
      await typeOfCategory(input.categoryId);
      const [r] = await pool.query<ResultSetHeader>(
        'INSERT INTO recurring_bills (description, amount, category_id, day_of_month, kind) VALUES (?, ?, ?, ?, ?)',
        [input.description, input.amount, input.categoryId, input.dayOfMonth, input.kind ?? 'fixa'],
      );
      return { id: r.insertId, ...input };
    },

    async updateRecurring(id: number, input: RecurringInput) {
      await typeOfCategory(input.categoryId);
      const [r] = await pool.query<ResultSetHeader>(
        'UPDATE recurring_bills SET description = ?, amount = ?, category_id = ?, day_of_month = ?, kind = ? WHERE id = ?',
        [input.description, input.amount, input.categoryId, input.dayOfMonth, input.kind ?? 'fixa', id],
      );
      return r.affectedRows > 0;
    },

    /** Apaga a conta fixa; os lançamentos já feitos continuam. */
    async deleteRecurring(id: number) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM recurring_bills WHERE id = ?', [id]);
      return r.affectedRows > 0;
    },

    /** Lança no mês as contas fixas que ainda não foram lançadas (todas ou só as indicadas). */
    /** paidOn: data em que foi paga de verdade ("Paguei" antes do vencimento entra com a data de hoje). */
    async launchRecurring(month: string, ids?: number[], accountId: number | null = null, paidOn?: string) {
      // Sem ids ("lançar pendentes"), pula as que ainda não começaram; com id, lança mesmo assim (ex.: já pagou este mês).
      const pending = (await this.listRecurring(month)).filter((r) => !r.launched && (ids ? ids.includes(r.id) : !r.startsLater));
      const [y, m] = month.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (const r of pending) {
        const due = `${month}-${String(Math.min(r.dayOfMonth, last)).padStart(2, '0')}`;
        const date = paidOn && paidOn < due ? paidOn : due;
        await pool.query(
          'INSERT INTO transactions (description, amount, type, category_id, date, recurring_id, account_id, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [r.description, r.amount, r.type, r.categoryId, date, r.id, accountId, r.type === 'expense' ? (paidOn ?? date) : null],
        );
      }
      return { launched: pending.length };
    },

    /** Manda o lançamento para a lixeira e devolve o id dele lá (para o "desfazer"). */
    async deleteTransaction(id: number): Promise<number | null> {
      const [trashId] = await moveToTrash(pool, 'id = ?', [id]);
      return trashId ?? null;
    },

    // ---------- Orçamentos ----------
    /** Define o limite de uma categoria de despesa no mês. Valor zero remove o limite. */
    async setBudget(categoryId: number, month: string, amount: number) {
      if ((await typeOfCategory(categoryId)) !== 'expense') {
        throw new AppError(400, 'Limite só vale para categorias de despesa');
      }
      if (amount <= 0) {
        await pool.query('DELETE FROM budgets WHERE category_id = ? AND month = ?', [categoryId, month]);
        return null;
      }
      await pool.query(
        `INSERT INTO budgets (category_id, month, amount) VALUES (?, ?, ?)
         ON CONFLICT (category_id, month) DO UPDATE SET amount = EXCLUDED.amount`,
        [categoryId, month, amount],
      );
      return { categoryId, month, amount };
    },

    /** Repete no mês de destino os limites do mês de origem que ainda não existem lá. */
    async copyBudgets(fromMonth: string, toMonth: string): Promise<number> {
      const [result] = await pool.query<ResultSetHeader>(
        `INSERT INTO budgets (category_id, month, amount)
         SELECT category_id, ?, amount FROM budgets WHERE month = ?
         ON CONFLICT (category_id, month) DO NOTHING RETURNING id`,
        [toMonth, fromMonth],
      );
      return result.affectedRows;
    },

    // ---------- Resumos ----------
    /** Gastos da semana (segunda até o dia dado) comparados com o mesmo trecho da semana anterior. */
    async weekSummary(day: string) {
      const d = new Date(`${day}T00:00:00Z`);
      const back = (d.getUTCDay() + 6) % 7; // dias desde segunda
      const shift = (n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);
      const start = shift(-back), prevStart = shift(-back - 7), prevEnd = shift(-7);
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT c.id AS categoryId, c.name, c.color, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
         GROUP BY c.id, c.name, c.color ORDER BY total DESC`,
        [start, day],
      );
      const [[prev]] = await pool.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE type = 'expense' AND date >= ? AND date <= ?`,
        [prevStart, prevEnd],
      );
      const byCategory = rows.map((r) => ({ categoryId: r.categoryId, name: r.name, color: r.color, total: round(Number(r.total)), count: Number(r.count) }));
      const total = round(byCategory.reduce((s, c) => s + c.total, 0));
      return { from: start, to: day, total, count: byCategory.reduce((s, c) => s + c.count, 0), previous: round(Number(prev.total)), byCategory };
    },

    async monthSummary(month: string): Promise<MonthSummary> {
      const [start, end] = monthRange(month);
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT c.id AS categoryId, c.name, c.color, c.type,
                COALESCE(SUM(t.amount), 0) AS total, COUNT(t.id) AS count, b.amount AS budget
         FROM categories c
         LEFT JOIN transactions t ON t.category_id = c.id AND t.date >= ? AND t.date < ?
         LEFT JOIN budgets b ON b.category_id = c.id AND b.month = ?
         GROUP BY c.id, b.amount
         HAVING COALESCE(SUM(t.amount), 0) > 0 OR b.amount IS NOT NULL
         ORDER BY total DESC`,
        [start, end, month],
      );
      const current = await monthTotals(month);
      const prev = await monthTotals(addMonths(month, -1));
      return {
        month,
        ...current,
        previous: { income: prev.income, expense: prev.expense, balance: prev.balance },
        byCategory: (rows as CategoryTotal[]).map((r) => ({ ...r, total: round(r.total) })),
      };
    },

    /** Receitas e despesas de cada mês, terminando em `endMonth`. Meses sem lançamento vêm zerados. */
    /** Gasto de cada categoria mês a mês, para ver o que subiu ou caiu. */
    async categoryTrend(endMonth: string, months: number) {
      const startMonth = addMonths(endMonth, -(months - 1));
      const list = Array.from({ length: months }, (_, i) => addMonths(startMonth, i));
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT c.id AS categoryId, c.name, c.color, to_char(t.date, 'YYYY-MM') AS month, SUM(t.amount) AS total
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND t.date >= ? AND t.date < ?
         GROUP BY c.id, c.name, c.color, month`,
        [monthRange(startMonth)[0], monthRange(endMonth)[1]],
      );
      const map = new Map<number, { categoryId: number; name: string; color: string; totals: number[] }>();
      for (const r of rows) {
        const id = Number(r.categoryId);
        if (!map.has(id)) map.set(id, { categoryId: id, name: r.name, color: r.color, totals: list.map(() => 0) });
        map.get(id)!.totals[list.indexOf(r.month)] = round(Number(r.total));
      }
      const categories = [...map.values()].sort((a, b) => b.totals.reduce((s, v) => s + v, 0) - a.totals.reduce((s, v) => s + v, 0));
      return { months: list, categories };
    },

    async monthlyTotals(endMonth: string, months: number): Promise<MonthTotals[]> {
      const startMonth = addMonths(endMonth, -(months - 1));
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT to_char(date, 'YYYY-MM') AS month,
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) AS income,
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) AS expense
         FROM transactions
         WHERE date >= ? AND date < ?
         GROUP BY month`,
        [monthRange(startMonth)[0], monthRange(endMonth)[1]],
      );
      const byMonth = new Map((rows as MonthTotals[]).map((r) => [r.month, r]));
      return Array.from({ length: months }, (_, i) => {
        const month = addMonths(startMonth, i);
        const row = byMonth.get(month);
        return { month, income: round(row?.income ?? 0), expense: round(row?.expense ?? 0) };
      });
    },
  };
}

export type Repository = ReturnType<typeof createRepository>;
