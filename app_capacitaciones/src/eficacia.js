// Verificación de la eficacia (FOR-GH-023) a partir de las evaluaciones pre y post
import { resumen, claveNombre, sinTildes } from './resultados.js';
import { esCalificable } from './datos.js';

export const UMBRAL_EFICAZ = 65;

export const ESCALA = [
  { v: 'NA', t: 'No aplicable' },
  { v: 0, t: 'No cumple' },
  { v: 1, t: 'Cumple mínimamente' },
  { v: 2, t: 'Cumple parcialmente' },
  { v: 3, t: 'Cumple plenamente' },
  { v: 4, t: 'Supera las expectativas' },
];

// ¿Dos nombres son la misma persona? (uno puede tener apellidos de más: "Frank Egurrola" ≈ "Frank Egurrola Riveira")
function mismaPersona(a, b) {
  if (a === b) return true;
  const ta = a.split(' ');
  const tb = b.split(' ');
  if (ta[0] !== tb[0]) return false;
  const [corto, largo] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return corto.length >= 2 && corto.every((t) => largo.includes(t));
}

const masReciente = (a, b) => (!a ? b : String(b.r.fin || '') > String(a.r.fin || '') ? b : a);

/** Calificación 0–4 de cada pregunta del post (formato FOR-GH-023) */
function calificacionItem(p, estado, r) {
  if (estado === 'ok') return 4;
  if (estado === 'mal') return 0;
  if (estado === 'manual') {
    const pts = r?.puntos?.[p.id];
    return typeof pts === 'number' && p.puntos ? Math.round((pts / p.puntos) * 4) : 'NA';
  }
  return 'NA'; // sin clave
}

/**
 * Devuelve una fila por persona + capacitación con su pre, post y eficacia.
 * `asistencia` (opcional): respuestas del Control de asistencia para tomar el facilitador.
 */
export function construirEficacia(formularios, respuestas) {
  const porId = Object.fromEntries(formularios.map((f) => [f.id, f]));
  const asistenciaForm = formularios.find((f) => f.id.startsWith('control-de-asistencia'));
  const asistencias = asistenciaForm
    ? respuestas.filter((r) => r.formId === asistenciaForm.id).map((r) => {
      const v = (re) => {
        const p = asistenciaForm.preguntas.find((q) => re.test(q.texto));
        return (p && r.respuestas[p.id]) || '';
      };
      return { nombre: claveNombre(v(/nombre y apellido/i)), tema: sinTildes(v(/^tema/i)), facilitador: v(/^facilitador/i) };
    })
    : [];

  const grupos = new Map(); // formId -> [{clave, pre, post}]
  for (const r of respuestas) {
    const f = porId[r.formId];
    if (!f || !esCalificable(f)) continue;
    const x = resumen(f, r);
    // El test general no entra en la verificación de eficacia (solo pre y post)
    if (!x.momento || x.momento === 'Test general') continue;
    const k = claveNombre(x.nombre);
    if (!k) continue;
    const lista = grupos.get(f.id) || [];
    let g = lista.find((e) => mismaPersona(e.clave, k));
    if (!g) {
      g = { clave: k, pre: null, post: null };
      lista.push(g);
    }
    if (x.momento.startsWith('Pre')) {
      (g.pres ||= []).push(x);
      g.pre = masReciente(g.pre, x);
    } else g.post = masReciente(g.post, x);
    grupos.set(f.id, lista);
  }

  const filas = [];
  for (const [formId, lista] of grupos) {
    const f = porId[formId];
    const palabrasTema = sinTildes(f.titulo).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    for (const g of lista) {
      // Historial: si solo existe la pre o la post, la que falta toma las mismas respuestas (marcada como copiada)
      let copiada = null;
      // Dos "Pre" y ninguna "Post": la más antigua es la pre y la más reciente se toma como post
      if (!g.post && g.pres?.length > 1) {
        const orden = [...g.pres].sort((a, b) => String(a.r.fin || '').localeCompare(String(b.r.fin || '')));
        g.pre = orden[0];
        g.post = orden[orden.length - 1];
      }
      if (g.pre && !g.post) { g.post = { ...g.pre, copiada: true }; copiada = 'post'; }
      else if (g.post && !g.pre) { g.pre = { ...g.post, copiada: true }; copiada = 'pre'; }
      const base = g.post || g.pre;
      const pre = g.pre?.puntaje?.porcentaje ?? null;
      const post = g.post?.puntaje?.porcentaje ?? null;

      const items = f.preguntas.filter((p) => p.puntos > 0).map((p) => {
        const ePre = g.pre?.puntaje?.detalle[p.id];
        const ePost = g.post?.puntaje?.detalle[p.id];
        return {
          p,
          pre: ePre,
          post: ePost,
          califPre: g.pre ? calificacionItem(p, ePre, g.pre.r) : 'NA',
          calif: g.post ? calificacionItem(p, ePost, g.post.r) : 'NA',
        };
      });
      const aplicables = items.filter((i) => i.calif !== 'NA');
      const obtenidos = aplicables.reduce((s, i) => s + i.calif, 0);
      const aplicablesPre = items.filter((i) => i.califPre !== 'NA');
      const obtenidosPre = aplicablesPre.reduce((s, i) => s + i.califPre, 0);
      // % de cada evaluación (fórmula FOR-GH-023: puntos obtenidos / puntos posibles × 100)
      const pctPost = g.post && aplicables.length ? (obtenidos / (aplicables.length * 4)) * 100 : null;
      const pctPre = g.pre && aplicablesPre.length ? (obtenidosPre / (aplicablesPre.length * 4)) * 100 : null;
      // Indicador 1 · Resultado del aprendizaje (eficacia) = Puntos POST obtenidos / Puntos máximos posibles × 100
      // Indicador 2 · Mejora = % POST − % PRE (informativa, no afecta la aprobación)
      const eficacia = pctPost;
      const estado = eficacia == null ? 'falta-post' : eficacia >= UMBRAL_EFICAZ ? 'eficaz' : 'ineficaz';

      // Facilitador desde el control de asistencia (mismo nombre y tema parecido)
      const asis = asistencias.find(
        (a) => mismaPersona(a.nombre, g.clave) && palabrasTema.some((w) => a.tema.includes(w)),
      );

      filas.push({
        id: `${formId}|${g.clave}`,
        f,
        nombre: base.nombre,
        proceso: base.proceso || g.pre?.proceso || '',
        ciudad: base.ciudad,
        facilitador: asis?.facilitador || '',
        fecha: g.post?.r.fin || g.pre?.r.fin,
        pre: g.pre,
        post: g.post,
        // Porcentajes con la misma fórmula del formato (calificación 0–4 por ítem)
        porcPre: pctPre ?? pre,
        porcPost: pctPost ?? post,
        mejora: (pctPre ?? pre) != null && (pctPost ?? post) != null ? (pctPost ?? post) - (pctPre ?? pre) : null,
        eficacia,
        estado,
        copiada,
        items,
        totalObtenido: obtenidos,
        totalPreObtenido: obtenidosPre,
        totalPrePosible: aplicablesPre.length * 4,
        resultadoPre: aplicablesPre.length ? (obtenidosPre / (aplicablesPre.length * 4)) * 100 : null,
        totalPosible: aplicables.length * 4,
        aplicables: aplicables.length,
      });
    }
  }
  return filas.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}

export const ESTADOS = {
  eficaz: { t: 'Eficaz', cls: 'ok' },
  ineficaz: { t: 'Ineficaz', cls: 'mal' },
  'falta-post': { t: 'Pendiente post', cls: 'pend' },
};
