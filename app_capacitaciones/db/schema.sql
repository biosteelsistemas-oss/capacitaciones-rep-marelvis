CREATE TABLE IF NOT EXISTS respuestas (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  origen TEXT NOT NULL,
  inicio TEXT,
  fin TEXT,
  puntaje_forms REAL,
  respuestas TEXT NOT NULL,
  puntos TEXT,
  creado TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_respuestas_form ON respuestas(form_id);
