import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { CategoryDonut } from '../components/CategoryDonut';
import { MonthlyChart } from '../components/MonthlyChart';
import { MonthText } from '../components/MonthText';
import type { DayTotal, MonthSummary, MonthTotals } from '../types';
import { CumulativeChart } from '../components/CumulativeChart';
import { WeeklyChart } from '../components/WeeklyChart';
import { Tabs, useTab } from '../components/Tabs';
import { TrendChart } from '../components/TrendChart';
import { addMonths, money, monthLabel } from '../utils/format';

interface Props {
  month: string;
  monthly: MonthTotals[];
  summary: MonthSummary | null;
  onSelectMonth: (m: string) => void;
  onPickCategory: (id: number) => void;
  daily: DayTotal[];
  onPickRange: (from: string, to: string) => void;
}

const TABS = ['summary', 'trend', 'weeks', 'days', 'year', 'compare'] as const;
type Tab = (typeof TABS)[number];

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

export function ReportsPage({ month, monthly, summary, daily, onSelectMonth, onPickCategory, onPickRange }: Props) {
  const [tab, setTab] = useTab<Tab>('reports', 'summary', TABS);
  return (
    <div className="page">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'summary', label: 'Resumo' },
          { id: 'trend', label: 'Evolução' },
          { id: 'weeks', label: 'Semanas' },
          { id: 'days', label: 'Dia a dia' },
          { id: 'year', label: '12 meses' },
          { id: 'compare', label: 'Comparar' },
        ]}
      />
      {tab === 'summary' && (
        <div className="report-summary">
          <section className="panel">
            <header className="panel__head">
              <h3>{monthLabel(month)} em poucas palavras</h3>
            </header>
            {summary ? <MonthText month={month} summary={summary} /> : <div className="skeleton skeleton--block" />}
          </section>
          <section className="panel">
            <header className="panel__head">
              <h3>Para onde foi o dinheiro</h3>
              <span className="panel__meta">clique numa categoria para ver os lançamentos</span>
            </header>
            {summary ? <CategoryDonut items={summary.byCategory} total={summary.expense} onPick={onPickCategory} /> : <div className="skeleton skeleton--block" />}
          </section>
        </div>
      )}
      {tab === 'trend' && (
        <section className="panel">
          <header className="panel__head">
            <h3>Como seus gastos mudam mês a mês</h3>
            <span className="panel__meta">toque numa categoria para destacar</span>
          </header>
          <TrendChart month={month} onPickCategory={onPickCategory} />
        </section>
      )}
      {tab === 'weeks' && (
        <section className="panel">
          <header className="panel__head">
            <h3>Gastos por semana</h3>
            <span className="panel__meta">clique numa semana para ver os lançamentos</span>
          </header>
          <WeeklyChart month={month} daily={daily} onPick={onPickRange} />
        </section>
      )}
      {tab === 'days' && (
        <section className="panel">
          <header className="panel__head">
            <h3>Gasto acumulado no mês</h3>
            <span className="panel__meta">a linha tracejada é a projeção no ritmo atual</span>
          </header>
          {summary && <CumulativeChart month={month} daily={daily} income={summary.income} previousExpense={summary.previous.expense} onPickDay={(d) => onPickRange(d, d)} />}
        </section>
      )}
      {tab === 'year' && (
        <section className="panel">
          <header className="panel__head">
            <h3>Últimos 12 meses</h3>
            <span className="panel__meta">clique num mês para abrir</span>
          </header>
          <MonthlyChart data={monthly} selected={month} onSelect={onSelectMonth} />
        </section>
      )}
      {tab === 'compare' && (
        <section className="panel">
          <Compare month={month} />
        </section>
      )}
    </div>
  );
}
