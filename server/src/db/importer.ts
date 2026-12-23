import type { Pool, RowDataPacket } from './connection.ts';
import { parseBankCsv } from '../../../client/src/utils/bankCsv.ts';

export interface ImportItem {
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
}
export interface PreviewItem extends ImportItem {
  categoryId: number;
  categoryName: string;
  /** De onde veio a categoria: histórico de lançamentos, palavra-chave conhecida ou "outras". */
  source: 'historico' | 'palavra-chave' | 'padrao';
  /** Já existe lançamento igual (mesmo valor e tipo, data até 2 dias de diferença, descrição parecida). */
  duplicateOf: number | null;
}

/** Tira acento, números, datas e palavras de banco ("compra no debito", "pix enviado") para comparar descrições. */
export function normalize(text: string) {
  return text
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(compra|pagamento|pagto|pgto|no|na|de|do|da|em|debito|credito|cartao|pix|enviado|recebido|transferencia|ted|doc|boleto|parcela|parc)\b/g, ' ')
    .replace(/\d+([\/.,-]\d+)*/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Palavra-chave → nome da categoria padrão. Só usa se a pessoa tiver uma categoria com esse nome.
const KEYWORDS: [RegExp, string][] = [
  [/\b(ifood|rappi|padaria|mercado|supermercado|atacad|assai|carrefour|restaurante|lanchonete|pizzaria|burger|mc ?donald|acougue|hortifruti|feira|cafe|bar)\b/, 'Alimentação'],
  [/\b(uber|99|taxi|posto|combustivel|gasolina|shell|ipiranga|estacionamento|pedagio|onibus|metro|sem parar)\b/, 'Transporte'],
  [/\b(farmacia|drogaria|droga|raia|pacheco|hospital|clinica|laboratorio|consulta|academia|smart ?fit|dentista|unimed)\b/, 'Saúde'],
  [/\b(netflix|spotify|disney|hbo|max|prime|youtube|cinema|ingresso|steam|playstation|xbox|show)\b/, 'Lazer'],
  [/\b(aluguel|condominio|iptu|imobiliaria)\b/, 'Moradia'],
  [/\b(energia|enel|equatorial|cemig|copel|agua|saneago|sabesp|internet|vivo|claro|tim|oi|net|telefone|celular|gas)\b/, 'Contas e serviços'],
  [/\b(curso|escola|faculdade|udemy|alura|livraria|livro)\b/, 'Educação'],
  [/\b(salario|folha|pagamento salario|proventos)\b/, 'Salário'],
];

/** Lê OFX (o formato de "exportar extrato" da maioria dos bancos). */
export function parseOfx(text: string): ImportItem[] {
  const items: ImportItem[] = [];
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const tag = (name: string) => block.match(new RegExp(`<${name}>([^<\\r\\n]+)`, 'i'))?.[1]?.trim() ?? '';
    const raw = tag('DTPOSTED');
    const amount = Number(tag('TRNAMT').replace(',', '.'));
    const description = tag('MEMO') || tag('NAME');
    if (!/^\d{8}/.test(raw) || !Number.isFinite(amount) || amount === 0 || !description) continue;
    items.push({
      date: `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`,
      description,
      amount: Math.abs(amount),
      type: amount < 0 ? 'expense' : 'income',
    });
  }
  return items;
}

/** Aceita OFX ou CSV de banco colado como texto. */
export function parseStatement(text: string): { items: ImportItem[]; bank: string } {
  if (/<OFX>|<STMTTRN>/i.test(text)) return { items: parseOfx(text), bank: 'OFX' };
  const { rows, bank } = parseBankCsv(text);
  return { items: rows, bank };
}

export function createImporter(pool: Pool) {
  return {
    /** Sugere categoria para cada item (pelo que você já lançou antes) e marca possíveis duplicados. Não grava nada. */
    async preview(items: ImportItem[]): Promise<PreviewItem[]> {
      const [cats] = await pool.query<RowDataPacket[]>('SELECT id, name, type FROM categories');
      const [history] = await pool.query<RowDataPacket[]>(
        'SELECT description, category_id AS categoryId, type, COUNT(*) AS uses FROM transactions GROUP BY description, category_id, type ORDER BY uses DESC',
      );
      // Descrição normalizada → categoria mais usada. Também guarda só a primeira palavra, para "uber trip 123" casar com "uber".
      const byFull = new Map<string, number>();
      const byFirst = new Map<string, number>();
      for (const h of history) {
        const key = `${h.type}|${normalize(h.description)}`;
        if (!byFull.has(key)) byFull.set(key, h.categoryId);
        const first = normalize(h.description).split(' ')[0];
        if (first && first.length >= 3 && !byFirst.has(`${h.type}|${first}`)) byFirst.set(`${h.type}|${first}`, h.categoryId);
      }
      const catName = new Map(cats.map((c) => [c.id as number, c.name as string]));
      const byName = (type: string, name: string) =>
        cats.find((c) => c.type === type && normalize(c.name) === normalize(name))?.id as number | undefined;
      const fallback = (type: string) =>
        (cats.find((c) => c.type === type && /^outr/i.test(c.name)) ?? cats.find((c) => c.type === type))?.id as number;

      const out: PreviewItem[] = [];
      for (const it of items) {
        const n = normalize(it.description);
        let categoryId = byFull.get(`${it.type}|${n}`) ?? byFirst.get(`${it.type}|${n.split(' ')[0]}`);
        let source: PreviewItem['source'] = 'historico';
        if (!categoryId) {
          const hit = KEYWORDS.find(([re]) => re.test(n));
          categoryId = hit ? byName(it.type, hit[1]) : undefined;
          source = 'palavra-chave';
        }
        if (!categoryId) {
          categoryId = fallback(it.type);
          source = 'padrao';
        }
        const [dups] = await pool.query<RowDataPacket[]>(
          `SELECT id, description FROM transactions
           WHERE type = ? AND amount = ? AND date BETWEEN (?::date - 2) AND (?::date + 2)`,
          [it.type, it.amount, it.date, it.date],
        );
        const dup = dups.find((d) => {
          const a = normalize(d.description), b = n;
          return !a || !b || a.includes(b.split(' ')[0]) || b.includes(a.split(' ')[0]);
        });
        out.push({ ...it, categoryId, categoryName: catName.get(categoryId) ?? '', source, duplicateOf: dup ? (dup.id as number) : null });
      }
      return out;
    },

    /** Grava os itens. No cartão, entram como compra no crédito daquele cartão. */
    async save(items: (ImportItem & { categoryId: number })[], target: { accountId?: number | null; cardId?: number | null }) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        for (const it of items) {
          const card = target.cardId ?? null;
          await conn.query(
            'INSERT INTO transactions (description, amount, type, category_id, date, notes, payment_method, card_id, account_id, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            // Extrato e fatura trazem o que já aconteceu: despesa entra quitada, como no lançamento normal.
            [it.description, it.amount, it.type, it.categoryId, it.date, 'Importado pelo Duet', card ? 'credito' : null, card, card ? null : target.accountId ?? null,
              it.type === 'expense' ? it.date : null],
          );
        }
        await conn.commit();
        return items.length;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
  };
}
