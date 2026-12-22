/**
 * Lê extratos em CSV exportados pelos bancos. Formatos conhecidos:
 * - Nubank cartão:  date,title,amount            (2026-03-10,Cinema,60.00)  — positivo é gasto
 * - Nubank conta:   Data,Valor,Identificador,Descrição  (10/03/2026,-60.00,...)
 * - Inter:          Data Lançamento;Histórico;Descrição;Valor;Saldo  (10/03/2026;...;-60,00;...)
 * Qualquer outro CSV com colunas de data, descrição e valor também funciona.
 */
export interface BankRow {
  date: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function parseDate(s: string): string | null {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

function parseNumber(s: string): number {
  const clean = s.replace(/[R$\s]/g, '');
  if (/,\d{1,2}$/.test(clean)) return Number(clean.replace(/\./g, '').replace(',', '.'));
  return Number(clean.replace(/,/g, ''));
}

export function parseBankCsv(text: string): { rows: BankRow[]; bank: string } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  // Alguns extratos (Inter) têm linhas de cabeçalho antes da tabela: procura a linha com "data".
  const headerIndex = lines.findIndex((l) => /data|date/i.test(l) && /valor|amount/i.test(l));
  if (headerIndex < 0) throw new Error('Não encontrei as colunas de data e valor neste arquivo');
  const headerLine = lines[headerIndex];
  const sep = (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const header = splitLine(headerLine, sep).map(norm);

  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const iDate = find('data lancamento', 'data', 'date');
  const iAmount = find('valor', 'amount');
  let iDesc = find('descricao', 'title', 'historico', 'description');
  if (iDesc < 0) iDesc = header.findIndex((_, i) => i !== iDate && i !== iAmount);
  if (iDate < 0 || iAmount < 0) throw new Error('Não encontrei as colunas de data e valor neste arquivo');

  // Fatura de cartão do Nubank: valores positivos são gastos.
  const isCardInvoice = header.includes('title') && header.includes('amount');
  const bank = isCardInvoice ? 'Nubank (cartão)' : header.includes('identificador') ? 'Nubank (conta)' : header.some((h) => h.startsWith('historico')) ? 'Inter' : 'CSV';

  const rows: BankRow[] = [];
  for (const line of lines.slice(headerIndex + 1)) {
    const cols = splitLine(line, sep);
    const date = parseDate(cols[iDate] ?? '');
    const value = parseNumber(cols[iAmount] ?? '');
    if (!date || !Number.isFinite(value) || value === 0) continue;
    let description = (cols[iDesc] ?? '').replace(/\s+/g, ' ').trim();
    // Inter separa "Histórico" (Pix enviado) de "Descrição" (nome): junta quando a descrição está vazia.
    if (!description && bank === 'Inter') description = cols[find('historico')] ?? '';
    const expense = isCardInvoice ? value > 0 : value < 0;
    rows.push({ date, description: description.slice(0, 160) || 'Sem descrição', amount: Math.abs(value), type: expense ? 'expense' : 'income' });
  }
  if (!rows.length) throw new Error('Nenhum lançamento encontrado no arquivo');
  return { rows, bank };
}
