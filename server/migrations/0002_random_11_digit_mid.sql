-- Replace predictable 10-digit sequence IDs with random-looking unique 11-digit MIDs.
-- The UNIQUE constraint protects against the extremely unlikely collision.
ALTER TABLE merchant_accounts DROP CONSTRAINT IF EXISTS merchant_accounts_mid_check;
ALTER TABLE merchant_accounts ALTER COLUMN mid DROP DEFAULT;
UPDATE merchant_accounts
SET mid = (10000000000 + floor(random() * 90000000000))::bigint::text;
ALTER TABLE merchant_accounts
  ALTER COLUMN mid SET DEFAULT (10000000000 + floor(random() * 90000000000))::bigint::text;
ALTER TABLE merchant_accounts
  ADD CONSTRAINT merchant_accounts_mid_check CHECK (mid ~ '^[0-9]{11}$');
