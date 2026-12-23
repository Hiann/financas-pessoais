import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { WeekSummary } from '../types';
import { money } from '../utils/format';
import { Modal } from './Modal';

const KEY = 'financas_recap_visto';

/** Domingo da semana passada (no fuso do Brasil), no formato AAAA-MM-DD. */
function lastSunday() {
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  const back = today.getDay() === 0 ? 7 : today.getDay();
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const br = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7);

/** Na primeira abertura de cada semana, mostra sozinho o resumo da semana que passou. */
export function WeeklyRecap() {
  const [week, setWeek] = useState<WeekSummary | null>(null);

  useEffect(() => {
    const sunday = lastSunday();
    if (localStorage.getItem(KEY) === sunday) return;
    const t = window.setTimeout(() => {
      api.week(sunday).then((w) => {
        localStorage.setItem(KEY, sunday);
        if (w.count > 0 || w.previous > 0) setWeek(w);
      }).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(t);
  }, []);

  if (!week) return null;
  const diff = week.total - week.previous;
  const pct = week.previous > 0 ? Math.round((Math.abs(diff) / week.previous) * 100) : null;
  const top = week.byCategory.slice(0, 3);

  return (
    <Modal open title="Sua semana em resumo" onClose={() => setWeek(null)}>
      <div className="recap">
        <p className="muted small">{br(week.from)} a {br(week.to)}</p>
        <strong className="recap__big">{money(week.total)}</strong>
        <p className="recap__line">
          em {week.count} {week.count === 1 ? 'gasto' : 'gastos'}
          {week.previous > 0 && (
            <> · <span className={diff > 0 ? 'is-bad' : 'is-income'}>{diff > 0 ? '▲' : '▼'} {pct}% {diff > 0 ? 'a mais' : 'a menos'}</span> que a semana anterior</>
          )}
        </p>
        {top.length > 0 && (
          <ul className="recap__top">
            {top.map((c) => (
              <li key={c.categoryId}>
                <span><i className="dot" style={{ background: c.color }} /> {c.name}</span>
                <strong>{money(c.total)}</strong>
              </li>
            ))}
          </ul>
        )}
        <button className="btn btn--primary" onClick={() => setWeek(null)}>Beleza</button>
      </div>
    </Modal>
  );
}
