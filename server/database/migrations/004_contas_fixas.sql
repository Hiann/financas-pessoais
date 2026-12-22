-- Contas fixas: lançamentos que se repetem todo mês (aluguel, internet, salário...).
CREATE TABLE recurring_bills (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  day_of_month TINYINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_recurring_amount CHECK (amount > 0),
  CONSTRAINT chk_recurring_day CHECK (day_of_month BETWEEN 1 AND 31),
  CONSTRAINT fk_recurring_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE transactions
  ADD COLUMN recurring_id INT UNSIGNED NULL AFTER installment_number,
  ADD CONSTRAINT fk_transactions_recurring FOREIGN KEY (recurring_id) REFERENCES recurring_bills (id) ON DELETE SET NULL,
  ADD KEY idx_transactions_recurring (recurring_id, date);
