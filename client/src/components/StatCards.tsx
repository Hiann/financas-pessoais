import type { MonthSummary } from '../types';
import { change, money } from '../utils/format';

function Delta({ value, inverse = false }: { value: number | null; inverse?: boolean }) {
  if (value === null) return <span className="stat__hint">sem mês anterior para comparar</span>;
  const good = inverse ? value <= 0 : value >= 0;
  return (
    <span className={`stat__hint ${good ? 'is-good' : 'is-bad'}`}>
      {value >= 0 ? '▲' : '▼'} {Math.abs(value).toFixed(1).replace('.', ',')}% em relação ao mês anterior
    </span>
  );
}

export function StatCards({ summary }: { summary: MonthSummary }) {
  const savings = summary.income > 0 ? (summary.balance / summary.income) * 100 : null;
  return (
    <div className="stats">
      <div className="stat stat--up">
        <span className="stat__label">
          <span className="stat__idx">01</span> Receitas
        </span>
        <strong className="stat__value">{money(summary.income)}</strong>
        <Delta value={change(summary.income, summary.previous.income)} />
      </div>
      <div className="stat stat--down">
        <span className="stat__label">
          <span className="stat__idx">02</span> Despesas
        </span>
        <strong className="stat__value">{money(summary.expense)}</strong>
        <Delta value={change(summary.expense, summary.previous.expense)} inverse />
      </div>
      <div className={`stat ${summary.balance >= 0 ? 'stat--accent' : 'stat--down'}`}>
        <span className="stat__label">
          <span className="stat__idx">03</span> Saldo do mês
        </span>
        <strong className="stat__value">{money(summary.balance)}</strong>
        <span className="stat__hint">
          {summary.count} lançamento{summary.count === 1 ? '' : 's'}
        </span>
      </div>
      <div className="stat">
        <span className="stat__label">
          <span className="stat__idx">04</span> Quanto sobrou
        </span>
        <strong className="stat__value">{savings === null ? '—' : `${savings.toFixed(0)}%`}</strong>
        <span className="stat__hint">{savings === null ? 'nenhuma receita no mês' : 'da receita do mês'}</span>
      </div>
    </div>
  );
}
