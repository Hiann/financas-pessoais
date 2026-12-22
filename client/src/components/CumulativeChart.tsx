import { useState } from 'react';
import type { DayTotal } from '../types';
import { money, moneyShort, today } from '../utils/format';

interface Props {
  month: string;
  daily: DayTotal[];
  income: number;
  previousExpense: number;
  /** Clique num dia: mostra os lançamentos dele. */
  onPickDay?: (date: string) => void;
}

const W = 640;
const H = 220;
const PAD = { top: 14, right: 12, bottom: 24, left: 56 };

/** Gasto acumulado dia a dia, comparado com a receita do mês e com o total gasto no mês anterior. */
export function CumulativeChart({ month, daily, income, previousExpense, onPickDay }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const now = today();
  const lastDay = now.startsWith(month) ? Number(now.slice(8)) : now > month ? days : 0;

  const byDay = new Map(daily.map((d) => [Number(d.date.slice(8)), d.expense]));
  const points: number[] = [];
  let acc = 0;
  for (let d = 1; d <= lastDay; d++) {
    acc += byDay.get(d) ?? 0;
    points.push(Math.round(acc * 100) / 100);
  }
  const spent = points.at(-1) ?? 0;
  const top = Math.max(1, income, previousExpense, spent) * 1.1;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (d: number) => PAD.left + ((d - 1) / (days - 1)) * innerW;
  const yy = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const path = points.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${yy(v).toFixed(1)}`).join(' ');
  const area = points.length ? `${path} L${x(points.length).toFixed(1)},${yy(0)} L${x(1)},${yy(0)} Z` : '';
  // Projeção: mantém o ritmo médio diário até o fim do mês.
  const projected = lastDay > 0 && lastDay < days ? (spent / lastDay) * days : null;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const hv = hover !== null ? points[hover] : null;

  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Gasto acumulado no mês"
        onMouseLeave={() => setHover(null)}
        onClick={() => hover !== null && onPickDay?.(`${month}-${String(hover + 1).padStart(2, '0')}`)}
        style={{ cursor: onPickDay ? 'pointer' : undefined }}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - box.left) / box.width) * W;
          const d = Math.round(((px - PAD.left) / innerW) * (days - 1)) + 1;
          setHover(d >= 1 && d <= points.length ? d - 1 : null);
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={yy(t)} y2={yy(t)} />
            <text className="chart__label" x={PAD.left - 8} y={yy(t) + 3} textAnchor="end">
              {moneyShort(t)}
            </text>
          </g>
        ))}
        {[1, 8, 15, 22, days].map((d) => (
          <text key={d} className="chart__label" x={x(d)} y={H - 6} textAnchor="middle">
            {String(d).padStart(2, '0')}
          </text>
        ))}
        {income > 0 && (
          <g>
            <line className="ref ref--income" x1={PAD.left} x2={W - PAD.right} y1={yy(income)} y2={yy(income)} />
            <text className="ref__text ref__text--income" x={W - PAD.right} y={yy(income) - 5} textAnchor="end">
              receita {moneyShort(income)}
            </text>
          </g>
        )}
        {previousExpense > 0 && (
          <g>
            <line className="ref ref--prev" x1={PAD.left} x2={W - PAD.right} y1={yy(previousExpense)} y2={yy(previousExpense)} />
            <text className="ref__text" x={PAD.left + 4} y={yy(previousExpense) - 5}>
              mês anterior {moneyShort(previousExpense)}
            </text>
          </g>
        )}
        {projected !== null && (
          <line className="cum__proj" x1={x(lastDay)} y1={yy(spent)} x2={x(days)} y2={yy(projected)} />
        )}
        <path key={month} className="cum__area" d={area} />
        <path key={`${month}-l`} className="cum__line" d={path} />
        {points.length > 0 && <circle className="cum__dot" cx={x(points.length)} cy={yy(spent)} r={4} />}
        {hv !== null && hover !== null && (
          <g>
            <line className="cum__cursor" x1={x(hover + 1)} x2={x(hover + 1)} y1={PAD.top} y2={yy(0)} />
            <circle className="cum__dot" cx={x(hover + 1)} cy={yy(hv)} r={3.5} />
          </g>
        )}
      </svg>
      <figcaption className="chart__legend">
        {hv !== null && hover !== null ? (
          <span>
            Até o dia {hover + 1}: <strong>{money(hv)}</strong> gastos · clique para ver o dia
          </span>
        ) : lastDay === 0 ? (
          <span>Este mês ainda não começou.</span>
        ) : (
          <>
            <span>
              Gasto até agora <strong>{money(spent)}</strong>
            </span>
            {projected !== null && (
              <span>
                No ritmo atual, fecha o mês em <strong className={income > 0 && projected > income ? 'is-bad' : ''}>{money(projected)}</strong>
              </span>
            )}
          </>
        )}
      </figcaption>
    </figure>
  );
}
