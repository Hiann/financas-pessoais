import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Account, AccountKind } from '../types';
import { money, moneyPlain } from '../utils/format';
import { IconEdit, IconPlus, IconTrash } from './Icons';
import { Modal } from './Modal';
import { parseAmount } from './TransactionForm';
import { useToast } from './Toast';

const COLORS = ['#8b5cf6', '#f97316', '#22c55e', '#06b6d4', '#3b82f6', '#ec4899', '#eab308', '#94a3b8'];
const KINDS: Record<AccountKind, string> = { conta: 'Conta corrente', poupanca: 'Poupança / reserva', dinheiro: 'Dinheiro vivo' };

/** Contas com saldo: banco, poupança, carteira. */
export function AccountsManager({ accounts, onChange }: { accounts: Account[]; onChange: () => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const total = accounts.reduce((s, a) => s + a.balance, 0);

  async function remove(a: Account) {
    if (!confirm(`Apagar a conta "${a.name}"? Os ${a.count} lançamentos dela continuam, só deixam de contar no saldo.`)) return;
    await api.deleteAccount(a.id);
    toast('Conta apagada');
    onChange();
  }

  return (
    <div className="accounts">
      <div className="accounts__head">
        <span className="muted">
          Total: <strong className="text-1">{money(total)}</strong>
        </span>
        <button className="btn btn--primary btn--sm" onClick={() => setEditing('new')}>
          <IconPlus /> Nova conta
        </button>
      </div>
      {accounts.length === 0 && <p className="panel__empty">Nenhuma conta ainda. Cadastre o banco que você usa e a carteira, com o saldo de hoje.</p>}
      <ul className="accounts__list">
        {accounts.map((a) => (
          <li key={a.id} style={{ ['--acc' as string]: a.color }}>
            <i className="accounts__color" />
            <span className="accounts__name">
              <strong>{a.name}</strong>
              <small>
                {KINDS[a.kind]} · {a.count} lançamento{a.count === 1 ? '' : 's'}
              </small>
            </span>
            <strong className={`accounts__balance ${a.balance < 0 ? 'is-bad' : ''}`}>{money(a.balance)}</strong>
            <span className="accounts__actions">
              <button className="btn btn--ghost btn--sm" onClick={() => setAdjusting(a)} title="Corrigir o saldo para bater com o banco">
                Ajustar saldo
              </button>
              <button className="icon-btn" onClick={() => setEditing(a)} aria-label="Editar conta">
                <IconEdit />
              </button>
              <button className="icon-btn icon-btn--danger" onClick={() => remove(a)} aria-label="Apagar conta">
                <IconTrash />
              </button>
            </span>
          </li>
        ))}
      </ul>

      <Modal open={editing !== null} title={editing === 'new' ? 'Nova conta' : 'Editar conta'} onClose={() => setEditing(null)}>
        {editing !== null && (
          <AccountForm
            initial={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
              onChange();
            }}
          />
        )}
      </Modal>
      <Modal open={adjusting !== null} title="Ajustar saldo" onClose={() => setAdjusting(null)}>
        {adjusting && (
          <AdjustForm
            account={adjusting}
            onDone={() => {
              setAdjusting(null);
              onChange();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function AccountForm({ initial, onDone }: { initial: Account | null; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(initial?.kind ?? 'conta');
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [balance, setBalance] = useState(initial ? '' : '');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      if (initial) {
        await api.saveAccount(initial.id, { name, kind, color, initialBalance: initial.initialBalance });
      } else {
        const value = balance.trim() ? parseAmount(balance) : 0;
        if (!Number.isFinite(value)) return setError('Saldo inválido');
        await api.saveAccount(null, { name, kind, color, initialBalance: value });
      }
      toast(initial ? 'Conta atualizada' : 'Conta criada');
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank, Carteira" required minLength={2} maxLength={60} autoFocus />
      </label>
      <label className="field">
        <span>Tipo</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
          {Object.entries(KINDS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {!initial && (
        <label className="field">
          <span>Saldo hoje (R$)</span>
          <input value={balance} onChange={(e) => setBalance(e.target.value)} inputMode="decimal" placeholder="0,00" />
        </label>
      )}
      <div className="swatches" role="radiogroup" aria-label="Cor">
        {COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
      </div>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--primary">{initial ? 'Salvar' : 'Criar conta'}</button>
      </div>
    </form>
  );
}

function AdjustForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(moneyPlain(account.balance).replace(/[^\d,-]/g, ''));
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = parseAmount(value);
    if (!Number.isFinite(v)) return setError('Valor inválido');
    const { diff } = await api.adjustAccount(account.id, v);
    toast(diff === 0 ? 'O saldo já estava certo' : `Saldo de ${account.name} corrigido em ${money(diff)}`);
    onDone();
  }
  return (
    <form className="form" onSubmit={submit}>
      <p className="muted small">Abra o app do banco e digite o saldo que aparece lá. O painel corrige a diferença sem criar lançamento.</p>
      <label className="field">
        <span>Saldo real de {account.name} (R$)</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" autoFocus />
      </label>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--primary">Corrigir saldo</button>
      </div>
    </form>
  );
}
