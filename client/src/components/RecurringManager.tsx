import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Category, RecurringBill, RecurringKind } from '../types';
import { money, monthLabel } from '../utils/format';
import { parseAmount } from './TransactionForm';
import { IconEdit, IconTrash } from './Icons';
import { useToast } from './Toast';

interface Props {
  month: string;
  items: RecurringBill[];
  categories: Category[];
  onChange: () => void;
}

/** Contas que se repetem todo mês: cadastra uma vez e lança com um clique. */
export function RecurringManager({ month, items, categories, onChange }: Props) {
  const toast = useToast();
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [day, setDay] = useState('5');
  const [kind, setKind] = useState<RecurringKind>('fixa');
  const [error, setError] = useState<string | null>(null);
  const pending = items.filter((i) => !i.launched && !i.startsLater);
  const totalOf = (k: RecurringKind) => items.filter((i) => i.kind === k && i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  const fixos = totalOf('fixa');
  const assinaturas = totalOf('assinatura');

  function edit(r: RecurringBill | null) {
    setEditing(r);
    setDescription(r?.description ?? '');
    setAmount(r ? r.amount.toFixed(2).replace('.', ',') : '');
    setCategoryId(r?.categoryId ?? '');
    setDay(String(r?.dayOfMonth ?? 5));
    setKind(r?.kind ?? 'fixa');
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (!Number.isFinite(value) || value <= 0) return setError('Informe um valor maior que zero');
    if (!categoryId) return setError('Escolha uma categoria');
    const data = { description: description.trim(), amount: value, categoryId, dayOfMonth: Number(day), kind };
    try {
      if (editing) await api.updateRecurring(editing.id, data);
      else await api.createRecurring(data);
      toast(editing ? 'Atualizado' : kind === 'assinatura' ? 'Assinatura cadastrada' : 'Gasto fixo cadastrado');
      edit(null);
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function launch(ids?: number[]) {
    const { launched } = await api.launchRecurring(month, ids);
    toast(launched ? `${launched} lançamento(s) feitos em ${monthLabel(month)}` : 'Nada pendente', launched ? 'success' : 'info');
    onChange();
  }

  async function remove(r: RecurringBill) {
    if (!confirm(`Apagar a conta fixa "${r.description}"? Os lançamentos já feitos continuam.`)) return;
    await api.deleteRecurring(r.id);
    toast('Conta fixa apagada');
    onChange();
  }

  return (
    <div className="cat-manager">
      <div className="rec__totals">
        <div><span>Gastos fixos</span><strong>{money(fixos)}</strong><small>por mês</small></div>
        <div><span>Assinaturas</span><strong>{money(assinaturas)}</strong><small>por mês · {money(assinaturas * 12)} por ano</small></div>
        <div className="is-total"><span>Total comprometido</span><strong>{money(fixos + assinaturas)}</strong><small>todo mês, antes de qualquer outro gasto</small></div>
      </div>
      <div className="rec__summary">
        <span>
          {monthLabel(month)}: <strong>{items.filter((i) => i.launched).length}</strong> de <strong>{items.length - items.filter((i) => i.startsLater).length}</strong> lançadas
        </span>
        <button className="btn btn--primary btn--sm" disabled={pending.length === 0} onClick={() => launch()}>
          Lançar {pending.length || ''} pendente{pending.length === 1 ? '' : 's'}
        </button>
      </div>

      <ul className="rec__list">
        {items.length === 0 && <li className="muted small">Nada cadastrado ainda. Cadastre academia, aluguel, internet, streaming...</li>}
        {items.map((r) => (
          <li key={r.id} className={r.launched ? 'is-done' : ''}>
            <span className="rec__day">dia {r.dayOfMonth}</span>
            <span className="rec__name">
              <i className="dot" style={{ background: r.categoryColor }} />
              {r.description}
              {r.kind === 'assinatura' && <span className="badge-soft">assinatura</span>}
            </span>
            <strong className={r.type === 'income' ? 'is-income' : ''}>{money(r.amount)}</strong>
            {r.launched ? (
              <span className="rec__status">✓ lançada</span>
            ) : r.startsLater ? (
              <button className="alert__btn" onClick={() => launch([r.id])} title="Começa no mês que vem. Clique se já pagou este mês.">
                já paguei este mês
              </button>
            ) : (
              <button className="alert__btn" onClick={() => launch([r.id])}>
                lançar
              </button>
            )}
            <button className="icon-btn" onClick={() => edit(r)} aria-label={`Editar ${r.description}`}>
              <IconEdit />
            </button>
            <button className="icon-btn icon-btn--danger" onClick={() => remove(r)} aria-label={`Apagar ${r.description}`}>
              <IconTrash />
            </button>
          </li>
        ))}
      </ul>

      <form className="form" onSubmit={submit}>
        <h4 className="rec__form-title">{editing ? `Editando "${editing.description}"` : 'Novo gasto fixo ou assinatura'}</h4>
        <div className="form__row">
          <label className="field">
            <span>Descrição</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: Academia" required minLength={2} maxLength={160} />
          </label>
          <label className="field">
            <span>Valor (R$)</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" required />
          </label>
        </div>
        <div className="form__row">
          <label className="field">
            <span>Categoria</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : '')} required>
              <option value="">Escolha</option>
              <optgroup label="Despesas">
                {categories.filter((c) => c.type === 'expense').map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </optgroup>
              <optgroup label="Receitas">
                {categories.filter((c) => c.type === 'income').map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </optgroup>
            </select>
          </label>
          <label className="field">
            <span>Tipo</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as RecurringKind)}>
              <option value="fixa">Gasto fixo</option>
              <option value="assinatura">Assinatura</option>
            </select>
          </label>
          <label className="field">
            <span>Todo dia</span>
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
        </div>
        {error && <p className="form__error">{error}</p>}
        <div className="form__actions">
          {editing && (
            <button type="button" className="btn btn--ghost" onClick={() => edit(null)}>
              Cancelar
            </button>
          )}
          <button className="btn btn--primary">{editing ? 'Salvar' : 'Adicionar'}</button>
        </div>
      </form>
    </div>
  );
}
