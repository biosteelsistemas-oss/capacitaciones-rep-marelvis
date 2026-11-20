// Utilidades compartidas por Respuestas y Verificación/Eficacia
import { calificar, esCalificable, nombreDe, valorDe } from './datos.js';

export const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const nombrePropio = (s) =>
  String(s).trim().toLowerCase().replace(/\s+/g, ' ').replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
export const claveNombre = (s) => sinTildes(s).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

export function textoRespuesta(p, v) {
  if (v === undefined || v === null || v === '') return '';
  if (p.tipo === 'orden' && Array.isArray(v)) return v.map((i, k) => `${k + 1}. ${p.opciones[i]}`).join(' | ');
  if (p.tipo === 'matriz') return p.filas.map((f, i) => `${f}: ${v[i] ?? '—'}`).join(' | ');
  return String(v);
}

export function puntajeDe(form, r) {
  if (!esCalificable(form)) return null;
  const cal = calificar(form, r.respuestas);
  // Se califica con las claves actuales; las preguntas abiertas toman los puntos asignados a mano en Forms
  // (si la pregunta abierta no tiene nota, queda como NA y no cuenta en el máximo)
  let obtenidos = cal.obtenidos;
  let maximo = cal.maximo;
  for (const p of form.preguntas) {
    if (cal.detalle[p.id] === 'manual' && typeof r.puntos?.[p.id] === 'number') {
      obtenidos += r.puntos[p.id];
      maximo += p.puntos;
    }
  }
  return { ...cal, obtenidos, maximo, porcentaje: maximo ? (obtenidos / maximo) * 100 : null };
}

export const momentoCorto = (m) => (!m ? null : sinTildes(m).startsWith('pre') ? 'Pre evaluación' : sinTildes(m).startsWith('test') ? 'Test general' : 'Post evaluación');

/** Datos legibles de una respuesta */
export function resumen(f, r) {
  return {
    r,
    f,
    nombre: nombrePropio(nombreDe(f, r.respuestas)),
    proceso: valorDe(f, r.respuestas, /^(proceso|dependencia)/i),
    ciudad: valorDe(f, r.respuestas, /^ciudad$/i),
    momento: momentoCorto(valorDe(f, r.respuestas, /cuestionario deseas aplicar|cuestionario a verificar/i)),
    puntaje: puntajeDe(f, r),
  };
}
