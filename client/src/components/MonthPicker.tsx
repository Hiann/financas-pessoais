import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api/client';
import { useScrollLock } from '../hooks/useScrollLock';
import type { DayTotal, MonthTotals } from '../types';
import { addMonths, currentMonth, money, moneyShort, monthLabel, today } from '../utils/format';
import { LiquidGlass } from './LiquidGlass';
import { IconCalendar, IconLeft, IconRight, IconX } from './Icons';

interface Props {
  month: string;
  onChange: (month: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPickDay: (date: string) => void;
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function MonthPicker({ month, onChange, open, onOpenChange: setOpen, onPickDay }: Props) {
  const isCurrent = month === currentMonth();
  useScrollLock(open);

  return (
    <div className="month-picker">
      <LiquidGlass blur={8} />
      <button className="icon-btn" onClick={() => onChange(addMonths(month, -1))} aria-label="Mês anterior">
        <IconLeft />
      </button>
      <button className="month-picker__label" onClick={() => setOpen(true)} aria-haspopup="dialog" title="Abrir calendário">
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
      {open &&
        createPortal(
        <CalendarDialog
          month={month}
          onClose={() => setOpen(false)}
          onPick={(m) => {
            onChange(m);
            setOpen(false);
          }}
          onPickDay={(d) => {
            setOpen(false);
            onPickDay(d);
          }}
        />,
          document.body,
        )}
    </div>
  );
}

interface DialogProps {
  month: string;
  onClose: () => void;
  onPick: (month: string) => void;
  onPickDay: (date: string) => void;
}

/**
 * Calendário em tela cheia: à esquerda o ano e os 12 meses (com o total gasto em cada um),
 * à direita os dias do mês destacado. Clicar num mês só mostra os dias; "Abrir" leva o painel para ele.
 */
function CalendarDialog({ month, onClose, onPick, onPickDay }: DialogProps) {
  const [draft, setDraft] = useState(month);
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const [yearTotals, setYearTotals] = useState<MonthTotals[]>([]);
  const [days, setDays] = useState<DayTotal[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    api.monthly(`${year}-12`, 12).then((r) => active && setYearTotals(r)).catch(() => active && setYearTotals([]));
    return () => {
      active = false;
    };
  }, [year]);

  useEffect(() => {
    let active = true;
    api.daily(draft).then((r) => active && setDays(r)).catch(() => active && setDays([]));
    return () => {
      active = false;
    };
  }, [draft]);

  function moveDraft(delta: number) {
    const next = addMonths(draft, delta);
    setDraft(next);
    setYear(Number(next.slice(0, 4)));
  }

  const thisMonth = currentMonth();
  const now = today();
  const [y, m] = draft.split('-').map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const total = new Date(y, m, 0).getDate();
  const byDay = new Map(days.map((d) => [Number(d.date.slice(8)), d]));
  const maxExpense = Math.max(1, ...days.map((d) => d.expense));
  const draftExpense = days.reduce((s, d) => s + d.expense, 0);
  const draftIncome = days.reduce((s, d) => s + d.income, 0);
  const maxMonth = Math.max(1, ...yearTotals.map((t) => t.expense));

  return (
    <div className="cal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal" role="dialog" aria-modal="true" aria-label="Escolher mês">
        <LiquidGlass blur={14} />
        <div className="cal__scroll">
        <header className="cal__header">
          <div>
            <span className="cal__eyebrow">calendário</span>
            <h2>Escolha o mês</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <IconX />
          </button>
        </header>

        <div className="cal__body">
          <section className="cal__months-panel">
            <div className="cal__year">
              <button className="cal__arrow" onClick={() => setYear(year - 1)} aria-label="Ano anterior">
                <IconLeft />
              </button>
              <strong>{year}</strong>
              <button className="cal__arrow" onClick={() => setYear(year + 1)} aria-label="Próximo ano">
                <IconRight />
              </button>
            </div>
            <div className="cal__months">
              {MONTHS.map((name, i) => {
                const value = `${year}-${String(i + 1).padStart(2, '0')}`;
                const t = yearTotals.find((x) => x.month === value);
                const future = value > thisMonth;
                return (
                  <button
                    key={value}
                    className={`cal__month ${value === draft ? 'is-selected' : ''} ${value === month ? 'is-open' : ''} ${future ? 'is-future' : ''}`}
                    onClick={() => setDraft(value)}
                    onDoubleClick={() => onPick(value)}
                  >
                    <span className="cal__month-name">
                      {name.slice(0, 3)}
                      {value === thisMonth && <em>atual</em>}
                    </span>
                    <span className="cal__month-value">{t && t.expense > 0 ? moneyShort(t.expense) : '—'}</span>
                    <span className="cal__month-bar">
                      <span style={{ width: `${((t?.expense ?? 0) / maxMonth) * 100}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="cal__hint">Valores = despesas do mês. Clique num mês para ver os dias; dois cliques para abrir. Clique num dia para ver os lançamentos dele.</p>
          </section>

          <section className="cal__days-panel">
            <div className="cal__days-head">
              <button className="cal__arrow" onClick={() => moveDraft(-1)} aria-label="Mês anterior">
                <IconLeft />
              </button>
              <div className="cal__days-title">
                <strong>{monthLabel(draft)}</strong>
                <span>
                  <b className="is-expense">{money(draftExpense)}</b> gastos · <b className="is-income">{money(draftIncome)}</b> recebidos
                </span>
              </div>
              <button className="cal__arrow" onClick={() => moveDraft(1)} aria-label="Próximo mês">
                <IconRight />
              </button>
            </div>
            <div className="cal__grid">
              {WEEKDAYS.map((d) => (
                <span key={d} className="cal__weekday">
                  {d}
                </span>
              ))}
              {Array.from({ length: firstWeekday }, (_, i) => (
                <span key={`e${i}`} className="cal__blank" />
              ))}
              {Array.from({ length: total }, (_, i) => {
                const day = i + 1;
                const info = byDay.get(day);
                const iso = `${draft}-${String(day).padStart(2, '0')}`;
                const level = info?.expense ? Math.max(1, Math.ceil((info.expense / maxExpense) * 4)) : 0;
                return (
                  <button
                    key={day}
                    onClick={() => onPickDay(iso)}
                    className={`cal__day level-${level} ${iso === now ? 'is-today' : ''} ${iso > now ? 'is-future' : ''}`}
                    title={`${info ? `${money(info.expense)} de despesa${info.income ? ` · ${money(info.income)} de receita` : ''}` : 'Sem lançamentos'} · clique para ver os lançamentos do dia`}
                  >
                    <b>{day}</b>
                    {info?.expense ? <small>{moneyShort(info.expense).replace('R$ ', '')}</small> : null}
                    {info?.income ? <i className="cal__income" title="Teve receita" /> : null}
                  </button>
                );
              })}
            </div>
            <div className="cal__legend">
              <span>Gasto no dia:</span>
              <span className="cal__scale">
                pouco
                {[1, 2, 3, 4].map((l) => (
                  <i key={l} className={`level-${l}`} />
                ))}
                muito
              </span>
              <span className="cal__legend-income">
                <i className="cal__income" /> entrou dinheiro
              </span>
            </div>
          </section>
        </div>

        <footer className="cal__footer">
          <button className="btn btn--ghost" onClick={() => onPick(thisMonth)}>
            <span className="cal__long">Ir para o mês atual</span>
            <span className="cal__short">Mês atual</span>
          </button>
          <div className="cal__footer-right">
            <button className="btn btn--ghost" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn btn--primary" onClick={() => onPick(draft)}>
              Abrir {monthLabel(draft)}
            </button>
          </div>
        </footer>
        </div>
      </div>
    </div>
  );
}
