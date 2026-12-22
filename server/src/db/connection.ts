import mysql from 'mysql2/promise';
import { config } from '../config.ts';

export type Pool = mysql.Pool;

export function createPool(overrides: Partial<mysql.PoolOptions> = {}): Pool {
  const pool = mysql.createPool({
    ...config.db,
    timezone: 'Z',
    // DATE volta como texto AAAA-MM-DD, sem conversão de fuso.
    dateStrings: ['DATE'],
    // DECIMAL volta como número (os valores cabem com folga em um double).
    decimalNumbers: true,
    connectionLimit: 10,
    waitForConnections: true,
    ...overrides,
  });
  pool.pool.on('connection', (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
  return pool;
}
