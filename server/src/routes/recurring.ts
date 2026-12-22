import { Router } from 'express';
import { z } from 'zod';
import type { Repository } from '../db/repository.ts';
import { currentMonth } from '../utils/month.ts';
import { firstError, monthSchema, recurringSchema } from './validation.ts';

export function recurringRouter(repo: Repository) {
  const router = Router();

  router.get('/', async (req, res) => {
    const parsed = monthSchema.default(currentMonth()).safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.listRecurring(parsed.data));
  });

  router.post('/', async (req, res) => {
    const parsed = recurringSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json(await repo.createRecurring(parsed.data));
  });

  // Lança no mês as contas fixas pendentes.
  router.post('/launch', async (req, res) => {
    const parsed = z.object({ month: monthSchema, ids: z.array(z.number().int().positive()).optional() }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.launchRecurring(parsed.data.month, parsed.data.ids));
  });

  router.put('/:id', async (req, res) => {
    const parsed = recurringSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    if (!(await repo.updateRecurring(Number(req.params.id), parsed.data))) return void res.status(404).json({ error: 'Conta fixa não encontrada' });
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    if (!(await repo.deleteRecurring(Number(req.params.id)))) return void res.status(404).json({ error: 'Conta fixa não encontrada' });
    res.status(204).end();
  });

  return router;
}
