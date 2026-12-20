-- Password sign-in. The hash lives apart from users so reads of users
-- (USER_COLUMNS, every guarded request) never carry it.
CREATE TABLE credentials (
  user_id       uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  -- scrypt$N$r$p$salt$key, base64url parts (src/http/passwords.ts).
  password_hash text NOT NULL CHECK (password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Failed sign-ins per handle in the current window. Sign-in locks the row
-- (SELECT ... FOR UPDATE) before it checks the password, so parallel guesses
-- for one handle are counted one after another and cannot overshoot the
-- limit. Rows exist for unknown handles too: answers must not reveal which
-- handles have accounts.
CREATE TABLE sign_in_throttle (
  handle            text PRIMARY KEY CHECK (handle ~ '^[a-z0-9_-]{3,32}$'),
  failures          integer NOT NULL DEFAULT 0 CHECK (failures >= 0),
  window_started_at timestamptz NOT NULL
);
CREATE INDEX sign_in_throttle_window ON sign_in_throttle (window_started_at);
