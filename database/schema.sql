CREATE TABLE IF NOT EXISTS memory_facts (
 id BIGSERIAL PRIMARY KEY,
 fact TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS memory_facts_created_at_idx ON memory_facts(created_at DESC);