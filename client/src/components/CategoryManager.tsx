import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Category, EntryType } from '../types';
import { IconEdit, IconTrash } from './Icons';
import { useToast } from './Toast';

const COLORS = ['#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#84cc16', '#94a3b8'];

interface Props {
  categories: Category[];
  onChange: () => void;
}

/** Lista, cria, edita e apaga categorias. */
export function CategoryManager({ categories, onChange }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<EntryType>('expense');
  const [color, setColor] = useState(COLORS[7]);
  const [error, setError] = useState<string | null>(null);

  function edit(c: Category | null) {
    setEditing(c);
    setName(c?.name ?? '');
    setType(c?.type ?? 'expense');
    setColor(c?.color ?? COLORS[7]);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (editing) await api.updateCategory(editing.id, { name, type, color });
      else await api.createCategory({ name, type, color });
      toast(editing ? 'Categoria atualizada' : 'Categoria criada');
      edit(null);
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(c: Category) {
    if (!confirm(`Apagar a categoria "${c.name}"?`)) return;
    try {
      await api.deleteCategory(c.id);
      toast('Categoria apagada');
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  return (
    <div className="cat-manager">
      <form className="form" onSubmit={submit}>
        <div className="form__row">
          <label className="field">
            <span>{editing ? 'Editar categoria' : 'Nova categoria'}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" required minLength={2} maxLength={60} />
          </label>
          <label className="field">
            <span>Tipo</span>
            <select value={type} onChange={(e) => setType(e.target.value as EntryType)}>
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </label>
        </div>
        <div className="swatches" role="radiogroup" aria-label="Cor">
          {COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
        {error && <p className="form__error">{error}</p>}
        <div className="form__actions">
          {editing && (
            <button type="button" className="btn btn--ghost" onClick={() => edit(null)}>
              Cancelar
            </button>
          )}
          <button className="btn btn--primary">{editing ? 'Salvar' : 'Criar categoria'}</button>
        </div>
      </form>

      {(['expense', 'income'] as const).map((t) => (
        <div key={t} className="cat-group">
          <h4>{t === 'expense' ? 'Despesas' : 'Receitas'}</h4>
          <ul>
            {categories
              .filter((c) => c.type === t)
              .map((c) => (
                <li key={c.id}>
                  <i className="dot" style={{ background: c.color }} />
                  <span className="cat-group__name">{c.name}</span>
                  <span className="muted small">{c.transactionCount} lanç.</span>
                  <button className="icon-btn" onClick={() => edit(c)} aria-label={`Editar ${c.name}`}>
                    <IconEdit />
                  </button>
                  <button className="icon-btn icon-btn--danger" onClick={() => remove(c)} aria-label={`Apagar ${c.name}`}>
                    <IconTrash />
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
