-- Widget Lab: upload metadata (never the file contents), flaky-endpoint call counters and export jobs.
CREATE TABLE widgets_uploads (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  size integer NOT NULL,
  sha256 text NOT NULL,
  lines integer NOT NULL,
  content_type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX widgets_uploads_user_idx ON widgets_uploads(user_id, created_at);

-- GET /api/widgets/flaky fails the first calls for each (user, key), then succeeds.
CREATE TABLE widgets_flaky_calls (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL,
  calls integer NOT NULL,
  PRIMARY KEY (user_id, key)
);

-- Export jobs. Status is derived from the age of the row, so no worker is needed.
CREATE TABLE widgets_jobs (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dataset text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX widgets_jobs_user_idx ON widgets_jobs(user_id);
