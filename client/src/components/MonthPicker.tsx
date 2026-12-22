import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { DayTotal } from '../types';
import { addMonths, currentMonth, money, moneyShort, monthLabel, today } from '../utils/format';
import { IconCalendar, IconLeft, IconRight } from './Icons';

interface Props {
  month: string;
  onChange: (month: string) => void;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function MonthPicker({ month, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const [days, setDays] = useState<DayTotal[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const isCurrent = month === currentMonth();

  useEffect(() => setYear(Number(month.slice(0, 4))), [month]);

  // Gastos de cada dia do mês escolhido, para o calendário.
  useEffect(() => {
    if (!open) return;
    let active = true;
    api.daily(month).then((d) => active && setDays(d)).catch(() => active && setDays([]));
    return () => {
      active = false;
    };
  }, [open, month]);

  // Fecha ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const [y, m] = month.split('-').map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const total = new Date(y, m, 0).getDate();
  const byDay = new Map(days.map((d) => [Number(d.date.slice(8)), d]));
  const maxExpense = Math.max(1, ...days.map((d) => d.expense));
  const monthExpense = days.reduce((s, d) => s + d.expense, 0);
  const now = today();
  const thisMonth = currentMonth();

  return (
    <div className="month-picker" ref={ref}>
      <button className="icon-btn" onClick={() => onChange(addMonths(month, -1))} aria-label="Mês anterior">
        <IconLeft />
      </button>
      <button className={`month-picker__label ${open ? 'is-open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="dialog">
        <IconCalendar />
        <span>{monthLabel(month)}</span>
      </button>
      <button className="icon-btn" onClick={() => onChange(addMonths(month, 1))} aria-label="Próximo mês">
        <IconRight />
      </button>
      {!isCurrent && (
        <button className="month-picker__today" onClick={() => onChange(currentMonth())}>
          hoje
        </button>
      )}

      {open && (
        <div className="calendar" role="dialog" aria-label="Escolher mês">
          <div className="calendar__year">
            <button className="icon-btn" onClick={() => setYear(year - 1)} aria-label="Ano anterior">
              <IconLeft />
            </button>
            <strong>{year}</strong>
            <button className="icon-btn" onClick={() => setYear(year + 1)} aria-label="Próximo ano">
              <IconRight />
            </button>
          </div>
          <div className="calendar__months">
            {MONTHS.map((name, i) => {
              const value = `${year}-${String(i + 1).padStart(2, '0')}`;
              return (
                <button
                  key={value}
                  className={`calendar__month ${value === month ? 'is-selected' : ''} ${value === thisMonth ? 'is-today' : ''}`}
                  onClick={() => onChange(value)}
                >
                  {name}
                </button>
              );
            })}
          </div>

          <div className="calendar__head">
            <span>{monthLabel(month)}</span>
            <span className="muted">{money(monthExpense)} em despesas</span>
          </div>
          <div className="calendar__grid">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="calendar__weekday">
                {d}
              </span>
            ))}
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`e${i}`} />
            ))}
            {Array.from({ length: total }, (_, i) => {
              const day = i + 1;
              const info = byDay.get(day);
              const iso = `${month}-${String(day).padStart(2, '0')}`;
              const level = info?.expense ? Math.ceil((info.expense / maxExpense) * 4) : 0;
              return (
                <span
                  key={day}
                  className={`calendar__day level-${level} ${iso === now ? 'is-today' : ''} ${iso > now ? 'is-future' : ''}`}
                  title={info ? `${day}/${m}: ${money(info.expense)} de despesa${info.income ? `, ${money(info.income)} de receita` : ''}` : `${day}/${m}: sem lançamentos`}
                >
                  <b>{day}</b>
                  {info?.expense ? <small>{moneyShort(info.expense).replace('R$ ', '')}</small> : null}
                  {info?.income ? <i className="calendar__income" /> : null}
                </span>
              );
            })}
          </div>
          <div className="calendar__legend">
            <span>menos</span>
            {[1, 2, 3, 4].map((l) => (
              <i key={l} className={`calendar__swatch level-${l}`} />
            ))}
            <span>mais gasto</span>
            <span className="calendar__legend-income">
              <i className="calendar__income" /> teve receita
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
