import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type { Account, Category, Suggestion } from '../types';
import { addDays, money, today } from '../utils/format';
import { parseAmount } from './TransactionForm';
import { IconBolt } from './Icons';
import { useToast } from './Toast';

interface Props {
  categories: Category[];
  accounts?: Account[];
  onCreated: () => void;
}

/**
 * Entende textos como "cinema 60", "uber 23,50 ontem" ou "salário 4200":
 * o número é o valor, "ontem"/"anteontem" mudam a data, o resto é a descrição.
 * A categoria vem do histórico (o que você já lançou com essa descrição).
 */
export function parseQuick(text: string) {
  let words = text.trim().split(/\s+/).filter(Boolean);
  let date = today();
  words = words.filter((w) => {
    const l = w.toLowerCase();
    if (l === 'ontem') return (date = addDays(today(), -1)), false;
    if (l === 'anteontem') return (date = addDays(today(), -2)), false;
    if (l === 'hoje') return false;
    return true;
  });
  let amount: number | null = null;
  for (let i = words.length - 1; i >= 0; i--) {
    const v = parseAmount(words[i].replace(/^r\$/i, ''));
    if (/\d/.test(words[i]) && Number.isFinite(v) && v > 0) {
      amount = v;
      words.splice(i, 1);
      break;
    }
  }
  const description = words.join(' ');
  return { description: description ? description[0].toUpperCase() + description.slice(1) : '', amount, date };
}

export function QuickAdd({ categories, accounts = [], onCreated }: Props) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [busy, setBusy] = useState(false);
  const picked = useRef(false);
  const parsed = parseQuick(text);
  const category = categories.find((c) => c.id === categoryId);
  const amount = parsed.amount ?? (suggestions[0] && suggestions[0].description.toLowerCase() === parsed.description.toLowerCase() ? suggestions[0].lastAmount : null);

  useEffect(() => {
    picked.current = false;
    if (parsed.description.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      const list = await api.suggest(parsed.description).catch(() => []);
      setSuggestions(list);
      if (!picked.current && list[0]) setCategoryId(list[0].categoryId);
    }, 250);
    return () => clearTimeout(timer);
  }, [parsed.description]);

  async function save() {
    if (!parsed.description || parsed.description.length < 2) return toast('Escreva o que foi, por exemplo "cinema 60"', 'error');
    if (!amount) return toast('Faltou o valor, por exemplo "cinema 60"', 'error');
    const cat = categoryId || categories.find((c) => c.name === 'Outras despesas')?.id;
    if (!cat) return toast('Escolha a categoria', 'error');
    setBusy(true);
    try {
      const t = await api.createTransaction({ description: parsed.description, amount, categoryId: cat, date: parsed.date, notes: null, accountId: (accounts.find((a) => a.kind === 'conta') ?? accounts[0])?.id ?? null });
      toast(`${t.type === 'income' ? 'Receita' : 'Despesa'} lançada: ${t.description}, ${money(t.amount)}`);
      setText('');
      setCategoryId('');
      setSuggestions([]);
      onCreated();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="quick">
      <div className="quick__bar">
        <IconBolt />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          placeholder='Lançamento rápido: "cinema 60", "uber 23,50 ontem", "salário 4200"'
          aria-label="Lançamento rápido"
          disabled={busy}
        />
        <select
          value={categoryId}
          onChange={(e) => {
            picked.current = true;
            setCategoryId(e.target.value ? Number(e.target.value) : '');
          }}
          aria-label="Categoria"
        >
          <option value="">Categoria</option>
          <optgroup label="Despesas">
            {categories.filter((c) => c.type === 'expense').map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </optgroup>
          <optgroup label="Receitas">
            {categories.filter((c) => c.type === 'income').map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </optgroup>
        </select>
        <button className="btn btn--primary" onClick={save} disabled={busy}>
          Lançar
        </button>
      </div>
      {text.trim() && (
        <div className="quick__preview">
          <span>
            {parsed.description || '—'} · <strong>{amount ? money(amount) : 'sem valor'}</strong>
            {parsed.amount === null && amount ? ' (último valor usado)' : ''} · {parsed.date === today() ? 'hoje' : parsed.date.split('-').reverse().join('/')}
            {category && <> · <span className={category.type === 'income' ? 'is-income' : ''}>{category.name}</span></>}
          </span>
          {suggestions.length > 0 && (
            <span className="quick__chips">
              {suggestions.slice(0, 4).map((s) => (
                <button
                  key={`${s.description}-${s.categoryId}`}
                  onClick={() => {
                    picked.current = true;
                    setCategoryId(s.categoryId);
                    setText(`${s.description} ${parsed.amount ?? String(s.lastAmount).replace('.', ',')}`);
                  }}
                >
                  {s.description} · {money(s.lastAmount)}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
