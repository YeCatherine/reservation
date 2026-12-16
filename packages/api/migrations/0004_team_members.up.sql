-- Providers who work on another provider's calendar.
-- 'view' sees its opening hours and bookings; 'manage' also publishes and
-- withdraws opening hours. Only the calendar's owner changes the team.
CREATE TABLE team_members (
  provider_id   uuid NOT NULL,
  provider_role text NOT NULL DEFAULT 'provider' CHECK (provider_role = 'provider'),
  member_id     uuid NOT NULL,
  member_role   text NOT NULL DEFAULT 'provider' CHECK (member_role = 'provider'),
  permission    text NOT NULL CHECK (permission IN ('view', 'manage')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_id, member_id),
  CONSTRAINT team_members_not_self CHECK (provider_id <> member_id),
  FOREIGN KEY (provider_id, provider_role) REFERENCES users (id, role) ON DELETE CASCADE,
  FOREIGN KEY (member_id, member_role) REFERENCES users (id, role) ON DELETE CASCADE
);
CREATE INDEX team_members_member ON team_members (member_id);
