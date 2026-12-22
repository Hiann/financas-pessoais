import type { ReactNode } from 'react';
import { IconChart, IconHome, IconList, IconPlus, IconSettings, IconTarget } from './Icons';

export type Page = 'home' | 'transactions' | 'planning' | 'reports' | 'settings';

export const PAGES: { id: Page; label: string; icon: ReactNode; key: string }[] = [
  { id: 'home', label: 'Início', icon: <IconHome />, key: '1' },
  { id: 'transactions', label: 'Lançamentos', icon: <IconList />, key: '2' },
  { id: 'planning', label: 'Planejamento', icon: <IconTarget />, key: '3' },
  { id: 'reports', label: 'Relatórios', icon: <IconChart />, key: '4' },
  { id: 'settings', label: 'Ajustes', icon: <IconSettings />, key: '5' },
];

interface Props {
  page: Page;
  onPage: (p: Page) => void;
  collapsed: boolean;
  onToggle: () => void;
  badges: Partial<Record<Page, number>>;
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
export function Sidebar({ page, onPage, collapsed, onToggle, badges }: Props) {
  const main = PAGES.filter((p) => p.id !== 'settings');
  const settings = PAGES.find((p) => p.id === 'settings')!;
  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`} aria-label="Menu">
      <div className="sidebar__top">
        <div className="brand">
          <span className="brand__mark" aria-hidden />
          <span className="brand__name sidebar__label">
            financas<span className="accent">.</span>pessoais
          </span>
        </div>
      </div>
      <nav className="sidebar__nav">
        {main.map((p, i) => (
          <NavItem key={p.id} p={p} i={i} active={page === p.id} onPage={onPage} badge={badges[p.id]} />
        ))}
      </nav>
      <div className="sidebar__bottom">
        <NavItem p={settings} i={main.length} active={page === 'settings'} onPage={onPage} />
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
export function BottomNav({ page, onPage, onAdd, badges }: { page: Page; onPage: (p: Page) => void; onAdd: () => void; badges: Partial<Record<Page, number>> }) {
  const items = PAGES.filter((p) => p.id !== 'settings');
  const render = (p: (typeof PAGES)[number]) => (
    <button key={p.id} className={`bottomnav__item ${page === p.id ? 'is-active' : ''}`} onClick={() => onPage(p.id)} aria-current={page === p.id ? 'page' : undefined}>
      {p.icon}
      <span>{p.label}</span>
      {badges[p.id] ? <i className="bottomnav__badge">{badges[p.id]}</i> : null}
    </button>
  );
  return (
    <nav className="bottomnav" aria-label="Menu">
      {items.slice(0, 2).map(render)}
      <button className="bottomnav__add" onClick={onAdd} aria-label="Novo lançamento">
        <IconPlus />
      </button>
      {items.slice(2).map(render)}
    </nav>
  );
}
