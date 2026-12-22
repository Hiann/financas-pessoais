import type { ReactNode } from 'react';
import { IconCard, IconChart, IconHome, IconLayers, IconList, IconRepeat, IconSettings, IconTarget, IconTrash } from './Icons';

export type Page = 'overview' | 'transactions' | 'recurring' | 'installments' | 'cards' | 'goals' | 'reports' | 'trash' | 'settings';

export const PAGES: { id: Page; label: string; icon: ReactNode; key: string }[] = [
  { id: 'overview', label: 'Visão geral', icon: <IconHome />, key: '1' },
  { id: 'transactions', label: 'Lançamentos', icon: <IconList />, key: '2' },
  { id: 'recurring', label: 'Contas fixas', icon: <IconRepeat />, key: '3' },
  { id: 'installments', label: 'Parcelas', icon: <IconLayers />, key: '4' },
  { id: 'cards', label: 'Cartões', icon: <IconCard />, key: '5' },
  { id: 'goals', label: 'Metas', icon: <IconTarget />, key: '6' },
  { id: 'reports', label: 'Relatórios', icon: <IconChart />, key: '7' },
  { id: 'trash', label: 'Lixeira', icon: <IconTrash />, key: '8' },
  { id: 'settings', label: 'Ajustes', icon: <IconSettings />, key: '9' },
];

interface Props {
  page: Page;
  onPage: (p: Page) => void;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  badges: Partial<Record<Page, number>>;
}

/** Menu lateral que recolhe para só os ícones (preferência salva no navegador). No celular vira gaveta. */
export function Sidebar({ page, onPage, collapsed, onToggle, mobileOpen, onCloseMobile, badges }: Props) {
  return (
    <>
      <div className={`sidebar__backdrop ${mobileOpen ? 'is-open' : ''}`} onClick={onCloseMobile} aria-hidden />
      <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`} aria-label="Menu">
        <div className="sidebar__top">
          <div className="brand">
            <span className="brand__mark" aria-hidden />
            <div className="brand__text sidebar__label">
              <h1>
                financas<span className="accent">.</span>pessoais
              </h1>
              <span className="brand__meta">
                <span className="brand__meta-dot" /> uso pessoal
              </span>
            </div>
          </div>
        </div>
        <nav className="sidebar__nav">
          {PAGES.map((p, i) => (
            <button
              key={p.id}
              className={`sidebar__item ${page === p.id ? 'is-active' : ''}`}
              onClick={() => {
                onPage(p.id);
                onCloseMobile();
              }}
              title={collapsed ? `${p.label} (${p.key})` : `Atalho: ${p.key}`}
              aria-current={page === p.id ? 'page' : undefined}
              style={{ ['--i' as string]: i }}
            >
              <span className="sidebar__icon">{p.icon}</span>
              <span className="sidebar__label">{p.label}</span>
              <span className="sidebar__tip" aria-hidden>{p.label}</span>
              {badges[p.id] ? <span className="sidebar__badge">{badges[p.id]}</span> : null}
            </button>
          ))}
        </nav>
        <button className="sidebar__toggle" onClick={onToggle} aria-label={collapsed ? 'Abrir menu' : 'Recolher menu'} title={collapsed ? 'Abrir menu' : 'Recolher menu'}>
          <svg className="sidebar__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 6l-6 6 6 6" />
          </svg>
          <span className="sidebar__label">Recolher menu</span>
        </button>
      </aside>
    </>
  );
}
