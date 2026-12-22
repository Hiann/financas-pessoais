-- Compra parcelada: cada parcela vira um lançamento ligado à compra.
CREATE TABLE purchases (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  total_amount DECIMAL(12, 2) NOT NULL,
  installments TINYINT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  purchase_date DATE NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_purchases_amount CHECK (total_amount > 0),
  CONSTRAINT chk_purchases_installments CHECK (installments BETWEEN 2 AND 48),
  CONSTRAINT fk_purchases_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE transactions
  ADD COLUMN purchase_id INT UNSIGNED NULL AFTER notes,
  ADD COLUMN installment_number TINYINT UNSIGNED NULL AFTER purchase_id,
  ADD CONSTRAINT fk_transactions_purchase FOREIGN KEY (purchase_id) REFERENCES purchases (id) ON DELETE CASCADE,
  ADD KEY idx_transactions_purchase (purchase_id, installment_number);
