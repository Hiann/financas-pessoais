import { useState, type ReactNode } from 'react';
import { api } from '../api/client';
import type { Category, Filters, Transaction, TransactionPage } from '../types';
import { dateLabel, money, PAYMENT_LABELS, today } from '../utils/format';
import { parseAmount } from './TransactionForm';
import { IconClip, IconDownload, IconDuplicate, IconEdit, IconPlus, IconSearch, IconTrash, IconX } from './Icons';
import { useToast } from './Toast';

interface Props {
  month: string;
  page: TransactionPage | null;
  categories: Category[];
  filters: Filters;
  onFilters: (f: Filters) => void;
  onEdit: (t: Transaction) => void;
  onCreate: () => void;
  onChange: () => void;
  /** Versão curta (só as linhas), usada na visão geral. */
  compact?: boolean;
}

const TYPES = [
  { key: 'all', label: 'Todos' },
  { key: 'income', label: 'Receitas' },
  { key: 'expense', label: 'Despesas' },
] as const;

export const EMPTY_FILTERS: Filters = { type: 'all', categoryId: null, search: '', from: null, to: null, page: 1 };

function toInput(t: Transaction) {
  return {
    description: t.description,
    amount: t.amount,
    categoryId: t.categoryId,
    date: t.date,
    notes: t.notes,
    paymentMethod: t.paymentMethod,
    cardId: t.cardId,
    accountId: t.accountId,
  };
}

/** Célula que vira campo de texto ao clicar. Enter salva, Esc cancela. */
/** No celular nada se edita direto na linha: o toque abre o pop-up de edição. */
const isPhone = () => window.matchMedia('(max-width: 600px)').matches;

function InlineEdit({ value, display, onSave, className, numeric }: { value: string; display: ReactNode; onSave: (v: string) => Promise<void>; className?: string; numeric?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const [busy, setBusy] = useState(false);
  if (!editing) {
    return (
      <button className={`inline-edit ${className ?? ''}`} title="Clique para editar" onClick={() => { if (isPhone()) return; setText(value); setEditing(true); }}>
        {display}
      </button>
    );
  }
  const save = async () => {
    if (text.trim() === value) return setEditing(false);
    setBusy(true);
    try {
      await onSave(text.trim());
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <input
      className={`inline-edit__input ${numeric ? 'num' : ''}`}
      autoFocus
      disabled={busy}
      value={text}
      inputMode={numeric ? 'decimal' : undefined}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void save();
        if (e.key === 'Escape') setEditing(false);
      }}
    />
  );
}

