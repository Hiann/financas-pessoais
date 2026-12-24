import { useEffect, useRef, useState } from 'react';
import { api } from './api/client';
import { IconEye, IconEyeOff, IconMoon, IconPlus, IconSettings, IconSun } from './components/Icons';
import { LogoMark } from './components/Logo';
import { LiquidGlass } from './components/LiquidGlass';
import { Login } from './components/Login';
import { Modal } from './components/Modal';
import { MonthPicker } from './components/MonthPicker';
import { Onboarding } from './components/Onboarding';
import { PayDialog, type PayTarget } from './components/PayDialog';
import { Shortcuts } from './components/Shortcuts';
import { BottomNav, PAGES, Sidebar, type Page } from './components/Sidebar';
import { ToastProvider, useToast } from './components/Toast';
import { fileToBase64, TransactionForm, type FormResult } from './components/TransactionForm';
import { EMPTY_FILTERS, TransactionsTable } from './components/TransactionsTable';
import { BankImport } from './components/BankImport';
import { WeeklyRecap } from './components/WeeklyRecap';
import { useFinance } from './hooks/useFinance';
import { HomePage } from './pages/HomePage';
import { PlanningPage } from './pages/PlanningPage';
import { GoalsPage } from './pages/GoalsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage, type ThemePref } from './pages/SettingsPage';
import type { Filters, Transaction } from './types';
import { addMonths, currentMonth, isPrivate, monthLabel, setPrivacy } from './utils/format';

type ModalState = { kind: 'create' } | { kind: 'edit'; transaction: Transaction } | { kind: 'shortcuts' } | { kind: 'import' } | null;

const media = window.matchMedia('(prefers-color-scheme: light)');
const applyTheme = (pref: ThemePref) => {
  document.documentElement.dataset.theme = pref === 'system' ? (media.matches ? 'light' : 'dark') : pref;
};

function readPage(): Page {
  const hash = location.hash.slice(1) as Page;
  return PAGES.some((p) => p.id === hash) ? hash : 'home';
}

