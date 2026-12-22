import type { Pool, PoolConnection, RowDataPacket } from '../db/connection.ts';

type Db = Pool | PoolConnection;

/** O arquivo do comprovante fica na tabela receipts: na nuvem não há disco que dure entre execuções. */
export async function saveReceiptFile(db: Db, file: string, data: Buffer) {
  await db.query('INSERT INTO receipts (file, data) VALUES (?, ?) ON CONFLICT (file) DO UPDATE SET data = EXCLUDED.data RETURNING file', [file, data]);
}

export async function readReceiptFile(db: Db, file: string): Promise<Buffer | null> {
  const [rows] = await db.query<RowDataPacket[]>('SELECT data FROM receipts WHERE file = ?', [file]);
  return (rows[0]?.data as Buffer) ?? null;
}

export async function removeReceipt(db: Db, file: string | null | undefined) {
  if (!file) return;
  await db.query('DELETE FROM receipts WHERE file = ?', [file]);
}
