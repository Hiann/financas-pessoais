import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from '../src/db/connection.ts';
import { createRepository, type Repository } from '../src/db/repository.ts';
import { createAccounts, todayIso, type Accounts } from '../src/db/accounts.ts';
import { createExtras } from '../src/db/extras.ts';
import { addMonths } from '../src/utils/month.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
let repo: Repository;
let accounts: Accounts;
let lazer: number;
let salario: number;

before(async () => {
  pool = await testPool();
  repo = createRepository(pool);
  accounts = createAccounts(pool);
  const cats = await repo.listCategories();
  lazer = cats.find((c) => c.name === 'Lazer')!.id;
  salario = cats.find((c) => c.name === 'Salário')!.id;
});
after(() => pool.end());
beforeEach(async () => {
  for (const t of ['transactions', 'purchases', 'recurring_bills', 'trash', 'cards', 'accounts']) await pool.query(`DELETE FROM ${t}`);
});

const today = todayIso();

describe('contas com saldo', () => {
  it('soma entradas e saídas até hoje; crédito só sai quando paga a fatura', async () => {
    const acc = await accounts.saveAccount(null, { name: 'Banco', kind: 'conta', color: '#123456', initialBalance: 1000 });
    await repo.createTransaction({ description: 'Salário', amount: 500, categoryId: salario, date: today, accountId: acc });
    await repo.createTransaction({ description: 'Cinema', amount: 60, categoryId: lazer, date: today, accountId: acc });
    await repo.createTransaction({ description: 'Futuro', amount: 100, categoryId: lazer, date: '2099-01-01', accountId: acc });
    const extras = createExtras(pool);
    const card = await extras.saveCard(null, { name: 'Cartão', closingDay: 3, dueDay: 10, color: '#123456', creditLimit: null });
    // No crédito a conta é ignorada, mesmo se vier preenchida.
    const t = await repo.createTransaction({ description: 'Show', amount: 200, categoryId: lazer, date: today, cardId: card, accountId: acc });
    assert.equal(t.accountId, null);
    assert.equal((await accounts.listAccounts())[0].balance, 1440);

    const month = Number(today.slice(8)) <= 3 ? today.slice(0, 7) : addMonths(today.slice(0, 7), 1);
    await accounts.payInvoice(card, month, acc);
    assert.equal((await accounts.listAccounts())[0].balance, 1240);
    const [c] = await extras.listCards(month);
    assert.equal(c.invoice.status, 'paga');
  });

  it('ajusta o saldo para bater com o banco', async () => {
    const acc = await accounts.saveAccount(null, { name: 'Banco', kind: 'conta', color: '#123456', initialBalance: 0 });
    await repo.createTransaction({ description: 'Cinema', amount: 60, categoryId: lazer, date: today, accountId: acc });
    await accounts.adjustBalance(acc, 940);
    assert.equal((await accounts.listAccounts())[0].balance, 940);
  });
});

describe('a pagar', () => {
  it('mostra a conta fixa até ser paga', async () => {
    const day = Number(today.slice(8));
    const r = await repo.createRecurring({ description: 'Internet', amount: 99.9, categoryId: lazer, dayOfMonth: day });
    const list = await accounts.upcoming(7);
    assert.ok(list.some((i) => i.kind === 'recurring' && i.id === r.id));
    await repo.launchRecurring(today.slice(0, 7), [r.id], null);
    assert.ok(!(await accounts.upcoming(7)).some((i) => i.kind === 'recurring' && i.id === r.id));
  });

  it('"Paguei" antes do vencimento entra com a data de hoje e desconta da conta', async () => {
    const acc = await accounts.saveAccount(null, { name: 'Banco', kind: 'conta', color: '#123456', initialBalance: 100 });
    const r = await repo.createRecurring({ description: 'Futura', amount: 30, categoryId: lazer, dayOfMonth: 31 });
    await repo.launchRecurring(today.slice(0, 7), [r.id], acc, today);
    assert.equal((await accounts.listAccounts())[0].balance, 70);
  });
});

describe('quitação', () => {
  it('despesa de hoje nasce quitada; parcela futura fica a pagar até quitar', async () => {
    const t = await repo.createTransaction({ description: 'Mercado', amount: 50, categoryId: lazer, date: today, notes: null, paymentMethod: 'pix', cardId: null, accountId: null });
    assert.equal(t.paidAt, today);
    const { installments } = await repo.createPurchase({ description: 'Renner', totalAmount: 200, installments: 2, categoryId: lazer, date: today, firstCharge: 'same', cardId: null, notes: null });
    const first = installments[0];
    assert.equal(first.paidAt, null);
    assert.ok((await accounts.upcoming(7)).some((i) => i.kind === 'scheduled' && i.id === first.id));
    const paid = await repo.setPaid(first.id, today);
    assert.equal(paid!.paidAt, today);
    assert.ok(!(await accounts.upcoming(7)).some((i) => i.kind === 'scheduled' && i.id === first.id));
    assert.equal((await repo.setPaid(first.id, null))!.paidAt, null);
  });
});

describe('fixo cadastrado depois do vencimento', () => {
  it('não aparece como atrasado e só começa no mês seguinte; dá para registrar que já pagou', async () => {
    const day = Number(today.slice(8));
    if (day === 1) return; // não há dia anterior no mês
    const r = await repo.createRecurring({ description: 'Academia', amount: 129, categoryId: lazer, dayOfMonth: day - 1 });
    assert.ok(!(await accounts.upcoming(7)).some((i) => i.kind === 'recurring' && i.id === r.id));
    const month = today.slice(0, 7);
    const item = (await repo.listRecurring(month)).find((x) => x.id === r.id)!;
    assert.equal(item.startsLater, true);
    assert.equal((await repo.launchRecurring(month)).launched, 0); // "lançar pendentes" pula
    assert.equal((await repo.launchRecurring(month, [r.id], null, today)).launched, 1); // "já paguei" lança
  });
});
