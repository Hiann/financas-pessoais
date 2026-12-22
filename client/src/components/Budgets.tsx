import { useState } from 'react';
import { api } from '../api/client';
import type { Category, CategoryTotal } from '../types';
import { money } from '../utils/format';
import { IconCopy, IconEdit } from './Icons';
import { useToast } from './Toast';

interface Props {
  month: string;
  categories: Category[];
  totals: CategoryTotal[];
  onChange: () => void;
}

/** Limite de gastos por categoria no mês, com barra de quanto já foi usado. */
export function Budgets({ month, categories, totals, onChange }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState<number | null>(null);
  const [value, setValue] = useState('');

  const rows = categories
    .filter((c) => c.type === 'expense')
    .map((c) => {
      const t = totals.find((x) => x.categoryId === c.id);
      return { category: c, spent: t?.total ?? 0, budget: t?.budget ?? null };
    })
    .filter((r) => r.budget !== null || r.spent > 0)
    .sort((a, b) => Number(b.budget !== null) - Number(a.budget !== null) || b.spent - a.spent);
  const withoutRow = categories.filter((c) => c.type === 'expense' && !rows.some((r) => r.category.id === c.id));

  async function save(categoryId: number) {
    const amount = Number(value.replace(/\./g, '').replace(',', '.')) || 0;
    try {
      await api.setBudget(categoryId, month, amount);
      toast(amount > 0 ? 'Limite salvo' : 'Limite removido');
      setEditing(null);
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function copy() {
    const { copied } = await api.copyBudgets(month);
    toast(copied ? `${copied} limite(s) copiado(s) do mês anterior` : 'Nada novo para copiar do mês anterior', copied ? 'success' : 'info');
    onChange();
  }

  function startEdit(categoryId: number, budget: number | null) {
    setEditing(categoryId);
    setValue(budget ? String(budget).replace('.', ',') : '');
  }

  return (
    <div className="budgets">
      <div className="budgets__head">
        <span className="muted small">Defina quanto quer gastar em cada categoria.</span>
        <button className="btn btn--ghost btn--sm" onClick={copy}>
          <IconCopy /> Copiar do mês anterior
        </button>
      </div>
      {rows.length === 0 && <div className="empty-mini">Nenhum gasto nem limite neste mês.</div>}
      <ul className="budget-list">
        {rows.map(({ category, spent, budget }) => {
          const pct = budget ? (spent / budget) * 100 : 0;
          const state = !budget ? 'none' : pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
          return (
            <li key={category.id} className={`budget budget--${state}`}>
              <div className="budget__top">
                <span className="budget__name">
                  <i className="dot" style={{ background: category.color }} /> {category.name}
                </span>
                {editing === category.id ? (
                  <form
                    className="budget__form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(category.id);
                    }}
                  >
                    <input autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0,00" aria-label="Limite" />
                    <button className="btn btn--primary btn--sm">Salvar</button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <span className="budget__values">
                    <strong>{money(spent)}</strong>
                    {budget ? <span className="muted"> de {money(budget)}</span> : <span className="muted"> sem limite</span>}
                    <button className="icon-btn" onClick={() => startEdit(category.id, budget)} aria-label={`Definir limite de ${category.name}`}>
                      <IconEdit />
                    </button>
                  </span>
                )}
              </div>
              {budget !== null && (
                <>
                  <div className="budget__bar">
                    <span style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <span className="budget__hint">
                    {state === 'over'
                      ? `passou ${money(spent - budget)} do limite`
                      : `${pct.toFixed(0)}% usado · faltam ${money(budget - spent)}`}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {withoutRow.length > 0 && (
        <label className="budget-add">
          <span className="muted small">Adicionar limite para</span>
          <select value="" onChange={(e) => e.target.value && startEdit(Number(e.target.value), null)}>
            <option value="">escolha uma categoria</option>
            {withoutRow.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {editing !== null && !rows.some((r) => r.category.id === editing) && (
        <form
          className="budget__form budget__form--new"
          onSubmit={(e) => {
            e.preventDefault();
            void save(editing);
          }}
        >
          <span>{categories.find((c) => c.id === editing)?.name}</span>
          <input autoFocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0,00" aria-label="Limite" />
          <button className="btn btn--primary btn--sm">Salvar</button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
            Cancelar
          </button>
        </form>
      )}
    </div>
  );
}
