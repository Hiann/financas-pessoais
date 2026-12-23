import express, { Router } from 'express';
import { z } from 'zod';
import type { createImporter } from '../db/importer.ts';
import { parseStatement } from '../db/importer.ts';

const item = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().min(1).max(160),
  amount: z.coerce.number().positive().max(9_999_999_999.99),
  type: z.enum(['income', 'expense']),
});
const previewSchema = z.object({ items: z.array(item).max(1000).optional(), text: z.string().max(2_000_000).optional() });
const saveSchema = z.object({
  items: z.array(item.extend({ categoryId: z.coerce.number().int().positive() })).min(1).max(1000),
  accountId: z.coerce.number().int().positive().nullable().optional(),
  cardId: z.coerce.number().int().positive().nullable().optional(),
});

export function importRouter(importer: ReturnType<typeof createImporter>) {
  const router = Router();
  router.use('/import', express.json({ limit: '5mb' }));
  router.post('/import/preview', async (req, res) => {
    const parsed = previewSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message });
    let items = parsed.data.items ?? [];
    let bank = 'lista';
    if (parsed.data.text) {
      try {
        ({ items, bank } = parseStatement(parsed.data.text));
      } catch (err) {
        return void res.status(400).json({ error: (err as Error).message });
      }
    }
    if (items.length === 0) return void res.status(400).json({ error: 'Nenhum lançamento encontrado no extrato' });
    res.json({ bank, items: await importer.preview(items) });
  });
  router.post('/import/save', async (req, res) => {
    const parsed = saveSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message });
    const { items, accountId, cardId } = parsed.data;
    res.json({ created: await importer.save(items, { accountId, cardId }) });
  });
  return router;
}
