DROP TABLE users;
DROP FUNCTION is_iana_timezone(text);
-- Only the btree_gist that 0001 created (see the up migration).
DO $$
BEGIN
  IF (SELECT obj_description(oid, 'pg_extension') FROM pg_extension
        WHERE extname = 'btree_gist') = 'created by reservation migration 0001' THEN
    DROP EXTENSION btree_gist;
  END IF;
END $$;
