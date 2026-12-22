import type { Request, Response } from 'express';
import { config } from './config.ts';
import { createPool } from './db/connection.ts';
import { createRepository } from './db/repository.ts';
import { createApp } from './app.ts';

// Na Vercel cada instância é curta: poucas conexões por instância bastam.
const pool = createPool({ connectionLimit: 3 });
const app = createApp(pool, createRepository(pool));

/** Online, o painel só abre com senha e segredo de sessão definidos (dados financeiros nunca ficam abertos). */
export default function handler(req: Request, res: Response) {
  if (!config.appPassword || !config.sessionSecret) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Configure APP_PASSWORD e SESSION_SECRET nas variáveis de ambiente da Vercel.' }));
    return;
  }
  return app(req, res);
}
