CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL, occurred_at TEXT NOT NULL, sid TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS shipsite_events_time ON shipsite_events(occurred_at);
CREATE TABLE IF NOT EXISTS event_limits (visitor TEXT PRIMARY KEY, minute INTEGER NOT NULL, hits INTEGER NOT NULL);
