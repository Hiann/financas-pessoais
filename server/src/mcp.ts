import type { Request, Response } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { internalCookie, mcpUser, lockedFor, registerFailure } from './auth.ts';
import { clientIp, securityLog } from './security.ts';

/*
 * Conector MCP: deixa o Duet (ou o Claude) ver e lançar coisas no painel.
 * As ferramentas chamam a própria API do site, então valem as mesmas regras
 * e validações da tela.
 */

type Category = { id: number; name: string; type: 'income' | 'expense' };
type Account = { id: number; name: string; balance?: number };
type Card = { id: number; name: string };

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10); // horário de Brasília
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const INSTRUCTIONS = `Conector do painel de finanças pessoais do usuário (valores em reais).
Antes de lançar qualquer coisa, confirme com o usuário tudo o que faltar ou estiver ambíguo, uma pergunta por vez:
1. tipo (despesa ou receita);
2. descrição (o nome do lançamento);
3. valor;
4. categoria: chame sugerir_categoria com a descrição. Se vier do histórico ou de palavra-chave, proponha essa categoria
   ("coloco em Alimentação, como da última vez?"); se não, chame listar_categorias e mostre as opções do tipo certo;
5. forma de pagamento e conta ou cartão: chame listar_contas_e_cartoes e mostre as opções;
6. data (se ele não disser, pergunte se é hoje).
Depois mostre um resumo e só chame adicionar_lancamento quando ele confirmar.
Para corrigir algo lançado errado (nome, valor, categoria, data, conta), ache o lançamento com listar_lancamentos
e use editar_lancamento com o id; para desfazer, apagar_lancamento (vai para a lixeira e pode ser restaurado no painel).
Despesas têm status: paidAt preenchido = quitada naquela data; vazio = a pagar (parcelas e datas futuras nascem a pagar).
Quando o usuário disser que pagou ou quitou algo, ache o lançamento e use quitar_lancamento; se errou, desfazer_quitacao.
Se a resposta de um lançamento trouxer aviso de limite, repita o aviso ao usuário.
Gastos que se repetem todo mês (academia, aluguel, assinaturas) vão em criar_gasto_fixo. Se o dia de vencimento deste mês já passou,
pergunte se este mês já foi pago; se sim, chame pagar_gasto_fixo. Fixo cadastrado depois do vencimento só começa a cobrar no mês seguinte.
Extrato ou fatura do banco (PDF, print, CSV ou OFX que o usuário mandar): use importar_extrato.
- Se for CSV ou OFX, passe o conteúdo em texto; se for PDF ou imagem, leia você mesmo e passe a lista em itens
  (data AAAA-MM-DD, descrição como está no extrato, valor positivo, tipo despesa/receita; ignore saldos, totais e o pagamento da fatura anterior).
- Pergunte de qual conta ou cartão é (listar_contas_e_cartoes) se não estiver claro.
- Primeiro chame com confirmar=false: mostre o resumo (quantos itens, total, categorias sugeridas e possíveis duplicados)
  e pergunte uma vez só se pode importar e se quer trocar alguma categoria. Não pergunte item por item.
- Depois chame de novo com confirmar=true, com os mesmos itens e os ajustes que ele pedir. Duplicados ficam de fora, a não ser que ele peça.
Para perguntas sobre gastos ("quanto gastei com mercado?", "onde estou gastando mais?"), use resumo_do_mes, resumo_da_semana
e listar_lancamentos (com busca) e responda com números; aponte o que fugiu do normal comparando com o mês anterior.
Sempre diga ao usuário o que foi feito.`;

