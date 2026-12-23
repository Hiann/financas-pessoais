import 'dotenv/config';

function num(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  port: num('PORT', 3334),
  /** Se definida, o painel pede essa senha para entrar. Deixe vazia para uso só no seu computador. */
  appPassword: process.env.APP_PASSWORD ?? '',
  sessionSecret: process.env.SESSION_SECRET ?? '',
  // Token secreto que vai no endereço do conector MCP (Duet / Claude). Vazio = conector desligado.
  mcpToken: process.env.MCP_TOKEN ?? '',
  db: {
    // Ex.: postgres://usuario:senha@localhost:5433/financas
    url: process.env.DATABASE_URL ?? 'postgres://financas:financas123@localhost:5433/financas',
    // Bancos na nuvem (Prisma Postgres, Neon...) pedem TLS; o Postgres local (Docker, CI) não.
    ssl: process.env.DATABASE_SSL ? process.env.DATABASE_SSL === 'true' : !/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '@localhost:'),
    max: num('DB_POOL_MAX', 5),
  },
};
