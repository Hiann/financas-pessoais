import type { ResultSetHeader, Pool } from './connection.ts';
import { createRepository } from './repository.ts';
import { createAccounts } from './accounts.ts';
import { addMonths, currentMonth } from '../utils/month.ts';
import { removeReceipt } from '../utils/receipts.ts';

const DATA_TABLES = ['invoice_payments', 'trash', 'goal_deposits', 'goals', 'budgets', 'transactions', 'purchases', 'recurring_bills', 'cards', 'accounts'];

/** Apaga lançamentos, parcelas, contas fixas, limites, cartões, metas e a lixeira. As categorias ficam. */
export async function clearData(pool: Pool) {
  const [files] = await pool.query<import('./connection.ts').RowDataPacket[]>('SELECT receipt_file FROM transactions WHERE receipt_file IS NOT NULL');
  for (const f of files) await removeReceipt(pool, f.receipt_file);
  for (const table of DATA_TABLES) await pool.query(`DELETE FROM ${table}`);
}

/** Troca os dados atuais por 12 meses de exemplo. Devolve quantos lançamentos foram criados. */
export async function loadDemo(pool: Pool): Promise<number> {
  const accounts = createAccounts(pool);
  await clearData(pool);
  const repo = createRepository(pool);
  const categories = await repo.listCategories();
  const id = (name: string) => {
    const found = categories.find((c) => c.name === name);
    if (!found) throw new Error(`Categoria "${name}" não existe. Rode as migrações num banco novo.`);
    return found.id;
  };

  // Gerador determinístico, para o exemplo ser sempre o mesmo.
  let seed = 42;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100) / 100;

  const day = (month: string, d: number) => {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return `${month}-${String(Math.min(d, last)).padStart(2, '0')}`;
  };

  const end = currentMonth();
  const today = new Date().getDate();
  let total = 0;

  for (let i = 11; i >= 0; i--) {
    const month = addMonths(end, -i);
    const isCurrent = i === 0;
    const items: { description: string; amount: number; category: string; d: number }[] = [
      { description: 'Salário', amount: 4200, category: 'Salário', d: 5 },
      { description: 'Aluguel', amount: 1350, category: 'Moradia', d: 8 },
      { description: 'Condomínio', amount: between(310, 340), category: 'Moradia', d: 10 },
      { description: 'Energia elétrica', amount: between(140, 260), category: 'Contas e serviços', d: 12 },
      { description: 'Internet', amount: 99.9, category: 'Contas e serviços', d: 15 },
      { description: 'Plano de celular', amount: 54.9, category: 'Contas e serviços', d: 18 },
      { description: 'Supermercado', amount: between(380, 560), category: 'Alimentação', d: 6 },
      { description: 'Supermercado', amount: between(250, 420), category: 'Alimentação', d: 20 },
      { description: 'Feira', amount: between(60, 110), category: 'Alimentação', d: 13 },
      { description: 'Combustível', amount: between(180, 290), category: 'Transporte', d: 9 },
      { description: 'Combustível', amount: between(150, 240), category: 'Transporte', d: 23 },
      { description: 'Academia', amount: 119.9, category: 'Saúde', d: 7 },
      { description: 'Curso online', amount: 89.9, category: 'Educação', d: 11 },
    ];
    if (rand() > 0.35) items.push({ description: 'Projeto freelance', amount: between(600, 1800), category: 'Freelance', d: 22 });
    if (rand() > 0.5) items.push({ description: 'Farmácia', amount: between(35, 140), category: 'Saúde', d: 16 });
    const outings = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < outings; k++) {
      items.push({ description: ['Cinema', 'Restaurante', 'Show', 'Passeio'][Math.floor(rand() * 4)], amount: between(45, 220), category: 'Lazer', d: 14 + k * 5 });
    }
    if (rand() > 0.6) items.push({ description: 'Delivery', amount: between(40, 95), category: 'Alimentação', d: 26 });
    if (month.endsWith('-12')) items.push({ description: '13º salário', amount: 4200, category: 'Salário', d: 20 });

    for (const item of items) {
      if (isCurrent && item.d > today) continue;
      await repo.createTransaction({ description: item.description, amount: item.amount, categoryId: id(item.category), date: day(month, item.d) });
      total++;
    }
  }

  // Contas fixas: as mesmas do exemplo acima, ligadas aos lançamentos já feitos.
  for (const [description, amount, category, dayOfMonth] of [
    ['Salário', 4200, 'Salário', 5],
    ['Aluguel', 1350, 'Moradia', 8],
    ['Internet', 99.9, 'Contas e serviços', 15],
    ['Plano de celular', 54.9, 'Contas e serviços', 18],
    ['Academia', 119.9, 'Saúde', 7],
    ['Curso online', 89.9, 'Educação', 11],
    ['Streaming', 39.9, 'Lazer', 25],
  ] as const) {
    const r = await repo.createRecurring({ description, amount, categoryId: id(category), dayOfMonth });
    await pool.query('UPDATE transactions SET recurring_id = ? WHERE description = ? AND category_id = ?', [r.id, description, id(category)]);
  }
  // Exemplo: as contas fixas "existem" há um ano, então nada aparece como "começa no mês que vem".
  await pool.query("UPDATE recurring_bills SET created_at = NOW() - INTERVAL '1 year'");

  // Compras parceladas: uma antiga ainda correndo, uma do mês passado e uma de agora que só começa a cobrar no mês que vem.
  const purchases = [
    { description: 'Geladeira', totalAmount: 2899, installments: 10, category: 'Moradia', date: day(addMonths(end, -4), 3), firstCharge: 'same' as const },
    { description: 'Tênis de corrida', totalAmount: 459.9, installments: 3, category: 'Saúde', date: day(addMonths(end, -1), 17), firstCharge: 'same' as const },
    { description: 'Roupas', totalAmount: 360, installments: 3, category: 'Outras despesas', date: day(end, Math.min(today, 12)), firstCharge: 'next' as const },
  ];
  const [card] = await pool.query<ResultSetHeader>(
    "INSERT INTO cards (name, closing_day, due_day, color, credit_limit) VALUES ('Cartão principal', 3, 10, '#8b5cf6', 5000)",
  );
  for (const p of purchases) {
    const { installments } = await repo.createPurchase({ ...p, categoryId: id(p.category), cardId: card.insertId });
    total += installments.length;
  }

  for (const [name, amount] of [
    ['Alimentação', 900],
    ['Transporte', 450],
    ['Lazer', 300],
    ['Contas e serviços', 350],
  ] as const) {
    await repo.setBudget(id(name), end, amount);
  }

  // Metas de economia com alguns depósitos.
  const goals: [string, number, string | null, string, [number, number][]][] = [
    ['Reserva de emergência', 10000, null, '#22c55e', [[-5, 1500], [-3, 800], [-1, 600]]],
    ['Viagem de férias', 3000, `${addMonths(end, 7)}-01`, '#06b6d4', [[-2, 400], [0, 350]]],
  ];
  for (const [name, target, deadline, color, deposits] of goals) {
    const [g] = await pool.query<ResultSetHeader>('INSERT INTO goals (name, target_amount, deadline, color) VALUES (?, ?, ?, ?)', [name, target, deadline, color]);
    for (const [offset, amount] of deposits) {
      await pool.query('INSERT INTO goal_deposits (goal_id, amount, date) VALUES (?, ?, ?)', [g.insertId, amount, day(addMonths(end, offset), 6)]);
    }
  }

  // Formas de pagamento de exemplo.
  await pool.query("UPDATE transactions SET payment_method = 'credito', card_id = ? WHERE description IN ('Restaurante', 'Cinema', 'Show', 'Delivery', 'Supermercado') AND card_id IS NULL", [card.insertId]);
  await pool.query("UPDATE transactions SET payment_method = 'boleto' WHERE description IN ('Aluguel', 'Condomínio', 'Energia elétrica')");
  await pool.query("UPDATE transactions SET payment_method = 'pix' WHERE payment_method IS NULL AND type = 'expense'");

  // Contas com saldo: quase tudo passa pelo Nubank; um pouco em dinheiro.
  const [nubank] = await pool.query<ResultSetHeader>("INSERT INTO accounts (name, kind, color, initial_balance) VALUES ('Nubank', 'conta', '#8b5cf6', 1800)");
  const [carteira] = await pool.query<ResultSetHeader>("INSERT INTO accounts (name, kind, color, initial_balance) VALUES ('Carteira', 'dinheiro', '#22c55e', 120)");
  await pool.query("INSERT INTO accounts (name, kind, color, initial_balance) VALUES ('Reserva', 'poupanca', '#06b6d4', 3650)");
  await pool.query("UPDATE transactions SET account_id = ? WHERE card_id IS NULL AND description IN ('Feira', 'Padaria', 'Uber')", [carteira.insertId]);
  await pool.query("UPDATE transactions SET payment_method = 'dinheiro' WHERE account_id = ?", [carteira.insertId]);
  await pool.query('UPDATE transactions SET account_id = ? WHERE card_id IS NULL AND account_id IS NULL', [nubank.insertId]);
  // Faturas dos meses anteriores já pagas pelo Nubank.
  const now = currentMonth();
  for (let i = 0; i <= 12; i++) {
    const m = addMonths(now, -i);
    // Só as faturas que já venceram.
    if (`${m}-10` <= new Date().toISOString().slice(0, 10)) await accounts.payInvoice(card.insertId, m, nubank.insertId).catch(() => null);
  }
  // Saldos de hoje com valores plausíveis.
  await accounts.adjustBalance(nubank.insertId, 2340.55);
  await accounts.adjustBalance(carteira.insertId, 85);
  return total;
}
