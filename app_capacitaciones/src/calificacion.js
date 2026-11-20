// Calificación compartida entre el navegador y las funciones de Cloudflare.
// `claves` = { formId: { preguntaId: correcta } }

export function aplicarClaves(form, claves) {
  const c = claves?.[form.id];
  if (!c) return form;
  return { ...form, preguntas: form.preguntas.map((p) => (c[p.id] !== undefined ? { ...p, correcta: c[p.id] } : p)) };
}

export function esCalificable(f) {
  return f.preguntas.some((p) => p.puntos > 0);
}

export function calificar(form, respuestas) {
  let obtenidos = 0;
  let maximo = 0;
  let sinClave = 0;
  let manual = 0;
  const detalle = {};
  for (const p of form.preguntas) {
    if (!(p.puntos > 0)) continue;
    const r = respuestas[p.id];
    let estado;
    if (p.tipo === 'opcion') {
      if (p.correcta === undefined) estado = 'sin-clave';
      else estado = r !== undefined && p.opciones.indexOf(r) === p.correcta ? 'ok' : 'mal';
    } else if (p.tipo === 'orden') {
      estado = Array.isArray(r) && Array.isArray(p.correcta) && r.every((v, i) => v === p.correcta[i]) ? 'ok' : 'mal';
    } else if (p.tipo === 'matriz') {
      if (!Array.isArray(p.correcta)) estado = 'sin-clave';
      else estado = p.filas.every((_, i) => r && r[i] !== undefined && p.opciones.indexOf(r[i]) === p.correcta[i]) ? 'ok' : 'mal';
    } else {
      estado = 'manual';
    }
    // Como el "NA" del FOR-GH-023: las preguntas sin clave y las abiertas (sin nota) no cuentan en el máximo
    if (estado === 'ok' || estado === 'mal') maximo += p.puntos;
    if (estado === 'ok') obtenidos += p.puntos;
    if (estado === 'sin-clave') sinClave++;
    if (estado === 'manual') manual++;
    detalle[p.id] = estado;
  }
  const porcentaje = maximo ? (obtenidos / maximo) * 100 : null;
  return { obtenidos, maximo, porcentaje, sinClave, manual, detalle };
}
