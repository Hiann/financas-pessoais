# Finanças Pessoais

Painel para controlar receitas e despesas do mês. Você registra o que entrou e o que saiu, separa por categoria, define um limite de gasto para cada uma e acompanha tudo em gráficos.

Feito com **React**, **Node.js** e **PostgreSQL**. No ar na Vercel, com banco Prisma Postgres.

## O que dá para fazer

- **Lançar receitas e despesas** com descrição, valor, data, categoria e observação. O valor aceita o formato brasileiro (`1.234,56`).
- **Alertas no topo**, em frases curtas: limite estourado ou perto de estourar, mês no vermelho, contas fixas que faltam lançar e parcelas do mês. Cada alerta tem um botão que leva direto ao que importa.
- **Contas fixas.** Cadastre uma vez o que se repete todo mês (aluguel, internet, salário) com o dia de cobrança. O painel mostra quais já foram lançadas no mês e lança as pendentes com um clique, sem duplicar.
- **Compras parceladas.** Ao lançar uma despesa, marque "Compra parcelada", escolha de 2x a 24x e se a primeira parcela cai no mês da compra ou só no mês seguinte (por exemplo, quando a fatura do cartão já fechou). O formulário mostra cada parcela com mês e valor antes de salvar. As parcelas aparecem nos meses certos, com a marcação `2/3` na lista.
- **Calendário no seletor de mês.** Clicar no mês abre um calendário com troca de ano, os 12 meses com o total gasto em cada um e, ao lado, os dias do mês escolhido coloridos conforme o gasto do dia. Clicar num dia mostra só os lançamentos daquele dia. Enquanto ele ou outro pop-up está aberto, a página de fundo não rola.
- **Navegar entre os meses** e ver o resumo de cada um: receitas, despesas, saldo e quanto da receita sobrou, comparando com o mês anterior.
- **Gastos por semana**: quanto saiu em cada semana do mês, com a média e a semana mais cara.
- **Gasto acumulado no mês**: a curva do que já foi gasto dia a dia, comparada com a receita do mês e com o total do mês anterior, e a projeção de como o mês fecha se o ritmo continuar.
- **Parcelas a pagar**: quanto já está comprometido com parcelas em cada um dos próximos 6 meses e o andamento de cada compra (quantas já foram cobradas, quando vem a próxima).
- **Gráfico dos últimos 12 meses**, com receitas e despesas lado a lado. Clicar num mês abre o mês no painel.
- **Gráfico de rosca das despesas por categoria.** Clicar numa categoria filtra a lista de lançamentos.
- **Limite de gasto por categoria**, com barra de progresso que fica amarela a partir de 80% e vermelha quando passa do limite. Dá para copiar os limites do mês anterior.
- **Filtros na lista**: tipo, categoria e busca por texto, com paginação.
- **Exportar para CSV**, já no formato que o Excel em português abre direto (ponto e vírgula, vírgula decimal e acentos).
- **Gerenciar categorias**: criar, renomear, trocar a cor e apagar.
- **Atalhos de teclado**: `N` novo lançamento, `/` busca, `←` `→` troca o mês, `M` calendário, `F` contas fixas, `C` categorias, `?` lista os atalhos.
- Tema claro e escuro e layout adaptado para celular.


## Como o painel está organizado

O painel tem 4 páginas e Ajustes. No celular, o menu vira uma barra embaixo, com o botão "+" para lançar.

- **Início**:
  - Saldo nas contas e quanto sobrou no mês.
  - Quanto ainda dá para gastar por dia.
  - O que vence nos próximos 7 dias, com o botão "Paguei".
  - Onde você mais gastou e os últimos lançamentos.
- **Lançamentos**: a lista completa, com busca, filtros, edição direto na linha, duplicar e apagar com "Desfazer".
- **Planejamento**: contas fixas, parcelas, cartões (fatura do mês e "Paguei a fatura"), metas e limites, em abas.
- **Relatórios**: o resumo do mês em texto e os gráficos, um por vez, em abas (por categoria, por semana, dia a dia, 12 meses e comparação de dois meses).
- **Ajustes**: contas, categorias, importar extrato CSV, lixeira, backup, tema e dados de exemplo.

