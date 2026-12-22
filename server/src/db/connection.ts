import pg from 'pg';
import { config } from '../config.ts';

// NUMERIC e contagens voltam como número; DATE volta como texto AAAA-MM-DD, sem fuso.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RowDataPacket = Record<string, any>;
export interface ResultSetHeader {
  insertId: number;
  affectedRows: number;
}
type Params = unknown[] | undefined;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Result<T> = Promise<[T, pg.FieldDef[]]>;

/**
 * Deixa o SQL no formato do Postgres:
 *  - `?` vira `$1, $2...` (um array passado para `VALUES (?)` vira a lista de valores);
 *  - apelidos em camelCase ganham aspas, senão o Postgres os devolve em minúsculas;
 *  - todo INSERT devolve a linha criada, para sabermos o id.
 */
export function translate(sql: string, params: Params): [string, unknown[]] {
  const values: unknown[] = [];
  let i = 0;
  let text = sql.replace(/\?/g, () => {
    const v = params?.[i++];
    if (Array.isArray(v)) {
      return v
        .map((item) => {
          values.push(item);
          return `$${values.length}`;
        })
        .join(', ');
    }
    values.push(v);
    return `$${values.length}`;
  });
  text = text.replace(/\bAS\s+([a-z]+[A-Z]\w*)/g, 'AS "$1"');
  if (/^\s*INSERT\b/i.test(text) && !/\bRETURNING\b/i.test(text)) text += ' RETURNING *';
  return [text, values];
}

type Queryable = pg.Pool | pg.PoolClient;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(target: Queryable, sql: string, params?: Params): Promise<[any, pg.FieldDef[]]> {
  const [text, values] = translate(sql, params);
  try {
    const result = await target.query(text, values);
    if (result.command === 'SELECT') return [result.rows, result.fields];
    const header: ResultSetHeader = { insertId: Number(result.rows?.[0]?.id ?? 0), affectedRows: result.rowCount ?? 0 };
    return [header, result.fields];
  } catch (err) {
    // Mesmo código de erro que o resto do app já trata para nome repetido.
    if ((err as { code?: string }).code === '23505') Object.assign(err as object, { code: 'ER_DUP_ENTRY' });
    throw err;
  }
}

export interface Connection {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T = any>(sql: string, params?: Params): Result<T>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}
export type PoolConnection = Connection;

export interface Pool {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T = any>(sql: string, params?: Params): Result<T>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  execute<T = any>(sql: string, params?: Params): Result<T>;
  getConnection(): Promise<Connection>;
  end(): Promise<void>;
}

export function createPool(overrides: { connectionLimit?: number } = {}): Pool {
  const pool = new pg.Pool({
    connectionString: config.db.url,
    ssl: config.db.ssl ? { rejectUnauthorized: false } : undefined,
    max: overrides.connectionLimit ?? config.db.max,
  });
  return {
    query: (sql, params) => run(pool, sql, params),
    execute: (sql, params) => run(pool, sql, params),
    async getConnection() {
      const client = await pool.connect();
      return {
        query: (sql, params) => run(client, sql, params),
        beginTransaction: async () => void (await client.query('BEGIN')),
        commit: async () => void (await client.query('COMMIT')),
        rollback: async () => void (await client.query('ROLLBACK')),
        release: () => client.release(),
      };
    },
    end: () => pool.end(),
  };
}
