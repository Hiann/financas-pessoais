import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { money, monthLabel } from '../utils/format';

type Trend = Awaited<ReturnType<typeof api.trend>>;

const W = 640, H = 220, PAD = { l: 8, r: 8, t: 14, b: 26 };
const short = (m: string) => monthLabel(m).slice(0, 3);

/** Linhas do gasto por categoria nos últimos 6 meses, com a variação do último mês. */
export function TrendChart({ month, onPickCategory }: { month: string; onPickCategory: (id: number) => void }) {
  const [data, setData] = useState<Trend | null>(null);
  const [focus, setFocus] = useState<number | null>(null);

  useEffect(() => {
    setData(null);
    api.trend(month, 6).then(setData).catch(() => setData({ months: [], categories: [] }));
  }, [month]);

  if (!data) return <div className="skeleton skeleton--block" />;
  if (!data.categories.length) return <p className="muted">Ainda não há gastos suficientes para comparar os meses.</p>;

  const n = data.months.length;
  const totals = data.months.map((_, i) => data.categories.reduce((s, c) => s + c.totals[i], 0));
  const top = data.categories.slice(0, 6);
  const max = Math.max(1, ...totals);
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / (n - 1);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');

  const last = totals[n - 1], prev = totals[n - 2];
  const avg = totals.slice(0, -1).reduce((s, v) => s + v, 0) / (n - 1);
  const diff = last - prev;

  return (
    <div className="trend">
      <div className="trend__head">
        <div>
          <span className="muted small">Gasto em {monthLabel(data.months[n - 1])}</span>
          <strong className="trend__big">{money(last)}</strong>
        </div>
        <div className="trend__chips">
          <span className={`trend__chip ${diff > 0 ? 'is-bad' : 'is-income'}`}>{diff > 0 ? '▲' : '▼'} {money(Math.abs(diff))} vs {short(data.months[n - 2])}</span>
          <span className="trend__chip muted">média {money(avg)}</span>
        </div>
      </div>

      <svg className="trend__svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Gasto total e por categoria nos últimos meses">
        <path d={`${path(totals)} L${x(n - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`} className="trend__area" />
        <path d={path(totals)} className="trend__total" />
        {top.map((c) => (
          <path key={c.categoryId} d={path(c.totals)} fill="none" stroke={c.color} strokeWidth={focus === c.categoryId ? 3 : 1.6}
            opacity={focus === null || focus === c.categoryId ? 0.95 : 0.15} vectorEffect="non-scaling-stroke" />
        ))}
        {data.months.map((m, i) => (
          <text key={m} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="trend__label">{short(m)}</text>
        ))}
      </svg>

      <ul className="trend__rows">
        {data.categories.slice(0, 8).map((c) => {
          const now = c.totals[n - 1], before = c.totals[n - 2];
          const d = now - before;
          const pct = before > 0 ? Math.round((d / before) * 100) : null;
          return (
            <li key={c.categoryId} className={focus === c.categoryId ? 'is-focus' : ''} onMouseEnter={() => setFocus(c.categoryId)} onMouseLeave={() => setFocus(null)}
              onClick={() => (focus === c.categoryId ? onPickCategory(c.categoryId) : setFocus(c.categoryId))}>
              <span className="trend__name"><i className="dot" style={{ background: c.color }} /> {c.name}</span>
              <span className="trend__val">{money(now)}</span>
              <span className={`trend__diff ${d > 0 ? 'is-bad' : d < 0 ? 'is-income' : 'muted'}`}>
                {d === 0 ? '=' : `${d > 0 ? '▲' : '▼'} ${pct !== null ? `${Math.abs(pct)}%` : 'novo'}`}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">Linha laranja = total do mês. Toque duas vezes numa categoria para ver os lançamentos.</p>
    </div>
  );
}
