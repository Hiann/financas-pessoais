import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Logo } from './Logo';
import { IconChart, IconFlag, IconHome, IconList, IconLogout, IconMore, IconPlus, IconSettings, IconTarget } from './Icons';
import { LiquidGlass } from './LiquidGlass';

export type Page = 'home' | 'transactions' | 'planning' | 'goals' | 'reports' | 'settings';

export const PAGES: { id: Page; label: string; short?: string; icon: ReactNode; key: string }[] = [
  { id: 'home', label: 'Início', icon: <IconHome />, key: '1' },
  { id: 'transactions', label: 'Lançamentos', short: 'Extrato', icon: <IconList />, key: '2' },
  { id: 'planning', label: 'Planejamento', short: 'Planejar', icon: <IconTarget />, key: '3' },
  { id: 'goals', label: 'Metas', icon: <IconFlag />, key: '4' },
  { id: 'reports', label: 'Relatórios', icon: <IconChart />, key: '5' },
  { id: 'settings', label: 'Ajustes', icon: <IconSettings />, key: '6' },
];

interface Props {
  page: Page;
  onPage: (p: Page) => void;
  collapsed: boolean;
  onToggle: () => void;
  badges: Partial<Record<Page, number>>;
  onLogout?: () => void;
}

function NavItem({ p, active, onPage, badge, i }: { p: (typeof PAGES)[number]; active: boolean; onPage: (p: Page) => void; badge?: number; i: number }) {
  return (
    <button
      className={`sidebar__item ${active ? 'is-active' : ''}`}
      onClick={() => onPage(p.id)}
      aria-current={active ? 'page' : undefined}
      title={`${p.label} (${p.key})`}
      style={{ ['--i' as string]: i }}
    >
      <span className="sidebar__icon">{p.icon}</span>
      <span className="sidebar__label">{p.label}</span>
      {badge ? <span className="sidebar__badge">{badge}</span> : null}
      <span className="sidebar__tip" aria-hidden>
        {p.label}
      </span>
    </button>
  );
}

/** Menu lateral (computador): 4 páginas e Ajustes embaixo. Recolhe para só os ícones. */
export function Sidebar({ page, onPage, collapsed, onToggle, badges, onLogout }: Props) {
  const ref = useRef<HTMLElement>(null);
  // Rolar o mouse em cima do menu não rola a página de trás.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, []);
  const main = PAGES.filter((p) => p.id !== 'settings');
  const settings = PAGES.find((p) => p.id === 'settings')!;
  return (
    <aside ref={ref} className={`sidebar ${collapsed ? 'is-collapsed' : ''}`} aria-label="Menu">
      <div className="sidebar__top">
        <Logo hideTextClass="sidebar__label" />
      </div>
      <nav className="sidebar__nav">
        {main.map((p, i) => (
          <NavItem key={p.id} p={p} i={i} active={page === p.id} onPage={onPage} badge={badges[p.id]} />
        ))}
      </nav>
      <div className="sidebar__bottom">
        <NavItem p={settings} i={main.length} active={page === 'settings'} onPage={onPage} />
        {onLogout && (
          <button className="sidebar__item sidebar__logout" onClick={onLogout} title="Sair" style={{ ['--i' as string]: main.length + 1 }}>
            <span className="sidebar__icon"><IconLogout /></span>
            <span className="sidebar__label">Sair</span>
            <span className="sidebar__tip" aria-hidden>Sair</span>
          </button>
        )}
        <button className="sidebar__toggle" onClick={onToggle} aria-label={collapsed ? 'Abrir menu' : 'Recolher menu'} title={collapsed ? 'Abrir menu' : 'Recolher menu'}>
          <svg className="sidebar__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 6l-6 6 6 6" />
          </svg>
          <span className="sidebar__label">Recolher</span>
        </button>
      </div>
    </aside>
  );
}

/** Barra fixa embaixo (celular), com o botão de lançar no meio. */
export function BottomNav({ page, onPage, onAdd, badges, onLogout }: { page: Page; onPage: (p: Page) => void; onAdd: () => void; badges: Partial<Record<Page, number>>; onLogout?: () => void }) {
  const [more, setMore] = useState(false);
  const byId = (id: Page) => PAGES.find((p) => p.id === id)!;
  const extra = [byId('goals'), byId('reports'), byId('settings')];
  const go = (id: Page) => { setMore(false); onPage(id); };
  const render = (p: (typeof PAGES)[number]) => (
    <button key={p.id} className={`bottomnav__item ${page === p.id && !more ? 'is-active' : ''}`} onClick={() => go(p.id)} aria-current={page === p.id ? 'page' : undefined} aria-label={p.label} title={p.label}>
      {p.icon}
      <span>{p.short ?? p.label}</span>
      {badges[p.id] ? <i className="bottomnav__badge">{badges[p.id]}</i> : null}
    </button>
  );
  const extraActive = extra.some((p) => p.id === page);
  const tabs = [byId('home'), byId('transactions'), byId('planning')];
  const current = more || extraActive ? 3 : Math.max(0, tabs.findIndex((p) => p.id === page));
  return (
    <>
      {more && <div className="bottomnav__scrim" onClick={() => setMore(false)} />}
      {more && (
        <div className="bottomnav__sheet" role="menu">
          <LiquidGlass blur={14} />
          {extra.map((p) => (
            <button key={p.id} role="menuitem" className={page === p.id ? 'is-active' : ''} onClick={() => go(p.id)}>
              {p.icon}
              <span>{p.label}</span>
            </button>
          ))}
          {onLogout && (
            <button role="menuitem" className="is-logout" onClick={() => { setMore(false); onLogout(); }}>
              <IconLogout />
              <span>Sair</span>
            </button>
          )}
        </div>
      )}
      <nav className="bottomnav" aria-label="Menu">
        <div className="bottomnav__tabs" style={{ '--aba': current } as CSSProperties}>
          <LiquidGlass />
          <span className="bottomnav__pill" />
          {tabs.map(render)}
          <button className={`bottomnav__item ${extraActive || more ? 'is-active' : ''}`} onClick={() => setMore(!more)} aria-expanded={more} aria-label="Mais">
            <IconMore />
            <span>Mais</span>
          </button>
        </div>
        <button className="bottomnav__add" onClick={() => { setMore(false); onAdd(); }} aria-label="Novo lançamento">
          <LiquidGlass />
          <IconPlus />
        </button>
      </nav>
    </>
  );
}
