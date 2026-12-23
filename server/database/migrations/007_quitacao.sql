-- Data em que uma despesa foi quitada. Vazio = ainda a pagar.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS paid_at DATE;

-- Despesas à vista que já passaram contam como pagas; parcelas e datas futuras ficam a pagar.
UPDATE transactions SET paid_at = date
WHERE type = 'expense' AND paid_at IS NULL AND date <= CURRENT_DATE AND purchase_id IS NULL;
