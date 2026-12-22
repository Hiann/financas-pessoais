import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import type { Pool } from './db/connection.ts';
import { AppError, type Repository } from './db/repository.ts';
import { categoriesRouter } from './routes/categories.ts';
import { transactionsRouter } from './routes/transactions.ts';
import { summaryRouter } from './routes/summary.ts';
import { recurringRouter } from './routes/recurring.ts';

export function createApp(pool: Pool, repo: Repository) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, database: 'ok' });
    } catch {
      res.status(503).json({ ok: false, database: 'indisponível' });
    }
  });
  app.use('/api/categories', categoriesRouter(repo));
  app.use('/api/transactions', transactionsRouter(repo));
  app.use('/api/recurring', recurringRouter(repo));
  app.use('/api', summaryRouter(repo));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada' });
  });

  // Em produção o servidor também entrega o front-end já compilado.
  const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')));
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) return void res.status(err.status).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor' });
  });

  return app;
}
