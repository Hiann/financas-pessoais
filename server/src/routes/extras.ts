import { randomBytes } from 'node:crypto';
import express, { Router } from 'express';
import { z } from 'zod';
import type { Pool } from '../db/connection.ts';
import { clearData, loadDemo } from '../db/demo.ts';
import type { Extras } from '../db/extras.ts';
import { currentMonth } from '../utils/month.ts';
import { fileMatchesMime, securityLog } from '../security.ts';
import { readReceiptFile, saveReceiptFile } from '../utils/receipts.ts';
import { bulkSchema, cardSchema, dateSchema, depositSchema, firstError, goalSchema, monthSchema, receiptSchema } from './validation.ts';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };
const id = (v: string | string[] | undefined) => Number(v);

export function extrasRouter(extras: Extras, pool: Pool) {
  const router = Router();
  const big = express.json({ limit: '25mb' });

  // Cartões
  router.get('/cards', async (req, res) => {
    const parsed = monthSchema.default(currentMonth()).safeParse(req.query.month);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json(await extras.listCards(parsed.data));
  });
  router.post('/cards', async (req, res) => {
    const parsed = cardSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json({ id: await extras.saveCard(null, parsed.data) });
  });
  router.put('/cards/:id', async (req, res) => {
    const parsed = cardSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json({ id: await extras.saveCard(id(req.params.id), parsed.data) });
  });
  router.delete('/cards/:id', async (req, res) => {
    if (!(await extras.deleteCard(id(req.params.id)))) return void res.status(404).json({ error: 'Cartão não encontrado' });
    res.status(204).end();
  });

  // Metas
  router.get('/goals', async (_req, res) => res.json(await extras.listGoals()));
  router.post('/goals', async (req, res) => {
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json({ id: await extras.saveGoal(null, parsed.data) });
  });
  router.put('/goals/:id', async (req, res) => {
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.json({ id: await extras.saveGoal(id(req.params.id), parsed.data) });
  });
  router.delete('/goals/:id', async (req, res) => {
    if (!(await extras.deleteGoal(id(req.params.id)))) return void res.status(404).json({ error: 'Meta não encontrada' });
    res.status(204).end();
  });
  router.post('/goals/:id/deposits', async (req, res) => {
    const parsed = depositSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    await extras.addDeposit(id(req.params.id), parsed.data.amount, parsed.data.date);
    res.status(201).json({ ok: true });
  });
  router.delete('/deposits/:id', async (req, res) => {
    if (!(await extras.deleteDeposit(id(req.params.id)))) return void res.status(404).json({ error: 'Depósito não encontrado' });
    res.status(204).end();
  });

  // Lixeira
  router.get('/trash', async (_req, res) => res.json(await extras.listTrash()));
  router.post('/trash/:id/restore', async (req, res) => {
    await extras.restore(id(req.params.id));
    res.json({ ok: true });
  });
  router.delete('/trash/:id', async (req, res) => {
    if (!(await extras.deleteForever(id(req.params.id)))) return void res.status(404).json({ error: 'Item não encontrado' });
    res.status(204).end();
  });
  router.delete('/trash', async (_req, res) => res.json({ removed: await extras.emptyTrash() }));

  // Sugestões para o lançamento rápido
  router.get('/suggest', async (req, res) => {
    const q = z.string().trim().max(100).catch('').parse(req.query.q);
    res.json(await extras.suggest(q));
  });

  // Importação de extrato
  router.post('/transactions/bulk', big, async (req, res) => {
    const parsed = bulkSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    res.status(201).json({ created: await extras.bulkInsert(parsed.data.items, parsed.data.accountId) });
  });

  // Comprovantes
  router.put('/transactions/:id/receipt', express.json({ limit: '8mb' }), async (req, res) => {
    const parsed = receiptSchema.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: firstError(parsed.error) });
    const buffer = Buffer.from(parsed.data.data, 'base64');
    if (buffer.length > 5 * 1024 * 1024) return void res.status(400).json({ error: 'Arquivo grande demais (máximo de 5 MB)' });
    if (!fileMatchesMime(parsed.data.mime, buffer)) return void res.status(400).json({ error: 'O arquivo não é uma imagem ou PDF de verdade' });
    const file = `${id(req.params.id)}-${randomBytes(8).toString('hex')}.${EXT[parsed.data.mime]}`;
    await saveReceiptFile(pool, file, buffer);
    await extras.setReceipt(id(req.params.id), file, parsed.data.name, parsed.data.mime);
    res.json({ ok: true });
  });
  router.get('/transactions/:id/receipt', async (req, res) => {
    const r = await extras.getReceipt(id(req.params.id));
    if (!r?.file) return void res.status(404).json({ error: 'Sem comprovante' });
    const data = await readReceiptFile(pool, r.file);
    if (!data) return void res.status(404).json({ error: 'Arquivo do comprovante não encontrado' });
    res.setHeader('Content-Type', r.mime ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(r.name ?? r.file)}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(data);
  });
  router.delete('/transactions/:id/receipt', async (req, res) => {
    await extras.setReceipt(id(req.params.id), null, null, null);
    res.status(204).end();
  });

  // Backup, dados de exemplo e limpeza
  router.get('/backup', async (req, res) => {
    securityLog('backup_baixado', req, null, res.locals.user?.id ?? 0);
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="financas-backup-${date}.json"`);
    res.json(await extras.exportAll());
  });
  router.post('/backup', big, async (req, res) => {
    const restored = await extras.importAll(req.body);
    securityLog('backup_restaurado', req, `${restored} registros`, res.locals.user?.id ?? 0);
    res.json({ restored });
  });
  router.post('/demo', async (_req, res) => res.json({ created: await loadDemo(pool) }));
  router.post('/reset', async (req, res) => {
    if (req.body?.confirm !== 'APAGAR') return void res.status(400).json({ error: 'Confirmação ausente' });
    await clearData(pool);
    securityLog('dados_apagados', req, null, res.locals.user?.id ?? 0);
    res.json({ ok: true });
  });

  void dateSchema;
  return router;
}
