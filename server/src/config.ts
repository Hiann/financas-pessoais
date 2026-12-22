import 'dotenv/config';
import { fileURLToPath } from 'node:url';

function num(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  port: num('PORT', 3334),
  uploadsDir: process.env.UPLOADS_DIR ?? fileURLToPath(new URL('../uploads', import.meta.url)),
  /** Se definida, o painel pede essa senha para entrar. Deixe vazia para uso só no seu computador. */
  appPassword: process.env.APP_PASSWORD ?? '',
  sessionSecret: process.env.SESSION_SECRET ?? '',
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: num('DB_PORT', 3310),
    user: process.env.DB_USER ?? 'financas',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'financas',
    // Necessário no MySQL 8 sem TLS (ex.: Docker local). Em produção prefira conexão com TLS.
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  },
};
