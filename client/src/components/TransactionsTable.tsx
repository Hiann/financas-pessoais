import { api } from '../api/client';
import type { Category, Filters, Transaction, TransactionPage } from '../types';
import { dateLabel, money } from '../utils/format';
import { IconX } from './Icons';
import { IconDownload, IconEdit, IconPlus, IconSearch, IconTrash } from './Icons';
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
}

const TYPES = [
  { key: 'all', label: 'Todos' },
  { key: 'income', label: 'Receitas' },
  { key: 'expense', label: 'Despesas' },
] as const;

export function TransactionsTable({ month, page, categories, filters, onFilters, onEdit, onCreate, onChange }: Props) {
  const toast = useToast();
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, page: 1, ...patch });
  const pages = page ? Math.max(1, Math.ceil(page.total / page.limit)) : 1;
  const visibleCategories = categories.filter((c) => filters.type === 'all' || c.type === filters.type);
  const filtered = filters.date !== null || filters.type !== 'all' || filters.categoryId !== null || filters.search.trim() !== '';

  async function remove(t: Transaction) {
    try {
      if (t.purchaseId && confirm(`"${t.description}" é parcelado em ${t.installmentTotal}x. Apagar a compra inteira, com todas as parcelas?`)) {
        await api.deletePurchase(t.purchaseId);
        toast('Compra parcelada apagada');
        onChange();
        return;
      }
      if (!confirm(t.purchaseId ? `Apagar só a parcela ${t.installmentNumber}/${t.installmentTotal}?` : `Apagar "${t.description}" de ${money(t.amount)}?`)) return;
      await api.deleteTransaction(t.id);
      toast('Lançamento apagado');
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  return (
    <>
      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TYPES.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={filters.type === t.key}
              className={`tab ${filters.type === t.key ? 'tab--active' : ''}`}
              onClick={() => set({ type: t.key, categoryId: null })}
            >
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
          <a className="btn btn--ghost" href={api.exportUrl(month, filters)} download>
            <IconDownload /> CSV
          </a>
        </div>
      </div>

      {filters.date && (
        <div className="day-filter">
          <span>
            Mostrando só o dia <strong>{dateLabel(filters.date)}</strong>
            {page && <> · {page.total} lançamento{page.total === 1 ? '' : 's'}</>}
          </span>
          <button className="alert__btn" onClick={() => onFilters({ ...filters, date: null, page: 1 })}>
            <IconX /> ver o mês todo
          </button>
        </div>
      )}

      {page && page.items.length > 0 && (
        <div className="table">
          <div className="table__head">
            <span>Data</span>
            <span>Descrição</span>
            <span>Categoria</span>
            <span className="num">Valor</span>
            <span />
          </div>
          {page.items.map((t) => (
            <div key={t.id} className={`table__row table__row--${t.type}`}>
              <span className="table__date">{dateLabel(t.date)}</span>
              <span className="table__desc">
                <strong>
                  {t.description}
                  {t.installmentNumber && <span className="badge-parcel">{t.installmentNumber}/{t.installmentTotal}</span>}
                </strong>
                {t.notes && <span className="muted">{t.notes}</span>}
              </span>
              <span>
                <span className="chip" style={{ ['--chip' as string]: t.categoryColor }}>
                  {t.categoryName}
                </span>
              </span>
              <span className={`num table__amount table__amount--${t.type}`}>
                {t.type === 'expense' ? '− ' : '+ '}
                {money(t.amount)}
              </span>
              <span className="table__actions">
                <button className="icon-btn" onClick={() => onEdit(t)} aria-label="Editar">
                  <IconEdit />
                </button>
                <button className="icon-btn icon-btn--danger" onClick={() => remove(t)} aria-label="Apagar">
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
              <button className="btn btn--ghost" onClick={() => onFilters({ type: 'all', categoryId: null, search: '', date: null, page: 1 })}>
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

      {page && page.total > page.limit && (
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
