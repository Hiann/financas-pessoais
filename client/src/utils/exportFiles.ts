import { transactionQuery } from '../api/client';
import type { Filters, Transaction, TransactionPage } from '../types';

const METHOD: Record<string, string> = { pix: 'Pix', debito: 'Débito', credito: 'Crédito', dinheiro: 'Dinheiro', boleto: 'Boleto' };
const br = (iso: string) => iso.split('-').reverse().join('/');
// O PDF usa fonte padrão (sem os espaços especiais que o toLocaleString põe depois do R$): troca por espaço comum.
const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/[\u00a0\u202f]/g, ' ');
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`;

/** Busca todos os lançamentos do mês com os filtros atuais (a API entrega 100 por página). */
async function fetchAll(month: string, filters: Filters): Promise<Transaction[]> {
  const rows: Transaction[] = [];
  for (let page = 1; ; page++) {
    const params = transactionQuery(month, { ...filters, page }, 100);
    const res = await fetch(`/api/transactions?${params}`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Não deu para buscar os lançamentos');
    const data = (await res.json()) as TransactionPage;
    rows.push(...data.items);
    if (rows.length >= data.total || data.items.length === 0) break;
  }
  return rows;
}

const status = (t: Transaction) => (t.type === 'income' ? '' : t.paidAt ? `Quitado ${br(t.paidAt)}` : 'A pagar');
const parcel = (t: Transaction) => (t.installmentTotal ? ` (${t.installmentNumber}/${t.installmentTotal})` : '');

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function exportExcel(month: string, filters: Filters) {
  const [rows, { default: writeXlsxFile }] = await Promise.all([fetchAll(month, filters), import('write-excel-file/browser')]);
  const head = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor', 'Forma de pagamento', 'Conta / cartão', 'Situação', 'Observação'].map((value) => ({ value, fontWeight: 'bold' as const }));
  const data = rows.map((t) => [
    { type: Date, value: new Date(`${t.date}T12:00:00`), format: 'dd/mm/yyyy' },
    { type: String, value: t.description + parcel(t) },
    { type: String, value: t.categoryName },
    { type: String, value: t.type === 'income' ? 'Receita' : 'Despesa' },
    { type: Number, value: t.type === 'income' ? t.amount : -t.amount, format: '"R$" #,##0.00;[Red]-"R$" #,##0.00' },
    { type: String, value: t.paymentMethod ? METHOD[t.paymentMethod] : '' },
    { type: String, value: t.cardName ?? t.accountName ?? '' },
    { type: String, value: status(t) },
    { type: String, value: t.notes ?? '' },
  ]);
  const income = rows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = rows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const totals = [
    [],
    [{ value: 'Entradas', fontWeight: 'bold' as const }, null, null, null, { type: Number, value: income, format: '"R$" #,##0.00' }],
    [{ value: 'Saídas', fontWeight: 'bold' as const }, null, null, null, { type: Number, value: -expense, format: '"R$" #,##0.00;[Red]-"R$" #,##0.00' }],
    [{ value: 'Saldo', fontWeight: 'bold' as const }, null, null, null, { type: Number, value: income - expense, format: '"R$" #,##0.00;[Red]-"R$" #,##0.00', fontWeight: 'bold' as const }],
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blob = await writeXlsxFile([head, ...data, ...totals] as any, {
    columns: [{ width: 12 }, { width: 36 }, { width: 18 }, { width: 10 }, { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 30 }],
    sheet: 'Lançamentos',
    stickyRowsCount: 1,
  }).toBlob();
  download(blob, `lancamentos-${month}.xlsx`);
}

export async function exportPdf(month: string, filters: Filters) {
  const [rows, { jsPDF }, { default: autoTable }] = await Promise.all([fetchAll(month, filters), import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const income = rows.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = rows.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  doc.setFont('helvetica', 'bold').setFontSize(18).text('Finanças pessoais', 40, 50);
  doc.setFont('helvetica', 'normal').setFontSize(11).setTextColor(110).text(`Lançamentos de ${monthName(month)}`, 40, 68);
  doc.setFontSize(10).setTextColor(40);
  doc.text(`Entradas: ${money(income)}     Saídas: ${money(expense)}     Saldo: ${money(income - expense)}`, 40, 92);

  // Gasto por categoria
  const byCat = new Map<string, number>();
  for (const t of rows) if (t.type === 'expense') byCat.set(t.categoryName, (byCat.get(t.categoryName) ?? 0) + t.amount);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  autoTable(doc, {
    startY: 108,
    head: [['Categoria', 'Gasto', '% das saídas']],
    body: cats.map(([n, v]) => [n, money(v), expense ? `${Math.round((v / expense) * 100)}%` : '']),
    theme: 'grid',
    styles: { fontSize: 9 },
    headStyles: { fillColor: [249, 115, 22] },
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    margin: { left: 40, right: 40 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const after = (doc as any).lastAutoTable.finalY + 20;
  autoTable(doc, {
    startY: after,
    head: [['Data', 'Descrição', 'Categoria', 'Pagamento', 'Situação', { content: 'Valor', styles: { halign: 'right' } }]],
    body: rows.map((t) => [
      br(t.date),
      t.description + parcel(t),
      t.categoryName,
      [t.paymentMethod ? METHOD[t.paymentMethod] : '', t.cardName ?? t.accountName ?? ''].filter(Boolean).join(' · '),
      status(t),
      (t.type === 'income' ? '+ ' : '- ') + money(t.amount),
    ]),
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 56 }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 82 }, 3: { cellWidth: 100 }, 4: { cellWidth: 86 }, 5: { halign: 'right', cellWidth: 78, fontStyle: 'bold' } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.column.index === 5) d.cell.styles.textColor = rows[d.row.index].type === 'income' ? [22, 163, 74] : [200, 50, 50];
    },
    margin: { left: 40, right: 40 },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i).setFontSize(8).setTextColor(150);
    doc.text(`Gerado em ${new Date().toLocaleDateString('pt-BR')} · página ${i} de ${pages}`, 40, doc.internal.pageSize.getHeight() - 20);
  }
  doc.save(`lancamentos-${month}.pdf`);
}
