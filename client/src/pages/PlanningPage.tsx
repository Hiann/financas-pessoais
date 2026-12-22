import { Budgets } from '../components/Budgets';
import { Installments } from '../components/Installments';
import type { PayTarget } from '../components/PayDialog';
import { RecurringManager } from '../components/RecurringManager';
import { Tabs, useTab } from '../components/Tabs';
import type { Category, InstallmentsOverview, MonthSummary, RecurringBill } from '../types';
import { CardsPage } from './CardsPage';
import { GoalsPage } from './GoalsPage';

const TABS = ['recurring', 'installments', 'cards', 'goals', 'budgets'] as const;
type Tab = (typeof TABS)[number];

interface Props {
  month: string;
  version: number;
  categories: Category[];
  recurring: RecurringBill[];
  installments: InstallmentsOverview | null;
  summary: MonthSummary | null;
  onChange: () => void;
  onSelectMonth: (m: string) => void;
  onPay: (t: PayTarget) => void;
  onShowInvoice: (from: string, to: string, cardId: number) => void;
}

const INTRO: Record<Tab, string> = {
  recurring: 'Contas que se repetem todo mês. Cadastre uma vez; quando pagar, marque como paga na tela inicial.',
  installments: 'Quanto já está comprometido com compras parceladas nos próximos meses.',
  cards: 'Fatura de cada cartão no mês, com as compras no crédito. Ao pagar, o valor sai da conta escolhida.',
  goals: 'Dinheiro separado para objetivos. Com prazo, o painel calcula quanto guardar por mês.',
  budgets: 'Quanto você quer gastar no máximo em cada categoria neste mês.',
};

export function PlanningPage(p: Props) {
  const [tab, setTab] = useTab<Tab>('planning', 'recurring', TABS);
  const pending = p.recurring.filter((r) => !r.launched).length;
  return (
    <div className="page">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'recurring', label: 'Contas fixas', badge: pending },
          { id: 'installments', label: 'Parcelas' },
          { id: 'cards', label: 'Cartões' },
          { id: 'goals', label: 'Metas' },
          { id: 'budgets', label: 'Limites' },
        ]}
      />
      <p className="page__lead">{INTRO[tab]}</p>
      {tab === 'recurring' && (
        <div className="panel">
          <RecurringManager month={p.month} items={p.recurring} categories={p.categories} onChange={p.onChange} />
        </div>
      )}
      {tab === 'installments' && <div className="panel">{p.installments ? <Installments data={p.installments} onSelectMonth={p.onSelectMonth} /> : <div className="skeleton skeleton--block" />}</div>}
      {tab === 'cards' && <CardsPage month={p.month} version={p.version} onChange={p.onChange} onPay={p.onPay} onShowInvoice={(c) => p.onShowInvoice(c.invoice.from, c.invoice.to, c.id)} />}
      {tab === 'goals' && <GoalsPage version={p.version} onChange={p.onChange} />}
      {tab === 'budgets' && <div className="panel">{p.summary ? <Budgets month={p.month} categories={p.categories} totals={p.summary.byCategory} onChange={p.onChange} /> : <div className="skeleton skeleton--block" />}</div>}
    </div>
  );
}