export function TransactionsTable({ month, page, categories, filters, onFilters, onEdit, onCreate, onChange, compact = false }: Props) {
  const toast = useToast();
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const runExport = async (kind: 'pdf' | 'xlsx') => {
    setExporting(true);
    try {
      const { exportPdf, exportExcel } = await import('../utils/exportFiles');
      await (kind === 'pdf' ? exportPdf : exportExcel)(month, filters);
      setExportOpen(false);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não deu para gerar o arquivo', 'error');
    } finally {
      setExporting(false);
    }
  };
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, page: 1, ...patch });
  const pages = page ? Math.max(1, Math.ceil(page.total / page.limit)) : 1;
  const visibleCategories = categories.filter((c) => filters.type === 'all' || c.type === filters.type);
  const filtered = filters.from !== null || filters.type !== 'all' || filters.categoryId !== null || filters.search.trim() !== '';

  async function remove(t: Transaction) {
    try {
      const { trashId } = await api.deleteTransaction(t.id);
      onChange();
      toast(`"${t.description}" foi para a lixeira`, 'info', {
        label: 'Desfazer',
        run: async () => {
          await api.restore(trashId);
          toast('Lançamento restaurado');
          onChange();
        },
      });
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function togglePaid(t: Transaction) {
    try {
      if (t.paidAt) {
        await api.unsetPaid(t.id);
        toast(`"${t.description}" voltou para a pagar`, 'info', { label: 'Desfazer', run: async () => { await api.setPaid(t.id, t.paidAt!); onChange(); } });
      } else {
        await api.setPaid(t.id);
        toast(`"${t.description}" quitado hoje`, 'success', { label: 'Desfazer', run: async () => { await api.unsetPaid(t.id); onChange(); } });
      }
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function duplicate(t: Transaction) {
    const date = month === today().slice(0, 7) ? today() : t.date;
    await api.createTransaction({ ...toInput(t), date });
    toast(`"${t.description}" duplicado em ${dateLabel(date)}`);
    onChange();
  }

  async function saveField(t: Transaction, field: 'description' | 'amount', text: string) {
    const data = toInput(t);
    if (field === 'amount') {
      const v = parseAmount(text);
      if (!Number.isFinite(v) || v <= 0) {
        toast('Valor inválido', 'error');
        throw new Error('valor');
      }
      data.amount = v;
    } else {
      if (text.length < 2) {
        toast('Descrição muito curta', 'error');
        throw new Error('desc');
      }
      data.description = text;
    }
    await api.updateTransaction(t.id, data);
    onChange();
  }

  const rangeLabel = filters.from && (filters.from === filters.to ? `o dia ${dateLabel(filters.from)}` : `de ${dateLabel(filters.from)} a ${dateLabel(filters.to ?? filters.from)}`);

  return (
    <>
      {!compact && (
        <div className="toolbar">
          <div className="tabs" role="tablist">
            {TYPES.map((t) => (
              <button key={t.key} role="tab" aria-selected={filters.type === t.key} className={`tab ${filters.type === t.key ? 'tab--active' : ''}`} onClick={() => set({ type: t.key, categoryId: null })}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="toolbar__right">
            <select className="select" value={filters.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value ? Number(e.target.value) : null })} aria-label="Categoria">
              <option value="">Todas as categorias</option>
              {visibleCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <label className="search">
              <IconSearch />
              <input id="busca" value={filters.search} onChange={(e) => set({ search: e.target.value })} placeholder="Buscar  (tecla /)" />
            </label>
            <div className="export">
              <button className="btn btn--ghost" onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen}>
                <IconDownload /> Baixar
              </button>
              {exportOpen && (
                <div className="export__menu" role="menu" onMouseLeave={() => setExportOpen(false)}>
                  <button role="menuitem" disabled={exporting} onClick={() => runExport('pdf')}>PDF <small>relatório do mês</small></button>
                  <button role="menuitem" disabled={exporting} onClick={() => runExport('xlsx')}>Excel <small>planilha .xlsx</small></button>
                  <a role="menuitem" href={api.exportUrl(month, filters)} download onClick={() => setExportOpen(false)}>CSV <small>texto simples</small></a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {rangeLabel && (
        <div className="day-filter">
          <span>
            Mostrando só {rangeLabel}
            {page && <> · {page.total} lançamento{page.total === 1 ? '' : 's'}</>}
          </span>
          <button className="alert__btn" onClick={() => onFilters({ ...filters, from: null, to: null, page: 1 })}>
            <IconX /> ver o mês todo
          </button>
        </div>
      )}

      {page === null && (
        <div className="skeletons">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" />)}
        </div>
      )}

      {page && page.items.length > 0 && (
        <div className="table">
          {!compact && (
            <div className="table__head">
              <span>Data</span>
              <span>Descrição</span>
              <span>Categoria</span>
              <span className="num">Valor</span>
              <span />
            </div>
          )}
          {page.items.map((t) => (
            <div
              key={t.id}
              className={`table__row table__row--${t.type}`}
              onClick={(e) => {
                // No celular, tocar na linha abre a edição (os ícones ficam escondidos).
                if (!isPhone()) return;
                const hit = (e.target as HTMLElement).closest('button, a, input, select, textarea');
                if (hit && !hit.matches('.inline-edit, .paid-badge')) return;
                onEdit(t);
              }}
            >
              <span className="table__date">{dateLabel(t.date)}</span>
              <span className="table__desc">
                <span className="table__desc-line">
                  <InlineEdit value={t.description} display={<strong>{t.description}</strong>} onSave={(v) => saveField(t, 'description', v)} />
                  {t.installmentNumber && <span className="badge-parcel">{t.installmentNumber}/{t.installmentTotal}</span>}
                  {t.recurringId && <span className="badge-soft" title="Conta fixa">fixa</span>}
                  {t.type === 'expense' && (
                    <button
                      type="button"
                      className={`paid-badge ${t.paidAt ? 'is-paid' : t.date < today() ? 'is-late' : ''}`}
                      onClick={() => { if (!isPhone()) togglePaid(t); }}
                      title={t.paidAt ? 'Clique para voltar a "a pagar"' : 'Clique para marcar como quitado hoje'}
                    >
                      {t.paidAt ? `quitado ${dateLabel(t.paidAt).slice(0, 5)}` : t.date < today() ? 'atrasado' : 'a pagar'}
                    </button>
                  )}
                </span>
                <span className="table__meta muted">
                  <span className="table__cat only-phone">
                    <i style={{ background: t.categoryColor }} />
                    {t.categoryName} · {dateLabel(t.date)}
                  </span>
                  {(t.cardName || t.accountName || t.paymentMethod) && <span>{t.cardName ?? t.accountName ?? PAYMENT_LABELS[t.paymentMethod!]}</span>}
                  {t.notes && <span>{t.notes}</span>}
                </span>
              </span>
              <span>
                <span className="chip" style={{ ['--chip' as string]: t.categoryColor }}>
                  {t.categoryName}
                </span>
              </span>
              <span className={`num table__amount table__amount--${t.type}`}>
                <InlineEdit
                  numeric
                  value={t.amount.toFixed(2).replace('.', ',')}
                  display={<>{t.type === 'expense' ? '− ' : '+ '}{money(t.amount)}</>}
                  onSave={(v) => saveField(t, 'amount', v)}
                />
              </span>
              <span className="table__actions">
                {t.receiptName && (
                  <a className="icon-btn" href={api.receiptUrl(t.id)} target="_blank" rel="noreferrer" title={`Comprovante: ${t.receiptName}`} aria-label="Ver comprovante">
                    <IconClip />
                  </a>
                )}
                <button className="icon-btn" onClick={() => duplicate(t)} aria-label="Duplicar" title="Duplicar">
                  <IconDuplicate />
                </button>
                <button className="icon-btn" onClick={() => onEdit(t)} aria-label="Editar" title="Editar tudo">
                  <IconEdit />
                </button>
                <button className="icon-btn icon-btn--danger" onClick={() => remove(t)} aria-label="Apagar" title="Apagar (dá para desfazer)">
                  <IconTrash />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {page && page.items.length === 0 && (
        <div className="empty">
          {filtered ? (
            <>
              <strong>Nada encontrado com esses filtros</strong>
              <button className="btn btn--ghost" onClick={() => onFilters(EMPTY_FILTERS)}>
                Limpar filtros
              </button>
            </>
          ) : (
            <>
              <strong>Nenhum lançamento neste mês</strong>
              <span className="muted">Registre uma receita ou despesa para começar.</span>
              <button className="btn btn--primary" onClick={onCreate}>
                <IconPlus /> Novo lançamento
              </button>
            </>
          )}
        </div>
      )}

      {!compact && page && page.total > page.limit && (
        <div className="pager">
          <span className="muted small">
            {page.total} lançamentos · página {page.page} de {pages}
          </span>
          <div className="pager__buttons">
            <button className="btn btn--ghost btn--sm" disabled={page.page <= 1} onClick={() => onFilters({ ...filters, page: page.page - 1 })}>
              Anterior
            </button>
            <button className="btn btn--ghost btn--sm" disabled={page.page >= pages} onClick={() => onFilters({ ...filters, page: page.page + 1 })}>
              Próxima
            </button>
          </div>
        </div>
      )}
    </>
  );
}
