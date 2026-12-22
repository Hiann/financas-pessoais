import { createPool } from '../src/db/connection.ts';
import { migrate } from '../src/db/migrate.ts';

const pool = createPool();
const ran = await migrate(pool);
console.log(ran.length ? `${ran.length} migração(ões) aplicada(s).` : 'Banco já está atualizado.');
await pool.end();
