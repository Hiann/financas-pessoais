import { useEffect, useState } from 'react';
import { useCountUp } from '../hooks/useCountUp';
import { api } from '../api/client';
import { useToast } from '../components/Toast';
import { QuickAdd } from '../components/QuickAdd';
import { TransactionsTable } from '../components/TransactionsTable';
import type { PayTarget } from '../components/PayDialog';
import { dailyAllowance } from '../components/StatCards';
import type { WeekSummary, Account, Category, Filters, MonthSummary, RecurringBill, Transaction, TransactionPage, UpcomingItem } from '../types';
import { currentMonth, dateLabel, money, monthLabel, today } from '../utils/format';

interface Props {
  month: string;
  summary: MonthSummary | null;
  accounts: Account[];
  upcoming: UpcomingItem[] | null;
  recurring: RecurringBill[];
  categories: Category[];
  list: TransactionPage | null;
  filters: Filters;
  onFilters: (f: Filters) => void;
  onEdit: (t: Transaction) => void;
  onCreate: () => void;
  onChange: () => void;
  onPay: (t: PayTarget) => void;
  onGo: (page: 'transactions' | 'settings' | 'planning') => void;
  onCategory: (id: number) => void;
}

const Money = ({ value, className }: { value: number; className?: string }) => <span className={className}>{money(useCountUp(value))}</span>;

function whenLabel(date: string) {
  const now = today();
  if (date < now) return { text: 'atrasada', late: true };
  if (date === now) return { text: 'hoje', late: false };
  const diff = Math.round((new Date(`${date}T00:00:00Z`).getTime() - new Date(`${now}T00:00:00Z`).getTime()) / 86_400_000);
  return { text: diff === 1 ? 'amanhã' : `em ${diff} dias`, late: false };
}

