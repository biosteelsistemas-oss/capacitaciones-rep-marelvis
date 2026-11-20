// Convierte ../capacitaciones.txt (texto copiado de Microsoft Forms) en src/data/formularios.json
// Uso: node scripts/parse.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const origen = path.resolve(here, '../../capacitaciones.txt');
const destino = path.resolve(here, '../src/data/formularios.json');

const crudas = fs.readFileSync(origen, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
// Microsoft Forms deja un espacio al final de la opción marcada como correcta
const lineas = crudas.map((l) => ({ texto: l.trim(), marcada: / $/.test(l) }));

const esCabecera = (t) => /^(Total:|CODIGO:|FOR-GH-)/i.test(t);
const MARCA = /(Respuesta necesaria\.\s*)?(Texto de una sola línea|Opción única|Likert|Clasificación)\.\s*(\(([\d.,]+) puntos\))?\s*$/;
const RUIDO = new Set(['Desbordamiento de texto', 'Escriba su respuesta', 'Selecciona la respuesta']);

// 1) Localizar inicios de formulario: bloque de texto justo antes de una cabecera
const inicios = [];
for (let i = 0; i < lineas.length; i++) {
  if (!esCabecera(lineas[i].texto)) continue;
  if (i > 0 && esCabecera(lineas[i - 1].texto)) continue;
  if (/^FOR-GH-/.test(lineas[i].texto) && i > 0 && /^CODIGO/i.test(lineas[i - 1].texto)) continue;
  // retroceder saltando vacías y tomar el bloque contiguo de títulos
  let j = i - 1;
  while (j >= 0 && !lineas[j].texto) j--;
  const titulo = [];
  while (j >= 0 && lineas[j].texto) {
    titulo.unshift(lineas[j].texto);
    j--;
  }
  inicios.push({ linea: j + 1, cabecera: i, titulo: titulo.filter((t) => !RUIDO.has(t)).join(' ') });
}

const formularios = [];
inicios.forEach((ini, k) => {
  const fin = k + 1 < inicios.length ? inicios[k + 1].linea : lineas.length;
  const form = { titulo: ini.titulo.replace(/\s+/g, ' ').trim(), puntosTotal: null, codigo: null, version: null, preguntas: [] };

  let i = ini.cabecera;
  for (; i < fin; i++) {
    const t = lineas[i].texto;
    if (/^Total:/.test(t)) form.puntosTotal = parseFloat(t.replace(/[^\d.,]/g, '').replace(',', '.'));
    else if (/^CODIGO:/i.test(t)) form.codigo = t.split(':')[1].trim();
    else if (/^FOR-GH-/.test(t)) form.codigo = t;
    else if (/^VERSI/i.test(t)) form.version = t.split(':')[1].trim();
    else if (/^\d+\./.test(t)) break;
  }

  let seccion = null;
  for (; i < fin; i++) {
    const t = lineas[i].texto;
    if (!t) continue;
    const num = t.match(/^(\d+)\.\s*(.*)$/);
    if (!num) {
      if (/^Secci[oó]n \d+/.test(t)) seccion = { nombre: t, descripcion: '' };
      else if (seccion && !seccion.descripcion) seccion.descripcion = t;
      continue;
    }
    // acumular enunciado hasta encontrar la marca de tipo
    let enunciado = num[2];
    let j = i;
    while (!MARCA.test(enunciado) && j + 1 < fin) {
      j++;
      if (lineas[j].texto) enunciado += (enunciado ? ' ' : '') + lineas[j].texto;
    }
    const m = enunciado.match(MARCA);
    if (!m) continue;
    const texto = enunciado.slice(0, m.index).trim();
    const tipoMs = m[2];
    const puntos = m[4] ? parseFloat(m[4].replace(',', '.')) : 0;
    const obligatoria = Boolean(m[1]);
    const opciones = [];
    let correcta = null;
    let k2 = j + 1;
    for (; k2 < fin && lineas[k2].texto; k2++) {
      const o = lineas[k2].texto;
      if (RUIDO.has(o)) continue;
      if (lineas[k2].marcada) correcta = opciones.length;
      opciones.push(o);
    }
    i = k2 - 1;
    const tipo = tipoMs === 'Texto de una sola línea' ? 'texto' : tipoMs === 'Likert' ? 'likert' : tipoMs === 'Clasificación' ? 'orden' : 'opcion';
    const p = { texto, tipo, puntos, obligatoria, opciones };
    if (correcta !== null && tipo === 'opcion') p.correcta = correcta;
    if (seccion) { p.seccion = seccion; seccion = null; }
    form.preguntas.push(p);
  }
  formularios.push(form);
});

// 2) Ajustes: listas que en Forms venían vacías, matrices (vistas en las capturas) y duplicados


const PRE_POST = ['Pre evaluación (antes de la capacitación)', 'Test general', 'Post evaluación (después de la capacitación)'];
const ESCALA = ['Completamente en desacuerdo', 'En desacuerdo', 'Ni de acuerdo ni en desacuerdo', 'De acuerdo', 'Completamente de acuerdo'];
const MATRICES = {
  'EVALUACION DEL CONTENIDO': [
    'Los objetivos de la capacitación fueron presentados al inicio de la misma y estos se han cumplido satisfactoriamente.',
    'Los contenidos de la capacitación responden a los objetivos planteados y satisfacen las expectativas de las mismas.',
    'El nivel de profundidad de los contenidos de la capacitación ha sido adecuado.',
  ],
  'EVALUACIÓN DE LA METODOLOGÍA': [
    'La capacitación está estructurada de modo y comprensible, siendo adecuado su contenido teórico y práctico.',
    'La duración de la capacitación ha sido adecuada y se ha ajustado a los contenidos y objetivos de las mismas.',
    'El material entregado en la capacitación ha sido útil, adecuado, claro y acorde con los objetivos y contenidos de las mismas.',
  ],
  'EVALUACIÓN DE UTILIDAD Y APLICABILIDAD': [
    'La capacitación le ha aportado conocimientos nuevos cumpliendo con sus expectativas de aprendizaje.',
    'La duración de la capacitación ha sido adecuada y se ha ajustado a los contenidos y objetivos de la misma.',
    'El material entregado en la capacitación ha sido útil, adecuado, claro y acorde con los objetivos y contenidos de la misma.',
  ],
  'EVALUACIÓN DEL FACILITADOR O DOCENTE': [
    'El facilitador o docente tiene dominio, conocimiento de la materia, facilitando el aprendizaje de los participantes.',
    'El facilitador o docente ha expuesto los temas con claridad, respondiendo adecuadamente a las inquietudes planteadas.',
    'El facilitador o docente ha desarrollado el curso de manera amena, participativa, mostrando capacidad pedagógica.',
  ],
};
const VF_AUXILIOS = [
  'Ante una fractura se debe intentar acomodar el hueso',
  'La presión directa ayuda a controlar hemorragias externas',
  'Las heridas siempre deben limpiarse antes de cubrirse',
  'La inmovilización es parte del manejo inicial de una fractura',
];

const limpios = formularios.filter((f) => !/\(2\)$/.test(f.titulo));
for (const f of limpios) {
  f.titulo = f.titulo.replace(/FEEDFOWARD/, 'FEEDFORWARD');
  const vistas = new Set();
  f.preguntas = f.preguntas.filter((p) => {
    const t = p.texto.toLowerCase();
    if (vistas.has(t) && !p.puntos) return false; // pregunta repetida sin puntaje (p. ej. "¿Qué cuestionario deseas aplicar?" dos veces)
    vistas.add(t);
    if (p.tipo === 'likert' && p.texto === 'Pregunta') return false; // matriz sin contenido en el original
    return true;
  });
  for (const p of f.preguntas) {
    const t = p.texto.replace(/\s+/g, ' ').trim();
    p.texto = t.replace(/^Selección del sistema /, 'Selección del sistema — ');
    if (/^(Proceso|Dependencia a la que pertenece)$/i.test(t)) { p.tipo = 'opcion'; p.opciones = []; p.catalogo = 'procesos'; p.permiteOtro = true; }
    else if (/qué cuestionario deseas aplicar/i.test(t)) { p.tipo = 'opcion'; p.opciones = PRE_POST; }
    else if (/^(Tema|Tema de Capacitación)$/i.test(t) && f.codigo !== 'FOR-GH-023') { p.tipo = 'opcion'; p.opciones = []; p.catalogo = 'temas'; p.permiteOtro = true; }
    else if (/cuestionario a verificar/i.test(t)) { p.tipo = 'opcion'; p.opciones = PRE_POST; }
    else if (/^(Facilitador|Facilitador o Docente)$/i.test(t)) { p.tipo = 'opcion'; p.opciones = []; p.catalogo = 'facilitadores'; p.permiteOtro = true; }
    else if (/^Colaborador$/i.test(t)) { p.tipo = 'texto'; p.opciones = []; }
    else if (/^Correo/i.test(t)) { p.tipo = 'correo'; p.texto = 'Correo electrónico'; }
    else if (MATRICES[t]) { p.tipo = 'matriz'; p.filas = MATRICES[t]; p.opciones = ESCALA; }
    else if (/Verdadero o Falso/i.test(t)) { p.tipo = 'matriz'; p.filas = VF_AUXILIOS; p.opciones = ['Verdadero', 'Falso']; }
    else if (/tiempo mínimo con el que un colaborador/i.test(t) && p.opciones.length === 0) {
      p.opciones = ['El mismo día del permiso', '24 horas antes', '48 horas antes', 'Una semana antes'];
    }
    if (p.tipo === 'orden') p.correcta = p.opciones.map((_, i) => i);
    if (p.tipo === 'opcion' && Array.isArray(p.opciones)) p.opciones = p.opciones.map((o) => o.replace(/Post evolución \(después de la evaluación\)/, PRE_POST[2]));
  }
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const f of limpios) {
  f.id = slug(f.titulo);
  f.preguntas.forEach((p, i) => { p.id = `p${i + 1}`; });
}
formularios.length = 0;
formularios.push(...limpios);

fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, JSON.stringify(formularios, null, 2));
for (const f of formularios) {
  const conClave = f.preguntas.filter((p) => p.correcta !== undefined).length;
  console.log(`${f.titulo} | total=${f.puntosTotal} cod=${f.codigo} | ${f.preguntas.length} preguntas, ${conClave} con clave`);
}
