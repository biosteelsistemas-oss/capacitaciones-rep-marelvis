import { json, autorizado } from '../_comun.js';

// Protegido: eliminar una respuesta registrada en el aplicativo (las de Forms no se borran)
export async function onRequestDelete({ request, env, params }) {
  if (!(await autorizado(request, env))) return json({ error: 'No autorizado' }, 401);
  const r = await env.DB.prepare("DELETE FROM respuestas WHERE id = ? AND origen = 'Aplicativo'").bind(params.id).run();
  return json({ eliminadas: r.meta?.changes ?? 0 });
}
