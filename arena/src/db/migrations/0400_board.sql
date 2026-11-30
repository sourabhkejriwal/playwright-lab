-- Tasklane, the task board practice app. One project per user, seeded on first visit.
CREATE TABLE board_projects (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  key text NOT NULL,
  -- The number the next task gets (WEB-13, WEB-14…).
  next_number integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE board_tasks (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  number integer NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  -- todo | in_progress | review | done
  status text NOT NULL,
  -- 0-based order inside its column.
  position integer NOT NULL,
  -- low | medium | high | urgent
  priority text NOT NULL DEFAULT 'medium',
  labels jsonb NOT NULL DEFAULT '[]',
  -- A member id from the app's fixed team list, or null.
  assignee text,
  -- YYYY-MM-DD, or null.
  due_date text,
  -- Bumped on every change to the task's own fields; the ETag is built from it.
  version integer NOT NULL DEFAULT 1,
  -- Soft delete, so the UI's "Undo" can restore a task.
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, number)
);
CREATE INDEX board_tasks_column_idx ON board_tasks(user_id, status, position);

CREATE TABLE board_comments (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES board_tasks(id) ON DELETE CASCADE,
  author text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX board_comments_task_idx ON board_comments(task_id, created_at);

CREATE TABLE board_activity (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor text NOT NULL,
  message text NOT NULL,
  task_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX board_activity_user_idx ON board_activity(user_id, created_at);

-- Idempotency-Key → the task a POST created, so a retried POST returns it instead of a duplicate.
CREATE TABLE board_idempotency_keys (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL,
  body_hash text NOT NULL,
  task_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
