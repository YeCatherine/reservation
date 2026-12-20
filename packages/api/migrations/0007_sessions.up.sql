-- Sign-in sessions. A token names its session (sid); the guard accepts a
-- token only while that row exists, is not revoked and has not expired.
-- Signing out sets revoked_at, which ends the token on every copy of it at
-- once, instead of only forgetting it on one device.
CREATE TABLE sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  revoked_at timestamptz CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
-- "Sign out everywhere" revokes a user's live sessions.
CREATE INDEX sessions_user_live ON sessions (user_id) WHERE revoked_at IS NULL;
