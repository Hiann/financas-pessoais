import type { ResultSetHeader, RowDataPacket, Pool } from './connection.ts';
import { ExtrasError, invoicePeriod } from './extras.ts';
import { addMonths, todayBr } from '../utils/month.ts';

export interface AccountInput {
  name: string;
  kind: 'conta' | 'poupanca' | 'dinheiro';
  color: string;
  initialBalance: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const todayIso = todayBr;

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

function dayInMonth(month: string, day: number) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

export type UpcomingItem =
  | { kind: 'recurring'; id: number; month: string; date: string; description: string; amount: number; type: 'income' | 'expense'; categoryName: string; categoryColor: string }
  | { kind: 'invoice'; id: number; month: string; date: string; description: string; amount: number; type: 'expense'; color: string }
  | { kind: 'scheduled'; id: number; month: string; date: string; description: string; amount: number; type: 'income' | 'expense'; categoryName: string; categoryColor: string };

/** Contas com saldo real, pagamento de faturas e a lista do que vence nos próximos dias. */
export function createAccounts(pool: Pool) {
  return {
    /** Saldo = saldo inicial + entradas − saídas até hoje (compras no crédito não contam) − faturas pagas. */
    async listAccounts() {
      const today = todayIso();
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT a.id, a.name, a.kind, a.color, a.initial_balance AS initialBalance,
           a.initial_balance
           + COALESCE((SELECT SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END)
                       FROM transactions t WHERE t.account_id = a.id AND t.date <= ?), 0)
           - COALESCE((SELECT SUM(p.amount) FROM invoice_payments p WHERE p.account_id = a.id), 0) AS balance,
           (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id) AS count
         FROM accounts a ORDER BY a.id`,
        [today],
      );
      return rows.map((r) => ({ ...r, balance: round(Number(r.balance)) })) as {
        id: number; name: string; kind: string; color: string; initialBalance: number; balance: number; count: number;
      }[];
    },

    async saveAccount(id: number | null, input: AccountInput) {
      try {
        if (id) {
          const [r] = await pool.query<ResultSetHeader>(
            'UPDATE accounts SET name = ?, kind = ?, color = ?, initial_balance = ? WHERE id = ?',
            [input.name, input.kind, input.color, input.initialBalance, id],
          );
          if (!r.affectedRows) throw new ExtrasError(404, 'Conta não encontrada');
          return id;
        }
        const [r] = await pool.query<ResultSetHeader>(
          'INSERT INTO accounts (name, kind, color, initial_balance) VALUES (?, ?, ?, ?)',
          [input.name, input.kind, input.color, input.initialBalance],
        );
        return r.insertId;
      } catch (err) {
        if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw new ExtrasError(409, 'Já existe uma conta com esse nome');
        throw err;
      }
    },

    async deleteAccount(id: number) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM accounts WHERE id = ?', [id]);
      return r.affectedRows > 0;
    },

    /** "O saldo no banco é X": ajusta o saldo inicial para a conta bater com o valor real. */
    async adjustBalance(id: number, balance: number) {
      const current = (await this.listAccounts()).find((a) => a.id === id);
      if (!current) throw new ExtrasError(404, 'Conta não encontrada');
      const diff = round(balance - current.balance);
      await pool.query('UPDATE accounts SET initial_balance = initial_balance + ? WHERE id = ?', [diff, id]);
      return { diff };
    },

    async payInvoice(cardId: number, month: string, accountId: number | null) {
      const [[card]] = await pool.query<RowDataPacket[]>('SELECT closing_day AS closingDay, due_day AS dueDay FROM cards WHERE id = ?', [cardId]);
      if (!card) throw new ExtrasError(404, 'Cartão não encontrado');
      const p = invoicePeriod(month, card.closingDay, card.dueDay);
      const [[sum]] = await pool.query<RowDataPacket[]>(
        'SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE card_id = ? AND date >= ? AND date <= ?',
        [cardId, p.from, p.to],
      );
      if (Number(sum.total) <= 0) throw new ExtrasError(400, 'Essa fatura está zerada');
      await pool.query(
        `INSERT INTO invoice_payments (card_id, month, account_id, amount, paid_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (card_id, month) DO UPDATE SET account_id = EXCLUDED.account_id, amount = EXCLUDED.amount, paid_at = EXCLUDED.paid_at`,
        [cardId, month, accountId, sum.total, todayIso()],
      );
      return { amount: round(Number(sum.total)) };
    },

    async unpayInvoice(cardId: number, month: string) {
      const [r] = await pool.query<ResultSetHeader>('DELETE FROM invoice_payments WHERE card_id = ? AND month = ?', [cardId, month]);
      return r.affectedRows > 0;
    },

    /** O que vence entre hoje e daqui a N dias (e o que ficou atrasado no mês): contas fixas, faturas e lançamentos agendados. */
    async upcoming(days: number): Promise<UpcomingItem[]> {
      const today = todayIso();
      const until = addDays(today, days);
      const from = `${today.slice(0, 7)}-01`;
      const months = [today.slice(0, 7)];
      if (until.slice(0, 7) !== months[0]) months.push(until.slice(0, 7));
      const items: UpcomingItem[] = [];

      const [bills] = await pool.query<RowDataPacket[]>(
        `SELECT r.id, r.description, r.amount, r.day_of_month AS day, c.type, c.name AS categoryName, c.color AS categoryColor,
                to_char(r.created_at AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS since
         FROM recurring_bills r JOIN categories c ON c.id = r.category_id`,
      );
      for (const month of months) {
        const [launched] = await pool.query<RowDataPacket[]>(
          'SELECT DISTINCT recurring_id AS id FROM transactions WHERE recurring_id IS NOT NULL AND date >= ? AND date < ?',
          [`${month}-01`, `${addMonths(month, 1)}-01`],
        );
        const done = new Set(launched.map((l) => l.id));
        for (const b of bills) {
          const date = dayInMonth(month, b.day);
          // Vencimento anterior ao cadastro não conta como atrasado: a conta começa no mês seguinte.
          if (done.has(b.id) || date < from || date > until || date < b.since) continue;
          items.push({ kind: 'recurring', id: b.id, month, date, description: b.description, amount: Number(b.amount), type: b.type, categoryName: b.categoryName, categoryColor: b.categoryColor });
        }
      }

      const [cards] = await pool.query<RowDataPacket[]>('SELECT id, name, color, closing_day AS closingDay, due_day AS dueDay FROM cards');
      for (const c of cards) {
        for (const month of [addMonths(months[0], -1), ...months]) {
          const p = invoicePeriod(month, c.closingDay, c.dueDay);
          if (p.due < from || p.due > until) continue;
          const [[paid]] = await pool.query<RowDataPacket[]>('SELECT id FROM invoice_payments WHERE card_id = ? AND month = ?', [c.id, month]);
          if (paid) continue;
          const [[sum]] = await pool.query<RowDataPacket[]>(
            'SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE card_id = ? AND date >= ? AND date <= ?',
            [c.id, p.from, p.to],
          );
          if (Number(sum.total) > 0) items.push({ kind: 'invoice', id: c.id, month, date: p.due, description: `Fatura ${c.name}`, amount: round(Number(sum.total)), type: 'expense', color: c.color });
        }
      }

      // Fora do cartão: despesas ainda não quitadas (inclusive atrasadas) e receitas futuras.
      const [scheduled] = await pool.query<RowDataPacket[]>(
        `SELECT t.id, t.description, t.amount, t.type, t.date, c.name AS categoryName, c.color AS categoryColor
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.card_id IS NULL AND t.date <= ?
           AND ((t.type = 'expense' AND t.paid_at IS NULL) OR (t.type = 'income' AND t.date > ?))
         ORDER BY t.date LIMIT 30`,
        [until, today],
      );
      for (const s of scheduled) items.push({ kind: 'scheduled', id: s.id, month: String(s.date).slice(0, 7), date: String(s.date).slice(0, 10), description: s.description, amount: Number(s.amount), type: s.type, categoryName: s.categoryName, categoryColor: s.categoryColor });

      return items.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
    },
  };
}

export type Accounts = ReturnType<typeof createAccounts>;
