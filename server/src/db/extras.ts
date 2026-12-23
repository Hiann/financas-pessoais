import type { PoolConnection, ResultSetHeader, RowDataPacket, Pool } from './connection.ts';
import { removeReceipt } from '../utils/receipts.ts';
import { addMonths } from '../utils/month.ts';

type Db = Pool | PoolConnection;
const round = (n: number) => Math.round(n * 100) / 100;
const pad = (n: number) => String(n).padStart(2, '0');

export class ExtrasError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Copia os lançamentos para a lixeira e apaga da tabela principal. Devolve os ids na lixeira. */
export async function moveToTrash(db: Db, where: string, params: unknown[]): Promise<number[]> {
  const [rows] = await db.query<RowDataPacket[]>(`SELECT * FROM transactions WHERE ${where}`, params);
  const ids: number[] = [];
  for (const row of rows) {
    const [r] = await db.query<ResultSetHeader>('INSERT INTO trash (transaction_id, data) VALUES (?, ?)', [row.id, JSON.stringify(row)]);
    ids.push(r.insertId);
    await db.query('DELETE FROM transactions WHERE id = ?', [row.id]);
  }
  return ids;
}

/** Depois de inserir linhas com id definido, acerta o contador para o próximo id não repetir. */
async function resetSequence(db: Db, table: string) {
  await db.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 0) + 1, false)`);
}

/** Dia do mês limitado ao último dia daquele mês (ex.: dia 31 em fevereiro vira 28). */
function dayIn(month: string, day: number) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${pad(Math.min(day, last))}`;
}

const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Período de compras que cai na fatura do mês: do dia seguinte ao fechamento anterior até o fechamento. */
export function invoicePeriod(month: string, closingDay: number, dueDay: number) {
  const closing = dayIn(month, closingDay);
  const from = nextDay(dayIn(addMonths(month, -1), closingDay));
  const dueMonth = dueDay > closingDay ? month : addMonths(month, 1);
  return { from, to: closing, closing, due: dayIn(dueMonth, dueDay) };
}

export interface CardInput {
  name: string;
  closingDay: number;
  dueDay: number;
  color: string;
  creditLimit: number | null;
}
export interface GoalInput {
  name: string;
  targetAmount: number;
  deadline: string | null;
  color: string;
}
export interface BulkItem {
  description: string;
  amount: number;
  categoryId: number;
  date: string;
  notes?: string | null;
}

