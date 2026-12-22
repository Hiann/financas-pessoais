import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Account, Card, UpcomingItem, Category, DayTotal, RecurringBill, Filters, InstallmentsOverview, MonthSummary, MonthTotals, TransactionPage } from '../types';

/** Carrega tudo que o painel mostra para o mês escolhido e recarrega quando algo muda. */
export function useFinance(month: string, filters: Filters) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [monthly, setMonthly] = useState<MonthTotals[]>([]);
  const [daily, setDaily] = useState<DayTotal[]>([]);
  const [installments, setInstallments] = useState<InstallmentsOverview | null>(null);
  const [recurring, setRecurring] = useState<RecurringBill[]>([]);
  const [page, setPage] = useState<TransactionPage | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingItem[] | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // Resumo, gráfico e categorias: dependem só do mês.
  useEffect(() => {
    let active = true;
    Promise.all([api.categories(), api.summary(month), api.monthly(month), api.daily(month), api.installments(month), api.recurring(month), api.accounts(), api.upcoming(7), api.cards(month)])
      .then(([cats, sum, months, days, inst, rec, accs, up, crds]) => {
        if (!active) return;
        setCategories(cats);
        setSummary(sum);
        setMonthly(months);
        setDaily(days);
        setInstallments(inst);
        setRecurring(rec);
        setAccounts(accs);
        setUpcoming(up);
        setCards(crds);
        setError(null);
      })
      .catch((err: Error) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [month, version]);

  // Lista de lançamentos: depende do mês e dos filtros. A busca espera o usuário parar de digitar.
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => {
        api
          .transactions(month, filters)
          .then((result) => active && setPage(result))
          .catch((err: Error) => active && setError(err.message));
      },
      filters.search ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [month, filters, version]);

  return { categories, summary, monthly, daily, installments, recurring, page, accounts, upcoming, cards, loading, error, refresh, version };
}
