import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from './api/client';
import { Alerts } from './components/Alerts';
import { Budgets } from './components/Budgets';
import { CategoryDonut } from './components/CategoryDonut';
import { CategoryManager } from './components/CategoryManager';
import { CumulativeChart } from './components/CumulativeChart';
import { BankImport } from './components/BankImport';
import { IconEye, IconEyeOff, IconMenu, IconPlus, IconTag } from './components/Icons';
import { InfoTip } from './components/InfoTip';
import { Installments } from './components/Installments';
import { Login } from './components/Login';
import { Modal } from './components/Modal';
import { MonthlyChart } from './components/MonthlyChart';
import { MonthPicker } from './components/MonthPicker';
import { MonthText } from './components/MonthText';
import { Onboarding } from './components/Onboarding';
import { QuickAdd } from './components/QuickAdd';
import { RecurringManager } from './components/RecurringManager';
import { Shortcuts } from './components/Shortcuts';
import { PAGES, Sidebar, type Page } from './components/Sidebar';
import { StatCards, StatSkeleton } from './components/StatCards';
import { ToastProvider, useToast } from './components/Toast';
import { fileToBase64, TransactionForm, type FormResult } from './components/TransactionForm';
import { EMPTY_FILTERS, TransactionsTable } from './components/TransactionsTable';
import { WeeklyChart } from './components/WeeklyChart';
import { useFinance } from './hooks/useFinance';
import { CardsPage } from './pages/CardsPage';
import { GoalsPage } from './pages/GoalsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage, type ThemePref } from './pages/SettingsPage';
import { TrashPage } from './pages/TrashPage';
import type { Card, Filters, Transaction } from './types';
import { addMonths, currentMonth, isPrivate, monthLabel, setPrivacy } from './utils/format';

type ModalState = { kind: 'create' } | { kind: 'edit'; transaction: Transaction } | { kind: 'categories' } | { kind: 'shortcuts' } | { kind: 'import' } | null;

const media = window.matchMedia('(prefers-color-scheme: light)');
const applyTheme = (pref: ThemePref) => {
  document.documentElement.dataset.theme = pref === 'system' ? (media.matches ? 'light' : 'dark') : pref;
};

function readPage(): Page {
  const hash = location.hash.slice(1) as Page;
  return PAGES.some((p) => p.id === hash) ? hash : 'overview';
}

function Section({ n, title, tip, children, className }: { n: string; title: string; tip?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="section-label">
        <span className="accent">{n}</span> / {title} {tip && <InfoTip text={tip} />}
      </div>
      {children}
    </section>
  );
}

