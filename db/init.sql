-- The "hot" item every request asks for. `version` lets the load generator
-- detect stale responses after an update.
CREATE TABLE IF NOT EXISTS products (
  id      int PRIMARY KEY,
  name    text NOT NULL,
  version int  NOT NULL DEFAULT 1
);

INSERT INTO products (id, name, version)
VALUES (1, 'Homepage best-sellers list', 1)
ON CONFLICT (id) DO NOTHING;
