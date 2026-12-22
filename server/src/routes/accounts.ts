import { Router } from 'express';
import { z } from 'zod';
import { todayIso, type Accounts } from '../db/accounts.ts';
import type { Repository } from '../db/repository.ts';
import { firstError, monthSchema } from './validation.ts';

const accountSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(60, 'Nome muito longo'),
  kind: z.enum(['conta', 'poupanca', 'dinheiro']).default('conta'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida').default('#8b5cf6'),
  initialBalance: z.coerce.number().min(-9_999_999_999.99).max(9_999_999_999.99).default(0).transform((n) => Math.round(n * 100) / 100),
});
const accountIdSchema = z.coerce.number().int().positive().nullish().transform((v) => v ?? null);

export function accountsRouter(accounts: Accounts, repo: Repository) {
  const router = Router();

  router.get('/accounts', async (_req, res) => res.json(await accounts.listAccounts()));
  router.post('/accounts', async (req, res) => {
    const parsed = accountSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json({ id: await accounts.saveAccount(null, parsed.data) });
  });
  router.put('/accounts/:id', async (req, res) => {
    const parsed = accountSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json({ id: await accounts.saveAccount(Number(req.params.id), parsed.data) });
  });
  router.delete('/accounts/:id', async (req, res) => {
    if (!(await accounts.deleteAccount(Number(req.params.id)))) return void res.status(404).json({ error: 'Conta não encontrada' });
    res.status(204).end();
  });
  router.post('/accounts/:id/adjust', async (req, res) => {
    const parsed = z.object({ balance: z.coerce.number().min(-9_999_999_999.99).max(9_999_999_999.99) }).safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await accounts.adjustBalance(Number(req.params.id), parsed.data.balance));
  });

  router.get('/upcoming', async (req, res) => {
    const days = z.coerce.number().int().min(1).max(60).catch(7).parse(req.query.days ?? 7);
    res.json(await accounts.upcoming(days));
  });

  const paySchema = z.object({ month: monthSchema, accountId: accountIdSchema });
  router.post('/cards/:id/pay', async (req, res) => {
    const parsed = paySchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await accounts.payInvoice(Number(req.params.id), parsed.data.month, parsed.data.accountId));
  });
  router.delete('/cards/:id/pay', async (req, res) => {
    const parsed = monthSchema.safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    await accounts.unpayInvoice(Number(req.params.id), parsed.data);
    res.status(204).end();
  });
  // "Paguei": lança a conta fixa no mês, saindo da conta escolhida.
  router.post('/recurring/:id/pay', async (req, res) => {
    const parsed = paySchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await repo.launchRecurring(parsed.data.month, [Number(req.params.id)], parsed.data.accountId, todayIso()));
  });

  return router;
}
