import { useState } from 'react';
import type { CategoryTotal } from '../types';
import { money } from '../utils/format';

interface Props {
  items: CategoryTotal[];
  total: number;
  onPick: (categoryId: number) => void;
}

const R = 70;
const C = 2 * Math.PI * R;

/** Rosca com a divisão das despesas do mês por categoria. */
export function CategoryDonut({ items, total, onPick }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const expenses = items.filter((i) => i.type === 'expense' && i.total > 0);
  if (expenses.length === 0) return <div className="empty-mini">Nenhuma despesa neste mês.</div>;

  let offset = 0;
  const focused = expenses.find((e) => e.categoryId === hover);

  return (
    <div className="donut">
      <svg viewBox="0 0 180 180" className="donut__svg" role="img" aria-label="Despesas por categoria">
        <circle cx="90" cy="90" r={R} className="donut__track" />
        {expenses.map((e) => {
          const len = (e.total / total) * C;
          const el = (
            <circle
              key={e.categoryId}
              cx="90"
              cy="90"
              r={R}
              className={`donut__slice ${hover !== null && hover !== e.categoryId ? 'is-dim' : ''}`}
              stroke={e.color}
              strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${C}`}
              strokeDashoffset={-offset}
              onMouseEnter={() => setHover(e.categoryId)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onPick(e.categoryId)}
            />
          );
          offset += len;
          return el;
        })}
        <text x="90" y="84" textAnchor="middle" className="donut__caption">
          {focused ? focused.name : 'despesas'}
        </text>
        <text x="90" y="104" textAnchor="middle" className="donut__value">
          {money(focused ? focused.total : total)}
        </text>
      </svg>
      <ul className="donut__legend">
        {expenses.map((e) => (
          <li
            key={e.categoryId}
            className={hover === e.categoryId ? 'is-active' : ''}
            onMouseEnter={() => setHover(e.categoryId)}
            onMouseLeave={() => setHover(null)}
          >
            <button onClick={() => onPick(e.categoryId)}>
              <i className="dot" style={{ background: e.color }} />
              <span className="donut__name">{e.name}</span>
              <span className="donut__pct">{((e.total / total) * 100).toFixed(0)}%</span>
              <span className="donut__amount">{money(e.total)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
