import { createPool, type Pool } from '../src/db/connection.ts';
import { migrate } from '../src/db/migrate.ts';

/** Abre conexão com o banco de testes (DB_NAME do ambiente), apaga lançamentos e limites e volta às categorias padrão. */
export async function testPool(): Promise<Pool> {
  const pool = createPool({ connectionLimit: 2 });
  await migrate(pool, () => {});
  await pool.query('DELETE FROM transactions');
  await pool.query('DELETE FROM purchases');
  await pool.query('DELETE FROM recurring_bills');
  await pool.query('DELETE FROM trash');
  await pool.query('DELETE FROM goals');
  await pool.query('DELETE FROM cards');
  await pool.query('DELETE FROM accounts');
  await pool.query('DELETE FROM budgets');
  await pool.query("DELETE FROM categories WHERE name LIKE 'Teste%'");
  return pool;
}
