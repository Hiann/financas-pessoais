# Finanças Pessoais

Painel para controlar receitas e despesas do mês. Você registra o que entrou e o que saiu, separa por categoria, define um limite de gasto para cada uma e acompanha tudo em gráficos.

Feito com **React**, **Node.js** e **MySQL**.

## O que dá para fazer

- **Lançar receitas e despesas** com descrição, valor, data, categoria e observação. O valor aceita o formato brasileiro (`1.234,56`).
- **Navegar entre os meses** e ver o resumo de cada um: receitas, despesas, saldo e quanto da receita sobrou, comparando com o mês anterior.
- **Gráfico dos últimos 12 meses**, com receitas e despesas lado a lado. Clicar num mês abre o mês no painel.
- **Gráfico de rosca das despesas por categoria.** Clicar numa categoria filtra a lista de lançamentos.
- **Limite de gasto por categoria**, com barra de progresso que fica amarela a partir de 80% e vermelha quando passa do limite. Dá para copiar os limites do mês anterior.
- **Filtros na lista**: tipo, categoria e busca por texto, com paginação.
- **Exportar para CSV**, já no formato que o Excel em português abre direto (ponto e vírgula, vírgula decimal e acentos).
- **Gerenciar categorias**: criar, renomear, trocar a cor e apagar.
- Tema claro e escuro e layout adaptado para celular.

## Regras que o sistema garante

- O tipo do lançamento (receita ou despesa) vem sempre da categoria escolhida, então os dois nunca ficam diferentes.
- Uma categoria que já tem lançamentos não pode ser apagada nem trocar de tipo.
- Limite de gasto só existe para categorias de despesa. Salvar o limite como zero remove o limite.
- Valores precisam ser maiores que zero, e datas inválidas (como 30/02) são recusadas.
- O CSV exportado neutraliza textos que começam com `=`, `+`, `-` ou `@`, para o Excel não executar fórmulas vindas da descrição.

## Tecnologias

| Parte | Tecnologias |
| --- | --- |
| Front-end | React 18, TypeScript, Vite. Gráficos em SVG feitos à mão, sem biblioteca. |
| Back-end | Node.js, Express 5, TypeScript, validação com Zod |
| Banco | MySQL 8, com migrações em SQL versionadas |
| Testes | `node:test` contra um banco MySQL de testes |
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
└── docker-compose.yml           # MySQL local
```

## Banco de dados

- `categories`: nome, tipo (receita ou despesa) e cor. O nome é único dentro do mesmo tipo.
- `transactions`: descrição, valor, tipo, categoria, data e observação. Tem índice por data e por categoria e data, que são os filtros mais usados.
- `budgets`: limite de uma categoria em um mês (`AAAA-MM`). Cada categoria tem no máximo um limite por mês.
- `schema_migrations`: controla quais migrações já rodaram.

Os valores ficam em `DECIMAL(12,2)`, para não ter erro de arredondamento com dinheiro.

## Como rodar

Precisa de **Node.js 20 ou mais novo** e de **Docker** (ou um MySQL 8 instalado).

```bash
# 1. Dependências
npm install

# 2. Banco MySQL no Docker (porta 3310)
npm run db:up

# 3. Configuração
cp server/.env.example server/.env

# 4. Dados de exemplo: 12 meses de lançamentos (opcional)
npm run db:seed

# 5. API e painel juntos
npm run dev
```

O painel abre em http://localhost:5173 e a API responde em http://localhost:3334. As migrações rodam sozinhas quando a API sobe.

Se preferir usar um MySQL que já está instalado, crie o banco e ajuste `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME` em `server/.env`.

### Testes

Os testes usam o banco `financas_test`, que o Docker já cria:

```bash
DB_NAME=financas_test npm test
```

No PowerShell:

```powershell
$env:DB_NAME="financas_test"; npm test
```

### Produção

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
| GET | `/api/transactions` | Lista com filtros: `month`, `type`, `categoryId`, `q`, `page` e `limit` |
| GET | `/api/transactions/export.csv` | Exporta os mesmos filtros em CSV |
| POST | `/api/transactions` | Cria lançamento |
| PUT | `/api/transactions/:id` | Edita lançamento |
| DELETE | `/api/transactions/:id` | Apaga lançamento |
| GET | `/api/summary?month=AAAA-MM` | Resumo do mês, totais por categoria e limites |
| GET | `/api/summary/monthly?end=AAAA-MM&months=12` | Receitas e despesas de cada mês |
| PUT | `/api/budgets` | Define o limite de uma categoria no mês |
| POST | `/api/budgets/copy` | Copia os limites do mês anterior |
| GET | `/api/health` | Verifica se a API e o banco estão respondendo |

## Licença

MIT. Feito por [Hiann Alexander](https://github.com/Hiann).
