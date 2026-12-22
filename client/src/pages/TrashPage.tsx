import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { TrashItem } from '../types';
import { dateLabel, money } from '../utils/format';
import { useToast } from '../components/Toast';

export function TrashPage({ version, onChange }: { version: number; onChange: () => void }) {
  const toast = useToast();
  const [items, setItems] = useState<TrashItem[] | null>(null);

  useEffect(() => {
    api.trash().then(setItems).catch(() => setItems([]));
  }, [version]);

  async function restore(t: TrashItem) {
    try {
      await api.restore(t.id);
      toast(`"${t.description}" voltou para os lançamentos`);
      onChange();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function forever(t: TrashItem) {
    if (!confirm(`Apagar "${t.description}" de vez? Não dá para desfazer.`)) return;
    await api.deleteForever(t.id);
    onChange();
  }

  async function empty() {
    if (!items?.length || !confirm(`Apagar de vez os ${items.length} itens da lixeira? Não dá para desfazer.`)) return;
    await api.emptyTrash();
    toast('Lixeira esvaziada');
    onChange();
  }

  const daysLeft = (d: string) => Math.max(0, 30 - Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000));

  return (
    <div className="page">
      <div className="page__intro">
        <p className="muted">Lançamentos apagados ficam aqui por 30 dias. Depois disso somem de vez.</p>
        <button className="btn btn--ghost" disabled={!items?.length} onClick={empty}>
          Esvaziar lixeira
        </button>
      </div>
      <div className="card">
        {items === null && <div className="skeleton skeleton--block" />}
        {items?.length === 0 && <div className="empty"><strong>A lixeira está vazia</strong></div>}
        {items && items.length > 0 && (
          <div className="table">
            {items.map((t) => (
              <div key={t.id} className={`table__row table__row--${t.type} trash-row`}>
                <span className="table__date">{dateLabel(t.date)}</span>
                <span className="table__desc">
                  <strong>{t.description}</strong>
                  <span className="muted small">some em {daysLeft(t.deletedAt)} dias</span>
                </span>
                <span>
                  <span className="chip" style={{ ['--chip' as string]: t.categoryColor }}>{t.categoryName}</span>
                </span>
                <span className={`num table__amount table__amount--${t.type}`}>
                  {t.type === 'expense' ? '− ' : '+ '}
                  {money(t.amount)}
                </span>
                <span className="table__actions">
                  <button className="alert__btn" onClick={() => restore(t)}>restaurar</button>
                  <button className="alert__btn alert__btn--danger" onClick={() => forever(t)}>apagar</button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
