import formularios from '../../src/data/formularios.json';

export const FORMULARIOS = Object.fromEntries(formularios.map((f) => [f.id, f]));

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function firmar(texto, secreto) {
  const llave = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', llave, enc.encode(texto)));
}

const secretoDe = (env) => `${env.CLAVE_RESPUESTAS}|${env.SECRETO_TOKEN || 'bsc-capacitaciones'}`;

/** Token de 12 horas para la sección de Respuestas */
export async function crearToken(env) {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  return `${exp}.${await firmar(String(exp), secretoDe(env))}`;
}

export async function autorizado(request, env) {
  const h = request.headers.get('authorization') || '';
  const token = h.replace(/^Bearer\s+/i, '');
  const [exp, firma] = token.split('.');
  if (!exp || !firma || Number(exp) < Date.now()) return false;
  return (await firmar(exp, secretoDe(env))) === firma;
}

/** Claves de respuesta: { formId: { preguntaId: correcta } } */
export function claves() {
  const out = {};
  for (const f of formularios) {
    for (const p of f.preguntas) {
      if (p.correcta !== undefined) (out[f.id] ||= {})[p.id] = p.correcta;
    }
  }
  return out;
}

export function filaARespuesta(r) {
  return {
    id: r.id,
    formId: r.form_id,
    origen: r.origen,
    inicio: r.inicio,
    fin: r.fin,
    puntajeForms: r.puntaje_forms,
    respuestas: JSON.parse(r.respuestas || '{}'),
    puntos: JSON.parse(r.puntos || '{}'),
  };
}
