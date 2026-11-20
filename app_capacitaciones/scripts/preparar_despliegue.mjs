// Prepara los datos para Cloudflare:
//  - src/data/formularios.publico.json -> formularios SIN claves (lo único que llega al navegador)
//  - db/schema.sql y db/historial.sql  -> tabla D1 y respuestas históricas de Microsoft Forms
// Uso: node scripts/preparar_despliegue.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (p) => JSON.parse(fs.readFileSync(path.join(raiz, p), 'utf8'));

const formularios = leer('src/data/formularios.json');
const publico = formularios.map((f) => ({
  ...f,
  preguntas: f.preguntas.map(({ correcta, claveFuente, ...p }) => p),
}));
fs.writeFileSync(path.join(raiz, 'src/data/formularios.publico.json'), JSON.stringify(publico));

const esquema = `CREATE TABLE IF NOT EXISTS respuestas (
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
`;
fs.mkdirSync(path.join(raiz, 'db'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'db/schema.sql'), esquema);

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const historial = leer('src/data/historial.json');
const sql = historial.map((r) =>
  `INSERT OR REPLACE INTO respuestas (id, form_id, origen, inicio, fin, puntaje_forms, respuestas, puntos) VALUES (${[
    r.id, r.formId, r.origen, r.inicio, r.fin, r.puntajeForms ?? null, JSON.stringify(r.respuestas), JSON.stringify(r.puntos || {}),
  ].map(q).join(', ')});`,
);
fs.writeFileSync(path.join(raiz, 'db/historial.sql'), sql.join('\n') + '\n');
console.log(`Formularios públicos: ${publico.length} | historial: ${historial.length} filas`);
