-- PanelPay schema for Neon PostgreSQL (plain Postgres: no Supabase roles, no auth schema).
-- Only the backend connects to this database, with DATABASE_URL; browsers never do.
-- Every table row carries its owner's user id and every query in store.server.ts filters by it.

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND char_length(email) <= 254),
  password_hash text NOT NULL,
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One live 6-digit code per user and purpose; only its hash is stored.
CREATE TABLE auth_codes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('signup', 'reset')),
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, purpose)
);

-- Sign-in sessions; the cookie holds the token, the table only its SHA-256 hash.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 100),
  phone_number text CHECK (phone_number IS NULL OR phone_number ~ '^\+[1-9][0-9]{7,14}$'),
  pin_code text NOT NULL DEFAULT '' CHECK (pin_code = '' OR pin_code ~ '^[1-9][0-9]{5}$'),
  state text NOT NULL DEFAULT '' CHECK (length(state) <= 100),
  district text NOT NULL DEFAULT '' CHECK (length(district) <= 100),
  full_address text NOT NULL DEFAULT '' CHECK (length(full_address) <= 500),
  last_mail_check_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE panelpay_mid_seq AS bigint START WITH 1000000000 MINVALUE 1000000000 MAXVALUE 9999999999 NO CYCLE;
CREATE TABLE merchant_accounts (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  mid text NOT NULL DEFAULT nextval('panelpay_mid_seq')::text UNIQUE CHECK (mid ~ '^[0-9]{10}$')
);

CREATE TABLE api_keys (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  key_hash text NOT NULL UNIQUE,
  key_hint text NOT NULL,
  request_count bigint NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE api_key_usage (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  requests integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE fampay_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  gmail_address text NOT NULL CHECK (gmail_address ~ '@(gmail|googlemail)\.com$'),
  upi_id text NOT NULL CHECK (upi_id ~ '@(fam|yesfam)$'),
  app_password_enc text NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'error')),
  connected_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz,
  last_uid bigint NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX fampay_accounts_one_primary ON fampay_accounts (user_id) WHERE is_primary;
CREATE UNIQUE INDEX fampay_accounts_one_gmail ON fampay_accounts (user_id, gmail_address);
CREATE UNIQUE INDEX fampay_accounts_one_upi ON fampay_accounts (user_id, upi_id);

CREATE TABLE orders (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  fampay_account_id uuid REFERENCES fampay_accounts(id) ON DELETE SET NULL,
  order_reference text CHECK (order_reference IS NULL OR order_reference ~ '^[A-Za-z0-9_-]{1,64}$'),
  amount_paise integer NOT NULL CHECK (amount_paise BETWEEN 100 AND 10000000),
  upi_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'expired', 'failed', 'late_payment')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX orders_user_created ON orders (user_id, created_at DESC);
CREATE INDEX orders_pending ON orders (expires_at) WHERE status = 'pending';
CREATE UNIQUE INDEX orders_user_reference ON orders (user_id, order_reference) WHERE order_reference IS NOT NULL;
CREATE INDEX orders_fampay_account ON orders (fampay_account_id);
CREATE INDEX orders_account_amount_pending ON orders (fampay_account_id, amount_paise) WHERE status = 'pending';

CREATE TABLE webhook_endpoints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL CHECK (url ~ '^https://'),
  secret_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX webhook_endpoints_one_url ON webhook_endpoints (user_id, url);

CREATE TABLE webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint_id uuid REFERENCES webhook_endpoints(id) ON DELETE SET NULL,
  endpoint_url text NOT NULL,
  event text NOT NULL,
  order_id text,
  status_code integer,
  ok boolean NOT NULL,
  error text,
  attempt integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'failed' CHECK (status IN ('success', 'retrying', 'failed')),
  response_body text,
  body text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX webhook_deliveries_user_created ON webhook_deliveries (user_id, created_at DESC);
CREATE INDEX webhook_deliveries_endpoint ON webhook_deliveries (endpoint_id);

