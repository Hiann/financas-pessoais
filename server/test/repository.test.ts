import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from '../src/db/connection.ts';
import { AppError, createRepository, type Repository } from '../src/db/repository.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
let repo: Repository;
let salario: number;
let mercado: number;
let lazer: number;

before(async () => {
  pool = await testPool();
  repo = createRepository(pool);
  const cats = await repo.listCategories();
  salario = cats.find((c) => c.name === 'Salário')!.id;
  mercado = cats.find((c) => c.name === 'Alimentação')!.id;
  lazer = cats.find((c) => c.name === 'Lazer')!.id;
});
after(() => pool.end());
beforeEach(async () => {
  await pool.query('DELETE FROM transactions');
  await pool.query('DELETE FROM purchases');
  await pool.query('DELETE FROM recurring_bills');
  await pool.query('DELETE FROM trash');
  await pool.query('DELETE FROM goals');
  await pool.query('DELETE FROM cards');
  await pool.query('DELETE FROM accounts');
  await pool.query('DELETE FROM budgets');
  await pool.query("DELETE FROM categories WHERE name LIKE 'Teste%'");
});

describe('lançamentos', () => {
  it('pega o tipo da categoria, e não do que o cliente mandar', async () => {
    const t = await repo.createTransaction({ description: 'Mercado', amount: 120.5, categoryId: mercado, date: '2026-03-10' });
    assert.equal(t.type, 'expense');
    assert.equal(t.amount, 120.5);
    assert.equal(t.date, '2026-03-10');
    assert.equal(t.categoryName, 'Alimentação');
  });

  it('recusa categoria que não existe', async () => {
    await assert.rejects(
      repo.createTransaction({ description: 'X', amount: 10, categoryId: 999999, date: '2026-03-10' }),
      (err: unknown) => err instanceof AppError && err.status === 400,
    );
  });

  it('filtra por mês, tipo, categoria e texto, com paginação', async () => {
    await repo.createTransaction({ description: 'Salário março', amount: 4000, categoryId: salario, date: '2026-03-05' });
    await repo.createTransaction({ description: 'Mercado do mês', amount: 300, categoryId: mercado, date: '2026-03-31' });
    await repo.createTransaction({ description: 'Cinema', amount: 60, categoryId: lazer, date: '2026-03-15' });
    await repo.createTransaction({ description: 'Mercado abril', amount: 200, categoryId: mercado, date: '2026-04-01' });

    assert.equal((await repo.listTransactions({ month: '2026-03' })).total, 3);
    assert.equal((await repo.listTransactions({ month: '2026-03', type: 'expense' })).total, 2);
    assert.equal((await repo.listTransactions({ categoryId: mercado })).total, 2);
    assert.equal((await repo.listTransactions({ search: 'mercado' })).total, 2);
    assert.equal((await repo.listTransactions({ search: '100%' })).total, 0);

    const page = await repo.listTransactions({ month: '2026-03', limit: 2, page: 2 });
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0].description, 'Salário março');
  });

  it('edita e apaga', async () => {
    const t = await repo.createTransaction({ description: 'Mercado', amount: 50, categoryId: mercado, date: '2026-03-10' });
    const edited = await repo.updateTransaction(t.id, { description: 'Freela', amount: 900, categoryId: salario, date: '2026-03-11' });
    assert.equal(edited?.type, 'income');
    assert.ok(await repo.deleteTransaction(t.id));
    assert.equal(await repo.getTransaction(t.id), null);
  });
});

describe('categorias', () => {
  it('não deixa apagar categoria com lançamentos', async () => {
    const cat = await repo.createCategory({ name: 'Teste pets', type: 'expense', color: '#123456' });
    await repo.createTransaction({ description: 'Ração', amount: 80, categoryId: cat.id, date: '2026-03-02' });
    await assert.rejects(repo.deleteCategory(cat.id), (err: unknown) => err instanceof AppError && err.status === 409);
  });

  it('não deixa trocar o tipo de categoria com lançamentos', async () => {
    const cat = await repo.createCategory({ name: 'Teste vendas', type: 'income', color: '#123456' });
    await repo.createTransaction({ description: 'Venda', amount: 80, categoryId: cat.id, date: '2026-03-02' });
    await assert.rejects(repo.updateCategory(cat.id, { name: 'Teste vendas', type: 'expense', color: '#123456' }));
  });

  it('recusa nome repetido do mesmo tipo', async () => {
    await assert.rejects(
      repo.createCategory({ name: 'Lazer', type: 'expense', color: '#000000' }),
      (err: unknown) => err instanceof AppError && err.status === 409,
    );
  });
});

