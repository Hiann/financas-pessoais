-- Categorias de receita e de despesa. A cor é usada nos gráficos.
CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  type VARCHAR(7) NOT NULL CHECK (type IN ('income', 'expense')),
  color CHAR(7) NOT NULL DEFAULT '#f97316',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_categories_name_type UNIQUE (name, type)
);

-- Lançamentos. O valor é sempre positivo; o tipo diz se entra ou sai.
CREATE TABLE transactions (
  id SERIAL PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  type VARCHAR(7) NOT NULL CHECK (type IN ('income', 'expense')),
  category_id INT NOT NULL,
  date DATE NOT NULL,
  notes VARCHAR(500) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_transactions_amount CHECK (amount > 0),
  CONSTRAINT fk_transactions_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
);
CREATE INDEX idx_transactions_date ON transactions (date);
CREATE INDEX idx_transactions_category_date ON transactions (category_id, date);

-- Limite de gastos por categoria em cada mês (formato AAAA-MM).
CREATE TABLE budgets (
  id SERIAL PRIMARY KEY,
  category_id INT NOT NULL,
  month CHAR(7) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  CONSTRAINT chk_budgets_amount CHECK (amount > 0),
  CONSTRAINT fk_budgets_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE,
  CONSTRAINT uq_budgets_category_month UNIQUE (category_id, month)
);
