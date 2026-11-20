import { json, autorizado, claves, filaARespuesta, FORMULARIOS } from '../_comun.js';
import { calificar, esCalificable } from '../../../src/calificacion.js';

// Público: registrar una respuesta nueva y devolver la calificación
export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Solicitud inválida' }, 400); }
  const form = FORMULARIOS[body?.formId];
  if (!form) return json({ error: 'Formulario no existe' }, 400);

  // Solo se guardan preguntas que existen en el formulario, con tamaño acotado
  const limpias = {};
  for (const p of form.preguntas) {
    const v = body.respuestas?.[p.id];
    if (v === undefined || v === null || v === '') continue;
    const s = JSON.stringify(v);
    if (s.length > 4000) return json({ error: 'Respuesta demasiado larga' }, 400);
    limpias[p.id] = typeof v === 'string' ? v.trim() : v;
  }

  const ahora = new Date().toISOString();
  const id = `app-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await env.DB.prepare(
    'INSERT INTO respuestas (id, form_id, origen, inicio, fin, respuestas, puntos) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(id, form.id, 'Aplicativo', body.inicio || ahora, ahora, JSON.stringify(limpias), '{}').run();

  const calificacion = esCalificable(form) ? calificar(form, limpias) : null;
  return json({ id, calificacion });
}

// Protegido: listar respuestas + claves
export async function onRequestGet({ request, env }) {
  if (!(await autorizado(request, env))) return json({ error: 'No autorizado' }, 401);
  const { results } = await env.DB.prepare('SELECT * FROM respuestas ORDER BY fin DESC').all();
  return json({ respuestas: results.map(filaARespuesta), claves: claves() });
}
