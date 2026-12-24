import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import type { Pool } from './db/connection.ts';
import { AppError, type Repository } from './db/repository.ts';
import { categoriesRouter } from './routes/categories.ts';
import { transactionsRouter } from './routes/transactions.ts';
import { summaryRouter } from './routes/summary.ts';
import { recurringRouter } from './routes/recurring.ts';
import { extrasRouter } from './routes/extras.ts';
import { accountsRouter } from './routes/accounts.ts';
import { createAccounts } from './db/accounts.ts';
import { createExtras, ExtrasError } from './db/extras.ts';
import { mcpHandler } from './mcp.ts';
import { createImporter } from './db/importer.ts';
import { importRouter } from './routes/import.ts';
import { googleCallback, googleStart, login, logout, requireAuth, sessionInfo, setLimiterPool, setUsers } from './auth.ts';
import { createUsers } from './db/users.ts';
import { config } from './config.ts';
import { isWrite, rateLimit, sameOrigin, securityHeaders, setSecurityLogPool } from './security.ts';

export function createApp(pool: Pool, repo: Repository) {
  setUsers(createUsers(pool, config.ownerEmail));
  setLimiterPool(pool);
  setSecurityLogPool(pool);
  const app = express();
  app.disable('x-powered-by');
  // Sem CORS: a API só atende o próprio site. Cabeçalhos de segurança em tudo e bloqueio de pedidos vindos de outro site.
  app.use(securityHeaders);
  app.use(sameOrigin);
  // Limites por IP: 600 leituras e 120 alterações por minuto na API; o conector tem o dele.
  app.use('/api', rateLimit('api', 600, 60_000));
  app.use('/api', rateLimit('write', 120, 60_000, isWrite));
  app.use('/api/mcp', rateLimit('mcp', 120, 60_000));
  app.use('/api/login', rateLimit('login', 20, 60_000));
  // Pedidos grandes (backup, importação, comprovante) têm limite próprio nas rotas deles.
  const smallJson = express.json({ limit: '50kb' });
  const BIG = /^\/api\/(backup|transactions\/bulk|transactions\/\d+\/receipt|import\/preview|import\/save|mcp\/[^/]+)$/;
  app.use((req, res, next) => (BIG.test(req.path) ? next() : smallJson(req, res, next)));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, database: 'ok' });
    } catch {
      res.status(503).json({ ok: false, database: 'indisponível' });
    }
  });
  // Dados financeiros nunca ficam em cache no navegador.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/session', (req, res, next) => sessionInfo(req, res).catch(next));
  app.get('/api/auth/google', googleStart);
  app.get('/api/auth/google/callback', (req, res, next) => googleCallback(req, res).catch(next));
  app.post('/api/login', (req, res, next) => login(req, res).catch(next));
  app.post('/api/logout', logout);
  // Conector MCP: protegido pelo token secreto no próprio endereço.
  app.all('/api/mcp/:token', express.json({ limit: '5mb' }), mcpHandler);
  app.use('/api', (req, res, next) => requireAuth(req, res, next).catch(next));
  // Link do Duet da pessoa logada (o dono usa o MCP_TOKEN configurado na Vercel).
  app.get('/api/me', (_req, res) => res.json({ user: res.locals.user ?? null, mcpPath: res.locals.user?.mcpToken ? `/api/mcp/${res.locals.user.mcpToken}` : null }));

  // Rotas de extras antes das de lançamentos: /transactions/bulk e /transactions/:id/receipt.
  app.use('/api', accountsRouter(createAccounts(pool), repo));
  app.use('/api', extrasRouter(createExtras(pool), pool));
  app.use('/api/categories', categoriesRouter(repo));
  app.use('/api/transactions', transactionsRouter(repo));
  app.use('/api/recurring', recurringRouter(repo));
  app.use('/api', summaryRouter(repo));
  app.use('/api', importRouter(createImporter(pool)));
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
    if (err instanceof AppError || err instanceof ExtrasError) return void res.status(err.status).json({ error: err.message });
    if ((err as { type?: string }).type === 'entity.parse.failed') return void res.status(400).json({ error: 'JSON inválido' });
    if ((err as { type?: string }).type === 'entity.too.large') return void res.status(413).json({ error: 'Arquivo grande demais' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor' });
  });

  return app;
}
