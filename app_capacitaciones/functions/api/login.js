import { json, crearToken } from './_comun.js';

export async function onRequestPost({ request, env }) {
  if (!env.CLAVE_RESPUESTAS) return json({ error: 'Clave no configurada en el servidor' }, 500);
  let body = {};
  try { body = await request.json(); } catch { /* cuerpo vacío */ }
  const clave = String(body.clave || '').trim().toLowerCase();
  if (clave !== String(env.CLAVE_RESPUESTAS).toLowerCase()) {
    await new Promise((r) => setTimeout(r, 600)); // frena intentos repetidos
    return json({ error: 'Clave incorrecta.' }, 401);
  }
  return json({ token: await crearToken(env) });
}
