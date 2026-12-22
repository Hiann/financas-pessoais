import type { MonthSummary } from '../types';
import { change, money, monthLabel } from '../utils/format';

/** Resumo do mês em poucas frases, para ler em vez de interpretar gráficos. */
export function monthSentences(month: string, s: MonthSummary): string[] {
  if (s.count === 0) return [`Nenhum lançamento em ${monthLabel(month)} ainda.`];
  const out: string[] = [];
  const exp = change(s.expense, s.previous.expense);
  if (exp !== null && s.previous.expense > 0) {
    out.push(
      Math.abs(exp) < 1
        ? `Você gastou praticamente o mesmo que no mês anterior (${money(s.expense)}).`
        : `Você gastou ${Math.abs(exp).toFixed(0)}% ${exp < 0 ? 'menos' : 'mais'} que no mês anterior: ${money(s.expense)} contra ${money(s.previous.expense)}.`,
    );
  } else {
    out.push(`Você gastou ${money(s.expense)} neste mês.`);
  }
  const expenses = s.byCategory.filter((c) => c.type === 'expense' && c.total > 0).sort((a, b) => b.total - a.total);
  if (expenses[0]) {
    const pct = s.expense ? Math.round((expenses[0].total / s.expense) * 100) : 0;
    out.push(`A maior despesa foi ${expenses[0].name}, com ${money(expenses[0].total)} (${pct}% do total)${expenses[1] ? `, seguida de ${expenses[1].name}` : ''}.`);
  }
  if (s.income > 0) {
    const left = (s.balance / s.income) * 100;
    out.push(left >= 0 ? `Sobrou ${left.toFixed(0)}% da receita (${money(s.balance)}).` : `Saiu ${money(-s.balance)} a mais do que entrou.`);
  }
  const over = s.byCategory.filter((c) => c.budget && c.total > c.budget);
  if (over.length) out.push(`${over.length === 1 ? 'Uma categoria passou' : `${over.length} categorias passaram`} do limite: ${over.map((c) => c.name).join(', ')}.`);
  return out;
}

export function MonthText({ month, summary }: { month: string; summary: MonthSummary }) {
  return (
    <div className="month-text">
      {monthSentences(month, summary).map((t, i) => (
        <p key={i}>{t}</p>
      ))}
    </div>
  );
}