### Contas com saldo real

Cadastre o banco, a poupança e a carteira com o saldo de hoje. Cada lançamento sai ou entra numa conta:
- **Compras no crédito:** não tiram dinheiro da conta na hora. O valor sai quando você marca a fatura como paga.
- **"Ajustar saldo":** se o saldo do painel não bater com o do banco, digite o valor real. O painel corrige a diferença sem criar lançamento.

## Regras que o sistema garante

- O tipo do lançamento (receita ou despesa) vem sempre da categoria escolhida, então os dois nunca ficam diferentes.
- Uma categoria que já tem lançamentos não pode ser apagada nem trocar de tipo.
- Limite de gasto só existe para categorias de despesa. Salvar o limite como zero remove o limite.
- Numa compra parcelada, o total é dividido em centavos inteiros e a sobra do arredondamento vai para a primeira parcela, então a soma bate sempre com o valor da compra. Se a compra foi no dia 31, a parcela de um mês mais curto cai no último dia dele. Tudo é gravado numa transação do banco: ou entram todas as parcelas, ou nenhuma.
- Valores precisam ser maiores que zero, e datas inválidas (como 30/02) são recusadas.
- O CSV exportado neutraliza textos que começam com `=`, `+`, `-` ou `@`, para o Excel não executar fórmulas vindas da descrição.

## Tecnologias

| Parte | Tecnologias |
| --- | --- |
| Front-end | React 18, TypeScript, Vite. Gráficos em SVG feitos à mão, sem biblioteca. |
| Back-end | Node.js, Express 5, TypeScript, validação com Zod |
| Banco | PostgreSQL (Prisma Postgres em produção), com migrações em SQL versionadas |
| Hospedagem | Vercel: painel estático e a API numa função serverless |
| Testes | `node:test` contra um Postgres de testes, rodando no GitHub Actions a cada envio |
| CI | GitHub Actions rodando checagem de tipos, testes e build |

## Estrutura

```
financas-pessoais/
├── client/                      # Painel em React
│   └── src/
│       ├── api/client.ts        # Chamadas à API
│       ├── components/          # Gráficos, tabela, formulários, limites
│       ├── hooks/useFinance.ts  # Carrega os dados do mês escolhido
│       └── utils/format.ts      # Moeda, datas e meses em português
├── server/                      # API em Node.js
│   ├── database/migrations/     # Tabelas e categorias iniciais
│   ├── scripts/                 # Migração e dados de exemplo
│   ├── src/
│   │   ├── db/                  # Conexão, migrações e consultas
│   │   ├── routes/              # Rotas e validação
│   │   └── utils/               # Meses e geração do CSV
│   └── test/                    # Testes automatizados
├── database/init/               # Cria o banco de testes no Docker
└── docker-compose.yml           # Postgres local
```

## Banco de dados

- `categories`: nome, tipo (receita ou despesa) e cor. O nome é único dentro do mesmo tipo.
- `transactions`: descrição, valor, tipo, categoria, data e observação. Tem índice por data e por categoria e data, que são os filtros mais usados.
- `purchases`: compra parcelada (descrição, valor total, número de parcelas, data). Cada parcela é um registro em `transactions` ligado à compra, então os resumos e gráficos contam as parcelas no mês em que são cobradas. Apagar a compra apaga as parcelas junto.
- `recurring_bills`: contas fixas, com valor, categoria e dia do mês. O lançamento gerado guarda o `recurring_id`, e é assim que o painel sabe se a conta daquele mês já foi lançada.
- `budgets`: limite de uma categoria em um mês (`AAAA-MM`). Cada categoria tem no máximo um limite por mês.
- `schema_migrations`: controla quais migrações já rodaram.

Os valores ficam em `NUMERIC(12,2)`, para não ter erro de arredondamento com dinheiro.

## Como rodar

Precisa de **Node.js 20 ou mais novo** e de **Docker** (ou um PostgreSQL instalado).

