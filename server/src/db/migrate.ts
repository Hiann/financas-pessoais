import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import type { Pool } from './connection.ts';

const migrationsDir = fileURLToPath(new URL('../../database/migrations', import.meta.url));

/** Aplica, em ordem, os arquivos .sql de database/migrations que ainda não rodaram. */
export async function migrate(pool: Pool, log = console.log): Promise<string[]> {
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