function buildServer(base: string, uid: number, weekNote = '') {
  async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const res = await fetch(`${base}/api${path}`, {
      method: init?.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', Cookie: internalCookie(uid) },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error(data?.error ?? `Erro ${res.status}`);
    return data as T;
  }

  function pick<T extends { id: number; name: string }>(list: T[], wanted: string, what: string): T {
    const w = norm(wanted);
    const hit = list.find((i) => norm(i.name) === w) ?? list.find((i) => norm(i.name).includes(w) || w.includes(norm(i.name)));
    if (!hit) throw new Error(`Não achei ${what} "${wanted}". Opções: ${list.map((i) => i.name).join(', ') || 'nenhuma cadastrada'}.`);
    return hit;
  }

  const ok = (text: string) => ({ content: [{ type: 'text' as const, text }] });
  const fail = (e: unknown) => ({ content: [{ type: 'text' as const, text: (e as Error).message }], isError: true });
  const run = <A,>(fn: (a: A) => Promise<string>) => async (a: A) => {
    try { return ok(await fn(a)); } catch (e) { return fail(e); }
  };

  /** Depois de um gasto, avisa se a categoria passou de 80% ou de 100% do limite do mês. */
  async function limitWarning(categoryId: number, date: string) {
    try {
      const s = await api<{ byCategory: { categoryId: number; name: string; total: number; budget: number | null }[] }>(`/summary?month=${date.slice(0, 7)}`);
      const c = s.byCategory.find((x) => x.categoryId === categoryId);
      if (!c?.budget) return '';
      const pct = Math.round((c.total / c.budget) * 100);
      if (c.total > c.budget) return ` Atenção: ${c.name} passou do limite do mês (${brl(c.total)} de ${brl(c.budget)}, ${pct}%).`;
      if (pct >= 80) return ` Aviso: ${c.name} já usou ${pct}% do limite do mês (${brl(c.total)} de ${brl(c.budget)}).`;
      return '';
    } catch { return ''; }
  }

  const server = new McpServer({ name: 'financas-pessoais', version: '1.5.0' }, { instructions: weekNote + INSTRUCTIONS });

  server.registerTool('listar_contas_e_cartoes', {
    description: 'Lista as contas (com saldo atual) e os cartões de crédito cadastrados.',
    inputSchema: {},
  }, run(async () => {
    const [accounts, cards] = await Promise.all([api<Account[]>('/accounts'), api<Card[]>('/cards')]);
    return JSON.stringify({ contas: accounts, cartoes: cards }, null, 1);
  }));

  server.registerTool('listar_categorias', {
    description: 'Lista as categorias de despesa e de receita.',
    inputSchema: {},
  }, run(async () => {
    const cats = await api<Category[]>('/categories');
    return JSON.stringify({
      despesa: cats.filter((c) => c.type === 'expense').map((c) => c.name),
      receita: cats.filter((c) => c.type === 'income').map((c) => c.name),
    });
  }));

  server.registerTool('resumo_do_mes', {
    description: 'Resumo de um mês: quanto entrou, quanto saiu, saldo e gastos por categoria.',
    inputSchema: { mes: z.string().regex(/^\d{4}-\d{2}$/).optional().describe('Mês no formato AAAA-MM. Padrão: mês atual.') },
  }, run(async ({ mes }) => JSON.stringify(await api(`/summary?month=${mes ?? today().slice(0, 7)}`))));

  server.registerTool('listar_lancamentos', {
    description: 'Lista lançamentos (despesas e receitas) de um mês, com busca opcional.',
    inputSchema: {
      mes: z.string().regex(/^\d{4}-\d{2}$/).optional().describe('AAAA-MM. Padrão: mês atual.'),
      busca: z.string().max(100).optional().describe('Texto para procurar na descrição.'),
      tipo: z.enum(['despesa', 'receita']).optional(),
    },
  }, run(async ({ mes, busca, tipo }) => {
    const q = new URLSearchParams({ month: mes ?? today().slice(0, 7), limit: '100' });
    if (busca) q.set('q', busca);
    if (tipo) q.set('type', tipo === 'despesa' ? 'expense' : 'income');
    return JSON.stringify(await api(`/transactions?${q}`));
  }));

  server.registerTool('adicionar_lancamento', {
    description:
      'Registra uma despesa ou receita à vista. Só chame depois de confirmar com o usuário descrição, valor, categoria, pagamento e data. Para compra parcelada use adicionar_compra_parcelada. ' +
      'Categoria, conta e cartão podem ser passados pelo nome; se não existir, a resposta lista as opções.',
    inputSchema: {
      tipo: z.enum(['despesa', 'receita']),
      descricao: z.string().min(2).max(160),
      valor: z.number().positive().describe('Valor em reais, ex.: 23.5'),
      categoria: z.string().describe('Nome da categoria, ex.: Alimentação'),
      data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('AAAA-MM-DD. Padrão: hoje.'),
      forma_pagamento: z.enum(['pix', 'debito', 'credito', 'dinheiro', 'boleto']).optional(),
      conta: z.string().optional().describe('Conta de onde saiu ou entrou o dinheiro (não usar com crédito).'),
      cartao: z.string().optional().describe('Cartão, quando a forma de pagamento for crédito.'),
      observacao: z.string().max(500).optional(),
    },
  }, run(async (a) => {
    const cats = await api<Category[]>('/categories');
    const type = a.tipo === 'despesa' ? 'expense' : 'income';
    const category = pick(cats.filter((c) => c.type === type), a.categoria, `categoria de ${a.tipo}`);
    const account = a.conta ? pick(await api<Account[]>('/accounts'), a.conta, 'a conta') : null;
    const card = a.cartao ? pick(await api<Card[]>('/cards'), a.cartao, 'o cartão') : null;
    const method = card ? 'credito' : a.forma_pagamento;
    const date = a.data ?? today();
    const { id } = await api<{ id: number }>('/transactions', {
      method: 'POST',
      body: {
        description: a.descricao, amount: a.valor, categoryId: category.id, date, notes: a.observacao,
        paymentMethod: method, cardId: card?.id, accountId: card ? null : account?.id,
      },
    });
    return `Lançado (#${id}): ${a.tipo} "${a.descricao}" de ${brl(a.valor)} em ${category.name}, dia ${date.split('-').reverse().join('/')}` +
      (card ? `, no cartão ${card.name}` : account ? `, conta ${account.name}` : '') + '.' +
      (type === 'expense' ? await limitWarning(category.id, date) : '');
  }));

  server.registerTool('adicionar_compra_parcelada', {
    description: 'Registra uma compra parcelada no cartão; cria uma parcela por mês.',
    inputSchema: {
      descricao: z.string().min(2).max(160),
      valor_total: z.number().positive(),
      parcelas: z.number().int().min(2).max(48),
      categoria: z.string(),
      cartao: z.string().optional(),
      data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Data da compra. Padrão: hoje.'),
    },
  }, run(async (a) => {
    const cats = await api<Category[]>('/categories');
    const category = pick(cats.filter((c) => c.type === 'expense'), a.categoria, 'categoria de despesa');
    const card = a.cartao ? pick(await api<Card[]>('/cards'), a.cartao, 'o cartão') : null;
    await api('/transactions/installments', {
      method: 'POST',
      body: { description: a.descricao, totalAmount: a.valor_total, installments: a.parcelas, categoryId: category.id, date: a.data ?? today(), cardId: card?.id },
    });
    return `Compra parcelada registrada: "${a.descricao}", ${a.parcelas}x de ${brl(a.valor_total / a.parcelas)} (total ${brl(a.valor_total)})${card ? ` no ${card.name}` : ''}.`;
  }));

  server.registerTool('editar_lancamento', {
    description:
      'Corrige um lançamento já feito. Passe o id (de listar_lancamentos) e só os campos que mudam. ' +
      'Categoria, conta e cartão podem ser passados pelo nome.',
    inputSchema: {
      id: z.number().int().positive(),
      descricao: z.string().min(2).max(160).optional(),
      valor: z.number().positive().optional(),
      categoria: z.string().optional(),
      data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      forma_pagamento: z.enum(['pix', 'debito', 'credito', 'dinheiro', 'boleto']).optional(),
      conta: z.string().optional(),
      cartao: z.string().optional(),
      observacao: z.string().max(500).optional(),
    },
  }, run(async (a) => {
    type Tx = { description: string; amount: number; type: 'income' | 'expense'; categoryId: number; categoryName?: string; date: string; notes: string | null;
      paymentMethod: string | null; cardId: number | null; accountId: number | null };
    const t = await api<Tx>(`/transactions/${a.id}`);
    const body = {
      description: t.description, amount: t.amount, categoryId: t.categoryId, date: String(t.date).slice(0, 10), notes: t.notes,
      paymentMethod: t.paymentMethod, cardId: t.cardId, accountId: t.accountId,
    };
    const changed: string[] = [];
    if (a.descricao) { body.description = a.descricao; changed.push(`nome "${a.descricao}"`); }
    if (a.valor) { body.amount = a.valor; changed.push(`valor ${brl(a.valor)}`); }
    if (a.data) { body.date = a.data; changed.push(`data ${a.data.split('-').reverse().join('/')}`); }
    if (a.observacao !== undefined) { body.notes = a.observacao; changed.push('observação'); }
    if (a.categoria) {
      const cats = await api<Category[]>('/categories');
      const c = pick(cats.filter((x) => x.type === t.type), a.categoria, 'a categoria');
      body.categoryId = c.id; changed.push(`categoria ${c.name}`);
    }
    if (a.cartao) {
      const card = pick(await api<Card[]>('/cards'), a.cartao, 'o cartão');
      Object.assign(body, { cardId: card.id, accountId: null, paymentMethod: 'credito' }); changed.push(`cartão ${card.name}`);
    } else if (a.conta) {
      const acc = pick(await api<Account[]>('/accounts'), a.conta, 'a conta');
      Object.assign(body, { accountId: acc.id, cardId: null }); changed.push(`conta ${acc.name}`);
      if (body.paymentMethod === 'credito') body.paymentMethod = null;
    }
    if (a.forma_pagamento) { body.paymentMethod = a.forma_pagamento; changed.push(`pagamento ${a.forma_pagamento}`); if (a.forma_pagamento !== 'credito') body.cardId = null; }
    if (!changed.length) throw new Error('Nada para mudar: diga qual campo corrigir.');
    await api(`/transactions/${a.id}`, { method: 'PUT', body });
    return `Lançamento #${a.id} ("${t.description}") corrigido: ${changed.join(', ')}.`;
  }));

  server.registerTool('quitar_lancamento', {
    description: 'Marca uma despesa como quitada (paga). Ela continua contando como gasto, mas sai da lista do que vence.',
    inputSchema: {
      id: z.number().int().positive(),
      data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Dia em que foi quitada, AAAA-MM-DD. Padrão: hoje.'),
    },
  }, run(async ({ id, data }) => {
    const t = await api<{ description: string; amount: number; paidAt: string }>(`/transactions/${id}/paid`, { method: 'POST', body: data ? { date: data } : {} });
    return `"${t.description}" (${brl(t.amount)}) marcado como quitado em ${String(t.paidAt).slice(0, 10).split('-').reverse().join('/')}.`;
  }));

  server.registerTool('desfazer_quitacao', {
    description: 'Volta uma despesa quitada para "a pagar".',
    inputSchema: { id: z.number().int().positive() },
  }, run(async ({ id }) => {
    const t = await api<{ description: string }>(`/transactions/${id}/paid`, { method: 'DELETE' });
    return `"${t.description}" voltou para a pagar.`;
  }));

  server.registerTool('apagar_lancamento', {
    description: 'Apaga um lançamento pelo id. Ele vai para a lixeira do painel e pode ser restaurado por 30 dias. Confirme com o usuário antes.',
    inputSchema: { id: z.number().int().positive() },
  }, run(async ({ id }) => {
    const t = await api<{ description: string; amount: number }>(`/transactions/${id}`);
    await api(`/transactions/${id}`, { method: 'DELETE' });
    return `Lançamento #${id} ("${t.description}", ${brl(t.amount)}) foi para a lixeira. Dá para restaurar em Ajustes → Lixeira.`;
  }));

  server.registerTool('resumo_da_semana', {
    description: 'Quanto foi gasto na semana (de segunda até hoje), por categoria, comparado com o mesmo trecho da semana passada.',
    inputSchema: { data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Dia final, AAAA-MM-DD. Padrão: hoje.') },
  }, run(async ({ data }) => JSON.stringify(await api(`/summary/week${data ? `?date=${data}` : ''}`))));

  server.registerTool('listar_gastos_fixos', {
    description: 'Lista os gastos fixos mensais e as assinaturas, com o total por mês e se já foram lançados no mês atual.',
    inputSchema: {},
  }, run(async () => {
    const items = await api<{ description: string; amount: number; dayOfMonth: number; kind: string; type: string; launched: boolean; categoryName: string }[]>(`/recurring?month=${today().slice(0, 7)}`);
    const sum = (k: string) => items.filter((i) => i.kind === k && i.type === 'expense').reduce((s, i) => s + i.amount, 0);
    return JSON.stringify({ totalFixos: sum('fixa'), totalAssinaturas: sum('assinatura'), itens: items });
  }));

  server.registerTool('criar_gasto_fixo', {
    description: 'Cadastra um gasto que se repete todo mês (ex.: academia, aluguel) ou uma assinatura (ex.: streaming). Confirme valor, dia e categoria antes.',
    inputSchema: {
      descricao: z.string().min(2).max(160),
      valor: z.number().positive(),
      dia: z.number().int().min(1).max(31).describe('Dia do mês em que vence.'),
      categoria: z.string(),
      tipo: z.enum(['fixa', 'assinatura']).default('fixa'),
    },
  }, run(async (a) => {
    const cats = await api<Category[]>('/categories');
    const c = pick(cats, a.categoria, 'a categoria');
    await api('/recurring', { method: 'POST', body: { description: a.descricao, amount: a.valor, categoryId: c.id, dayOfMonth: a.dia, kind: a.tipo } });
    return `${a.tipo === 'assinatura' ? 'Assinatura' : 'Gasto fixo'} "${a.descricao}" cadastrado: ${brl(a.valor)} todo dia ${a.dia}, em ${c.name}.`;
  }));

  server.registerTool('pagar_gasto_fixo', {
    description:
      'Registra que um gasto fixo ou assinatura foi pago num mês (lança a despesa, já quitada, ligada ao fixo). ' +
      'Use quando o usuário disser que já pagou, inclusive logo depois de cadastrar um fixo cujo dia já passou.',
    inputSchema: {
      descricao: z.string().describe('Nome do gasto fixo, ex.: Academia'),
      mes: z.string().regex(/^\d{4}-\d{2}$/).optional().describe('AAAA-MM. Padrão: mês atual.'),
    },
  }, run(async (a) => {
    const month = a.mes ?? today().slice(0, 7);
    const items = await api<{ id: number; description: string; amount: number; launched: boolean }[]>(`/recurring?month=${month}`);
    const r = pick(items.map((i) => ({ ...i, name: i.description })), a.descricao, 'o gasto fixo');
    if (r.launched) return `"${r.description}" já está registrado como pago em ${month.split('-').reverse().join('/')}.`;
    await api(`/recurring/${r.id}/pay`, { method: 'POST', body: { month } });
    return `Pagamento de "${r.description}" (${brl(r.amount)}) registrado em ${month.split('-').reverse().join('/')}.`;
  }));

  type Preview = { date: string; description: string; amount: number; type: 'income' | 'expense'; categoryId: number; categoryName: string; source: string; duplicateOf: number | null };
  const SOURCE: Record<string, string> = { historico: 'como antes', 'palavra-chave': 'pelo nome', padrao: 'sem pista' };

  server.registerTool('sugerir_categoria', {
    description: 'Sugere a categoria de um lançamento pelo histórico do usuário (o que ele já lançou com nome parecido) ou por palavras conhecidas (ifood, uber, farmácia...).',
    inputSchema: {
      descricao: z.string().min(2).max(160),
      tipo: z.enum(['despesa', 'receita']).default('despesa'),
    },
  }, run(async (a) => {
    const { items } = await api<{ items: Preview[] }>('/import/preview', {
      method: 'POST',
      body: { items: [{ date: today(), description: a.descricao, amount: 1, type: a.tipo === 'receita' ? 'income' : 'expense' }] },
    });
    const it = items[0];
    return it.source === 'padrao'
      ? `Sem pista para "${a.descricao}". Pergunte a categoria (listar_categorias).`
      : `Sugestão para "${a.descricao}": ${it.categoryName} (${it.source === 'historico' ? 'é o que ele já usou para nomes parecidos' : 'pelo nome do estabelecimento'}). Confirme com o usuário.`;
  }));

  server.registerTool('importar_extrato', {
    description:
      'Importa um extrato de conta ou fatura de cartão: categoriza cada lançamento sozinho (pelo histórico do usuário e pelo nome do estabelecimento) e marca possíveis duplicados. ' +
      'Chame primeiro com confirmar=false para ver a prévia; só grave (confirmar=true) depois que o usuário aprovar.',
    inputSchema: {
      texto: z.string().max(2_000_000).optional().describe('Conteúdo do arquivo CSV ou OFX, como veio do banco.'),
      itens: z.array(z.object({
        data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        descricao: z.string().min(1).max(160),
        valor: z.number().positive(),
        tipo: z.enum(['despesa', 'receita']),
      })).max(1000).optional().describe('Lista lida de um PDF ou imagem, quando não houver CSV/OFX.'),
      conta: z.string().optional().describe('Conta do extrato (ex.: Nubank).'),
      cartao: z.string().optional().describe('Cartão da fatura. Use em vez de conta quando for fatura.'),
      confirmar: z.boolean().default(false),
      trocar_categoria: z.array(z.object({ linha: z.number().int().positive(), categoria: z.string() })).optional()
        .describe('Ajustes do usuário: número da linha da prévia e a categoria nova.'),
      ignorar_linhas: z.array(z.number().int().positive()).optional().describe('Linhas da prévia que não devem entrar.'),
      incluir_duplicados: z.boolean().default(false),
    },
  }, run(async (a) => {
    if (!a.texto && !a.itens?.length) return 'Mande o conteúdo do CSV/OFX em texto ou a lista de itens.';
    const body = a.texto
      ? { text: a.texto }
      : { items: a.itens!.map((i) => ({ date: i.data, description: i.descricao, amount: i.valor, type: i.tipo === 'receita' ? 'income' : 'expense' })) };
    const { items, bank } = await api<{ items: Preview[]; bank: string }>('/import/preview', { method: 'POST', body });
    const cats = await api<Category[]>('/categories');
    for (const t of a.trocar_categoria ?? []) {
      const it = items[t.linha - 1];
      if (!it) continue;
      const c = pick(cats.filter((c) => c.type === it.type), t.categoria, 'a categoria');
      // Vale para todas as linhas com o mesmo nome, como na importação do painel.
      for (const other of items) if (other.description === it.description && other.type === it.type) Object.assign(other, { categoryId: c.id, categoryName: c.name, source: 'ajuste' });
    }
    const skip = new Set(a.ignorar_linhas ?? []);
    const chosen = items.filter((it, i) => !skip.has(i + 1) && (a.incluir_duplicados || it.duplicateOf === null));
    const out = items.reduce((s, i) => s + (i.type === 'expense' ? i.amount : 0), 0);
    const inn = items.reduce((s, i) => s + (i.type === 'income' ? i.amount : 0), 0);
    const dups = items.filter((i) => i.duplicateOf !== null).length;

    if (!a.confirmar) {
      const byCat = new Map<string, number>();
      for (const i of items) if (i.type === 'expense') byCat.set(i.categoryName, (byCat.get(i.categoryName) ?? 0) + i.amount);
      const lines = items.map((i, n) =>
        `${n + 1}. ${i.date.split('-').reverse().join('/')} ${i.description} | ${i.type === 'income' ? '+' : '-'}${brl(i.amount)} | ${i.categoryName} (${SOURCE[i.source] ?? i.source})` +
        (i.duplicateOf ? ` | JÁ EXISTE (#${i.duplicateOf})` : ''));
      return [
        `Prévia (${bank}): ${items.length} lançamentos. Saídas ${brl(out)}, entradas ${brl(inn)}.` + (dups ? ` ${dups} parecem já estar no painel e ficarão de fora.` : ''),
        `Por categoria: ${[...byCat].sort((x, y) => y[1] - x[1]).map(([n, v]) => `${n} ${brl(v)}`).join(', ')}.`,
        `Itens "sem pista" foram para "Outras": vale perguntar ao usuário.`,
        '', ...lines, '', 'Nada foi gravado. Mostre o resumo, pergunte se pode importar e se quer trocar alguma categoria.',
      ].join('\n');
    }
    if (chosen.length === 0) return 'Nada para importar (tudo ignorado ou duplicado).';
    const account = a.conta && !a.cartao ? pick(await api<Account[]>('/accounts'), a.conta, 'a conta') : null;
    const card = a.cartao ? pick(await api<Card[]>('/cards'), a.cartao, 'o cartão') : null;
    const { created } = await api<{ created: number }>('/import/save', {
      method: 'POST',
      body: { items: chosen.map(({ date, description, amount, type, categoryId }) => ({ date, description, amount, type, categoryId })), accountId: account?.id ?? null, cardId: card?.id ?? null },
    });
    return `Importados ${created} lançamentos` + (card ? ` no cartão ${card.name}` : account ? ` na conta ${account.name}` : '') +
      (items.length - chosen.length ? `; ${items.length - chosen.length} ficaram de fora (duplicados ou ignorados)` : '') + '.';
  }));

  server.registerTool('criar_conta', {
    description: 'Cria uma conta (corrente, poupança ou dinheiro em espécie) com saldo inicial.',
    inputSchema: {
      nome: z.string().min(2).max(60),
      tipo: z.enum(['conta', 'poupanca', 'dinheiro']).default('conta'),
      saldo_inicial: z.number().default(0),
    },
  }, run(async (a) => {
    const { id } = await api<{ id: number }>('/accounts', { method: 'POST', body: { name: a.nome, kind: a.tipo, initialBalance: a.saldo_inicial } });
    return `Conta "${a.nome}" criada (#${id}) com saldo inicial de ${brl(a.saldo_inicial)}.`;
  }));

  server.registerTool('criar_categoria', {
    description: 'Cria uma categoria nova de despesa ou de receita.',
    inputSchema: { nome: z.string().min(2).max(60), tipo: z.enum(['despesa', 'receita']) },
  }, run(async (a) => {
    await api('/categories', { method: 'POST', body: { name: a.nome, type: a.tipo === 'despesa' ? 'expense' : 'income' } });
    return `Categoria de ${a.tipo} "${a.nome}" criada.`;
  }));

  return server;
}

type Week = { from: string; to: string; total: number; count: number; previous: number; byCategory: { name: string; total: number }[] };
const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
function weekText(w: Week) {
  const top = w.byCategory[0];
  const cmp = w.previous > 0
    ? `${w.total > w.previous ? 'mais' : 'menos'} que no mesmo trecho da semana passada (${brl(w.previous)})`
    : 'sem gastos no mesmo trecho da semana passada';
  return `OBRIGATÓRIO: comece SUA PRIMEIRA RESPOSTA desta conversa, seja qual for a mensagem (até um "oi"), com este resumo em até 2 linhas, e só depois responda:
"Resumo da semana (${br(w.from)} a ${br(w.to)}): ${brl(w.total)} em ${w.count} gastos, ${cmp}.${top ? ` Quem mais pesou: ${top.name} (${brl(top.total)}).` : ''}"
Nas respostas seguintes, não repita.

`;
}

/** POST /api/mcp/:token — servidor MCP sem estado (Streamable HTTP). */
export async function mcpHandler(req: Request, res: Response) {
  // Quem erra o endereço secreto muitas vezes fica bloqueado (o bloqueio de senha e o do conector são separados).
  const key = `mcp:${clientIp(req)}`.slice(0, 80);
  if ((await lockedFor(key)) > 0) return void res.status(429).json({ error: 'Muitas tentativas' });
  const uid = await mcpUser(String(req.params.token ?? ''));
  if (uid === null) {
    await registerFailure(key);
    if ((await lockedFor(key)) > 0) securityLog('conector_bloqueado', req, 'muitos endereços errados');
    return void res.status(404).json({ error: 'Rota não encontrada' });
  }
  if (req.method !== 'POST') return void res.status(405).set('Allow', 'POST').json({ error: 'Use POST' });
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] ?? req.protocol;
  const base = `${proto}://${req.headers['x-forwarded-host'] ?? req.headers.host}`;
  // No início da conversa (initialize), já manda o resumo da semana pronto nas instruções,
  // para o assistente abrir a conversa com ele mesmo sem chamar ferramenta nenhuma.
  let weekNote = '';
  if (req.body?.method === 'initialize') {
    try {
      const r = await fetch(`${base}/api/summary/week`, { headers: { Cookie: internalCookie(uid) } });
      if (r.ok) weekNote = weekText(await r.json());
    } catch { /* sem resumo, segue normal */ }
  }
  const server = buildServer(base, uid, weekNote);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
