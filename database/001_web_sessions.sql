CREATE SCHEMA IF NOT EXISTS designer;
CREATE TABLE IF NOT EXISTS designer.web_sessions (
 token_hash char(64) PRIMARY KEY,
 user_id bigint NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS designer_web_sessions_expiry ON designer.web_sessions(expires_at);
