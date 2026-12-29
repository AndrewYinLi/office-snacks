CREATE TABLE IF NOT EXISTS lists (
    id TEXT PRIMARY KEY NOT NULL,
    first TEXT NOT NULL CHECK (length(first) BETWEEN 1 AND 35),
    last TEXT NOT NULL CHECK (length(last) BETWEEN 1 AND 35),
    ranks TEXT NOT NULL CHECK (json_valid(ranks) AND json_type(ranks) = 'object'),
    updated INTEGER NOT NULL,
    edit_hash TEXT NOT NULL CHECK (length(edit_hash) = 64)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS lists_recent ON lists(updated DESC, id DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS creation_limits (
    bucket TEXT PRIMARY KEY NOT NULL,
    expires INTEGER NOT NULL,
    hits INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS creation_limits_expiry ON creation_limits(expires);
