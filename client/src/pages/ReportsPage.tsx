import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { CategoryDonut } from '../components/CategoryDonut';
import { MonthlyChart } from '../components/MonthlyChart';
import { MonthText } from '../components/MonthText';
import type { MonthSummary, MonthTotals } from '../types';
import { addMonths, money, monthLabel } from '../utils/format';

interface Props {
  month: string;
  monthly: MonthTotals[];
  summary: MonthSummary | null;
  onSelectMonth: (m: string) => void;
  onPickCategory: (id: number) => void;
}

function monthOptions(around: string) {
  return Array.from({ length: 25 }, (_, i) => addMonths(around, 12 - i));
}

/** Compara dois meses categoria por categoria. */
function Compare({ month }: { month: string }) {
  const [a, setA] = useState(addMonths(month, -1));
  const [b, setB] = useState(month);
  const [data, setData] = useState<[MonthSummary, MonthSummary] | null>(null);

  useEffect(() => {
    setA(addMonths(month, -1));
    setB(month);
  }, [month]);

  useEffect(() => {
    Promise.all([api.summary(a), api.summary(b)]).then((r) => setData(r as [MonthSummary, MonthSummary]));
  }, [a, b]);

  if (!data) return <div className="skeleton skeleton--block" />;
  const [sa, sb] = data;
  const ids = new Set([...sa.byCategory, ...sb.byCategory].filter((c) => c.type === 'expense').map((c) => c.categoryId));
  const rows = [...ids]
    .map((id) => {
      const ca = sa.byCategory.find((c) => c.categoryId === id);
      const cb = sb.byCategory.find((c) => c.categoryId === id);
      return { id, name: (ca ?? cb)!.name, color: (ca ?? cb)!.color, a: ca?.total ?? 0, b: cb?.total ?? 0 };
    })
    .filter((r) => r.a || r.b)
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b));
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  const opts = monthOptions(month);

  const Total = ({ label, va, vb, inverse }: { label: string; va: number; vb: number; inverse?: boolean }) => {
    const diff = vb - va;
    const good = inverse ? diff <= 0 : diff >= 0;
    return (
      <div className="compare__total">
        <span className="muted small">{label}</span>
        <span>
          {money(va)} → <strong>{money(vb)}</strong>
        </span>
        {diff !== 0 && <small className={good ? 'is-income' : 'is-bad'}>{diff > 0 ? '+' : '−'} {money(Math.abs(diff))}</small>}
      </div>
    );
  };

  return (
    <div className="compare">
      <div className="compare__pick">
        <select value={a} onChange={(e) => setA(e.target.value)} aria-label="Primeiro mês">
          {opts.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <span className="muted">comparado com</span>
        <select value={b} onChange={(e) => setB(e.target.value)} aria-label="Segundo mês">
          {opts.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
      </div>
      <div className="compare__totals">
        <Total label="Receitas" va={sa.income} vb={sb.income} />
        <Total label="Despesas" va={sa.expense} vb={sb.expense} inverse />
        <Total label="Saldo" va={sa.balance} vb={sb.balance} />
      </div>
      <div className="compare__legend muted small">
        <span><i className="dot compare__dot-a" /> {monthLabel(a)}</span>
        <span><i className="dot compare__dot-b" /> {monthLabel(b)}</span>
      </div>
      <ul className="compare__rows">
        {rows.map((r) => {
          const diff = r.b - r.a;
          return (
            <li key={r.id}>
              <span className="compare__name"><i className="dot" style={{ background: r.color }} /> {r.name}</span>
              <span className="compare__bars">
                <span className="compare__bar compare__bar--a" style={{ width: `${(r.a / max) * 100}%` }} title={money(r.a)} />
                <span className="compare__bar compare__bar--b" style={{ width: `${(r.b / max) * 100}%` }} title={money(r.b)} />
              </span>
              <span className="compare__vals">
                <small className="muted">{money(r.a)}</small>
                <strong>{money(r.b)}</strong>
              </span>
              <span className={`compare__diff ${diff > 0 ? 'is-bad' : diff < 0 ? 'is-income' : 'muted'}`}>
                {diff === 0 ? '=' : `${diff > 0 ? '▲' : '▼'} ${money(Math.abs(diff))}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ReportsPage({ month, monthly, summary, onSelectMonth, onPickCategory }: Props) {
  return (
    <div className="page">
      <div className="grid-2 grid-2--even">
        <section>
          <div className="section-label"><span className="accent">01</span> / resumo de {monthLabel(month)}</div>
          <div className="card">{summary ? <MonthText month={month} summary={summary} /> : <div className="skeleton skeleton--block" />}</div>
        </section>
        <section>
          <div className="section-label"><span className="accent">02</span> / para onde foi o dinheiro</div>
          <div className="card">{summary && <CategoryDonut items={summary.byCategory} total={summary.expense} onPick={onPickCategory} />}</div>
        </section>
      </div>
      <section>
        <div className="section-label"><span className="accent">03</span> / comparar dois meses</div>
        <div className="card"><Compare month={month} /></div>
      </section>
      <section>
        <div className="section-label"><span className="accent">04</span> / últimos 12 meses</div>
        <div className="card"><MonthlyChart data={monthly} selected={month} onSelect={onSelectMonth} /></div>
      </section>
    </div>
  );
}
