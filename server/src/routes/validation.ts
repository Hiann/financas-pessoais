import { z } from 'zod';
import { MONTH_RE } from '../utils/month.ts';

export const monthSchema = z.string().regex(MONTH_RE, 'Mês inválido, use AAAA-MM');

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Data inválida');

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(60, 'Nome muito longo'),
  type: z.enum(['income', 'expense'], { message: 'Tipo deve ser receita ou despesa' }),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida').default('#f97316'),
});

export const transactionSchema = z.object({
  description: z.string().trim().min(2, 'Descrição muito curta').max(160, 'Descrição muito longa'),
  amount: z.coerce
    .number({ message: 'Valor inválido' })
    .positive('O valor precisa ser maior que zero')
    .max(9_999_999_999.99, 'Valor alto demais')
    .transform((n) => Math.round(n * 100) / 100),
  categoryId: z.coerce.number().int().positive('Escolha uma categoria'),
  date: dateSchema,
  notes: z
    .string()
    .trim()
    .max(500, 'Observação muito longa')
    .nullish()
    .transform((s) => s || null),
  paymentMethod: z.enum(['pix', 'debito', 'credito', 'dinheiro', 'boleto']).nullish().transform((v) => v ?? null),
  cardId: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
  accountId: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
});

export const purchaseSchema = z.object({
  description: z.string().trim().min(2, 'Descrição muito curta').max(160, 'Descrição muito longa'),
  totalAmount: z.coerce.number({ message: 'Valor inválido' }).positive('O valor precisa ser maior que zero').max(9_999_999_999.99, 'Valor alto demais'),
  installments: z.coerce.number().int().min(2, 'Parcelamento precisa de 2 parcelas ou mais').max(48, 'No máximo 48 parcelas'),
  categoryId: z.coerce.number().int().positive('Escolha uma categoria'),
  date: dateSchema,
  firstCharge: z.enum(['same', 'next']).default('same'),
  cardId: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
  notes: z.string().trim().max(500).nullish().transform((s) => s || null),
});

export const recurringSchema = z.object({
  description: z.string().trim().min(2, 'Descrição muito curta').max(160, 'Descrição muito longa'),
  amount: z.coerce.number({ message: 'Valor inválido' }).positive('O valor precisa ser maior que zero').max(9_999_999_999.99)
    .transform((n) => Math.round(n * 100) / 100),
  categoryId: z.coerce.number().int().positive('Escolha uma categoria'),
  dayOfMonth: z.coerce.number().int().min(1, 'Dia entre 1 e 31').max(31, 'Dia entre 1 e 31'),
  kind: z.enum(['fixa', 'assinatura']).default('fixa'),
});

export const transactionFilterSchema = z.object({
  month: monthSchema.optional(),
  date: dateSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  cardId: z.coerce.number().int().positive().optional(),
  accountId: z.coerce.number().int().positive().optional(),
  type: z.enum(['income', 'expense']).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const budgetSchema = z.object({
  categoryId: z.coerce.number().int().positive(),
  month: monthSchema,
  amount: z.coerce.number().min(0, 'O limite não pode ser negativo').max(9_999_999_999.99),
});

/** Primeira mensagem de erro do zod, para mostrar ao usuário. */
export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Dados inválidos';
}

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida');

export const cardSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(60, 'Nome muito longo'),
  closingDay: z.coerce.number().int().min(1).max(31, 'Dia entre 1 e 31'),
  dueDay: z.coerce.number().int().min(1).max(31, 'Dia entre 1 e 31'),
  color: colorSchema.default('#8b5cf6'),
  creditLimit: z.coerce.number().positive().max(9_999_999_999.99).nullish().transform((v) => v ?? null),
});

export const goalSchema = z.object({
  name: z.string().trim().min(2, 'Nome muito curto').max(80, 'Nome muito longo'),
  targetAmount: z.coerce.number().positive('A meta precisa ser maior que zero').max(9_999_999_999.99),
  deadline: dateSchema.nullish().transform((v) => v ?? null),
  color: colorSchema.default('#22c55e'),
});

export const depositSchema = z.object({
  amount: z.coerce.number().refine((n) => n !== 0, 'Informe um valor').refine((n) => Math.abs(n) <= 9_999_999_999.99, 'Valor alto demais')
    .transform((n) => Math.round(n * 100) / 100),
  date: dateSchema,
});

export const bulkSchema = z.object({
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(160),
        amount: z.coerce.number().positive().max(9_999_999_999.99).transform((n) => Math.round(n * 100) / 100),
        categoryId: z.coerce.number().int().positive(),
        date: dateSchema,
        notes: z.string().trim().max(500).nullish(),
      }),
    )
    .min(1, 'Nenhum lançamento para importar')
    .max(2000, 'No máximo 2000 lançamentos por vez'),
  accountId: z.coerce.number().int().positive().nullish().transform((v) => v ?? null),
});

const MIME_OK = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
export const receiptSchema = z.object({
  name: z.string().trim().min(1).max(200),
  mime: z.string().refine((m) => MIME_OK.includes(m), 'Envie uma imagem (JPG, PNG, WEBP) ou PDF'),
  data: z.string().min(1).max(8_000_000, 'Arquivo grande demais (máximo de 5 MB)'),
});
