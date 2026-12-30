CREATE TABLE IF NOT EXISTS students (
  id serial PRIMARY KEY,
  name text NOT NULL UNIQUE,
  weight real NOT NULL DEFAULT 1,
  draw_count integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
