/**
 * Preenche o banco com 12 meses de dados de exemplo, para ver o painel funcionando.
 * Uso: npm run db:seed   (apaga os dados atuais antes; as categorias ficam)
 */
import { createPool } from '../src/db/connection.ts';
import { migrate } from '../src/db/migrate.ts';
import { loadDemo } from '../src/db/demo.ts';

const pool = createPool();
await migrate(pool, () => {});
const total = await loadDemo(pool);
console.log(`${total} lançamentos de exemplo criados nos últimos 12 meses.`);
await pool.end();
