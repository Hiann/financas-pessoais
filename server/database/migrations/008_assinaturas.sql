-- Separa contas fixas comuns (academia, aluguel) de assinaturas (streaming, apps).
ALTER TABLE recurring_bills ADD COLUMN IF NOT EXISTS kind VARCHAR(12) NOT NULL DEFAULT 'fixa';
ALTER TABLE recurring_bills DROP CONSTRAINT IF EXISTS chk_recurring_kind;
ALTER TABLE recurring_bills ADD CONSTRAINT chk_recurring_kind CHECK (kind IN ('fixa', 'assinatura'));
