import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Goal } from '../types';
import { dateLabel, money, monthLabel, today } from '../utils/format';
import { IconEdit, IconPlus, IconTrash, IconX } from '../components/Icons';
import { Modal } from '../components/Modal';
import { parseAmount } from '../components/TransactionForm';
import { useToast } from '../components/Toast';

const COLORS = ['#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#eab308'];

export function GoalsPage({ version, onChange }: { version: number; onChange: () => void }) {
  const toast = useToast();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [moving, setMoving] = useState<{ goal: Goal; withdraw: boolean } | null>(null);

  useEffect(() => {
    api.goals().then(setGoals).catch(() => setGoals([]));
  }, [version]);

  async function remove(g: Goal) {
    if (!confirm(`Apagar a meta "${g.name}" e o histórico de depósitos dela?`)) return;
    await api.deleteGoal(g.id);
    toast('Meta apagada');
    onChange();
  }

  const totalSaved = goals?.reduce((s, g) => s + g.saved, 0) ?? 0;

  return (
    <div className="page">
      <div className="page__intro">
        <p className="muted">
          Separe dinheiro para objetivos. Com prazo, o painel calcula quanto guardar por mês. Guardado em metas: <strong>{money(totalSaved)}</strong>.
        </p>
        <button className="btn btn--primary" onClick={() => setEditing('new')}>
          <IconPlus /> Nova meta
        </button>
      </div>

      {goals === null && <div className="skeleton skeleton--block" />}
      {goals?.length === 0 && (
        <div className="empty">
          <strong>Nenhuma meta ainda</strong>
          <span className="muted">Ex.: "Viagem: R$ 3.000 até julho" ou "Reserva de emergência: R$ 10.000".</span>
        </div>
      )}

      <div className="goals-grid">
        {goals?.map((g) => {
          const pct = Math.min(100, (g.saved / g.targetAmount) * 100);
          const done = g.saved >= g.targetAmount;
          return (
            <div key={g.id} className="goal card" style={{ ['--goal' as string]: g.color }}>
              <div className="goal__head">
                <div>
                  <strong>{g.name}</strong>
                  <span className="muted small">{g.deadline ? `até ${monthLabel(g.deadline.slice(0, 7))}` : 'sem prazo'}</span>
                </div>
                <div className="credit-card__actions">
                  <button className="icon-btn" onClick={() => setEditing(g)} aria-label="Editar meta"><IconEdit /></button>
                  <button className="icon-btn icon-btn--danger" onClick={() => remove(g)} aria-label="Apagar meta"><IconTrash /></button>
                </div>
              </div>
              <div className="goal__ring">
                <svg viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" className="goal__track" />
                  <circle cx="60" cy="60" r="50" className="goal__fill" strokeDasharray={`${(pct / 100) * 314.16} 314.16`} />
                </svg>
                <div className="goal__pct">
                  <strong>{pct.toFixed(0)}%</strong>
                  <small>{money(g.saved)}</small>
                </div>
              </div>
              <p className="goal__line">
                {done ? (
                  <strong className="is-income">Meta batida! 🎉</strong>
                ) : (
                  <>
                    Faltam <strong>{money(g.remaining)}</strong> de {money(g.targetAmount)}
                    {g.perMonth !== null && (
                      <>
                        {' '}
                        · guarde <strong>{money(g.perMonth)}</strong> por mês ({g.monthsLeft} {g.monthsLeft === 1 ? 'mês' : 'meses'})
                      </>
                    )}
                  </>
                )}
              </p>
              <div className="goal__buttons">
                <button className="btn btn--primary btn--sm" onClick={() => setMoving({ goal: g, withdraw: false })}>Guardar</button>
                <button className="btn btn--ghost btn--sm" disabled={g.saved <= 0} onClick={() => setMoving({ goal: g, withdraw: true })}>Retirar</button>
              </div>
              {g.deposits.length > 0 && (
                <ul className="goal__history">
                  {g.deposits.map((d) => (
                    <li key={d.id}>
                      <span className="muted">{dateLabel(d.date)}/{d.date.slice(2, 4)}</span>
                      <span className={d.amount > 0 ? 'is-income' : 'is-bad'}>{d.amount > 0 ? '+' : '−'} {money(Math.abs(d.amount))}</span>
                      <button
                        className="icon-btn"
                        aria-label="Desfazer movimento"
                        title="Desfazer este movimento"
                        onClick={async () => {
                          await api.deleteDeposit(d.id);
                          onChange();
                        }}
                      >
                        <IconX />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <Modal open={editing !== null} title={editing === 'new' ? 'Nova meta' : 'Editar meta'} onClose={() => setEditing(null)}>
        {editing !== null && (
          <GoalForm
            initial={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
              onChange();
            }}
          />
        )}
      </Modal>
      <Modal open={moving !== null} title={moving?.withdraw ? 'Retirar da meta' : 'Guardar na meta'} onClose={() => setMoving(null)}>
        {moving && (
          <DepositForm
            goal={moving.goal}
            withdraw={moving.withdraw}
            onDone={() => {
              setMoving(null);
              onChange();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function GoalForm({ initial, onDone }: { initial: Goal | null; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? '');
  const [target, setTarget] = useState(initial ? String(initial.targetAmount).replace('.', ',') : '');
  const [deadline, setDeadline] = useState(initial?.deadline?.slice(0, 7) ?? '');
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const targetAmount = parseAmount(target);
    if (!(targetAmount > 0)) return setError('Informe o valor da meta');
    try {
      await api.saveGoal(initial?.id ?? null, { name, targetAmount, deadline: deadline ? `${deadline}-01` : null, color });
      toast(initial ? 'Meta atualizada' : 'Meta criada');
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Viagem de férias" required minLength={2} maxLength={80} autoFocus />
      </label>
      <div className="form__row">
        <label className="field">
          <span>Valor da meta (R$)</span>
          <input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="3.000,00" required />
        </label>
        <label className="field">
          <span>Até quando (opcional)</span>
          <input type="month" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      </div>
      <div className="swatches" role="radiogroup" aria-label="Cor">
        {COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
      </div>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--primary">{initial ? 'Salvar' : 'Criar meta'}</button>
      </div>
    </form>
  );
}

function DepositForm({ goal, withdraw, onDone }: { goal: Goal; withdraw: boolean; onDone: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(!withdraw && goal.perMonth ? String(goal.perMonth).replace('.', ',') : '');
  const [date, setDate] = useState(today());
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = parseAmount(amount);
    if (!(value > 0)) return setError('Informe um valor');
    try {
      await api.deposit(goal.id, withdraw ? -value : value, date);
      toast(withdraw ? `${money(value)} retirados de ${goal.name}` : `${money(value)} guardados em ${goal.name}`);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className="muted small">
        {goal.name}: {money(goal.saved)} guardados de {money(goal.targetAmount)}.
      </p>
      <div className="form__row">
        <label className="field">
          <span>Valor (R$)</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" required autoFocus />
        </label>
        <label className="field">
          <span>Data</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
      </div>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--primary">{withdraw ? 'Retirar' : 'Guardar'}</button>
      </div>
    </form>
  );
}
