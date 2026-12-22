import { Router } from 'express';
import type { Repository } from '../db/repository.ts';
import { categorySchema, firstError } from './validation.ts';

export function categoriesRouter(repo: Repository) {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await repo.listCategories());
  });

  router.post('/', async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json(await repo.createCategory(parsed.data));
  });

  router.put('/:id', async (req, res) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const category = await repo.updateCategory(Number(req.params.id), parsed.data);
    if (!category) return void res.status(404).json({ error: 'Categoria não encontrada' });
    res.json(category);
  });

  router.delete('/:id', async (req, res) => {
    const removed = await repo.deleteCategory(Number(req.params.id));
    if (!removed) return void res.status(404).json({ error: 'Categoria não encontrada' });
    res.status(204).end();
  });

  return router;
}
