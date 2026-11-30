-- Bank practice app ("Tidepool Bank"). Every row belongs to one arena user; money is integer cents.

-- One row per user once their bank data has been seeded, so seeding happens exactly once.
CREATE TABLE bank_profiles (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  seeded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bank_accounts (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('checking', 'savings')),
  name text NOT NULL,
  account_number text NOT NULL,
  balance_cents integer NOT NULL CHECK (balance_cents >= 0),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bank_accounts_user_idx ON bank_accounts(user_id);

CREATE TABLE bank_payees (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  account_number text NOT NULL,
  routing_code text NOT NULL,
  nickname text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, account_number, routing_code)
);

CREATE TABLE bank_transfers (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_account_id text NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  payee_id text REFERENCES bank_payees(id) ON DELETE SET NULL,
  -- Kept so the history still reads well after a payee is deleted.
  payee_name text NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  note text,
  -- code_required → completed, or → failed (too many wrong codes / expired)
  status text NOT NULL CHECK (status IN ('code_required', 'completed', 'failed')),
  reference text,
  code_hash text,
  code_expires_at timestamptz,
  code_attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX bank_transfers_user_idx ON bank_transfers(user_id, created_at);

CREATE TABLE bank_transactions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  posted_at timestamptz NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  -- Negative for money out (debits), positive for money in (credits).
  amount_cents integer NOT NULL CHECK (amount_cents <> 0),
  note text,
  transfer_id text REFERENCES bank_transfers(id) ON DELETE SET NULL
);
CREATE INDEX bank_transactions_user_idx ON bank_transactions(user_id, posted_at);

CREATE TABLE bank_cards (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  last4 text NOT NULL,
  expires text NOT NULL,
  frozen boolean NOT NULL DEFAULT false,
  spending_limit_cents integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bank_cards_user_idx ON bank_cards(user_id);

-- A statement covers one calendar month (`period` = 'YYYY-MM', UTC) of one account.
CREATE TABLE bank_statements (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  period text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bank_statements_user_idx ON bank_statements(user_id);

-- Messages to the customer's (simulated) phone, e.g. transfer security codes. Visible from deliver_at.
CREATE TABLE bank_notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transfer_id text REFERENCES bank_transfers(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  deliver_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bank_notifications_user_idx ON bank_notifications(user_id, deliver_at);
