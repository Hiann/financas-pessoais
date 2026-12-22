-- Compra parcelada: cada parcela vira um lançamento ligado à compra.
CREATE TABLE purchases (
  id SERIAL PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  installments SMALLINT NOT NULL,
  category_id INT NOT NULL,
  purchase_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_purchases_amount CHECK (total_amount > 0),
  CONSTRAINT chk_purchases_installments CHECK (installments BETWEEN 2 AND 48),
  CONSTRAINT fk_purchases_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
);

ALTER TABLE transactions
  ADD COLUMN purchase_id INT NULL,
  ADD COLUMN installment_number SMALLINT NULL,
  ADD CONSTRAINT fk_transactions_purchase FOREIGN KEY (purchase_id) REFERENCES purchases (id) ON DELETE CASCADE;
CREATE INDEX idx_transactions_purchase ON transactions (purchase_id, installment_number);
