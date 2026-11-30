-- Shared demo accounts (anyone can log in with the published credentials) and locked accounts.
ALTER TABLE users ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN locked_at timestamptz;
