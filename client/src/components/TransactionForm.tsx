import { useState, type FormEvent } from 'react';
import type { Category, EntryType, Transaction, TransactionInput } from '../types';
import { today } from '../utils/format';

interface Props {
  categories: Category[];
  initial?: Transaction;
  onSubmit: (data: TransactionInput) => Promise<void>;
  onCancel: () => void;
}

/** Converte "1.234,56" ou "1234.56" em número. */
export function parseAmount(text: string): number {
  const clean = text.trim().replace(/\s|R\$/g, '');
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return Number(normalized);
}

export function TransactionForm({ categories, initial, onSubmit, onCancel }: Props) {
  const [type, setType] = useState<EntryType>(initial?.type ?? 'expense');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(initial ? initial.amount.toFixed(2).replace('.', ',') : '');
  const [categoryId, setCategoryId] = useState<number | ''>(initial?.categoryId ?? '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = categories.filter((c) => c.type === type);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) return setError('Informe um valor maior que zero');
    if (!categoryId) return setError('Escolha uma categoria');
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ description: description.trim(), amount: value, categoryId, date, notes: notes.trim() || null });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="type-switch" role="radiogroup" aria-label="Tipo">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={type === t}
            className={`type-switch__opt type-switch__opt--${t} ${type === t ? 'is-active' : ''}`}
            onClick={() => {
              setType(t);
              setCategoryId('');
            }}
          >
            {t === 'expense' ? 'Despesa' : 'Receita'}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Descrição</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={type === 'expense' ? 'Ex.: Supermercado' : 'Ex.: Salário'} required minLength={2} maxLength={160} autoFocus />
      </label>
      <div className="form__row">
        <label className="field">
          <span>Valor (R$)</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" required />
        </label>
        <label className="field">
          <span>Data</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
      </div>
      <label className="field">
        <span>Categoria</span>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')} required>
          <option value="">Escolha</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Observação (opcional)</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </label>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button className="btn btn--primary" disabled={saving}>
          {saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Adicionar'}
        </button>
      </div>
    </form>
  );
}
