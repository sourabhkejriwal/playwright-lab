-- Auth: email, the test inbox, two-factor codes, pending two-factor logins, and email/reset links.

-- Every message the app sends. Mail to @inbox.test addresses is readable in the public test inbox;
-- everything else is only ever shown to its recipient's mailbox (or nowhere, without an email provider).
CREATE TABLE emails (
  id text PRIMARY KEY,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  to_address text NOT NULL,
  subject text NOT NULL,
  text_body text NOT NULL,
  html_body text,
  -- stored: kept here only (test inbox, or no provider configured); sent: accepted by the provider; failed.
  status text NOT NULL,
  provider_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX emails_to_idx ON emails(to_address, created_at DESC);
CREATE INDEX emails_created_idx ON emails(created_at);

-- Six-digit codes sent by email: turning on email two-factor, and signing in with it. Stored hashed.
CREATE TABLE auth_email_codes (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_email_codes_user_idx ON auth_email_codes(user_id, purpose, created_at DESC);

-- The last TOTP time step each user signed in with, so a code can't be replayed.
CREATE TABLE auth_totp_usage (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_step integer NOT NULL
);

-- One-time recovery codes, stored hashed.
CREATE TABLE auth_recovery_codes (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_recovery_codes_user_idx ON auth_recovery_codes(user_id);

-- A password that was right for a user with two-factor on: the login finishes once a code is verified.
CREATE TABLE auth_pending_logins (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_pending_logins_user_idx ON auth_pending_logins(user_id);

-- Single-use links sent by email: verify_email and reset_password. Stored hashed.
CREATE TABLE auth_link_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_link_tokens_user_idx ON auth_link_tokens(user_id, purpose);
