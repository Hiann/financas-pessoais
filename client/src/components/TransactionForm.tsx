import { useState, type FormEvent } from 'react';
import type { Category, EntryType, PurchaseInput, Transaction, TransactionInput } from '../types';
import { dateLabel, money, monthLabel, today } from '../utils/format';

export type FormResult = { kind: 'single'; data: TransactionInput } | { kind: 'purchase'; data: PurchaseInput };

/** Mesma conta do servidor: centavos inteiros, a sobra vai na primeira parcela. */
function split(total: number, count: number) {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / count);
  return Array.from({ length: count }, (_, i) => (base + (i === 0 ? cents - base * count : 0)) / 100);
}
function shift(date: string, months: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

interface Props {
  categories: Category[];
  initial?: Transaction;
  onSubmit: (result: FormResult) => Promise<void>;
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
  const [split_, setSplit] = useState(false);
  const [count, setCount] = useState(3);
  const [firstCharge, setFirstCharge] = useState<'same' | 'next'>('same');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const options = categories.filter((c) => c.type === type);
  const parceled = !initial && type === 'expense' && split_;
  const value = parseAmount(amount);
  const preview =
    parceled && Number.isFinite(value) && value > 0 && count >= 2 && date
      ? split(value, count).map((v, i) => ({ value: v, date: shift(date, i + (firstCharge === 'next' ? 1 : 0)) }))
      : [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!Number.isFinite(value) || value <= 0) return setError('Informe um valor maior que zero');
    if (!categoryId) return setError('Escolha uma categoria');
    setSaving(true);
    setError(null);
    try {
      const base = { description: description.trim(), categoryId, date, notes: notes.trim() || null };
      if (parceled) await onSubmit({ kind: 'purchase', data: { ...base, totalAmount: value, installments: count, firstCharge } });
      else await onSubmit({ kind: 'single', data: { ...base, amount: value } });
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
          <span>{parceled ? 'Valor total (R$)' : 'Valor (R$)'}</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" required />
        </label>
        <label className="field">
          <span>{parceled ? 'Data da compra' : 'Data'}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
      </div>
      {initial?.installmentNumber && (
        <p className="form__note">
          Parcela {initial.installmentNumber} de {initial.installmentTotal}. A alteração vale só para esta parcela.
        </p>
      )}
      {!initial && type === 'expense' && (
        <div className="installments-box">
          <label className="check">
            <input type="checkbox" checked={split_} onChange={(e) => setSplit(e.target.checked)} />
            <span>Compra parcelada</span>
          </label>
          {parceled && (
            <>
              <div className="form__row">
                <label className="field">
                  <span>Parcelas</span>
                  <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                    {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                      <option key={n} value={n}>
                        {n}x
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Primeira parcela</span>
                  <select value={firstCharge} onChange={(e) => setFirstCharge(e.target.value as 'same' | 'next')}>
                    <option value="same">No mês da compra</option>
                    <option value="next">No mês seguinte</option>
                  </select>
                </label>
              </div>
              {preview.length > 0 && (
                <ol className="installments-preview">
                  {preview.map((p, i) => (
                    <li key={i}>
                      <span className="muted">{i + 1}/{count}</span>
                      <span>{monthLabel(p.date.slice(0, 7))} · {dateLabel(p.date)}</span>
                      <strong>{money(p.value)}</strong>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </div>
      )}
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
          {saving ? 'Salvando…' : initial ? 'Salvar alterações' : parceled ? `Lançar ${count} parcelas` : 'Adicionar'}
        </button>
      </div>
    </form>
  );
}
