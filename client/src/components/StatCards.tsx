import { useCountUp } from '../hooks/useCountUp';
import type { MonthSummary, RecurringBill } from '../types';
import { change, currentMonth, daysInMonth, money, today } from '../utils/format';
import { InfoTip } from './InfoTip';

function Delta({ value, inverse = false }: { value: number | null; inverse?: boolean }) {
  if (value === null) return <span className="stat__hint">sem mês anterior para comparar</span>;
  const good = inverse ? value <= 0 : value >= 0;
  return (
    <span className={`stat__hint ${good ? 'is-good' : 'is-bad'}`}>
      {value >= 0 ? '▲' : '▼'} {Math.abs(value).toFixed(1).replace('.', ',')}% vs. mês anterior
    </span>
  );
}

const Money = ({ value }: { value: number }) => <>{money(useCountUp(value))}</>;

/** Quanto dá para gastar por dia até o fim do mês sem ficar no vermelho. */
export function dailyAllowance(month: string, summary: MonthSummary, recurring: RecurringBill[]) {
  const pendingFixed = recurring.filter((r) => !r.launched && !r.startsLater && r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const available = summary.balance - pendingFixed;
  const now = currentMonth();
  if (month < now) return { kind: 'past' as const, available };
  const days = month === now ? daysInMonth(month) - Number(today().slice(8)) + 1 : daysInMonth(month);
  return { kind: 'open' as const, available, days, perDay: available > 0 ? available / days : 0, pendingFixed };
}

export function StatCards({ month, summary, recurring }: { month: string; summary: MonthSummary; recurring: RecurringBill[] }) {
  const savings = summary.income > 0 ? (summary.balance / summary.income) * 100 : null;
  const allowance = dailyAllowance(month, summary, recurring);
  const perDay = useCountUp(allowance.kind === 'open' ? allowance.perDay : 0);
  return (
    <div className="stats">
      <div className="stat stat--up">
        <span className="stat__label">
          <span className="stat__idx">01</span> Receitas <InfoTip text="Tudo o que entrou neste mês: salário, freelas e outras receitas." />
        </span>
        <strong className="stat__value"><Money value={summary.income} /></strong>
        <Delta value={change(summary.income, summary.previous.income)} />
      </div>
      <div className="stat stat--down">
        <span className="stat__label">
          <span className="stat__idx">02</span> Despesas <InfoTip text="Tudo o que saiu neste mês, incluindo as parcelas que caem nele." />
        </span>
        <strong className="stat__value"><Money value={summary.expense} /></strong>
        <Delta value={change(summary.expense, summary.previous.expense)} inverse />
      </div>
      <div className={`stat ${summary.balance >= 0 ? 'stat--accent' : 'stat--down'}`}>
        <span className="stat__label">
          <span className="stat__idx">03</span> Saldo do mês <InfoTip text="Receitas menos despesas do mês. Negativo quer dizer que saiu mais do que entrou." />
        </span>
        <strong className="stat__value"><Money value={summary.balance} /></strong>
        <span className="stat__hint">
          {summary.count} lançamento{summary.count === 1 ? '' : 's'} · {savings === null ? 'sem receita' : `sobrou ${savings.toFixed(0)}% da receita`}
        </span>
      </div>
      <div className={`stat stat--highlight ${allowance.kind === 'open' && allowance.available <= 0 ? 'stat--down' : ''}`}>
        <span className="stat__label">
          <span className="stat__idx">04</span> Pode gastar por dia{' '}
          <InfoTip text="O saldo do mês, menos as contas fixas que ainda não foram lançadas, dividido pelos dias que faltam (contando hoje)." />
        </span>
        {allowance.kind === 'past' ? (
          <>
            <strong className="stat__value">—</strong>
            <span className="stat__hint">mês já encerrado</span>
          </>
        ) : allowance.available <= 0 ? (
          <>
            <strong className="stat__value">R$ 0</strong>
            <span className="stat__hint is-bad">o mês já está no vermelho</span>
          </>
        ) : (
          <>
            <strong className="stat__value">{money(perDay)}</strong>
            <span className="stat__hint">
              {money(allowance.available)} livres para {allowance.days} dia{allowance.days === 1 ? '' : 's'}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function StatSkeleton() {
  return (
    <div className="stats">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="stat">
          <span className="skeleton skeleton--line" style={{ width: '40%' }} />
          <span className="skeleton skeleton--big" />
          <span className="skeleton skeleton--line" style={{ width: '70%' }} />
        </div>
      ))}
    </div>
  );
}
