import type { DayTotal } from '../types';

export interface Week {
  start: string;
  end: string;
  expense: number;
  income: number;
  days: number;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Quebra o mês em semanas de domingo a sábado, cortadas no começo e no fim do mês. */
export function weeksOfMonth(month: string, daily: DayTotal[]): Week[] {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDay = new Map(daily.map((d) => [d.date, d]));
  const weeks: Week[] = [];
  let current: Week | null = null;
  for (let day = 1; day <= last; day++) {
    const date = new Date(Date.UTC(y, m - 1, day));
    if (!current || date.getUTCDay() === 0) {
      current = { start: iso(date), end: iso(date), expense: 0, income: 0, days: 0 };
      weeks.push(current);
    }
    const total = byDay.get(iso(date));
    current.end = iso(date);
    current.days++;
    current.expense += total?.expense ?? 0;
    current.income += total?.income ?? 0;
  }
  return weeks.map((w) => ({ ...w, expense: Math.round(w.expense * 100) / 100, income: Math.round(w.income * 100) / 100 }));
}
