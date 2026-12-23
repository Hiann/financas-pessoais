/** Utilitários para meses no formato AAAA-MM. */
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Primeiro dia do mês e primeiro dia do mês seguinte, para filtrar com date >= início AND date < fim. */
export function monthRange(month: string): [string, string] {
  return [`${month}-01`, `${addMonths(month, 1)}-01`];
}

export function currentMonth(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Data de hoje no horário de Brasília (AAAA-MM-DD); o servidor da Vercel roda em UTC. */
export const todayBr = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
