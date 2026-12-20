-- Rolling back drops every session: tokens issued after 0007 stop working
-- (they name a session that no longer exists) and everyone signs in again.
DROP TABLE sessions;
