-- Cartões de crédito, com dia de fechamento e vencimento da fatura.
CREATE TABLE cards (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  closing_day SMALLINT NOT NULL,
  due_day SMALLINT NOT NULL,
  color CHAR(7) NOT NULL DEFAULT '#8b5cf6',
  credit_limit NUMERIC(12, 2) NULL,
  CONSTRAINT chk_cards_closing CHECK (closing_day BETWEEN 1 AND 31),
  CONSTRAINT chk_cards_due CHECK (due_day BETWEEN 1 AND 31),
  CONSTRAINT uq_cards_name UNIQUE (name)
);

-- Forma de pagamento, cartão e comprovante de cada lançamento.
ALTER TABLE transactions
  ADD COLUMN payment_method VARCHAR(10) NULL,
  ADD COLUMN card_id INT NULL,
  ADD COLUMN receipt_file VARCHAR(120) NULL,
  ADD COLUMN receipt_name VARCHAR(200) NULL,
  ADD COLUMN receipt_mime VARCHAR(100) NULL,
  ADD CONSTRAINT fk_transactions_card FOREIGN KEY (card_id) REFERENCES cards (id) ON DELETE SET NULL;
CREATE INDEX idx_transactions_card ON transactions (card_id, date);

-- O arquivo do comprovante fica no próprio banco (na nuvem não há disco que dure).
CREATE TABLE receipts (
  file VARCHAR(120) PRIMARY KEY,
  data BYTEA NOT NULL
);

-- Metas de economia e os depósitos (ou retiradas) feitos nelas.
CREATE TABLE goals (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  target_amount NUMERIC(12, 2) NOT NULL,
  deadline DATE NULL,
  color CHAR(7) NOT NULL DEFAULT '#22c55e',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_goals_target CHECK (target_amount > 0)
);

CREATE TABLE goal_deposits (
  id SERIAL PRIMARY KEY,
  goal_id INT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  date DATE NOT NULL,
  CONSTRAINT chk_goal_deposits_amount CHECK (amount <> 0),
  CONSTRAINT fk_goal_deposits_goal FOREIGN KEY (goal_id) REFERENCES goals (id) ON DELETE CASCADE
);
CREATE INDEX idx_goal_deposits_goal ON goal_deposits (goal_id, date);

-- Lixeira: o lançamento apagado fica guardado aqui por 30 dias e pode ser restaurado.
CREATE TABLE trash (
  id SERIAL PRIMARY KEY,
  transaction_id INT NOT NULL,
  data JSONB NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_trash_deleted ON trash (deleted_at);
