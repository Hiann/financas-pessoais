-- Contas fixas: lançamentos que se repetem todo mês (aluguel, internet, salário...).
CREATE TABLE recurring_bills (
  id SERIAL PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  category_id INT NOT NULL,
  day_of_month SMALLINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_recurring_amount CHECK (amount > 0),
  CONSTRAINT chk_recurring_day CHECK (day_of_month BETWEEN 1 AND 31),
  CONSTRAINT fk_recurring_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
);

ALTER TABLE transactions
  ADD COLUMN recurring_id INT NULL,
  ADD CONSTRAINT fk_transactions_recurring FOREIGN KEY (recurring_id) REFERENCES recurring_bills (id) ON DELETE SET NULL;
CREATE INDEX idx_transactions_recurring ON transactions (recurring_id, date);
