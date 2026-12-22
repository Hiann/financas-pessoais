import { Router } from 'express';
import type { Repository } from '../db/repository.ts';
import { firstError, purchaseSchema, transactionFilterSchema, transactionSchema } from './validation.ts';
import { toCsv } from '../utils/csv.ts';

export function transactionsRouter(repo: Repository) {
  const router = Router();

  router.get('/', async (req, res) => {
    const parsed = transactionFilterSchema.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const { q, ...filter } = parsed.data;
    res.json(await repo.listTransactions({ ...filter, search: q }));
  });

  // Exporta os lançamentos filtrados em CSV (abre direto no Excel).
  router.get('/export.csv', async (req, res) => {
    const parsed = transactionFilterSchema.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const { q, ...filter } = parsed.data;
    const rows = [];
    for (let page = 1; ; page++) {
      const result = await repo.listTransactions({ ...filter, search: q, page, limit: 100 });
      rows.push(...result.items);
      if (rows.length >= result.total) break;
    }
    const name = `lancamentos-${filter.month ?? 'todos'}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(toCsv(rows));
  });

  // Compra parcelada: gera um lançamento por parcela.
  router.post('/installments', async (req, res) => {
    const parsed = purchaseSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json(await repo.createPurchase(parsed.data));
  });

  router.get('/:id', async (req, res) => {
    const item = await repo.getTransaction(Number(req.params.id));
    if (!item) return void res.status(404).json({ error: 'Lançamento não encontrado' });
    res.json(item);
  });

  router.post('/', async (req, res) => {
    const parsed = transactionSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json(await repo.createTransaction(parsed.data));
  });

  router.put('/:id', async (req, res) => {
    const parsed = transactionSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const item = await repo.updateTransaction(Number(req.params.id), parsed.data);
    if (!item) return void res.status(404).json({ error: 'Lançamento não encontrado' });
    res.json(item);
  });

  router.delete('/:id', async (req, res) => {
    const removed = await repo.deleteTransaction(Number(req.params.id));
    if (!removed) return void res.status(404).json({ error: 'Lançamento não encontrado' });
    res.status(204).end();
  });

  return router;
}