function Dashboard({ authRequired, onLogout }: { authRequired: boolean; onLogout: () => void }) {
  const toast = useToast();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Com o site aberto, renova a sessão a cada 2 minutos; fechado, ela cai em 10.
  useEffect(() => {
    if (!authRequired) return;
    const beat = () => api.session().then((s) => { if (!s.authenticated) window.dispatchEvent(new Event('financas:auth')); }).catch(() => {});
    const id = window.setInterval(beat, 2 * 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') beat(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [authRequired]);
  const [page, setPageState] = useState<Page>(readPage);
  const [month, setMonth] = useState(currentMonth);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [modal, setModal] = useState<ModalState>(null);
  const [pay, setPay] = useState<PayTarget | null>(null);
  const [theme, setTheme] = useState<ThemePref>(() => (localStorage.getItem('financas_theme') as ThemePref) || 'system');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('financas_sidebar') === 'mini');
  const [privacy, setPrivacyState] = useState(isPrivate);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const data = useFinance(month, filters);
  const { categories, summary, monthly, daily, installments, recurring, page: list, accounts, upcoming, cards, error, refresh, version } = data;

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
  /** Abre Lançamentos já filtrado. */
  function showList(patch: Partial<Filters>, inMonth?: string) {
    if (inMonth) setMonth(inMonth);
    setFilters({ ...EMPTY_FILTERS, ...patch });
    setPage('transactions');
  }
  const filterCategory = (id: number) => showList({ type: 'expense', categoryId: id });
  const showDay = (date: string) => showList({ from: date, to: date }, date.slice(0, 7));

  async function loadDemo() {
    const { created } = await api.loadDemo();
    toast(`${created} lançamentos de exemplo carregados`);
    refresh();
  }

  // Atalhos de teclado (ignorados enquanto se digita ou com janela aberta).
  const keyState = useRef({ month, modal, calendarOpen, privacy });
  keyState.current = { month, modal, calendarOpen, privacy };
  const togglePrivacyRef = useRef(togglePrivacy);
  togglePrivacyRef.current = togglePrivacy;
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
        m: () => setCalendarOpen(true),
        p: () => togglePrivacyRef.current(),
        l: () => {
          setPage('home');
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
      if (created.date.slice(0, 7) !== month) toast(`Lançado em ${monthLabel(created.date.slice(0, 7))}`, 'info');
    }
    if (id && result.receipt) {
      if (result.receipt.size > 5 * 1024 * 1024) toast('Comprovante maior que 5 MB não foi enviado', 'error');
      else await api.uploadReceipt(id, { name: result.receipt.name, mime: result.receipt.type, data: await fileToBase64(result.receipt) });
    } else if (id && result.removeReceipt) await api.deleteReceipt(id);
    setModal(null);
    refresh();
  }

  const current = PAGES.find((p) => p.id === page)!;
  const isLight = theme === 'light' || (theme === 'system' && media.matches);
  const empty = summary !== null && monthly.length > 0 && monthly.every((m) => m.income === 0 && m.expense === 0) && accounts.length === 0;
  const lateOrToday = (upcoming ?? []).length;
  const badges = { home: lateOrToday || undefined };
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
      <Sidebar page={page} onPage={setPage} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} badges={badges} onLogout={authRequired ? onLogout : undefined} />

      <div className="app__main">
        <header className={`topbar ${scrolled ? 'is-scrolled' : ''}`}>
          <span className="topbar__logo only-mobile">
            <LogoMark size={28} />
          </span>
          <h1 className="topbar__title">{current.label}</h1>
          <MonthPicker month={month} onChange={changeMonth} open={calendarOpen} onOpenChange={setCalendarOpen} onPickDay={showDay} />
          <div className="topbar__right">
            <LiquidGlass blur={8} />
            <button className="icon-btn icon-btn--soft" onClick={togglePrivacy} title={privacy ? 'Mostrar valores (P)' : 'Esconder valores (P)'} aria-pressed={privacy}>
              {privacy ? <IconEyeOff /> : <IconEye />}
            </button>
            <button
              className="icon-btn icon-btn--soft"
              onClick={() => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light')}
              title={isLight ? 'Usar tema escuro' : 'Usar tema claro'}
              aria-label={isLight ? 'Usar tema escuro' : 'Usar tema claro'}
            >
              {isLight ? <IconMoon /> : <IconSun />}
            </button>
            <button className="icon-btn icon-btn--soft only-mobile" onClick={() => setPage('settings')} aria-label="Ajustes">
              <IconSettings />
            </button>
            <button className="btn btn--primary hide-mobile" onClick={() => setModal({ kind: 'create' })} title="Novo lançamento (N)">
              <IconPlus /> Lançar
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

          {page === 'home' &&
            (empty ? (
              <Onboarding onDemo={loadDemo} onCreate={() => setModal({ kind: 'create' })} onRecurring={() => setPage('settings')} onImport={() => setModal({ kind: 'import' })} />
            ) : (
              <HomePage
                {...listProps}
                summary={summary}
                accounts={accounts}
                upcoming={upcoming}
                recurring={recurring}
                list={list}
                onPay={setPay}
                onGo={setPage}
                onCategory={filterCategory}
              />
            ))}

          {page === 'transactions' && (
            <section className="panel">
              <TransactionsTable {...listProps} page={list} />
            </section>
          )}

          {page === 'planning' && (
            <PlanningPage
              month={month}
              version={version}
              categories={categories}
              recurring={recurring}
              installments={installments}
              summary={summary}
              onChange={refresh}
              onSelectMonth={changeMonth}
              onPay={setPay}
              onShowInvoice={(from, to, cardId) => showList({ type: 'expense', from, to, cardId })}
            />
          )}

          {page === 'goals' && <GoalsPage version={version} onChange={refresh} />}

          {page === 'reports' && (
            <ReportsPage month={month} monthly={monthly} summary={summary} daily={daily} onSelectMonth={changeMonth} onPickCategory={filterCategory} onPickRange={(from, to) => showList({ from, to })} />
          )}

          {page === 'settings' && (
            <SettingsPage categories={categories} accounts={accounts} version={version} theme={theme} onTheme={setTheme} authRequired={authRequired} onLogout={onLogout} onChange={refresh} />
          )}

          <footer className="footer">
            <span>
              Atalhos: <kbd>N</kbd> lançar · <kbd>?</kbd> todos
            </span>
            <span>
              feito por <a href="https://github.com/Hiann" target="_blank" rel="noreferrer">Hiann</a>
            </span>
          </footer>
        </main>
      </div>

      <BottomNav page={page} onPage={setPage} onAdd={() => setModal({ kind: 'create' })} badges={badges} onLogout={authRequired ? onLogout : undefined} />

      <Modal open={modal?.kind === 'create' || modal?.kind === 'edit'} title={modal?.kind === 'edit' ? 'Editar lançamento' : 'Novo lançamento'} onClose={() => setModal(null)}>
        {(modal?.kind === 'create' || modal?.kind === 'edit') && (
          <TransactionForm categories={categories} cards={cards} accounts={accounts} initial={modal.kind === 'edit' ? modal.transaction : undefined} onSubmit={saveTransaction} onCancel={() => setModal(null)} />
        )}
      </Modal>
      <WeeklyRecap />
      <Modal open={modal?.kind === 'shortcuts'} title="Atalhos de teclado" onClose={() => setModal(null)}>
        <Shortcuts />
      </Modal>
      <Modal open={modal?.kind === 'import'} title="Importar extrato" onClose={() => setModal(null)} wide>
        {modal?.kind === 'import' && (
          <BankImport
            categories={categories}
            accounts={accounts}
            onDone={() => {
              setModal(null);
              refresh();
            }}
          />
        )}
      </Modal>
      <PayDialog target={pay} accounts={accounts} onClose={() => setPay(null)} onDone={refresh} />
    </div>
  );
}

function Gate() {
  const [state, setState] = useState<'loading' | 'login' | 'ok'>('loading');
  const [required, setRequired] = useState(false);
  const [methods, setMethods] = useState({ google: false, password: true });
  useEffect(() => {
    api
      .session()
      .then((s) => {
        setRequired(s.required);
        setMethods({ google: !!s.google, password: s.password ?? true });
        setState(s.authenticated ? 'ok' : 'login');
      })
      .catch(() => setState('ok'));
    const onAuth = () => setState('login');
    window.addEventListener('financas:auth', onAuth);
    return () => window.removeEventListener('financas:auth', onAuth);
  }, []);
  if (state === 'loading') return null;
  if (state === 'login') return <Login onDone={() => setState('ok')} google={methods.google} password={methods.password} />;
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
