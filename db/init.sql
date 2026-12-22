CREATE TABLE IF NOT EXISTS links (
  code VARCHAR(32) PRIMARY KEY,
  url TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS links_created_at_idx ON links (created_at DESC);

CREATE TABLE IF NOT EXISTS whitelist (
  discord_id VARCHAR(32) PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  added_by VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
  id VARCHAR(32) PRIMARY KEY,
  discord_id VARCHAR(32) NOT NULL,
  name VARCHAR(64) NOT NULL,
  key_prefix VARCHAR(16) NOT NULL,
  key_hash VARCHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS api_keys_discord_id_idx ON api_keys (discord_id);
