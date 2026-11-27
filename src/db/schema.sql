-- Huddlecast async standup — SQLite schema.
-- Every statement is idempotent so the boot path can run it on a fresh clone.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS squads (
  id              INTEGER PRIMARY KEY,
  name            TEXT NOT NULL,
  timezone        TEXT NOT NULL,
  deadline_time   TEXT NOT NULL,
  active_weekdays TEXT NOT NULL,
  created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memberships (
  id       INTEGER PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  squad_id INTEGER NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  role     TEXT NOT NULL CHECK (role IN ('lead', 'member')),
  UNIQUE (user_id, squad_id)
);

CREATE TABLE IF NOT EXISTS questions (
  id         INTEGER PRIMARY KEY,
  squad_id   INTEGER NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  prompt     TEXT NOT NULL,
  position   INTEGER NOT NULL,
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id         INTEGER PRIMARY KEY,
  squad_id   INTEGER NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (squad_id, user_id, local_date)
);

CREATE TABLE IF NOT EXISTS answers (
  id            INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  question_id   INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  body          TEXT NOT NULL,
  UNIQUE (submission_id, question_id)
);

CREATE TABLE IF NOT EXISTS blockers (
  id            INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  squad_id      INTEGER NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  line_text     TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'claimed', 'resolved')),
  claimed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  claimed_at    TEXT,
  resolved_at   TEXT,
  created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_memberships_squad ON memberships (squad_id);
CREATE INDEX IF NOT EXISTS ix_memberships_user ON memberships (user_id);
CREATE INDEX IF NOT EXISTS ix_questions_squad ON questions (squad_id, position);
CREATE INDEX IF NOT EXISTS ix_submissions_squad_date ON submissions (squad_id, local_date);
CREATE INDEX IF NOT EXISTS ix_submissions_user ON submissions (user_id);
CREATE INDEX IF NOT EXISTS ix_answers_submission ON answers (submission_id);
CREATE INDEX IF NOT EXISTS ix_blockers_squad_status ON blockers (squad_id, status);
CREATE INDEX IF NOT EXISTS ix_blockers_submission ON blockers (submission_id);
