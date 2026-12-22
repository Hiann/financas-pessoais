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
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB`);

  const [rows] = await pool.query('SELECT name FROM schema_migrations');
  const applied = new Set((rows as { name: string }[]).map((r) => r.name));
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const ran: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(join(migrationsDir, file), 'utf8');
    const conn = await pool.getConnection();
    try {
      for (const statement of splitStatements(sql)) await conn.query(statement);
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      log(`[migração] aplicada: ${file}`);
      ran.push(file);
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
