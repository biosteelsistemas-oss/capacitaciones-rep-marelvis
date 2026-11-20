// Comunicación con las funciones de Cloudflare (carpeta /functions)
const K_TOKEN = 'bsc-cap-token';

export const tokenGuardado = () => {
  try { return sessionStorage.getItem(K_TOKEN); } catch { return null; }
};
const guardarToken = (t) => {
  try { if (t) sessionStorage.setItem(K_TOKEN, t); else sessionStorage.removeItem(K_TOKEN); } catch { /* sin almacenamiento */ }
};

async function pedir(url, opciones = {}) {
  const token = tokenGuardado();
  const res = await fetch(url, {
    ...opciones,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(opciones.headers || {}),
    },
  });
  let data = null;
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  if (!res.ok) {
    const e = new Error(data?.error || `Error ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return data;
}

export async function iniciarSesion(clave) {
  const { token } = await pedir('/api/login', { method: 'POST', body: JSON.stringify({ clave }) });
  guardarToken(token);
  return token;
}
export const cerrarSesion = () => guardarToken(null);

export const enviarRespuesta = (formId, respuestas, inicio) =>
  pedir('/api/respuestas', { method: 'POST', body: JSON.stringify({ formId, respuestas, inicio }) });

export const listarRespuestas = () => pedir('/api/respuestas');

export const eliminarRespuesta = (id) => pedir(`/api/respuestas/${encodeURIComponent(id)}`, { method: 'DELETE' });