export function HomePage(p: Props) {
  const toast = useToast();
  const [week, setWeek] = useState<WeekSummary | null>(null);
  useEffect(() => { api.week().then(setWeek).catch(() => {}); }, [p.summary]);
  async function quitar(id: number, description: string) {
    try {
      await api.setPaid(id);
      toast(`"${description}" quitado hoje`, 'success', { label: 'Desfazer', run: async () => { await api.unsetPaid(id); p.onChange(); } });
      p.onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }
  const { month, summary, accounts, upcoming } = p;
  const total = accounts.reduce((s, a) => s + a.balance, 0);
  const allowance = summary ? dailyAllowance(month, summary, p.recurring) : null;
  const isCurrent = month === currentMonth();
  const spentPct = summary && summary.income > 0 ? Math.min(100, (summary.expense / summary.income) * 100) : summary?.expense ? 100 : 0;
  const top = (summary?.byCategory ?? []).filter((c) => c.type === 'expense' && c.total > 0).sort((a, b) => b.total - a.total).slice(0, 4);
  const topMax = Math.max(1, ...top.map((c) => c.total));
  const over = (summary?.byCategory ?? []).filter((c) => c.budget && c.total > c.budget);
  const near = (summary?.byCategory ?? []).filter((c) => c.budget && c.total <= c.budget && c.total >= c.budget * 0.8);
  const due = (upcoming ?? []).filter((u) => u.type === 'expense').reduce((s, u) => s + u.amount, 0);

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__block">
          <span className="eyebrow">Saldo nas contas</span>
          {accounts.length ? (
            <>
              <Money value={total} className={`hero__big ${total < 0 ? 'is-bad' : ''}`} />
              <div className="accounts-row">
                {accounts.map((a) => (
                  <span key={a.id} className="account-chip" style={{ ['--acc' as string]: a.color }}>
                    <i /> {a.name} <strong>{money(a.balance)}</strong>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="hero__empty">
              <p>Cadastre suas contas (banco, carteira) com o saldo de hoje e o painel passa a mostrar quanto você tem de verdade.</p>
              <button className="btn btn--primary btn--sm" onClick={() => p.onGo('settings')}>
                Cadastrar contas
              </button>
            </div>
          )}
        </div>

        <div className="hero__block hero__month">
          <span className="eyebrow">{isCurrent ? 'Este mês' : monthLabel(month)}</span>
          {summary ? (
            <>
              <div className="hero__row">
                <div>
                  <small>Sobrou</small>
                  <Money value={summary.balance} className={`hero__mid ${summary.balance < 0 ? 'is-bad' : ''}`} />
                </div>
                {allowance?.kind === 'open' && (
                  <div className="hero__right">
                    <small>Pode gastar por dia</small>
                    <span className={`hero__mid ${allowance.available <= 0 ? 'is-bad' : 'accent'}`}>{allowance.available > 0 ? money(allowance.perDay) : 'R$ 0'}</span>
                  </div>
                )}
              </div>
              <div className="flow" aria-label={`Gastou ${spentPct.toFixed(0)}% do que entrou`}>
                <span className={`flow__bar ${spentPct >= 100 ? 'is-over' : ''}`} style={{ width: `${spentPct}%` }} />
              </div>
              <div className="flow__legend">
                <span>
                  <i className="dot dot--in" /> Entrou <strong>{money(summary.income)}</strong>
                </span>
                <span>
                  <i className="dot dot--out" /> Saiu <strong>{money(summary.expense)}</strong>
                </span>
              </div>
            </>
          ) : (
            <div className="skeleton skeleton--block" />
          )}
        </div>
      </section>

      <QuickAdd categories={p.categories} accounts={accounts} onCreated={p.onChange} />

      {near.length > 0 && over.length === 0 && (
        <button className="notice notice--warn" onClick={() => p.onCategory(near[0].categoryId)}>
          <span className="notice__dot" />
          {near.length === 1
            ? `${near[0].name} já usou ${Math.round((near[0].total / near[0].budget!) * 100)}% do limite do mês. Faltam ${money(near[0].budget! - near[0].total)}.`
            : `${near.length} categorias estão perto do limite: ${near.map((c) => c.name).join(', ')}.`}
          <span className="notice__go">ver →</span>
        </button>
      )}

      {over.length > 0 && (
        <button className="notice" onClick={() => p.onCategory(over[0].categoryId)}>
          <span className="notice__dot" />
          {over.length === 1 ? `${over[0].name} passou do limite do mês em ${money(over[0].total - over[0].budget!)}.` : `${over.length} categorias passaram do limite: ${over.map((c) => c.name).join(', ')}.`}
          <span className="notice__go">ver →</span>
        </button>
      )}

      {week && (
        <section className="panel week">
          <header className="panel__head">
            <h3>Esta semana</h3>
            <span className="panel__meta">{dateLabel(week.from).slice(0, 5)} a {dateLabel(week.to).slice(0, 5)}</span>
          </header>
          <div className="week__body">
            <div>
              <span className="week__total">{money(week.total)}</span>
              <small className="muted">
                {week.count} gasto{week.count === 1 ? '' : 's'}
                {week.previous > 0 && (
                  <> · <b className={week.total > week.previous ? 'is-bad' : 'is-good'}>
                    {week.total > week.previous ? '▲' : '▼'} {Math.abs(Math.round(((week.total - week.previous) / week.previous) * 100))}%
                  </b> que no mesmo trecho da semana passada ({money(week.previous)})</>
                )}
              </small>
            </div>
            {week.byCategory.length > 0 && (
              <ul className="week__cats">
                {week.byCategory.slice(0, 3).map((c) => (
                  <li key={c.categoryId}><i style={{ background: c.color }} />{c.name}<strong>{money(c.total)}</strong></li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <div className="home__grid">
        <section className="panel">
          <header className="panel__head">
            <h3>A pagar nos próximos 7 dias</h3>
            {due > 0 && <span className="panel__meta">{money(due)}</span>}
          </header>
          {upcoming === null ? (
            <div className="skeleton skeleton--block" />
          ) : upcoming.length === 0 ? (
            <p className="panel__empty">Nada vencendo. Tudo em dia.</p>
          ) : (
            <ul className="due-list">
              {upcoming.map((u) => {
                const w = whenLabel(u.date);
                return (
                  <li key={`${u.kind}-${u.id}-${u.month}`} className="due">
                    <span className={`due__date ${w.late ? 'is-late' : ''}`}>
                      <strong>{dateLabel(u.date).slice(0, 2)}</strong>
                      <small>{w.text}</small>
                    </span>
                    <span className="due__desc">
                      <strong>{u.description}</strong>
                      <small>{u.kind === 'invoice' ? 'fatura do cartão' : u.kind === 'recurring' ? 'conta fixa' : (u.categoryName ?? 'agendado')}</small>
                    </span>
                    <span className={`due__amount ${u.type === 'income' ? 'is-income' : ''}`}>{money(u.amount)}</span>
                    {u.kind === 'scheduled' && u.type === 'expense' ? (
                      <button className="btn btn--ghost btn--sm" onClick={() => quitar(u.id, u.description)}>Quitei</button>
                    ) : u.kind === 'scheduled' ? (
                      <span className="due__tag">agendado</span>
                    ) : (
                      <button className="btn btn--ghost btn--sm" onClick={() => p.onPay({ kind: u.kind as 'recurring' | 'invoice', id: u.id, month: u.month, description: u.description, amount: u.amount, type: u.type })}>
                        {u.type === 'income' ? 'Recebi' : 'Paguei'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <header className="panel__head">
            <h3>Onde mais gastou</h3>
            <button className="link-btn" onClick={() => p.onGo('planning')}>
              limites
            </button>
          </header>
          {top.length === 0 ? (
            <p className="panel__empty">Nenhuma despesa neste mês.</p>
          ) : (
            <ul className="top-list">
              {top.map((c) => {
                const overBudget = c.budget !== null && c.total > c.budget;
                return (
                  <li key={c.categoryId}>
                    <button onClick={() => p.onCategory(c.categoryId)}>
                      <span className="top-list__name">
                        <i className="dot" style={{ background: c.color }} /> {c.name}
                      </span>
                      <span className={`top-list__value ${overBudget ? 'is-bad' : ''}`}>
                        {money(c.total)}
                        {c.budget ? <small> de {money(c.budget)}</small> : null}
                      </span>
                      <span className="top-list__bar">
                        <span style={{ width: `${(c.total / topMax) * 100}%`, background: overBudget ? 'var(--down)' : c.color }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section className="panel">
        <header className="panel__head">
          <h3>Últimos lançamentos</h3>
          <button className="link-btn" onClick={() => p.onGo('transactions')}>
            ver todos
          </button>
        </header>
        <TransactionsTable
          month={month}
          page={p.list && { ...p.list, items: p.list.items.slice(0, 5) }}
          categories={p.categories}
          filters={p.filters}
          onFilters={p.onFilters}
          onEdit={p.onEdit}
          onCreate={p.onCreate}
          onChange={p.onChange}
          compact
        />
      </section>
    </div>
  );
}
