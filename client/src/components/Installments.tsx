import type { InstallmentsOverview } from '../types';
import { dateLabel, money, moneyShort, monthLabel } from '../utils/format';

interface Props {
  data: InstallmentsOverview;
  onSelectMonth: (month: string) => void;
}

/** Quanto já está comprometido com parcelas nos próximos meses e quais compras ainda estão sendo pagas. */
export function Installments({ data, onSelectMonth }: Props) {
  const max = Math.max(1, ...data.months.map((m) => m.total));
  const committed = data.months.reduce((s, m) => s + m.total, 0);
  if (data.purchases.length === 0) {
    return <div className="empty-mini">Nenhuma parcela a pagar a partir deste mês. Marque "Compra parcelada" ao lançar uma despesa.</div>;
  }
  return (
    <div className="inst">
      <div className="inst__months">
        {data.months.map((m, i) => (
          <button key={m.month} className="inst__month" onClick={() => onSelectMonth(m.month)} title={`${m.count} parcela(s)`}>
            <span className="inst__value">{m.total > 0 ? moneyShort(m.total) : '—'}</span>
            <span className="inst__track">
              <span className="inst__bar" style={{ height: `${(m.total / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
            </span>
            <span className="inst__label">{monthLabel(m.month, true)}</span>
          </button>
        ))}
      </div>
      <p className="muted small">
        <strong className="inst__total">{money(committed)}</strong> já comprometidos com parcelas nos próximos {data.months.length} meses.
      </p>
      <ul className="inst__list">
        {data.purchases.map((p) => {
          const remaining = p.installments - p.charged;
          return (
            <li key={p.id}>
              <div className="inst__row">
                <span className="inst__name">
                  <i className="dot" style={{ background: p.categoryColor }} />
                  {p.description}
                </span>
                <span className="muted small">{money(p.totalAmount)} em {p.installments}x</span>
              </div>
              <div className="inst__progress" aria-label={`${p.charged} de ${p.installments} pagas`}>
                {Array.from({ length: p.installments }, (_, i) => (
                  <span key={i} className={i < p.charged ? 'is-paid' : i === p.charged ? 'is-next' : ''} />
                ))}
              </div>
              <div className="inst__row muted small">
                <span>
                  {p.charged === 0 ? 'nenhuma cobrada ainda' : `${p.charged} de ${p.installments} cobradas`} · faltam {remaining}
                </span>
                <span>
                  próxima {dateLabel(p.nextDate)}/{p.nextDate.slice(2, 4)} · <strong>{money(p.nextAmount)}</strong>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
