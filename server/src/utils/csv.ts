import type { Transaction } from '../types.ts';

const TYPE_LABEL = { income: 'Receita', expense: 'Despesa' } as const;

function cell(value: string): string {
  // Evita que o Excel execute fórmulas vindas do texto (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV com ponto e vírgula e vírgula decimal, que é o que o Excel em português espera. */
export function toCsv(rows: Transaction[]): string {
  const header = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Observação'];
  const lines = rows.map((t) => {
    const [y, m, d] = t.date.split('-');
    return [
      `${d}/${m}/${y}`,
      cell(t.description),
      cell(t.categoryName),
      TYPE_LABEL[t.type],
      (t.type === 'expense' ? -t.amount : t.amount).toFixed(2).replace('.', ','),
      cell(t.notes ?? ''),
    ].join(';');
  });
  // BOM no início para o Excel reconhecer os acentos.
  return `\uFEFF${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}