CREATE TABLE webhook_retries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint_id uuid NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event text NOT NULL,
  order_id text,
  body text NOT NULL,
  attempt integer NOT NULL,
  next_at timestamptz NOT NULL,
  locked_until timestamptz
);
CREATE INDEX webhook_retries_due ON webhook_retries (next_at);
CREATE INDEX webhook_retries_user ON webhook_retries (user_id);
CREATE INDEX webhook_retries_endpoint ON webhook_retries (endpoint_id);

CREATE TABLE payment_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  fampay_account_id uuid REFERENCES fampay_accounts(id) ON DELETE SET NULL,
  mailbox text NOT NULL,
  message_uid bigint NOT NULL,
  message_id text,
  sender text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  amount_paise integer,
  named_order_id text,
  txn_ref text,
  received_at timestamptz,
  status text NOT NULL DEFAULT 'unmatched' CHECK (status IN ('matched', 'unmatched', 'late', 'rejected_sender', 'ignored', 'resolved', 'dismissed')),
  reason text,
  order_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payment_alerts_one_uid ON payment_alerts (user_id, mailbox, message_uid);
CREATE UNIQUE INDEX payment_alerts_one_message ON payment_alerts (user_id, message_id) WHERE message_id IS NOT NULL;
CREATE UNIQUE INDEX payment_alerts_one_per_order ON payment_alerts (order_id) WHERE status IN ('matched', 'resolved');
CREATE UNIQUE INDEX payment_alerts_one_per_txn ON payment_alerts (user_id, txn_ref) WHERE txn_ref IS NOT NULL AND status IN ('matched', 'resolved');
CREATE INDEX payment_alerts_user_status ON payment_alerts (user_id, status, created_at DESC);
CREATE INDEX payment_alerts_account ON payment_alerts (fampay_account_id);

-- ---- Rules the database itself enforces, so two requests arriving together cannot break them. ----

-- Paid is final; only pending -> anything, expired -> late_payment/paid, late_payment -> paid.
CREATE FUNCTION guard_order_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF new.status = old.status THEN RETURN new; END IF;
  IF old.status = 'pending'
     OR (old.status = 'expired' AND new.status IN ('late_payment', 'paid'))
     OR (old.status = 'late_payment' AND new.status = 'paid') THEN
    RETURN new;
  END IF;
  RAISE EXCEPTION 'invalid_order_transition: % -> %', old.status, new.status;
END $$;
CREATE TRIGGER orders_guard_status BEFORE UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION guard_order_status();

-- One receiving account holds only one unpaid order per exact amount (until 5 minutes after it expires).
CREATE FUNCTION orders_hold_amount() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF new.fampay_account_id IS NULL THEN RETURN new; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(new.fampay_account_id::text || ':' || new.amount_paise::text, 0));
  IF EXISTS (
    SELECT 1 FROM orders o
    WHERE o.fampay_account_id = new.fampay_account_id AND o.amount_paise = new.amount_paise
      AND o.status = 'pending' AND o.expires_at > now() - interval '5 minutes'
  ) THEN
    RAISE EXCEPTION 'amount_in_use' USING ERRCODE = 'PP001';
  END IF;
  RETURN new;
END $$;
CREATE TRIGGER orders_hold_amount BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION orders_hold_amount();

-- At most 5 FamPay accounts per user.
CREATE FUNCTION enforce_fampay_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  IF (SELECT count(*) FROM fampay_accounts WHERE user_id = new.user_id) >= 5 THEN
    RAISE EXCEPTION 'account_limit_reached';
  END IF;
  RETURN new;
END $$;
CREATE TRIGGER fampay_accounts_limit BEFORE INSERT ON fampay_accounts FOR EACH ROW EXECUTE FUNCTION enforce_fampay_limit();

-- ---- Helpers called by the backend. ----

CREATE FUNCTION use_api_key(_hash text) RETURNS uuid LANGUAGE sql AS $$
  WITH k AS (UPDATE api_keys SET request_count = request_count + 1, last_used_at = now() WHERE key_hash = _hash RETURNING user_id),
  u AS (INSERT INTO api_key_usage (user_id, day, requests) SELECT user_id, (now() AT TIME ZONE 'Asia/Kolkata')::date, 1 FROM k
    ON CONFLICT (user_id, day) DO UPDATE SET requests = api_key_usage.requests + 1)
  SELECT user_id FROM k
