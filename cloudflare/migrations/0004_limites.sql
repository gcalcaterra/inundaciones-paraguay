CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL, hits INTEGER NOT NULL CHECK(hits>0)) STRICT;
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(expires);
