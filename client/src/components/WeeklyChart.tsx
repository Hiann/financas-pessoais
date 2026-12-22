import { useState } from 'react';
import type { DayTotal } from '../types';
import { dateLabel, money, moneyShort, today } from '../utils/format';
import { weeksOfMonth } from '../utils/weeks';

interface Props {
  month: string;
  daily: DayTotal[];
  /** Clique numa semana: mostra os lançamentos dela. */
  onPick?: (from: string, to: string) => void;
}

/** Quanto foi gasto em cada semana do mês, com a média por semana. */
export function WeeklyChart({ month, daily, onPick }: Props) {
  const weeks = weeksOfMonth(month, daily);
  const [hover, setHover] = useState<number | null>(null);
  const now = today();
  const max = Math.max(1, ...weeks.map((w) => w.expense));
  const elapsed = weeks.filter((w) => w.start <= now);
  const avg = elapsed.length ? elapsed.reduce((s, w) => s + w.expense, 0) / elapsed.length : 0;
  const biggest = weeks.reduce((a, b) => (b.expense > a.expense ? b : a), weeks[0]);
  const shown = hover !== null ? weeks[hover] : null;

  return (
    <div className="weekly">
      <div className="weekly__bars" key={month}>
        {weeks.map((w, i) => {
          const isNow = w.start <= now && now <= w.end;
          const future = w.start > now;
          return (
            <button
              type="button"
              key={w.start}
              title="Ver os lançamentos desta semana"
              onClick={() => onPick?.(w.start, w.end)}
              className={`weekly__col ${isNow ? 'is-now' : ''} ${future ? 'is-future' : ''}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="weekly__value">{w.expense > 0 ? moneyShort(w.expense) : '—'}</span>
              <div className="weekly__track">
                <div className="weekly__bar" style={{ height: `${(w.expense / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
              </div>
              <span className="weekly__label">
                Sem {i + 1}
                <small>
                  {dateLabel(w.start)}–{dateLabel(w.end)}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="weekly__foot">
        {shown ? (
          <span>
            {dateLabel(shown.start)} a {dateLabel(shown.end)}: <strong>{money(shown.expense)}</strong> de despesa
            {shown.income > 0 && <> e {money(shown.income)} de receita</>}
          </span>
        ) : (
          <>
            <span>
              Média por semana <strong>{money(avg)}</strong>
            </span>
            {biggest && biggest.expense > 0 && (
              <span>
                Semana mais cara <strong>{dateLabel(biggest.start)}–{dateLabel(biggest.end)}</strong>
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
