import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Pool } from '../src/db/connection.ts';
import { createRepository } from '../src/db/repository.ts';
import { createApp } from '../src/app.ts';
import { toCsv } from '../src/utils/csv.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
let server: Server;
let base: string;

before(async () => {
  pool = await testPool();
  server = createApp(pool, createRepository(pool)).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server.close();
  await pool.end();
});

const post = (path: string, body: unknown) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('API', () => {
  it('valida os dados do lançamento', async () => {
    const res = await post('/transactions', { description: 'X', amount: -5, categoryId: 1, date: '2026-02-30' });
    assert.equal(res.status, 400);
    assert.ok((await res.json()).error);

    const badDate = await post('/transactions', { description: 'Mercado', amount: 10, categoryId: 1, date: '2026-02-30' });
    assert.equal((await badDate.json()).error, 'Data inválida');
  });

  it('cria lançamento, resume o mês e exporta CSV', async () => {
    const cats = await (await fetch(`${base}/categories`)).json();
    const food = cats.find((c: { name: string }) => c.name === 'Alimentação');
    const res = await post('/transactions', { description: 'Mercado', amount: '89.9', categoryId: food.id, date: '2026-05-03' });
    assert.equal(res.status, 201);

    const summary = await (await fetch(`${base}/summary?month=2026-05`)).json();
    assert.equal(summary.expense, 89.9);

    const csv = await (await fetch(`${base}/transactions/export.csv?month=2026-05`)).text();
    assert.match(csv, /03\/05\/2026;Mercado;Alimentação;Despesa;-89,90/);
  });

  it('responde 409 ao apagar categoria em uso e 404 em rota desconhecida', async () => {
    const cats = await (await fetch(`${base}/categories`)).json();
    const food = cats.find((c: { name: string }) => c.name === 'Alimentação');
    assert.equal((await fetch(`${base}/categories/${food.id}`, { method: 'DELETE' })).status, 409);
    assert.equal((await fetch(`${base}/nada`)).status, 404);
  });

  it('protege o CSV contra fórmulas', () => {
    const csv = toCsv([
      { id: 1, description: '=HYPERLINK("x")', amount: 1, type: 'income', categoryId: 1, categoryName: 'A;B', categoryColor: '#000000', date: '2026-01-02', notes: null, purchaseId: null, installmentNumber: null, installmentTotal: null, paymentMethod: null, cardId: null, cardName: null, recurringId: null, receiptName: null, accountId: null, accountName: null, paidAt: null },
    ]);
    assert.match(csv, /"'=HYPERLINK\(""x""\)";"A;B"/);
  });
});