describe('resumos e limites', () => {
  it('soma o mês, compara com o anterior e mostra o limite', async () => {
    await repo.createTransaction({ description: 'Salário', amount: 4000, categoryId: salario, date: '2026-03-05' });
    await repo.createTransaction({ description: 'Mercado', amount: 300.1, categoryId: mercado, date: '2026-03-06' });
    await repo.createTransaction({ description: 'Mercado', amount: 199.9, categoryId: mercado, date: '2026-03-20' });
    await repo.createTransaction({ description: 'Salário', amount: 3500, categoryId: salario, date: '2026-02-05' });
    await repo.setBudget(mercado, '2026-03', 450);

    const s = await repo.monthSummary('2026-03');
    assert.equal(s.income, 4000);
    assert.equal(s.expense, 500);
    assert.equal(s.balance, 3500);
    assert.equal(s.previous.income, 3500);
    const food = s.byCategory.find((c) => c.categoryId === mercado)!;
    assert.equal(food.total, 500);
    assert.equal(food.count, 2);
    assert.equal(food.budget, 450);
  });

  it('limite só vale para despesa, e zero remove', async () => {
    await assert.rejects(repo.setBudget(salario, '2026-03', 100));
    await repo.setBudget(lazer, '2026-03', 200);
    assert.equal(await repo.setBudget(lazer, '2026-03', 0), null);
    assert.equal((await repo.monthSummary('2026-03')).byCategory.length, 0);
  });

  it('copia os limites do mês anterior sem sobrescrever', async () => {
    await repo.setBudget(lazer, '2026-02', 200);
    await repo.setBudget(mercado, '2026-02', 800);
    await repo.setBudget(mercado, '2026-03', 600);
    assert.equal(await repo.copyBudgets('2026-02', '2026-03'), 1);
    const s = await repo.monthSummary('2026-03');
    assert.equal(s.byCategory.find((c) => c.categoryId === mercado)?.budget, 600);
    assert.equal(s.byCategory.find((c) => c.categoryId === lazer)?.budget, 200);
  });

  it('traz os últimos meses, inclusive os vazios, virando o ano', async () => {
    await repo.createTransaction({ description: 'Salário', amount: 1000, categoryId: salario, date: '2025-12-05' });
    await repo.createTransaction({ description: 'Mercado', amount: 100, categoryId: mercado, date: '2026-02-05' });
    const months = await repo.monthlyTotals('2026-02', 3);
    assert.deepEqual(months, [
      { month: '2025-12', income: 1000, expense: 0 },
      { month: '2026-01', income: 0, expense: 0 },
      { month: '2026-02', income: 0, expense: 100 },
    ]);
  });
});

describe('compras parceladas', () => {
  it('divide em parcelas e joga a primeira para o mês seguinte', async () => {
    const cat = await repo.createCategory({ name: 'Teste roupas', type: 'expense', color: '#123456' });
    const { installments } = await repo.createPurchase({
      description: 'Roupa', totalAmount: 100, installments: 3, categoryId: cat.id, date: '2026-01-31', firstCharge: 'next',
    });
    assert.deepEqual(installments.map((t) => t.date), ['2026-02-28', '2026-03-31', '2026-04-30']);
    assert.deepEqual(installments.map((t) => t.amount), [33.34, 33.33, 33.33]);
    assert.equal(installments[2].installmentTotal, 3);
    const overview = await repo.installmentsOverview('2026-03', 3);
    assert.deepEqual(overview.months.map((m) => m.total), [33.33, 33.33, 0]);
    assert.equal(overview.purchases[0].charged, 1);
    const daily = await repo.dailyTotals('2026-02');
    assert.equal(daily[0].expense, 33.34);
    assert.ok(await repo.deletePurchase(overview.purchases[0].id));
    assert.equal((await repo.listTransactions({ categoryId: cat.id })).total, 0);
  });
});

describe('contas fixas', () => {
  it('lança só as pendentes e não duplica', async () => {
    const r = await repo.createRecurring({ description: 'Aluguel', amount: 1000, categoryId: lazer, dayOfMonth: 31 });
    // Cadastrada antes do mês testado (senão o mês seria "antes do cadastro" e não contaria como pendente).
    await pool.query("UPDATE recurring_bills SET created_at = '2026-01-01' WHERE id = ?", [r.id]);
    let list = await repo.listRecurring('2026-02');
    assert.equal(list.find((x) => x.id === r.id)!.launched, false);
    assert.equal((await repo.launchRecurring('2026-02')).launched, 1);
    assert.equal((await repo.launchRecurring('2026-02')).launched, 0);
    list = await repo.listRecurring('2026-02');
    assert.equal(list[0].launched, true);
    const day = await repo.listTransactions({ date: '2026-02-28' });
    assert.equal(day.total, 1);
    assert.ok(await repo.deleteRecurring(r.id));
    assert.equal((await repo.listTransactions({ month: '2026-02' })).total, 1);
  });
});