function Dashboard({ authRequired, onLogout }: { authRequired: boolean; onLogout: () => void }) {
  const toast = useToast();
  const [page, setPageState] = useState<Page>(readPage);
  const [month, setMonth] = useState(currentMonth);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [modal, setModal] = useState<ModalState>(null);
  const [theme, setTheme] = useState<ThemePref>(() => (localStorage.getItem('financas_theme') as ThemePref) || 'system');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('financas_sidebar') === 'mini');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [privacy, setPrivacyState] = useState(isPrivate);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [cards, setCards] = useState<Card[]>([]);
  const { categories, summary, monthly, daily, installments, recurring, page: list, loading, error, refresh, version } = useFinance(month, filters);

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem('financas_theme', theme);
    if (theme !== 'system') return;
    const onChange = () => applyTheme('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  useEffect(() => localStorage.setItem('financas_sidebar', collapsed ? 'mini' : 'full'), [collapsed]);
  useEffect(() => {
    api.cards(month).then(setCards).catch(() => setCards([]));
  }, [month, version]);
  useEffect(() => {
    const onHash = () => setPageState(readPage());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  function setPage(p: Page) {
    if (p !== page) history.pushState(null, '', `#${p}`);
    setPageState(p);
    window.scrollTo({ top: 0 });
  }

  function togglePrivacy() {
    setPrivacy(!privacy);
    setPrivacyState(!privacy);
  }

  function changeMonth(next: string) {
    setMonth(next);
    setFilters((f) => ({ ...f, from: null, to: null, page: 1 }));
  }

  /** Abre a página de lançamentos já filtrada. */
  function showList(patch: Partial<Filters>, inMonth?: string) {
    if (inMonth) setMonth(inMonth);
    setFilters({ ...EMPTY_FILTERS, ...patch });
    setPage('transactions');
  }
  const showDay = (date: string) => showList({ from: date, to: date }, date.slice(0, 7));
  const filterCategory = (id: number) => showList({ type: 'expense', categoryId: id });

  async function launchRecurring() {
    const { launched } = await api.launchRecurring(month);
    toast(launched ? `${launched} conta(s) fixa(s) lançada(s)` : 'Nada pendente', launched ? 'success' : 'info');
    refresh();
  }

  async function loadDemo() {
    const { created } = await api.loadDemo();
    toast(`${created} lançamentos de exemplo carregados`);
    refresh();
  }

  // Atalhos de teclado (ignorados enquanto se digita num campo ou com janela aberta).
  const keyState = useRef({ month, modal, calendarOpen });
  keyState.current = { month, modal, calendarOpen };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest?.('input, textarea, select, [contenteditable]')) return;
      const st = keyState.current;
      if (st.modal || st.calendarOpen) return;
      const k = e.key.toLowerCase();
      const byNumber = PAGES.find((p) => p.key === k);
      const actions: Record<string, () => void> = {
        n: () => setModal({ kind: 'create' }),
        c: () => setModal({ kind: 'categories' }),
        f: () => setPage('recurring'),
        m: () => setCalendarOpen(true),
        p: () => togglePrivacyRef.current(),
        l: () => {
          setPage('overview');
          setTimeout(() => (document.querySelector('.quick input') as HTMLInputElement | null)?.focus(), 50);
        },
        '?': () => setModal({ kind: 'shortcuts' }),
        arrowleft: () => changeMonth(addMonths(st.month, -1)),
        arrowright: () => changeMonth(addMonths(st.month, 1)),
        '/': () => {
          setPage('transactions');
          setTimeout(() => (document.getElementById('busca') as HTMLInputElement | null)?.focus(), 50);
        },
      };
      if (byNumber) actions[k] = () => setPage(byNumber.id);
      if (actions[k]) {
        e.preventDefault();
        actions[k]();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePrivacyRef = useRef(togglePrivacy);
  togglePrivacyRef.current = togglePrivacy;

  async function saveTransaction(result: FormResult) {
    let id: number | null = null;
    if (result.kind === 'purchase') {
      const { installments } = await api.createPurchase(result.data);
      toast(`${installments.length} parcelas lançadas, a primeira em ${monthLabel(installments[0].date.slice(0, 7))}`);
    } else if (modal?.kind === 'edit') {
      id = modal.transaction.id;
      await api.updateTransaction(id, result.data);
      toast('Lançamento atualizado');
    } else {
      const created = await api.createTransaction(result.data);
      id = created.id;
      toast(`${created.type === 'income' ? 'Receita' : 'Despesa'} adicionada`);
      const createdMonth = created.date.slice(0, 7);
      if (createdMonth !== month) toast(`Lançado em ${monthLabel(createdMonth)}`, 'info');
    }
    if (id && result.receipt) {
      if (result.receipt.size > 5 * 1024 * 1024) toast('Comprovante maior que 5 MB não foi enviado', 'error');
      else await api.uploadReceipt(id, { name: result.receipt.name, mime: result.receipt.type, data: await fileToBase64(result.receipt) });
    } else if (id && result.removeReceipt) await api.deleteReceipt(id);
    setModal(null);
    refresh();
  }

  const pending = recurring.filter((r) => !r.launched).length;
  const current = PAGES.find((p) => p.id === page)!;
  const empty = summary !== null && summary.count === 0 && monthly.every((m) => m.income === 0 && m.expense === 0);
  const listProps = {
    month,
    categories,
    filters,
    onFilters: setFilters,
    onEdit: (t: Transaction) => setModal({ kind: 'edit', transaction: t }),
    onCreate: () => setModal({ kind: 'create' }),
    onChange: refresh,
  };

  return (
    <div className={`app ${collapsed ? 'app--mini' : ''}`}>
      <Sidebar page={page} onPage={setPage} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} mobileOpen={mobileMenu} onCloseMobile={() => setMobileMenu(false)} badges={{ recurring: pending }} />

      <div className="app__main">
        <header className="topbar">
          <div className="topbar__left">
            <button className="icon-btn topbar__menu" onClick={() => setMobileMenu(true)} aria-label="Abrir menu">
              <IconMenu />
            </button>
            <h2 className="topbar__title">{current.label}</h2>
          </div>
          <MonthPicker month={month} onChange={changeMonth} open={calendarOpen} onOpenChange={setCalendarOpen} onPickDay={showDay} />
          <div className="topbar__right">
            <button className="theme-btn" onClick={togglePrivacy} title={privacy ? 'Mostrar valores (P)' : 'Esconder valores (P)'} aria-pressed={privacy}>
              {privacy ? <IconEyeOff /> : <IconEye />}
            </button>
            <button className="theme-btn" onClick={() => setModal({ kind: 'shortcuts' })} title="Atalhos de teclado (?)">
              ?
            </button>
            <button className="btn btn--ghost hide-sm" onClick={() => setModal({ kind: 'categories' })} title="Categorias (C)">
              <IconTag /> Categorias
            </button>
            <button className="btn btn--primary" onClick={() => setModal({ kind: 'create' })} title="Novo lançamento (N)">
              <IconPlus /> <span className="hide-sm">Novo lançamento</span>
            </button>
          </div>
        </header>

        <main className="content" key={page}>
          {error && (
            <div className="banner" role="alert">
              <span className="banner__dot" />
              <span>
                Não foi possível falar com a API: <strong>{error}</strong>
              </span>
            </div>
          )}

          {page === 'overview' && (
            <>
              <QuickAdd categories={categories} onCreated={refresh} />
              {empty ? (
                <Onboarding onDemo={loadDemo} onCreate={() => setModal({ kind: 'create' })} onRecurring={() => setPage('recurring')} onImport={() => setModal({ kind: 'import' })} />
              ) : (
                <>
                  {summary && (
                    <Alerts
                      month={month}
                      summary={summary}
                      installments={installments}
                      recurring={recurring}
                      onFilterCategory={filterCategory}
                      onLaunchRecurring={launchRecurring}
                      onOpenRecurring={() => setPage('recurring')}
                    />
                  )}
                  <Section n="01" title={`resumo de ${monthLabel(month)}`}>
                    {summary ? <StatCards month={month} summary={summary} recurring={recurring} /> : <StatSkeleton />}
                    {summary && <MonthText month={month} summary={summary} />}
                  </Section>
                  <div className="grid-2 grid-2--even">
                    <Section n="02" title="gastos por semana" tip="Semanas de domingo a sábado. Clique numa barra para ver os lançamentos da semana.">
                      <div className="card">{loading && !summary ? <div className="skeleton skeleton--chart" /> : <WeeklyChart month={month} daily={daily} onPick={(from, to) => showList({ from, to })} />}</div>
                    </Section>
                    <Section n="03" title="gasto acumulado no mês" tip="Soma do que foi gasto até cada dia. A linha tracejada é a projeção no ritmo atual. Clique num dia para ver os lançamentos dele.">
                      <div className="card">
                        {summary ? <CumulativeChart month={month} daily={daily} income={summary.income} previousExpense={summary.previous.expense} onPickDay={showDay} /> : <div className="skeleton skeleton--chart" />}
                      </div>
                    </Section>
                  </div>
                  <div className="grid-2 grid-2--even">
                    <Section n="04" title="para onde foi o dinheiro" tip="Despesas do mês por categoria. Clique numa categoria para ver os lançamentos dela.">
                      <div className="card">{summary ? <CategoryDonut items={summary.byCategory} total={summary.expense} onPick={filterCategory} /> : <div className="skeleton skeleton--chart" />}</div>
                    </Section>
                    <Section n="05" title="limites do mês" tip="Defina quanto quer gastar no máximo em cada categoria. A barra fica vermelha quando passa.">
                      <div className="card">{summary ? <Budgets month={month} categories={categories} totals={summary.byCategory} onChange={refresh} /> : <div className="skeleton skeleton--chart" />}</div>
                    </Section>
                  </div>
                  <Section n="06" title="últimos lançamentos">
                    <div className="card">
                      <TransactionsTable {...listProps} page={list && { ...list, items: list.items.slice(0, 6) }} compact />
                      <button className="link-btn see-all" onClick={() => setPage('transactions')}>
                        ver todos os lançamentos →
                      </button>
                    </div>
                  </Section>
                </>
              )}
            </>
          )}

          {page === 'transactions' && (
            <div className="card">
              <TransactionsTable {...listProps} page={list} />
            </div>
          )}

          {page === 'recurring' && (
            <div className="page">
              <p className="muted page__intro-text">Contas que se repetem todo mês. Cadastre uma vez e lance com um clique quando chegar o dia.</p>
              <div className="card">
                <RecurringManager month={month} items={recurring} categories={categories} onChange={refresh} />
              </div>
            </div>
          )}

          {page === 'installments' && (
            <div className="page">
              <p className="muted page__intro-text">Quanto já está comprometido com compras parceladas nos próximos meses. Clique num mês para ir até ele.</p>
              <div className="card">{installments ? <Installments data={installments} onSelectMonth={changeMonth} /> : <div className="skeleton skeleton--chart" />}</div>
              <Section n="12" title="meses anteriores e próximos">
                <div className="card">
                  <MonthlyChart data={monthly} selected={month} onSelect={changeMonth} />
                </div>
              </Section>
            </div>
          )}

          {page === 'cards' && <CardsPage month={month} version={version} onChange={refresh} onShowInvoice={(c) => showList({ type: 'expense', from: c.invoice.from, to: c.invoice.to, cardId: c.id })} />}
          {page === 'goals' && <GoalsPage version={version} onChange={refresh} />}
          {page === 'reports' && <ReportsPage month={month} monthly={monthly} summary={summary} onSelectMonth={changeMonth} onPickCategory={filterCategory} />}
          {page === 'trash' && <TrashPage version={version} onChange={refresh} />}
          {page === 'settings' && <SettingsPage categories={categories} theme={theme} onTheme={setTheme} authRequired={authRequired} onLogout={onLogout} onChange={refresh} />}

          <footer className="footer">
            <span>React · Node.js · MySQL</span>
            <span>
              feito por <a href="https://github.com/Hiann" target="_blank" rel="noreferrer">Hiann</a>
            </span>
          </footer>
        </main>
      </div>

      <Modal open={modal?.kind === 'create' || modal?.kind === 'edit'} title={modal?.kind === 'edit' ? 'Editar lançamento' : 'Novo lançamento'} onClose={() => setModal(null)}>
        {(modal?.kind === 'create' || modal?.kind === 'edit') && (
          <TransactionForm categories={categories} cards={cards} initial={modal.kind === 'edit' ? modal.transaction : undefined} onSubmit={saveTransaction} onCancel={() => setModal(null)} />
        )}
      </Modal>
      <Modal open={modal?.kind === 'shortcuts'} title="Atalhos de teclado" onClose={() => setModal(null)}>
        <Shortcuts />
      </Modal>
      <Modal open={modal?.kind === 'categories'} title="Categorias" onClose={() => setModal(null)} wide>
        <CategoryManager categories={categories} onChange={refresh} />
      </Modal>
      <Modal open={modal?.kind === 'import'} title="Importar extrato" onClose={() => setModal(null)} wide>
        {modal?.kind === 'import' && (
          <BankImport
            categories={categories}
            onDone={() => {
              setModal(null);
              refresh();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function Gate() {
  const [state, setState] = useState<'loading' | 'login' | 'ok'>('loading');
  const [required, setRequired] = useState(false);
  const check = () =>
    api
      .session()
      .then((s) => {
        setRequired(s.required);
        setState(s.authenticated ? 'ok' : 'login');
      })
      .catch(() => setState('ok'));
  useEffect(() => {
    void check();
    const onAuth = () => setState('login');
    window.addEventListener('financas:auth', onAuth);
    return () => window.removeEventListener('financas:auth', onAuth);
  }, []);
  if (state === 'loading') return null;
  if (state === 'login') return <Login onDone={() => setState('ok')} />;
  return (
    <Dashboard
      authRequired={required}
      onLogout={async () => {
        await api.logout();
        setState('login');
      }}
    />
  );
}

export default function App() {
  return (
    <ToastProvider>
      <Gate />
    </ToastProvider>
  );
}
