import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { Pool } from './connection.ts';
import type { Category, CategoryTotal, EntryType, MonthSummary, MonthTotals, Transaction } from '../types.ts';
import { addMonths, monthRange } from '../utils/month.ts';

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
}

export interface TransactionFilter {
  month?: string;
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
         c.name AS categoryName, c.color AS categoryColor, t.date, t.notes
  FROM transactions t
  JOIN categories c ON c.id = t.category_id`;

const round = (n: number) => Math.round(n * 100) / 100;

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
         GROUP BY c.id ORDER BY c.type DESC, c.name`,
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
      if (filter.type) {
        where.push('t.type = ?');
        params.push(filter.type);
      }
      if (filter.categoryId) {
        where.push('t.category_id = ?');
        params.push(filter.categoryId);
      }
      if (filter.search) {
        where.push('(t.description LIKE ? OR t.notes LIKE ?)');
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
        'INSERT INTO transactions (description, amount, type, category_id, date, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [input.description, input.amount, type, input.categoryId, input.date, input.notes ?? null],
      );
      return (await getTransaction(result.insertId))!;
    },

    async updateTransaction(id: number, input: TransactionInput): Promise<Transaction | null> {
      if (!(await getTransaction(id))) return null;
      const type = await typeOfCategory(input.categoryId);
      await pool.query(
        'UPDATE transactions SET description = ?, amount = ?, type = ?, category_id = ?, date = ?, notes = ? WHERE id = ?',
        [input.description, input.amount, type, input.categoryId, input.date, input.notes ?? null, id],
      );
      return getTransaction(id);
    },

    async deleteTransaction(id: number): Promise<boolean> {
      const [result] = await pool.query<ResultSetHeader>('DELETE FROM transactions WHERE id = ?', [id]);
      return result.affectedRows > 0;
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
         ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
        [categoryId, month, amount],
      );
      return { categoryId, month, amount };
    },

    /** Repete no mês de destino os limites do mês de origem que ainda não existem lá. */
    async copyBudgets(fromMonth: string, toMonth: string): Promise<number> {
      const [result] = await pool.query<ResultSetHeader>(
        `INSERT IGNORE INTO budgets (category_id, month, amount)
         SELECT category_id, ?, amount FROM budgets WHERE month = ?`,
        [toMonth, fromMonth],
      );
      return result.affectedRows;
    },

    // ---------- Resumos ----------
    async monthSummary(month: string): Promise<MonthSummary> {
      const [start, end] = monthRange(month);
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT c.id AS categoryId, c.name, c.color, c.type,
                COALESCE(SUM(t.amount), 0) AS total, COUNT(t.id) AS count, b.amount AS budget
         FROM categories c
         LEFT JOIN transactions t ON t.category_id = c.id AND t.date >= ? AND t.date < ?
         LEFT JOIN budgets b ON b.category_id = c.id AND b.month = ?
         GROUP BY c.id, b.amount
         HAVING total > 0 OR budget IS NOT NULL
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
    async monthlyTotals(endMonth: string, months: number): Promise<MonthTotals[]> {
      const startMonth = addMonths(endMonth, -(months - 1));
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(date, '%Y-%m') AS month,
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
