import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '../config.ts';

/** Pasta onde ficam as fotos de comprovante (fora do banco, para ele não crescer à toa). */
export function receiptsDir() {
  mkdirSync(config.uploadsDir, { recursive: true });
  return config.uploadsDir;
}

export const receiptPath = (file: string) => join(receiptsDir(), file);

export async function removeReceipt(file: string | null | undefined) {
  if (!file) return;
  await unlink(receiptPath(file)).catch(() => {});
}
