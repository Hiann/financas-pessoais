import { useState } from 'react';
import { api } from '../api/client';
import type { Account } from '../types';
import { money } from '../utils/format';
import { Modal } from './Modal';
import { useToast } from './Toast';

export interface PayTarget {
  kind: 'recurring' | 'invoice';
  id: number;
  month: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
}

/** Confirma um pagamento (conta fixa ou fatura) escolhendo de qual conta o dinheiro sai. */
export function PayDialog({ target, accounts, onClose, onDone }: { target: PayTarget | null; accounts: Account[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [accountId, setAccountId] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  const chosen = accountId === '' ? (accounts.find((a) => a.kind === 'conta') ?? accounts[0])?.id ?? '' : accountId;
  const income = target?.type === 'income';

  async function confirm() {
    if (!target) return;
    setBusy(true);
    try {
      const acc = typeof chosen === 'number' ? chosen : null;
      if (target.kind === 'invoice') await api.payInvoice(target.id, target.month, acc);
      else await api.payRecurring(target.id, target.month, acc);
      toast(income ? `${target.description} recebido` : `${target.description} pago`);
      onDone();
      onClose();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={target !== null} title={income ? 'Marcar como recebido' : 'Marcar como pago'} onClose={onClose}>
      {target && (
        <div className="form">
          <div className="pay__summary">
            <span>{target.description}</span>
            <strong className={income ? 'is-income' : ''}>{money(target.amount)}</strong>
          </div>
          {accounts.length > 0 ? (
            <label className="field">
              <span>{income ? 'Entrou em qual conta?' : 'Saiu de qual conta?'}</span>
              <select value={chosen} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : '')}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · saldo {money(a.balance)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="muted small">Cadastre suas contas em Ajustes para o saldo descontar automaticamente.</p>
          )}
          {target.kind === 'invoice' && <p className="muted small">As compras da fatura já contam como despesa. Aqui só sai o dinheiro da conta.</p>}
          <div className="form__actions">
            <button className="btn btn--ghost" onClick={onClose}>
              Cancelar
            </button>
            <button className="btn btn--primary" disabled={busy} onClick={confirm}>
              {busy ? 'Salvando…' : income ? 'Recebi' : 'Paguei'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
