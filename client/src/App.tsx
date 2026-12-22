import { useEffect, useState } from 'react';
import { api } from './api/client';
import { Budgets } from './components/Budgets';
import { CategoryDonut } from './components/CategoryDonut';
import { CategoryManager } from './components/CategoryManager';
import { IconPlus, IconTag } from './components/Icons';
import { Modal } from './components/Modal';
import { MonthlyChart } from './components/MonthlyChart';
import { MonthPicker } from './components/MonthPicker';
import { StatCards } from './components/StatCards';
import { ToastProvider, useToast } from './components/Toast';
import { TransactionForm } from './components/TransactionForm';
import { TransactionsTable } from './components/TransactionsTable';
import { useFinance } from './hooks/useFinance';
import type { Filters, Transaction, TransactionInput } from './types';
import { currentMonth, monthLabel } from './utils/format';

const EMPTY_FILTERS: Filters = { type: 'all', categoryId: null, search: '', page: 1 };

type ModalState = { kind: 'create' } | { kind: 'edit'; transaction: Transaction } | { kind: 'categories' } | null;

function Dashboard() {
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [modal, setModal] = useState<ModalState>(null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'dark');
  const { categories, summary, monthly, page, loading, error, refresh } = useFinance(month, filters);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('financas_theme', theme);
  }, [theme]);

  function changeMonth(next: string) {
    setMonth(next);
    setFilters((f) => ({ ...f, page: 1 }));
  }

  async function saveTransaction(data: TransactionInput) {
    if (modal?.kind === 'edit') {
      await api.updateTransaction(modal.transaction.id, data);
      toast('Lançamento atualizado');
    } else {
      const created = await api.createTransaction(data);
      toast(`${created.type === 'income' ? 'Receita' : 'Despesa'} adicionada`);
      const createdMonth = created.date.slice(0, 7);
      if (createdMonth !== month) toast(`Lançado em ${monthLabel(createdMonth)}`, 'info');
    }
    setModal(null);
    refresh();
  }

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden />
          <div className="brand__text">
            <h1>
              financas<span className="accent">.</span>pessoais
            </h1>
            <span className="brand__meta">controle de receitas e despesas</span>
          </div>
        </div>
        <MonthPicker month={month} onChange={changeMonth} />
        <div className="topbar__right">
          <button className="theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? 'Claro' : 'Escuro'}
          </button>
          <button className="btn btn--ghost" onClick={() => setModal({ kind: 'categories' })}>
            <IconTag /> Categorias
          </button>
          <button className="btn btn--primary" onClick={() => setModal({ kind: 'create' })}>
            <IconPlus /> Novo lançamento
          </button>
        </div>
      </header>

      <main className="content">
        {error && (
          <div className="banner" role="alert">
            <span className="banner__dot" />
            <span>
              Não foi possível falar com a API: <strong>{error}</strong>
            </span>
          </div>
        )}

        <div className="section-label">
          <span className="accent">01</span> / resumo de {monthLabel(month)}
        </div>
        {summary ? <StatCards summary={summary} /> : loading && <div className="skeleton skeleton--stats" />}

        <div className="grid-2">
          <section>
            <div className="section-label">
              <span className="accent">02</span> / últimos 12 meses
            </div>
            <div className="card">
              <MonthlyChart data={monthly} selected={month} onSelect={changeMonth} />
            </div>
          </section>
          <section>
            <div className="section-label">
              <span className="accent">03</span> / para onde foi o dinheiro
            </div>
            <div className="card">
              {summary && (
                <CategoryDonut
                  items={summary.byCategory}
                  total={summary.expense}
                  onPick={(id) => setFilters({ ...EMPTY_FILTERS, type: 'expense', categoryId: id })}
                />
              )}
            </div>
          </section>
        </div>

        <div className="grid-2 grid-2--wide-right">
          <section>
            <div className="section-label">
              <span className="accent">04</span> / limites do mês
            </div>
            <div className="card">{summary && <Budgets month={month} categories={categories} totals={summary.byCategory} onChange={refresh} />}</div>
          </section>
          <section>
            <div className="section-label">
              <span className="accent">05</span> / lançamentos
            </div>
            <div className="card">
              <TransactionsTable
                month={month}
                page={page}
                categories={categories}
                filters={filters}
                onFilters={setFilters}
                onEdit={(t) => setModal({ kind: 'edit', transaction: t })}
                onCreate={() => setModal({ kind: 'create' })}
                onChange={refresh}
              />
            </div>
          </section>
        </div>

        <footer className="footer">
          <span>React · Node.js · MySQL</span>
          <span>
            feito por <a href="https://github.com/Hiann" target="_blank" rel="noreferrer">Hiann</a>
          </span>
        </footer>
      </main>

      <Modal
        open={modal?.kind === 'create' || modal?.kind === 'edit'}
        title={modal?.kind === 'edit' ? 'Editar lançamento' : 'Novo lançamento'}
        onClose={() => setModal(null)}
      >
        <TransactionForm
          categories={categories}
          initial={modal?.kind === 'edit' ? modal.transaction : undefined}
          onSubmit={saveTransaction}
          onCancel={() => setModal(null)}
        />
      </Modal>
      <Modal open={modal?.kind === 'categories'} title="Categorias" onClose={() => setModal(null)} wide>
        <CategoryManager categories={categories} onChange={refresh} />
      </Modal>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <Dashboard />
    </ToastProvider>
  );
}
