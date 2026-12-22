-- Contas com saldo real (banco, carteira, poupança) e pagamento de faturas de cartão.
CREATE TABLE accounts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  kind VARCHAR(12) NOT NULL DEFAULT 'conta',
  color CHAR(7) NOT NULL DEFAULT '#8b5cf6',
  initial_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE transactions
  ADD COLUMN account_id INT NULL,
  ADD CONSTRAINT fk_transactions_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL;

-- Fatura paga: o valor sai da conta escolhida (as compras já contam como despesa).
CREATE TABLE invoice_payments (
  id SERIAL PRIMARY KEY,
  card_id INT NOT NULL,
  month CHAR(7) NOT NULL,
  account_id INT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  paid_at DATE NOT NULL,
  CONSTRAINT uq_invoice UNIQUE (card_id, month),
  CONSTRAINT fk_invoice_card FOREIGN KEY (card_id) REFERENCES cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_invoice_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL
);
