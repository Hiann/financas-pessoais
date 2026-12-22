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
  db: {
    // Ex.: postgres://usuario:senha@localhost:5433/financas
    url: process.env.DATABASE_URL ?? 'postgres://financas:financas123@localhost:5433/financas',
    // Bancos na nuvem (Prisma Postgres, Neon...) pedem TLS; o Postgres local do Docker não.
    ssl: process.env.DATABASE_SSL === 'true' || /sslmode=require/.test(process.env.DATABASE_URL ?? ''),
    max: num('DB_POOL_MAX', 5),
  },
};
