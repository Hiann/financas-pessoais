import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Card } from '../types';
import { dateLabel, money, moneyShort, monthLabel } from '../utils/format';
import { IconEdit, IconPlus, IconTrash } from '../components/Icons';
import { Modal } from '../components/Modal';
import { parseAmount } from '../components/TransactionForm';
import { useToast } from '../components/Toast';
import type { PayTarget } from '../components/PayDialog';

const COLORS = ['#8b5cf6', '#ec4899', '#f97316', '#22c55e', '#06b6d4', '#3b82f6', '#eab308', '#94a3b8'];

interface Props {
  month: string;
  version: number;
  onChange: () => void;
  onShowInvoice: (card: Card) => void;
  onPay: (t: PayTarget) => void;
}

export function CardsPage({ month, version, onChange, onShowInvoice, onPay }: Props) {
  const toast = useToast();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [editing, setEditing] = useState<Card | 'new' | null>(null);

  useEffect(() => {
    api.cards(month).then(setCards).catch(() => setCards([]));
  }, [month, version]);

  async function remove(c: Card) {
    if (!confirm(`Apagar o cartão "${c.name}"? Os lançamentos continuam, só perdem a ligação com o cartão.`)) return;
    await api.deleteCard(c.id);
    toast('Cartão apagado');
    onChange();
  }

  return (
    <div className="page">
      <div className="page__intro">
        <span />
        <button className="btn btn--primary" onClick={() => setEditing('new')}>
          <IconPlus /> Novo cartão
        </button>
      </div>

      {cards === null && <div className="skeleton skeleton--block" />}
      {cards?.length === 0 && (
        <div className="empty">
          <strong>Nenhum cartão cadastrado</strong>
          <span className="muted">Cadastre o cartão com o dia de fechamento e de vencimento da fatura.</span>
        </div>
      )}

      <div className="cards-grid">
        {cards?.map((c) => {
          const used = c.creditLimit ? Math.min(100, ((c.invoice.total + c.upcoming.reduce((s, u) => s + u.total, 0)) / c.creditLimit) * 100) : null;
          const max = Math.max(1, c.invoice.total, ...c.upcoming.map((u) => u.total));
          return (
            <div key={c.id} className="credit-card card" style={{ ['--cc' as string]: c.color }}>
              <div className="credit-card__head">
                <div>
                  <strong>{c.name}</strong>
                  <span className="muted small">
                    fecha dia {c.closingDay} · vence dia {c.dueDay}
                  </span>
                </div>
                <div className="credit-card__actions">
                  <button className="icon-btn" onClick={() => setEditing(c)} aria-label="Editar cartão">
                    <IconEdit />
                  </button>
                  <button className="icon-btn icon-btn--danger" onClick={() => remove(c)} aria-label="Apagar cartão">
                    <IconTrash />
                  </button>
                </div>
              </div>
              <div className="credit-card__invoice">
                <span className={`badge-status badge-status--${c.invoice.status}`}>fatura {c.invoice.status}</span>
                <strong className="credit-card__total">{money(c.invoice.total)}</strong>
                <span className="muted small">
                  compras de {dateLabel(c.invoice.from)} a {dateLabel(c.invoice.to)} · vence {dateLabel(c.invoice.due)}
                </span>
                {c.invoice.paid ? (
                  <span className="small">
                    Paga em {dateLabel(c.invoice.paid.paidAt)}
                    {c.invoice.paid.accountName ? ` pelo ${c.invoice.paid.accountName}` : ''} ·{' '}
                    <button
                      className="link-btn"
                      onClick={async () => {
                        await api.unpayInvoice(c.id, month);
                        onChange();
                      }}
                    >
                      desfazer
                    </button>
                  </span>
                ) : (
                  c.invoice.total > 0 && (
                    <button className="btn btn--primary btn--sm credit-card__pay" onClick={() => onPay({ kind: 'invoice', id: c.id, month, description: `Fatura ${c.name}`, amount: c.invoice.total, type: 'expense' })}>
                      Paguei a fatura
                    </button>
                  )
                )}
              </div>
              {used !== null && (
                <div className="credit-card__limit">
                  <div className="budget__bar">
                    <span style={{ width: `${used}%`, background: used > 90 ? 'var(--down)' : 'var(--cc)' }} />
                  </div>
                  <span className="muted small">
                    {used.toFixed(0)}% do limite de {money(c.creditLimit!)} comprometido (esta fatura e as próximas)
                  </span>
                </div>
              )}
              <div className="credit-card__next">
                {[{ month, total: c.invoice.total }, ...c.upcoming].map((u, i) => (
                  <div key={u.month} className={i === 0 ? 'is-current' : ''}>
                    <span className="credit-card__bar">
                      <span style={{ height: `${(u.total / max) * 100}%` }} />
                    </span>
                    <small>{monthLabel(u.month, true)}</small>
                    <small className="muted">{u.total ? moneyShort(u.total) : '—'}</small>
                  </div>
                ))}
              </div>
              <button className="btn btn--ghost btn--sm" onClick={() => onShowInvoice(c)}>
                Ver compras da fatura ({c.invoice.count})
              </button>
            </div>
          );
        })}
      </div>

      <Modal open={editing !== null} title={editing === 'new' ? 'Novo cartão' : 'Editar cartão'} onClose={() => setEditing(null)}>
        {editing !== null && (
          <CardForm
            initial={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
              onChange();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function CardForm({ initial, onDone }: { initial: Card | null; onDone: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? '');
  const [closingDay, setClosingDay] = useState(initial?.closingDay ?? 3);
  const [dueDay, setDueDay] = useState(initial?.dueDay ?? 10);
  const [color, setColor] = useState(initial?.color ?? COLORS[0]);
  const [limit, setLimit] = useState(initial?.creditLimit ? String(initial.creditLimit).replace('.', ',') : '');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const creditLimit = limit.trim() ? parseAmount(limit) : null;
    if (creditLimit !== null && !(creditLimit > 0)) return setError('Limite inválido');
    try {
      await api.saveCard(initial?.id ?? null, { name, closingDay, dueDay, color, creditLimit });
      toast(initial ? 'Cartão atualizado' : 'Cartão criado');
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Nubank" required minLength={2} maxLength={60} autoFocus />
      </label>
      <div className="form__row">
        <label className="field">
          <span>Dia do fechamento</span>
          <select value={closingDay} onChange={(e) => setClosingDay(Number(e.target.value))}>
            {days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Dia do vencimento</span>
          <select value={dueDay} onChange={(e) => setDueDay(Number(e.target.value))}>
            {days.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Limite (opcional)</span>
        <input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" placeholder="0,00" />
      </label>
      <div className="swatches" role="radiogroup" aria-label="Cor">
        {COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch ${color === c ? 'is-active' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
        ))}
      </div>
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--primary">{initial ? 'Salvar' : 'Criar cartão'}</button>
      </div>
    </form>
  );
}
