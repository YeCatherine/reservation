-- Rolling back removes every password: accounts remain, but only demo
-- sign-in (DEMO_LOGIN=true, never in production) can reach them.
DROP TABLE sign_in_throttle;
DROP TABLE credentials;
