-- Cartões de crédito, com dia de fechamento e vencimento da fatura.
CREATE TABLE cards (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  closing_day TINYINT UNSIGNED NOT NULL,
  due_day TINYINT UNSIGNED NOT NULL,
  color CHAR(7) NOT NULL DEFAULT '#8b5cf6',
  credit_limit DECIMAL(12, 2) NULL,
  CONSTRAINT chk_cards_closing CHECK (closing_day BETWEEN 1 AND 31),
  CONSTRAINT chk_cards_due CHECK (due_day BETWEEN 1 AND 31),
  UNIQUE KEY uq_cards_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Forma de pagamento, cartão e comprovante de cada lançamento.
ALTER TABLE transactions
  ADD COLUMN payment_method VARCHAR(10) NULL AFTER notes,
  ADD COLUMN card_id INT UNSIGNED NULL AFTER payment_method,
  ADD COLUMN receipt_file VARCHAR(120) NULL AFTER recurring_id,
  ADD COLUMN receipt_name VARCHAR(200) NULL AFTER receipt_file,
  ADD COLUMN receipt_mime VARCHAR(100) NULL AFTER receipt_name,
  ADD CONSTRAINT fk_transactions_card FOREIGN KEY (card_id) REFERENCES cards (id) ON DELETE SET NULL,
  ADD KEY idx_transactions_card (card_id, date);

-- Metas de economia e os depósitos (ou retiradas) feitos nelas.
CREATE TABLE goals (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  target_amount DECIMAL(12, 2) NOT NULL,
  deadline DATE NULL,
  color CHAR(7) NOT NULL DEFAULT '#22c55e',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_goals_target CHECK (target_amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE goal_deposits (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  goal_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  date DATE NOT NULL,
  CONSTRAINT chk_goal_deposits_amount CHECK (amount <> 0),
  CONSTRAINT fk_goal_deposits_goal FOREIGN KEY (goal_id) REFERENCES goals (id) ON DELETE CASCADE,
  KEY idx_goal_deposits_goal (goal_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lixeira: o lançamento apagado fica guardado aqui por 30 dias e pode ser restaurado.
CREATE TABLE trash (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT UNSIGNED NOT NULL,
  data JSON NOT NULL,
  deleted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_trash_deleted (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
