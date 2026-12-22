import { useState } from 'react';
import type { MonthTotals } from '../types';
import { money, monthLabel, moneyShort } from '../utils/format';

interface Props {
  data: MonthTotals[];
  selected: string;
  onSelect: (month: string) => void;
}

const W = 720;
const H = 240;
const PAD = { top: 16, right: 8, bottom: 28, left: 56 };

/** Barras de receita e despesa dos últimos 12 meses. Clicar num mês abre o mês no painel. */
export function MonthlyChart({ data, selected, onSelect }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const step = 10 ** Math.floor(Math.log10(max));
  const top = Math.ceil(max / step) * step;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / data.length;
  const bar = Math.min(16, slot / 3);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const active = hover !== null ? data[hover] : null;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Receitas e despesas por mês">
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart__grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart__label" x={PAD.left - 8} y={y(t) + 3} textAnchor="end">
              {moneyShort(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.left + i * slot + slot / 2;
          const isSel = d.month === selected;
          return (
            <g
              key={d.month}
              className={`chart__month ${isSel ? 'is-selected' : ''}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelect(d.month)}
            >
              <rect className="chart__hit" x={x - slot / 2} y={PAD.top} width={slot} height={innerH + PAD.bottom} />
              <rect className="chart__bar chart__bar--income" x={x - bar - 1} y={y(d.income)} width={bar} height={y(0) - y(d.income)} />
              <rect className="chart__bar chart__bar--expense" x={x + 1} y={y(d.expense)} width={bar} height={y(0) - y(d.expense)} />
              <text className="chart__label chart__label--x" x={x} y={H - 8} textAnchor="middle">
                {monthLabel(d.month, true)}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="chart__legend">
        <span>
          <i className="dot dot--income" /> Receitas
        </span>
        <span>
          <i className="dot dot--expense" /> Despesas
        </span>
        <span className="chart__readout">
          {active
            ? `${monthLabel(active.month)} · ${money(active.income)} de receita · ${money(active.expense)} de despesa`
            : 'passe o mouse num mês para ver os valores; clique para abrir'}
        </span>
      </figcaption>
    </figure>
  );
}
