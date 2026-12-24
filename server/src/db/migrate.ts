import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { asUser, quoteSchema, type Pool } from './connection.ts';

const migrationsDir = fileURLToPath(new URL('../../database/migrations', import.meta.url));

/**
 * Aplica as migrações no schema do dono (public) e no schema de cada pessoa cadastrada.
 * Os usuários ficam em app.users, fora dos schemas de dados.
 */
export async function migrate(pool: Pool, log = console.log): Promise<string[]> {
  const ran = await migrateSchema(pool, log);
  await pool.query('CREATE SCHEMA IF NOT EXISTS app');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app.users (
      id SERIAL PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE,
      name VARCHAR(120),
      picture TEXT,
      schema_name VARCHAR(40) NOT NULL UNIQUE,
      mcp_token VARCHAR(64) UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  // Tentativas de login erradas: guardadas no banco para o bloqueio valer em todas as instâncias da Vercel.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app.login_attempts (
      key VARCHAR(80) PRIMARY KEY,
      count INT NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  // Registro de segurança: entradas, bloqueios e ações perigosas (apagar tudo, restaurar backup).
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app.security_log (
      id BIGSERIAL PRIMARY KEY,
      at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      event VARCHAR(40) NOT NULL,
      ip VARCHAR(64),
      user_agent VARCHAR(200),
      detail VARCHAR(300),
      user_id INT
    )`);
  await pool.query('CREATE INDEX IF NOT EXISTS security_log_at ON app.security_log (at DESC)');
  // Guarda só os últimos 180 dias.
  await pool.query("DELETE FROM app.security_log WHERE at < NOW() - INTERVAL '180 days'");
  const [users] = await pool.query("SELECT schema_name AS schema FROM app.users WHERE schema_name <> 'public'");
  for (const u of users as { schema: string }[]) {
    ran.push(...(await asUser(u.schema, () => migrateSchema(pool, (m) => log(`${m} (${u.schema})`)))));
  }
  return ran;
}

/** Cria o schema (se faltar) e aplica nele as migrações pendentes. */
export async function migrateUserSchema(pool: Pool, schema: string, log = console.log) {
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${quoteSchema(schema)}`);
  return asUser(schema, () => migrateSchema(pool, log));
}

/** Aplica, em ordem, os arquivos .sql de database/migrations que ainda não rodaram no schema atual. */
async function migrateSchema(pool: Pool, log = console.log): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

  const [rows] = await pool.query('SELECT name FROM schema_migrations');
  const applied = new Set((rows as { name: string }[]).map((r) => r.name));
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const ran: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(join(migrationsDir, file), 'utf8');
    // Cada migração roda numa transação: se falhar no meio, nada fica pela metade.
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const statement of splitStatements(sql)) await conn.query(statement);
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?) ON CONFLICT DO NOTHING', [file]);
      await conn.commit();
      log(`[migração] aplicada: ${file}`);
      ran.push(file);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
  return ran;
}

function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}
