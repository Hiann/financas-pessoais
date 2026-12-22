-- Contas com saldo real (banco, carteira, poupança) e pagamento de faturas de cartão.
CREATE TABLE accounts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  kind VARCHAR(12) NOT NULL DEFAULT 'conta',
  color CHAR(7) NOT NULL DEFAULT '#8b5cf6',
  initial_balance DECIMAL(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE transactions
  ADD COLUMN account_id INT UNSIGNED NULL,
  ADD CONSTRAINT fk_transactions_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL;

-- Fatura paga: o valor sai da conta escolhida (as compras já contam como despesa).
CREATE TABLE invoice_payments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  card_id INT UNSIGNED NOT NULL,
  month CHAR(7) NOT NULL,
  account_id INT UNSIGNED NULL,
  amount DECIMAL(12, 2) NOT NULL,
  paid_at DATE NOT NULL,
  UNIQUE KEY uq_invoice (card_id, month),
  CONSTRAINT fk_invoice_card FOREIGN KEY (card_id) REFERENCES cards (id) ON DELETE CASCADE,
  CONSTRAINT fk_invoice_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL
);
