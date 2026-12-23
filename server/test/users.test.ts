import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { asUser, type Pool } from '../src/db/connection.ts';
import { createRepository } from '../src/db/repository.ts';
import { createUsers } from '../src/db/users.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
before(async () => {
  pool = await testPool();
  const [rows] = await pool.query("SELECT schema_name AS s FROM app.users WHERE email LIKE '%@teste.local'");
  for (const r of rows as { s: string }[]) if (/^u_\d+$/.test(r.s)) await pool.query(`DROP SCHEMA ${r.s} CASCADE`);
  await pool.query("DELETE FROM app.users WHERE email LIKE '%@teste.local'");
});
after(() => pool.end());

describe('uma conta por pessoa', () => {
  it('o dono fica com os dados de sempre e outra pessoa começa vazia, sem ver nada do dono', async () => {
    const users = createUsers(pool, 'dono@teste.local');
    const repo = createRepository(pool);
    const dono = await users.findOrCreate('Dono@teste.local', 'Dono', null);
    assert.equal(dono.schema, 'public');
    const esposa = await users.findOrCreate('esposa@teste.local', 'Esposa', null);
    assert.match(esposa.schema, /^u_\d+$/);
    assert.ok(esposa.mcpToken && esposa.mcpToken.length >= 24);
    assert.equal((await users.findOrCreate('esposa@teste.local', 'Esposa', null)).id, esposa.id);

    const cats = await asUser(esposa.schema, () => repo.listCategories());
    assert.ok(cats.length > 0, 'nasce com as categorias padrão');
    const cat = cats.find((c) => c.type === 'expense')!;
    await asUser('public', () => repo.createTransaction({ description: 'Só do dono', amount: 10, type: 'expense', categoryId: cat.id, date: '2026-12-01' } as never));
    await asUser(esposa.schema, () => repo.createTransaction({ description: 'Só da esposa', amount: 20, type: 'expense', categoryId: cat.id, date: '2026-12-01' } as never));
    const dela = await asUser(esposa.schema, () => repo.listTransactions({ month: '2026-12' }));
    assert.deepEqual(dela.items.map((t) => t.description), ['Só da esposa']);
    const dele = await asUser('public', () => repo.listTransactions({ month: '2026-12' }));
    assert.ok(!dele.items.some((t) => t.description === 'Só da esposa'));
    assert.equal((await users.byMcpToken(esposa.mcpToken!))?.id, esposa.id);
  });
});
