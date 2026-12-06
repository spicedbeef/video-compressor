CREATE TABLE IF NOT EXISTS shipsite_contact_messages(id TEXT PRIMARY KEY,email TEXT NOT NULL,message TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,closed_at TEXT);
CREATE INDEX IF NOT EXISTS messages_created ON shipsite_contact_messages(created_at);
CREATE INDEX IF NOT EXISTS messages_closed ON shipsite_contact_messages(closed_at);
CREATE TABLE IF NOT EXISTS contact_throttle(source TEXT NOT NULL,at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS throttle_source ON contact_throttle(source,at);