const BACKUP_TABLES = ['categories', 'accounts', 'cards', 'invoice_payments', 'purchases', 'recurring_bills', 'transactions', 'budgets', 'goals', 'goal_deposits', 'trash'] as const;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export function createExtras(pool: Pool) {
  return {
    // ---------- Cartões ----------
    async listCards(month: string) {
      const [cards] = await pool.query<RowDataPacket[]>(
        'SELECT id, name, closing_day AS closingDay, due_day AS dueDay, color, credit_limit AS creditLimit FROM cards ORDER BY name',
      );
      const today = new Date().toISOString().slice(0, 10);
      const result = [];
      for (const c of cards) {
        const period = invoicePeriod(month, c.closingDay, c.dueDay);
        const [[sum]] = await pool.query<RowDataPacket[]>(
          'SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS count FROM transactions WHERE card_id = ? AND date >= ? AND date <= ?',
          [c.id, period.from, period.to],
        );
        // Próximas faturas: quanto já está comprometido (parcelas futuras).
        const upcoming = [];
        for (let i = 1; i <= 3; i++) {
          const p = invoicePeriod(addMonths(month, i), c.closingDay, c.dueDay);
          const [[u]] = await pool.query<RowDataPacket[]>(
            'SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE card_id = ? AND date >= ? AND date <= ?',
            [c.id, p.from, p.to],
          );
          upcoming.push({ month: addMonths(month, i), total: round(u.total) });
        }
        const [[paid]] = await pool.query<RowDataPacket[]>(
          'SELECT p.paid_at AS paidAt, p.amount, a.name AS accountName FROM invoice_payments p LEFT JOIN accounts a ON a.id = p.account_id WHERE p.card_id = ? AND p.month = ?',
          [c.id, month],
        );
        result.push({
          ...c,
          invoice: { ...period, total: round(sum.total), count: sum.count, status: paid ? 'paga' : today > period.closing ? 'fechada' : 'aberta', paid: paid ?? null },
          upcoming,
        });
      }
      return result;
    },

    async saveCard(id: number | null, input: CardInput) {
      try {
        if (id) {
          const [r] = await pool.query<ResultSetHeader>(
            'UPDATE cards SET name = ?, closing_day = ?, due_day = ?, color = ?, credit_limit = ? WHERE id = ?',
            [input.name, input.closingDay, input.dueDay, input.color, input.creditLimit, id],
          );
          if (!r.affectedRows) throw new ExtrasError(404, 'Cartão não encontrado');
          return id;
        }
        const [r] = await pool.query<ResultSetHeader>(
          'INSERT INTO cards (name, closing_day, due_day, color, credit_limit) VALUES (?, ?, ?, ?, ?)',
          [input.name, input.closingDay, input.dueDay, input.color, input.creditLimit],
        );
        return r.insertId;
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw new ExtrasError(409, 'Já existe um cartão com esse nome');
        throw err;
      }
    },

    async deleteCard(id: number) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM cards WHERE id = ?', [id]);
      return r.affectedRows > 0;
    },

    // ---------- Metas ----------
    async listGoals() {
      const [goals] = await pool.query<RowDataPacket[]>(
        `SELECT g.id, g.name, g.target_amount AS targetAmount, g.deadline, g.color,
                COALESCE(SUM(d.amount), 0) AS saved
         FROM goals g LEFT JOIN goal_deposits d ON d.goal_id = g.id
         GROUP BY g.id ORDER BY g.deadline IS NULL, g.deadline, g.id`,
      );
      const [deposits] = await pool.query<RowDataPacket[]>(
        'SELECT id, goal_id AS goalId, amount, date FROM goal_deposits ORDER BY date DESC, id DESC',
      );
      const now = new Date();
      const thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
      return goals.map((g) => {
        const saved = round(g.saved);
        const remaining = round(Math.max(0, g.targetAmount - saved));
        let monthsLeft: number | null = null;
        if (g.deadline) {
          const [y, m] = (g.deadline as string).split('-').map(Number);
          const [ty, tm] = thisMonth.split('-').map(Number);
          monthsLeft = Math.max(1, (y - ty) * 12 + (m - tm) + 1);
        }
        return {
          id: g.id as number,
          name: g.name as string,
          targetAmount: g.targetAmount as number,
          deadline: g.deadline as string | null,
          color: g.color as string,
          saved,
          remaining,
          monthsLeft,
          perMonth: monthsLeft ? round(remaining / monthsLeft) : null,
          deposits: deposits.filter((d) => d.goalId === g.id).slice(0, 6),
        };
      });
    },

    async saveGoal(id: number | null, input: GoalInput) {
      if (id) {
        const [r] = await pool.query<ResultSetHeader>(
          'UPDATE goals SET name = ?, target_amount = ?, deadline = ?, color = ? WHERE id = ?',
          [input.name, input.targetAmount, input.deadline, input.color, id],
        );
        if (!r.affectedRows) throw new ExtrasError(404, 'Meta não encontrada');
        return id;
      }
      const [r] = await pool.query<ResultSetHeader>(
        'INSERT INTO goals (name, target_amount, deadline, color) VALUES (?, ?, ?, ?)',
        [input.name, input.targetAmount, input.deadline, input.color],
      );
      return r.insertId;
    },

    async deleteGoal(id: number) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM goals WHERE id = ?', [id]);
      return r.affectedRows > 0;
    },

    /** Guarda (valor positivo) ou retira (negativo) dinheiro de uma meta. Não deixa o saldo ficar negativo. */
    async addDeposit(goalId: number, amount: number, date: string) {
      const [[g]] = await pool.query<RowDataPacket[]>(
        'SELECT g.id, COALESCE(SUM(d.amount), 0) AS saved FROM goals g LEFT JOIN goal_deposits d ON d.goal_id = g.id WHERE g.id = ? GROUP BY g.id',
        [goalId],
      );
      if (!g) throw new ExtrasError(404, 'Meta não encontrada');
      if (g.saved + amount < 0) throw new ExtrasError(400, 'Não dá para retirar mais do que está guardado');
      await pool.query('INSERT INTO goal_deposits (goal_id, amount, date) VALUES (?, ?, ?)', [goalId, amount, date]);
    },

    async deleteDeposit(id: number) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM goal_deposits WHERE id = ?', [id]);
      return r.affectedRows > 0;
    },

    // ---------- Lixeira ----------
    /** Lista a lixeira, apagando de vez o que está lá há mais de 30 dias. */
    async listTrash() {
      const [old] = await pool.query<RowDataPacket[]>("SELECT id, data FROM trash WHERE deleted_at < NOW() - INTERVAL '30 days'");
      for (const o of old) await this.deleteForever(o.id);
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT id, data, deleted_at AS deletedAt FROM trash ORDER BY deleted_at DESC, id DESC LIMIT 300',
      );
      const [cats] = await pool.query<RowDataPacket[]>('SELECT id, name, color FROM categories');
      return rows.map((r) => {
        const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
        const c = cats.find((x) => x.id === d.category_id);
        return {
          id: r.id as number,
          deletedAt: r.deletedAt as Date,
          description: d.description as string,
          amount: Number(d.amount),
          type: d.type as string,
          date: String(d.date).slice(0, 10),
          categoryName: (c?.name as string) ?? 'Categoria apagada',
          categoryColor: (c?.color as string) ?? '#94a3b8',
        };
      });
    },

    /** Devolve o lançamento da lixeira para a lista, com o mesmo id. */
    async restore(trashId: number) {
      const [[row]] = await pool.query<RowDataPacket[]>('SELECT data FROM trash WHERE id = ?', [trashId]);
      if (!row) throw new ExtrasError(404, 'Item não está mais na lixeira');
      const d = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
      const exists = async (table: string, id: unknown) => {
        if (!id) return null;
        const [[r]] = await pool.query<RowDataPacket[]>(`SELECT id FROM ${table} WHERE id = ?`, [id]);
        return r ? id : null;
      };
      if (!(await exists('categories', d.category_id))) throw new ExtrasError(409, 'A categoria deste lançamento foi apagada. Crie a categoria de novo para restaurar.');
      const purchaseId = await exists('purchases', d.purchase_id);
      const [[taken]] = await pool.query<RowDataPacket[]>('SELECT id FROM transactions WHERE id = ?', [d.id]);
      await pool.query(
        `INSERT INTO transactions (${taken ? '' : 'id, '}description, amount, type, category_id, date, notes, payment_method, card_id,
           purchase_id, installment_number, recurring_id, receipt_file, receipt_name, receipt_mime, account_id)
         VALUES (${taken ? '' : '?, '}?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ...(taken ? [] : [d.id]),
          d.description, d.amount, d.type, d.category_id, String(d.date).slice(0, 10), d.notes, d.payment_method ?? null,
          await exists('cards', d.card_id), purchaseId, purchaseId ? d.installment_number : null,
          await exists('recurring_bills', d.recurring_id), d.receipt_file ?? null, d.receipt_name ?? null, d.receipt_mime ?? null,
          await exists('accounts', d.account_id),
        ],
      );
      if (!taken) await resetSequence(pool, 'transactions');
      await pool.query('DELETE FROM trash WHERE id = ?', [trashId]);
    },

    async deleteForever(trashId: number) {
      const [[row]] = await pool.query<RowDataPacket[]>('SELECT data FROM trash WHERE id = ?', [trashId]);
      if (!row) return false;
      const d = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
      await removeReceipt(pool, d.receipt_file);
      await pool.query('DELETE FROM trash WHERE id = ?', [trashId]);
      return true;
    },

    async emptyTrash() {
      const [rows] = await pool.query<RowDataPacket[]>('SELECT id FROM trash');
      for (const r of rows) await this.deleteForever(r.id);
      return rows.length;
    },

    // ---------- Comprovantes ----------
    async getReceipt(transactionId: number) {
      const [[r]] = await pool.query<RowDataPacket[]>(
        'SELECT receipt_file AS file, receipt_name AS name, receipt_mime AS mime FROM transactions WHERE id = ?',
        [transactionId],
      );
      return r as { file: string | null; name: string | null; mime: string | null } | undefined;
    },

    /** Grava (ou tira, com file null) o comprovante e apaga o arquivo antigo. */
    async setReceipt(transactionId: number, file: string | null, name: string | null, mime: string | null) {
      const current = await this.getReceipt(transactionId);
      if (!current) throw new ExtrasError(404, 'Lançamento não encontrado');
      await pool.query('UPDATE transactions SET receipt_file = ?, receipt_name = ?, receipt_mime = ? WHERE id = ?', [file, name, mime, transactionId]);
      if (current.file && current.file !== file) await removeReceipt(pool, current.file);
    },

    // ---------- Sugestões (lançamento rápido) ----------
    /** Descrições parecidas já usadas, com a categoria mais comum e o último valor. */
    async suggest(text: string) {
      const term = text.trim().replace(/[\\%_]/g, '\\$&');
      if (!term) return [];
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT t.description, t.category_id AS categoryId, COUNT(*) AS uses, MAX(t.date) AS lastDate,
                (SELECT t2.amount FROM transactions t2 WHERE t2.description = t.description ORDER BY t2.date DESC, t2.id DESC LIMIT 1) AS lastAmount,
                (t.description ILIKE ?) AS startsWith
         FROM transactions t
         WHERE t.description ILIKE ?
         GROUP BY t.description, t.category_id
         ORDER BY "startsWith" DESC, uses DESC, "lastDate" DESC
         LIMIT 6`,
        [`${term}%`, `%${term}%`],
      );
      return rows.map((r) => ({
        description: r.description as string,
        categoryId: r.categoryId as number,
        uses: r.uses as number,
        lastAmount: r.lastAmount as number,
      }));
    },

    // ---------- Importação ----------
    async bulkInsert(items: BulkItem[], accountId: number | null = null) {
      const [cats] = await pool.query<RowDataPacket[]>('SELECT id, type FROM categories');
      const types = new Map(cats.map((c) => [c.id as number, c.type as string]));
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        for (const it of items) {
          const type = types.get(it.categoryId);
          if (!type) throw new ExtrasError(400, `Categoria ${it.categoryId} não existe`);
          await conn.query(
            'INSERT INTO transactions (description, amount, type, category_id, date, notes, account_id, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            // Extrato do banco: o que saiu já foi pago.
            [it.description, it.amount, type, it.categoryId, it.date, it.notes ?? null, accountId, type === 'expense' ? it.date : null],
          );
        }
        await conn.commit();
        return items.length;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },

    // ---------- Backup ----------
    async exportAll() {
      const data: Record<string, unknown[]> = {};
      for (const table of BACKUP_TABLES) {
        const [rows] = await pool.query<RowDataPacket[]>(`SELECT * FROM ${table}`);
        data[table] = rows;
      }
      return { app: 'financas-pessoais', version: 1, exportedAt: new Date().toISOString(), data };
    },

    /** Substitui todos os dados pelos do backup, numa transação só: se algo falhar, nada muda. */
    async importAll(backup: { app?: string; version?: number; data?: Record<string, Record<string, unknown>[]> }) {
      if (backup.app !== 'financas-pessoais' || backup.version !== 1 || !backup.data) {
        throw new ExtrasError(400, 'Arquivo de backup inválido');
      }
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        for (const table of [...BACKUP_TABLES].reverse()) await conn.query(`DELETE FROM ${table}`);
        let total = 0;
        for (const table of BACKUP_TABLES) {
          const rows = backup.data[table] ?? [];
          if (!Array.isArray(rows)) throw new ExtrasError(400, `Tabela ${table} inválida no backup`);
          const [cols] = await conn.query<RowDataPacket[]>('SELECT column_name AS name FROM information_schema.columns WHERE table_name = ?', [table]);
          const allowed = new Set(cols.map((c) => c.name as string));
          for (const row of rows) {
            const keys = Object.keys(row).filter((k) => allowed.has(k));
            if (!keys.length) continue;
            const values = keys.map((k) => {
              const v = row[k];
              if (typeof v === 'string' && ISO_DATETIME.test(v)) return v.replace('T', ' ').replace('Z', '');
              if (v !== null && typeof v === 'object') return JSON.stringify(v);
              return v;
            });
            await conn.query(`INSERT INTO ${table} (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (?)`, [values]);
            total++;
          }
          await resetSequence(conn, table);
        }
        await conn.commit();
        return total;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
  };
}

export type Extras = ReturnType<typeof createExtras>;
