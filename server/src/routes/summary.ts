import { Router } from 'express';
import { z } from 'zod';
import type { Repository } from '../db/repository.ts';
import { budgetSchema, firstError, monthSchema } from './validation.ts';
import { addMonths, currentMonth, todayBr } from '../utils/month.ts';

export function summaryRouter(repo: Repository) {
  const router = Router();

  router.get('/summary', async (req, res) => {
    const parsed = monthSchema.default(currentMonth()).safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.monthSummary(parsed.data));
  });

  router.get('/summary/week', async (req, res) => {
    const day = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : todayBr();
    res.json(await repo.weekSummary(day));
  });

  router.get('/summary/monthly', async (req, res) => {
    const parsed = z
      .object({ end: monthSchema.default(currentMonth()), months: z.coerce.number().int().min(1).max(24).default(12) })
      .safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.monthlyTotals(parsed.data.end, parsed.data.months));
  });

  router.get('/summary/trend', async (req, res) => {
    const parsed = z
      .object({ end: monthSchema.default(currentMonth()), months: z.coerce.number().int().min(2).max(12).default(6) })
      .safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.categoryTrend(parsed.data.end, parsed.data.months));
  });

  router.get('/summary/daily', async (req, res) => {
    const parsed = monthSchema.default(currentMonth()).safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.dailyTotals(parsed.data));
  });

  router.get('/installments', async (req, res) => {
    const parsed = monthSchema.default(currentMonth()).safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.installmentsOverview(parsed.data));
  });

  router.delete('/purchases/:id', async (req, res) => {
    const removed = await repo.deletePurchase(Number(req.params.id));
    if (!removed) return void res.status(404).json({ error: 'Compra não encontrada' });
    res.status(204).end();
  });

  router.put('/budgets', async (req, res) => {
    const parsed = budgetSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const { categoryId, month, amount } = parsed.data;
    res.json({ budget: await repo.setBudget(categoryId, month, amount) });
  });

  router.post('/budgets/copy', async (req, res) => {
    const parsed = z.object({ month: monthSchema }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const copied = await repo.copyBudgets(addMonths(parsed.data.month, -1), parsed.data.month);
    res.json({ copied });
  });

  return router;
}
