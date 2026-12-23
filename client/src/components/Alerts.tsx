import type { InstallmentsOverview, MonthSummary, RecurringBill } from '../types';
import { currentMonth, money } from '../utils/format';

type Level = 'bad' | 'warn' | 'info' | 'good';
interface Alert {
  key: string;
  level: Level;
  text: string;
  action?: { label: string; run: () => void };
}

interface Props {
  month: string;
  summary: MonthSummary;
  installments: InstallmentsOverview | null;
  recurring: RecurringBill[];
  onFilterCategory: (id: number) => void;
  onLaunchRecurring: () => void;
  onOpenRecurring: () => void;
}

/** Avisos em frases curtas, do mais urgente para o menos. */
export function Alerts({ month, summary, installments, recurring, onFilterCategory, onLaunchRecurring, onOpenRecurring }: Props) {
  const alerts: Alert[] = [];
  const pending = recurring.filter((r) => !r.launched && !r.startsLater);

  for (const c of summary.byCategory) {
    if (c.type !== 'expense' || !c.budget) continue;
    if (c.total > c.budget) {
      alerts.push({
        key: `over-${c.categoryId}`,
        level: 'bad',
        text: `Você passou ${money(c.total - c.budget)} do limite de ${c.name}.`,
        action: { label: 'Ver gastos', run: () => onFilterCategory(c.categoryId) },
      });
    } else if (c.total >= c.budget * 0.8) {
      alerts.push({
        key: `warn-${c.categoryId}`,
        level: 'warn',
        text: `${c.name} já usou ${Math.round((c.total / c.budget) * 100)}% do limite. Restam ${money(c.budget - c.total)}.`,
        action: { label: 'Ver gastos', run: () => onFilterCategory(c.categoryId) },
      });
    }
  }

  if (summary.balance < 0) {
    alerts.push({ key: 'neg', level: 'bad', text: `Neste mês saiu ${money(-summary.balance)} a mais do que entrou.` });
  }

  if (pending.length > 0) {
    const total = pending.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
    alerts.push({
      key: 'rec',
      level: 'info',
      text: `${pending.length} conta${pending.length > 1 ? 's' : ''} fixa${pending.length > 1 ? 's' : ''} ainda não lançada${pending.length > 1 ? 's' : ''} neste mês${total ? ` (${money(total)} em despesas)` : ''}.`,
      action: { label: 'Lançar agora', run: onLaunchRecurring },
    });
  }

  const nextInst = installments?.months[0];
  if (month >= currentMonth() && nextInst && nextInst.total > 0) {
    alerts.push({ key: 'inst', level: 'info', text: `${nextInst.count} parcela${nextInst.count > 1 ? 's' : ''} somando ${money(nextInst.total)} neste mês.` });
  }

  if (alerts.length === 0) {
    alerts.push({
      key: 'ok',
      level: 'good',
      text: summary.count === 0 ? 'Nenhum lançamento neste mês ainda.' : 'Tudo em dia: nenhum limite estourado e as contas fixas estão lançadas.',
      action: recurring.length === 0 ? { label: 'Cadastrar contas fixas', run: onOpenRecurring } : undefined,
    });
  }

  return (
    <ul className="alerts">
      {alerts.slice(0, 5).map((a) => (
        <li key={a.key} className={`alert alert--${a.level}`}>
          <span className="alert__dot" />
          <span className="alert__text">{a.text}</span>
          {a.action && (
            <button className="alert__btn" onClick={a.action.run}>
              {a.action.label} →
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
