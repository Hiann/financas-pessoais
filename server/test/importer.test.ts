import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from '../src/db/connection.ts';
import { createRepository } from '../src/db/repository.ts';
import { createImporter, parseOfx, normalize } from '../src/db/importer.ts';
import { testPool } from './helpers.ts';

let pool: Pool;
before(async () => { pool = await testPool(); });
after(() => pool.end());

const OFX = `<OFX><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261210120000[-3:BRT]<TRNAMT>-45.90<MEMO>Compra no débito - IFOOD *Restaurante</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261211<TRNAMT>-23.50<MEMO>UBER *TRIP 8812</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261205<TRNAMT>3000.00<MEMO>Salario empresa</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261212<TRNAMT>-80.00<MEMO>Loja Teste Misteriosa</STMTTRN>
</BANKTRANLIST></OFX>`;

describe('importar extrato', () => {
  it('lê OFX', () => {
    const items = parseOfx(OFX);
    assert.equal(items.length, 4);
    assert.deepEqual(items[0], { date: '2026-12-10', description: 'Compra no débito - IFOOD *Restaurante', amount: 45.9, type: 'expense' });
    assert.equal(items[2].type, 'income');
    assert.equal(normalize('UBER *TRIP 8812'), 'uber trip');
  });

  it('categoriza pelo histórico, por palavra-chave e marca duplicados', async () => {
    const repo = createRepository(pool);
    const importer = createImporter(pool);
    const cats = await repo.listCategories();
    const lazer = cats.find((c) => c.name === 'Lazer')!;
    // Histórico: o usuário já lançou "Loja Teste Misteriosa" em Lazer.
    await repo.createTransaction({ description: 'Loja Teste Misteriosa', amount: 10, categoryId: lazer.id, date: '2026-11-01' } as never);
    const prev = await importer.preview(parseOfx(OFX));
    assert.equal(prev[0].categoryName, 'Alimentação');
    assert.equal(prev[0].source, 'palavra-chave');
    assert.equal(prev[1].categoryName, 'Transporte');
    assert.equal(prev[2].categoryName, 'Salário');
    assert.equal(prev[3].categoryName, 'Lazer');
    assert.equal(prev[3].source, 'historico');
    assert.ok(prev.every((p) => p.duplicateOf === null));

    assert.equal(await importer.save(prev, {}), 4);
    const again = await importer.preview(parseOfx(OFX));
    assert.ok(again.every((p) => p.duplicateOf !== null), 'importar de novo acusa duplicado');
  });
});