$$;

CREATE FUNCTION add_fampay_account(_user uuid, _gmail text, _upi text, _enc text, _last_uid bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO fampay_accounts (user_id, gmail_address, upi_id, app_password_enc, is_primary, status, last_checked_at, last_uid)
  SELECT _user, _gmail, _upi, _enc, NOT EXISTS (SELECT 1 FROM fampay_accounts WHERE user_id = _user), 'connected', now(), _last_uid
$$;

CREATE FUNCTION set_primary_fampay(_user uuid, _id uuid) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM fampay_accounts WHERE user_id = _user AND id = _id) THEN RETURN false; END IF;
  UPDATE fampay_accounts SET is_primary = false WHERE user_id = _user AND is_primary;
  UPDATE fampay_accounts SET is_primary = true WHERE user_id = _user AND id = _id;
  RETURN true;
END $$;

CREATE FUNCTION remove_fampay_account(_user uuid, _id uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE _found boolean;
BEGIN
  DELETE FROM fampay_accounts WHERE user_id = _user AND id = _id;
  _found := FOUND;
  UPDATE fampay_accounts SET is_primary = true
   WHERE user_id = _user AND NOT EXISTS (SELECT 1 FROM fampay_accounts WHERE user_id = _user AND is_primary)
     AND id = (SELECT id FROM fampay_accounts WHERE user_id = _user ORDER BY connected_at ASC LIMIT 1);
  RETURN _found;
END $$;

CREATE FUNCTION order_summary(_user uuid) RETURNS TABLE (total bigint, paid bigint, pending bigint, expired bigint, failed bigint, collected_paise bigint) LANGUAGE sql STABLE AS $$
  WITH o AS (SELECT amount_paise, CASE WHEN status = 'pending' AND expires_at < now() THEN 'expired' ELSE status END AS s FROM orders WHERE user_id = _user)
  SELECT count(*), count(*) FILTER (WHERE s = 'paid'), count(*) FILTER (WHERE s = 'pending'), count(*) FILTER (WHERE s = 'expired'),
    count(*) FILTER (WHERE s = 'failed'), coalesce(sum(amount_paise) FILTER (WHERE s = 'paid'), 0)::bigint FROM o
$$;

CREATE FUNCTION order_daily(_user uuid, _days integer) RETURNS TABLE (day text, requests bigint, revenue_paise bigint) LANGUAGE sql STABLE AS $$
  SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'), count(*), coalesce(sum(amount_paise) FILTER (WHERE status = 'paid'), 0)::bigint
  FROM orders WHERE user_id = _user AND created_at > now() - make_interval(days => _days) GROUP BY 1
$$;

-- Leases the retries that are due for two minutes, so two workers never send the same one.
CREATE FUNCTION claim_webhook_retries(_limit integer) RETURNS SETOF webhook_retries LANGUAGE sql AS $$
  UPDATE webhook_retries SET locked_until = now() + interval '2 minutes'
  WHERE id IN (SELECT id FROM webhook_retries WHERE next_at <= now() AND (locked_until IS NULL OR locked_until < now()) ORDER BY next_at LIMIT _limit FOR UPDATE SKIP LOCKED)
  RETURNING *
$$;

-- True at most once per `_seconds` for one owner: two workers never read the same mailboxes at the same time.
CREATE FUNCTION claim_mail_check(_user uuid, _seconds integer) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  UPDATE profiles SET last_mail_check_at = now() WHERE id = _user AND (last_mail_check_at IS NULL OR last_mail_check_at < now() - make_interval(secs => _seconds));
  RETURN FOUND;
END $$;

CREATE FUNCTION owners_to_verify(_limit integer) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$
  SELECT DISTINCT o.user_id FROM orders o WHERE o.status = 'pending' AND o.expires_at > now() - interval '60 minutes'
    AND o.fampay_account_id IS NOT NULL LIMIT _limit
$$;