```bash
# 1. Dependências
npm install

# 2. Banco Postgres no Docker (porta 5433)
npm run db:up

# 3. Configuração
cp server/.env.example server/.env

# 4. Dados de exemplo: 12 meses de lançamentos (opcional)
npm run db:seed

# 5. API e painel juntos
npm run dev
```

O painel abre em http://localhost:5173 e a API responde em http://localhost:3334. As migrações rodam sozinhas quando a API sobe.

Se preferir usar um Postgres que já está instalado, crie o banco e ajuste `DATABASE_URL` em `server/.env`.

### Testes

Os testes usam o banco `financas_test`, que o Docker já cria:

```bash
DATABASE_URL=postgres://financas:financas123@localhost:5433/financas_test npm test
```

No PowerShell:

```powershell
$env:DATABASE_URL="postgres://financas:financas123@localhost:5433/financas_test"; npm test
```

### Produção

O projeto está na Vercel, ligado a este repositório: cada envio para a `main` publica uma versão nova. O `scripts/vercel-build.mjs`:
1. roda as migrações no banco;
2. compila o painel;
3. empacota a API numa função só.

Variáveis de ambiente na Vercel:
- `DATABASE_URL`: preenchida pela integração do Prisma Postgres.
- `APP_PASSWORD`: a senha para entrar no painel.
- `SESSION_SECRET`: um texto aleatório longo.

Sem a senha e o segredo, a API fica bloqueada, para os dados nunca ficarem abertos.

Para rodar num servidor próprio:

```bash
npm run build   # gera o painel em client/dist
npm start       # a API passa a entregar o painel também
```

## API

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/api/categories` | Lista as categorias, com a quantidade de lançamentos |
| POST | `/api/categories` | Cria categoria |
| PUT | `/api/categories/:id` | Edita categoria |
| DELETE | `/api/categories/:id` | Apaga categoria (recusa se tiver lançamentos) |
| GET | `/api/transactions` | Lista com filtros: `month`, `date`, `type`, `categoryId`, `q`, `page` e `limit` |
| GET | `/api/transactions/export.csv` | Exporta os mesmos filtros em CSV |
| POST | `/api/transactions` | Cria lançamento |
| POST | `/api/transactions/installments` | Cria compra parcelada (uma parcela por mês) |
| DELETE | `/api/purchases/:id` | Apaga a compra parcelada inteira |
| PUT | `/api/transactions/:id` | Edita lançamento |
| DELETE | `/api/transactions/:id` | Apaga lançamento |
| GET | `/api/summary?month=AAAA-MM` | Resumo do mês, totais por categoria e limites |
| GET | `/api/recurring?month=AAAA-MM` | Contas fixas e se já foram lançadas no mês |
| POST | `/api/recurring` | Cria conta fixa (`PUT` e `DELETE` em `/api/recurring/:id`) |
| POST | `/api/recurring/launch` | Lança as contas fixas pendentes do mês |
| GET | `/api/summary/daily?month=AAAA-MM` | Receitas e despesas de cada dia do mês |
| GET | `/api/installments?month=AAAA-MM` | Parcelas dos próximos 6 meses e compras em andamento |
| GET | `/api/summary/monthly?end=AAAA-MM&months=12` | Receitas e despesas de cada mês |
| PUT | `/api/budgets` | Define o limite de uma categoria no mês |
| POST | `/api/budgets/copy` | Copia os limites do mês anterior |
| GET | `/api/health` | Verifica se a API e o banco estão respondendo |

## Licença

MIT. Feito por [Hiann Alexander](https://github.com/Hiann).

## Conector MCP (Duet / Claude)

O painel tem um servidor MCP em `POST /api/mcp/<MCP_TOKEN>`, com ferramentas para ver o resumo do mês, listar lançamentos, contas e categorias, lançar despesas e receitas, registrar compras parceladas e criar contas e categorias. As ferramentas chamam a própria API, então valem as mesmas validações da tela.

Para ligar, crie a variável `MCP_TOKEN` (no mínimo 24 caracteres aleatórios) e adicione `https://<seu-domínio>/api/mcp/<MCP_TOKEN>` como conector personalizado no Claude. Sem a variável, o endereço responde 404.
