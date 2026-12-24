import { AsyncLocalStorage } from 'node:async_hooks';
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

/**
 * Cada pessoa tem os dados num schema próprio do Postgres (o dono usa o "public").
 * O pedido roda dentro de `asUser(schema, ...)` e toda consulta daquele pedido usa só esse schema.
 */
const current = new AsyncLocalStorage<{ schema: string }>();
export const asUser = <T>(schema: string, fn: () => T): T => current.run({ schema }, fn);
// O schema do dono (public) já é o padrão da conexão: nem precisa de SET, o que economiza conexões e idas ao banco.
export const currentSchema = () => {
  const s = current.getStore()?.schema ?? null;
  return s === 'public' ? null : s;
};
const SCHEMA_RE = /^(public|u_\d+)$/;
export function quoteSchema(schema: string) {
  if (!SCHEMA_RE.test(schema)) throw new Error(`schema inválido: ${schema}`);
  return `"${schema}"`;
}

/** Pega uma conexão já apontada para o schema do pedido (ou o padrão, fora de um pedido). */
async function scopedClient(pool: pg.Pool) {
  const client = await pool.connect();
  const schema = currentSchema();
  if (!schema) return { client, done: () => client.release() };
  try {
    await client.query(`SET search_path TO ${quoteSchema(schema)}`);
  } catch (err) {
    client.release(true);
    throw err;
  }
  return {
    client,
    done: () => {
      client.query('RESET search_path').then(() => client.release(), () => client.release(true));
    },
  };
}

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
    // TLS com conferência do certificado: se o servidor do banco não provar quem é, a conexão é recusada.
    ssl: config.db.ssl ? { rejectUnauthorized: true } : undefined,
    max: overrides.connectionLimit ?? config.db.max,
    // Na Vercel cada instância segura conexões; solta as ociosas logo para não estourar o limite do banco.
    idleTimeoutMillis: 5_000,
    // Nenhuma consulta pode travar o banco: passou de 15 s, o próprio Postgres cancela.
    statement_timeout: 15_000,
    query_timeout: 20_000,
    connectionTimeoutMillis: 10_000,
  });
  async function scopedRun(sql: string, params?: Params) {
    if (!currentSchema()) return run(pool, sql, params);
    const { client, done } = await scopedClient(pool);
    try {
      return await run(client, sql, params);
    } finally {
      done();
    }
  }
  return {
    query: (sql, params) => scopedRun(sql, params),
    execute: (sql, params) => scopedRun(sql, params),
    async getConnection() {
      const { client, done } = await scopedClient(pool);
      return {
        query: (sql, params) => run(client, sql, params),
        beginTransaction: async () => void (await client.query('BEGIN')),
        commit: async () => void (await client.query('COMMIT')),
        rollback: async () => void (await client.query('ROLLBACK')),
        release: done,
      };
    },
    end: () => pool.end(),
  };
}
