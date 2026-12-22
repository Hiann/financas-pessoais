import { useEffect, useState } from 'react';

/** Abas simples; a aba escolhida fica salva no navegador. */
export function useTab<T extends string>(key: string, initial: T, valid: readonly T[]) {
  const [tab, setTab] = useState<T>(() => {
    const saved = localStorage.getItem(`financas_tab_${key}`) as T | null;
    return saved && valid.includes(saved) ? saved : initial;
  });
  useEffect(() => localStorage.setItem(`financas_tab_${key}`, tab), [key, tab]);
  return [tab, setTab] as const;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; badge?: number }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={`seg__item ${value === t.id ? 'is-active' : ''}`} onClick={() => onChange(t.id)}>
          {t.label}
          {t.badge ? <span className="seg__badge">{t.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}
