import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from '../src/db/connection.ts';
import { createRepository, type Repository } from '../src/db/repository.ts';
import { createExtras, invoicePeriod, type Extras } from '../src/db/extras.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
let repo: Repository;
let extras: Extras;
let lazer: number;

before(async () => {
  pool = await testPool();
  repo = createRepository(pool);
  extras = createExtras(pool);
  lazer = (await repo.listCategories()).find((c) => c.name === 'Lazer')!.id;
});
after(() => pool.end());
beforeEach(async () => {
  for (const t of ['transactions', 'purchases', 'recurring_bills', 'trash', 'goals', 'cards', 'accounts']) await pool.query(`DELETE FROM ${t}`);
});

describe('lixeira', () => {
  it('apagar manda para a lixeira e restaurar devolve com o mesmo id', async () => {
    const t = await repo.createTransaction({ description: 'Cinema', amount: 60, categoryId: lazer, date: '2026-03-10' });
    const trashId = await repo.deleteTransaction(t.id);
    assert.ok(trashId);
    assert.equal(await repo.getTransaction(t.id), null);
    const trash = await extras.listTrash();
    assert.equal(trash[0].description, 'Cinema');
    await extras.restore(trashId!);
    assert.equal((await repo.getTransaction(t.id))?.amount, 60);
    assert.equal((await extras.listTrash()).length, 0);
  });
});

describe('cartões', () => {
  it('calcula o período da fatura pelo dia de fechamento', () => {
    assert.deepEqual(invoicePeriod('2026-03', 3, 10), { from: '2026-02-04', to: '2026-03-03', closing: '2026-03-03', due: '2026-03-10' });
    assert.equal(invoicePeriod('2026-03', 25, 5).due, '2026-04-05');
  });

  it('soma na fatura certa as compras no cartão', async () => {
    const cardId = await extras.saveCard(null, { name: 'Teste', closingDay: 3, dueDay: 10, color: '#123456', creditLimit: null });
    await repo.createTransaction({ description: 'A', amount: 100, categoryId: lazer, date: '2026-02-20', cardId });
    await repo.createTransaction({ description: 'B', amount: 50, categoryId: lazer, date: '2026-03-04', cardId });
    const [card] = await extras.listCards('2026-03');
    assert.equal(card.invoice.total, 100);
    assert.equal(card.upcoming[0].total, 50);
    const t = (await repo.listTransactions({ cardId })).items[0];
    assert.equal(t.paymentMethod, 'credito');
  });
});

describe('metas', () => {
  it('soma os depósitos e não deixa retirar mais que o guardado', async () => {
    const id = await extras.saveGoal(null, { name: 'Viagem', targetAmount: 1000, deadline: null, color: '#22c55e' });
    await extras.addDeposit(id, 300, '2026-01-05');
    await assert.rejects(extras.addDeposit(id, -400, '2026-01-06'), /retirar/);
    const [goal] = await extras.listGoals();
    assert.equal(goal.saved, 300);
    assert.equal(goal.remaining, 700);
  });
});

describe('sugestões e backup', () => {
  it('sugere a categoria pelo histórico e faz backup e restauração', async () => {
    await repo.createTransaction({ description: 'Cinema', amount: 60, categoryId: lazer, date: '2026-03-10' });
    const [s] = await extras.suggest('cin');
    assert.equal(s.categoryId, lazer);
    assert.equal(s.lastAmount, 60);

    const backup = JSON.parse(JSON.stringify(await extras.exportAll()));
    await pool.query('DELETE FROM transactions');
    await extras.importAll(backup);
    assert.equal((await repo.listTransactions({})).total, 1);
    await assert.rejects(extras.importAll({ app: 'outro' }), /inválido/);
  });
});
