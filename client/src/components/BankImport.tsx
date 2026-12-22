import { useState, type DragEvent } from 'react';
import { api } from '../api/client';
import type { Account, Category, Suggestion } from '../types';
import { parseBankCsv, type BankRow } from '../utils/bankCsv';
import { dateLabel, money } from '../utils/format';
import { IconUpload } from './Icons';
import { useToast } from './Toast';

interface Row extends BankRow {
  keep: boolean;
  categoryId: number | '';
}

/** Arraste o CSV do banco, confira as categorias sugeridas e importe tudo de uma vez. */
export function BankImport({ categories, accounts = [], onDone }: { categories: Category[]; accounts?: Account[]; onDone: () => void }) {
  const [accountId, setAccountId] = useState<number | ''>(accounts.find((a) => a.kind === 'conta')?.id ?? '');
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [bank, setBank] = useState('');
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read(file: File) {
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseBankCsv(text);
      setBank(parsed.bank);
      // Busca no histórico uma categoria para cada descrição diferente.
      const names = [...new Set(parsed.rows.map((r) => r.description))];
      const found = new Map<string, Suggestion | undefined>();
      await Promise.all(names.slice(0, 200).map(async (n) => found.set(n, (await api.suggest(n.slice(0, 40)).catch(() => []))[0])));
      const fallback = (type: 'income' | 'expense') => categories.find((c) => c.type === type && /^outr/i.test(c.name))?.id ?? '';
      setRows(
        parsed.rows.map((r) => {
          const s = found.get(r.description);
          const cat = s && categories.find((c) => c.id === s.categoryId && c.type === r.type);
          return { ...r, keep: true, categoryId: cat ? cat.id : fallback(r.type) };
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file) void read(file);
  }

  const update = (i: number, patch: Partial<Row>) => setRows((list) => list!.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const chosen = rows?.filter((r) => r.keep) ?? [];

  /** Aplica a mesma categoria a todas as linhas com a mesma descrição. */
  function setCategory(i: number, categoryId: number | '') {
    const desc = rows![i].description;
    setRows((list) => list!.map((r) => (r.description === desc && r.type === rows![i].type ? { ...r, categoryId } : r)));
  }

  async function save() {
    if (chosen.some((r) => !r.categoryId)) return setError('Escolha a categoria de todas as linhas marcadas');
    setBusy(true);
    try {
      const { created } = await api.bulk(chosen.map((r) => ({ description: r.description, amount: r.amount, categoryId: Number(r.categoryId), date: r.date, notes: `Importado (${bank})` })), accountId || null);
      toast(`${created} lançamentos importados`);
      setRows(null);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!rows) {
    return (
      <div className="import">
        <label className={`dropzone ${drag ? 'is-drag' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}>
          <IconUpload />
          <strong>Arraste o arquivo CSV do extrato aqui</strong>
          <span className="muted small">ou clique para escolher · Nubank (conta e cartão), Inter ou outro CSV com data, descrição e valor</span>
          <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
        </label>
        {error && <p className="form__error">{error}</p>}
      </div>
    );
  }

  return (
    <div className="import">
      <p className="muted small">
        {bank}: {rows.length} linhas. Confira as categorias (trocar uma muda todas com a mesma descrição) e desmarque o que não quiser importar.
      </p>
      <div className="import__list">
        {rows.map((r, i) => (
          <div key={i} className={`import__row ${r.keep ? '' : 'is-off'}`}>
            <input type="checkbox" checked={r.keep} onChange={(e) => update(i, { keep: e.target.checked })} aria-label="Importar esta linha" />
            <span className="muted">{dateLabel(r.date)}</span>
            <span className="import__desc">{r.description}</span>
            <select value={r.categoryId} onChange={(e) => setCategory(i, e.target.value ? Number(e.target.value) : '')} aria-label="Categoria">
              <option value="">Categoria</option>
              {categories.filter((c) => c.type === r.type).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <strong className={r.type === 'income' ? 'is-income' : ''}>{r.type === 'expense' ? '− ' : '+ '}{money(r.amount)}</strong>
          </div>
        ))}
      </div>
      {accounts.length > 0 && (
        <label className="field">
          <span>Esses lançamentos são de qual conta?</span>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">Nenhuma (não mexe no saldo)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
      )}
      {error && <p className="form__error">{error}</p>}
      <div className="form__actions">
        <button className="btn btn--ghost" onClick={() => setRows(null)}>Escolher outro arquivo</button>
        <button className="btn btn--primary" disabled={busy || !chosen.length} onClick={save}>
          {busy ? 'Importando…' : `Importar ${chosen.length} lançamentos`}
        </button>
      </div>
    </div>
  );
}
