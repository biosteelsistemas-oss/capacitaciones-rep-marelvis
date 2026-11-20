// Genera la hoja de respuesta de una persona en PDF (jsPDF se carga solo al descargar)
import { fmt, fechaCorta, FIRMAS, firmasDe } from './datos.js';

const AZUL = [11, 58, 130];
const AZUL_OSC = [10, 47, 107];
const AZUL_CLARO = [232, 240, 250];
const GRIS = [91, 107, 130];
const BORDE = [217, 226, 238];
const VERDE = [29, 122, 76];
const ROJO = [180, 55, 47];
const AMBAR = [138, 109, 28];

const imgCache = {};
const logo = () => imagen('/logo.png');
async function imagen(url) {
  if (!imgCache[url]) imgCache[url] = cargarImagen(url);
  return imgCache[url];
}
const firmas = (lista = FIRMAS) => Promise.all(lista.map(async (fi) => ({ ...fi, ...(await imagen(fi.img)) })));
async function cargarImagen(url) {
  const blob = await (await fetch(url)).blob();
  const dataUrl = await new Promise((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.readAsDataURL(blob);
  });
  const img = await new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.src = dataUrl;
  });
  return { dataUrl, ratio: img.width / img.height };
}

const limpiarNombreArchivo = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

/**
 * x = { f, r, nombre, proceso, momento, puntaje }  (mismo objeto que usa la vista de respuestas)
 */
export async function descargarHojaPDF(x) {
  const { jsPDF } = await import('jspdf');
  const { f, r, puntaje } = x;
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const ancho = W - M * 2;
  let y = M;

  const nuevaPagina = () => {
    doc.addPage();
    y = M;
  };
  const asegurar = (alto) => {
    if (y + alto > H - 16) nuevaPagina();
  };
  const texto = (t, xx, yy, { tam = 10, color = [27, 42, 65], negrita = false, ancho: a, alinear } = {}) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal');
    doc.setFontSize(tam);
    doc.setTextColor(...color);
    const lineas = Array.isArray(t) ? t : a ? doc.splitTextToSize(String(t), a) : [String(t)];
    doc.text(lineas, xx, yy, alinear ? { align: alinear } : undefined);
    return lineas.length * tam * 0.42;
  };

  // ---------- Encabezado ----------
  const lg = await logo();
  const altoLogo = 16;
  doc.addImage(lg.dataUrl, 'PNG', M, y, altoLogo * lg.ratio, altoLogo);
  const xt = M + altoLogo * lg.ratio + 8;
  texto('HOJA DE RESPUESTA · SEGUIMIENTO DE CAPACITACIONES', xt, y + 4, { tam: 8, color: [10, 110, 134], negrita: true });
  const hTit = texto(f.tituloBonito, xt, y + 10, { tam: 14, color: AZUL_OSC, negrita: true, ancho: W - M - xt });
  if (f.codigo) texto(`${f.codigo}${f.version ? ` · Versión ${f.version}` : ''}`, xt, y + 10 + hTit + 1, { tam: 8.5, color: GRIS });
  y += Math.max(altoLogo, 10 + hTit + 4) + 4;
  doc.setDrawColor(...AZUL);
  doc.setLineWidth(0.9);
  doc.line(M, y, W - M, y);
  y += 5;

  // ---------- Datos de la persona ----------
  const datos = [
    ['Nombre y apellido', x.nombre],
    x.proceso && ['Proceso', x.proceso],
    ['Fecha', fechaCorta(r.fin)],
    x.momento && ['Cuestionario', x.momento],
  ].filter(Boolean);
  const anchoCaja = puntaje ? ancho - 46 : ancho;
  const colAncho = anchoCaja / 2 - 4;
  const filasDatos = Math.ceil(datos.length / 2);
  const altoCaja = filasDatos * 11 + 6;
  doc.setFillColor(...AZUL_CLARO);
  doc.roundedRect(M, y, ancho, altoCaja, 2, 2, 'F');
  datos.forEach(([k, v], i) => {
    const cx = M + 5 + (i % 2) * (colAncho + 4);
    const cy = y + 7 + Math.floor(i / 2) * 11;
    texto(k, cx, cy, { tam: 7.5, color: GRIS });
    texto(doc.splitTextToSize(String(v), colAncho)[0], cx, cy + 4.5, { tam: 10, negrita: true, color: i === 0 ? AZUL_OSC : [27, 42, 65] });
  });
  if (puntaje) {
    const aprobado = puntaje.porcentaje >= 65;
    const col = aprobado ? VERDE : ROJO;
    const px = W - M - 42;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.3);
    doc.roundedRect(px, y + 3, 38, altoCaja - 6, 2, 2, 'FD');
    texto(`${fmt(puntaje.obtenidos)} / ${fmt(puntaje.maximo)}`, px + 19, y + altoCaja / 2, { tam: 14, negrita: true, color: col, alinear: 'center' });
    texto(`${fmt(puntaje.porcentaje)} % · ${aprobado ? 'Aprobado' : 'Por mejorar'}`, px + 19, y + altoCaja / 2 + 5, { tam: 7.5, negrita: true, color: col, alinear: 'center' });
  }
  y += altoCaja + 6;

  // ---------- Otros datos (formatos GH) ----------
  const excluir = /nombre y apellido|^proceso$|cuestionario deseas aplicar|cuestionario a verificar|^colaborador$/i;
  const otros = f.preguntas.filter((p) => !(p.puntos > 0) && p.tipo !== 'matriz' && !excluir.test(p.texto));
  if (otros.length) {
    otros.forEach((p, i) => {
      const cx = M + (i % 2) * (ancho / 2);
      if (i % 2 === 0) asegurar(11);
      texto(p.texto, cx, y, { tam: 7.5, color: GRIS });
      texto(doc.splitTextToSize(String(r.respuestas[p.id] ?? '—'), ancho / 2 - 6)[0], cx, y + 4.5, { tam: 9.5, negrita: true });
      if (i % 2 === 1 || i === otros.length - 1) y += 11;
    });
    y += 2;
  }

  // ---------- Preguntas ----------
  const cuerpo = f.preguntas.filter((p) => p.puntos > 0 || p.tipo === 'matriz');
  cuerpo.forEach((p, n) => {
    const est = puntaje?.detalle[p.id];
    const v = r.respuestas[p.id];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const lineasPreg = doc.splitTextToSize(`${n + 1}. ${p.texto}`, ancho - 40);
    asegurar(lineasPreg.length * 4.3 + 12);

    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.3);
    doc.line(M, y, W - M, y);
    y += 5;
    texto(lineasPreg, M, y, { tam: 10, negrita: true, color: AZUL_OSC });
    // estado + puntos a la derecha
    if (est) {
      const [etq, col] = {
        ok: ['Correcta', VERDE], mal: ['Incorrecta', ROJO], manual: ['Revisión manual', AMBAR], 'sin-clave': ['Sin clave', AMBAR],
      }[est];
      texto(etq, W - M, y, { tam: 8, negrita: true, color: col, alinear: 'right' });
      const pts = est === 'ok' ? p.puntos : est === 'manual' ? (r.puntos?.[p.id] ?? 0) : 0;
      texto(`${fmt(pts)} / ${fmt(p.puntos)} pts`, W - M, y + 4, { tam: 7.5, color: GRIS, alinear: 'right' });
    }
    y += lineasPreg.length * 4.3 + 2;

    if (p.tipo === 'opcion') {
      p.opciones.forEach((o, i) => {
        const elegida = v === o;
        const correcta = p.correcta === i;
        doc.setFontSize(9);
        const lin = doc.splitTextToSize(o, ancho - 48);
        const alto = lin.length * 3.9 + 3;
        asegurar(alto + 1);
        let fondo = null;
        let col = GRIS;
        let nota = '';
        if (elegida && correcta) { fondo = [231, 244, 236]; col = VERDE; nota = 'Su respuesta'; }
        else if (elegida && est === 'mal') { fondo = [251, 236, 234]; col = ROJO; nota = 'Su respuesta'; }
        else if (elegida) { fondo = AZUL_CLARO; col = AZUL_OSC; nota = 'Su respuesta'; }
        else if (correcta && est === 'mal') { col = VERDE; nota = 'Respuesta correcta'; }
        if (fondo) {
          doc.setFillColor(...fondo);
          doc.roundedRect(M + 4, y - 1, ancho - 4, alto, 1.5, 1.5, 'F');
        }
        // círculo de la opción
        doc.setDrawColor(...(elegida ? col : BORDE));
        doc.setLineWidth(0.4);
        if (elegida) { doc.setFillColor(...col); doc.circle(M + 8, y + 1.6, 1.4, 'FD'); }
        else doc.circle(M + 8, y + 1.6, 1.4, 'S');
        texto(lin, M + 12, y + 2.6, { tam: 9, color: elegida ? [27, 42, 65] : GRIS, negrita: elegida });
        if (nota) texto(nota, W - M - 2, y + 2.6, { tam: 7.5, negrita: true, color: col, alinear: 'right' });
        y += alto + 1;
      });
    } else if (p.tipo === 'matriz') {
      p.filas.forEach((fila, i) => {
        doc.setFontSize(9);
        const lin = doc.splitTextToSize(fila, ancho - 58);
        const alto = lin.length * 3.9 + 3;
        asegurar(alto);
        if (i % 2 === 0) {
          doc.setFillColor(...AZUL_CLARO);
          doc.rect(M + 4, y - 1, ancho - 4, alto, 'F');
        }
        texto(lin, M + 6, y + 2.6, { tam: 9 });
        texto(v?.[i] ?? '—', W - M - 2, y + 2.6, { tam: 9, negrita: true, color: AZUL_OSC, alinear: 'right' });
        y += alto;
      });
    } else if (p.tipo === 'orden') {
      (Array.isArray(v) ? v : []).forEach((idx, k) => {
        asegurar(5);
        texto(`${k + 1}. ${p.opciones[idx]}`, M + 6, y + 2.6, { tam: 9 });
        y += 5;
      });
    } else {
      doc.setFontSize(9.5);
      const lin = doc.splitTextToSize(String(v || '—'), ancho - 10);
      const alto = lin.length * 4 + 4;
      asegurar(alto);
      doc.setFillColor(246, 248, 251);
      doc.roundedRect(M + 4, y - 1, ancho - 4, alto, 1.5, 1.5, 'F');
      texto(lin, M + 7, y + 3, { tam: 9.5 });
      y += alto;
    }
    y += 4;
  });

  // ---------- Firmas (formatos GH y Gestión humana) ----------
  if (firmasDe(f)) {
    const fs = await firmas(firmasDe(f));
    asegurar(38);
    y += 4;
    texto('Responsables por la evaluación:', M, y, { tam: 8.5, color: GRIS });
    y += 20;
    const wF = 66;
    fs.forEach((fi, i) => {
      const cx = i === 0 ? M + 10 + wF / 2 : W - M - 10 - wF / 2;
      const hF = 14;
      const wImg = Math.min(hF * fi.ratio, wF - 8);
      doc.addImage(fi.dataUrl, 'PNG', cx - wImg / 2, y - wImg / fi.ratio - 0.5, wImg, wImg / fi.ratio);
      doc.setDrawColor(27, 42, 65);
      doc.setLineWidth(0.3);
      doc.line(cx - wF / 2, y, cx + wF / 2, y);
      texto(fi.rol, cx, y + 4, { tam: 8.5, negrita: true, alinear: 'center' });
    });
    y += 8;
  }

  // ---------- Pie en cada página ----------
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.3);
    doc.line(M, H - 11, W - M, H - 11);
    texto(`Seguimiento de Capacitaciones · BioSteel de Colombia — Origen: ${r.origen}`, M, H - 7, { tam: 7.5, color: GRIS });
    texto(`Página ${i} de ${paginas}`, W - M, H - 7, { tam: 7.5, color: GRIS, alinear: 'right' });
  }

  doc.save(`${limpiarNombreArchivo(x.nombre)}_${limpiarNombreArchivo(f.tituloBonito)}.pdf`);
}

/* ======================================================================
   FOR-GH-023 · Verificación de la eficacia (una fila de construirEficacia)
   ====================================================================== */
export async function descargarVerificacionPDF(x) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const NAVY = [0, 32, 96];
  const NEGRO = [0, 0, 0];
  const L = 18; // margen izquierdo del marco
  const R = W - 18;
  const AN = R - L;
  const TOP = 18;
  let y = TOP;

  const t = (txt, xx, yy, { tam = 9, negrita = false, color = NEGRO, alinear, ancho } = {}) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal');
    doc.setFontSize(tam);
    doc.setTextColor(...color);
    const lineas = Array.isArray(txt) ? txt : ancho ? doc.splitTextToSize(String(txt), ancho) : [String(txt)];
    doc.text(lineas, xx, yy, alinear ? { align: alinear } : undefined);
    return lineas;
  };
  const linea = (x1, y1, x2, y2, g = 0.3) => { doc.setDrawColor(...NEGRO); doc.setLineWidth(g); doc.line(x1, y1, x2, y2); };
  const caja = (xx, yy, w, h, relleno, g = 0.4) => {
    doc.setDrawColor(...NEGRO);
    doc.setLineWidth(g);
    if (relleno) { doc.setFillColor(...relleno); doc.rect(xx, yy, w, h, 'FD'); } else doc.rect(xx, yy, w, h);
  };
  const paginas = [];
  const marcoPagina = (inicioY) => paginas.push({ pagina: doc.getNumberOfPages(), inicioY });

  // ---------- Encabezado ----------
  marcoPagina(TOP);
  const hCab = 15;
  const wLogo = 34;
  const wCod = 30;
  linea(L, y + hCab, R, y + hCab, 0.5);
  linea(L + wLogo, y, L + wLogo, y + hCab, 0.5);
  linea(R - wCod, y, R - wCod, y + hCab, 0.5);
  const lg = await logo();
  const hl = 10;
  doc.addImage(lg.dataUrl, 'PNG', L + (wLogo - hl * lg.ratio) / 2, y + (hCab - hl) / 2, hl * lg.ratio, hl);
  t(['FORMATO DE VERIFICACIÓN DE LA EFICACIA DE', 'CAPACITACIONES'], L + wLogo + (AN - wLogo - wCod) / 2, y + 6.3, { tam: 9.5, negrita: true, alinear: 'center' });
  t(['Código: FOR-GH-023', 'Versión: 2.0', 'Páginas : 1'], R - wCod + 1.2, y + 3.3, { tam: 6.8 });
  y += hCab;

  // ---------- Datos ----------
  const fecha = x.fecha ? new Date(x.fecha).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  const datos = [['Tema:', x.f.tituloBonito], ['Facilitador o Docente', x.facilitador || ''], ['Colaborador:', x.nombre], ['Fecha:', fecha]];
  const hDato = 4.6;
  const wEt = 46;
  datos.forEach(([k, v]) => {
    t(k, L + 0.8, y + 3.4, { tam: 8.5, negrita: true });
    t(doc.splitTextToSize(String(v), AN - wEt - 2)[0] || '', L + wEt + 0.8, y + 3.4, { tam: 8.5 });
    linea(L + wEt, y, L + wEt, y + hDato);
    linea(L, y + hDato, R, y + hDato);
    y += hDato;
  });
  y += 4.2;
  linea(L, y, R, y);
  doc.setFillColor(...NAVY);
  doc.rect(L, y, AN, 4.6, 'F');
  y += 4.6;
  linea(L, y, R, y);

  // ---------- Ítems ----------
  const wCal = 15; // ancho de cada columna (Pre y Post)
  const xPre = R - wCal * 2;
  const xPost = R - wCal;
  const cabItems = () => {
    t('Por favor diligencie los items a evaluar y proporcione una calificación.', L + 0.8, y + 5, { tam: 8.5, negrita: true });
    t(['Calif.', 'Pre'], xPre + wCal / 2, y + 3, { tam: 8, negrita: true, alinear: 'center' });
    t(['Calif.', 'Post'], xPost + wCal / 2, y + 3, { tam: 8, negrita: true, alinear: 'center' });
    linea(xPre, y, xPre, y + 7);
    linea(xPost, y, xPost, y + 7);
    y += 7;
    linea(L, y, R, y, 0.5);
  };
  const filaTotal = (etq, vPre, vPost, fondo) => {
    const alto = 5.5;
    if (fondo) { doc.setFillColor(...fondo); doc.rect(L, y, AN, alto, 'F'); }
    const col = fondo && fondo[0] === 0 ? [255, 255, 255] : NEGRO;
    t(etq, L + 0.8, y + 3.9, { tam: 8.5, negrita: true, color: col });
    t(vPre, xPre + wCal / 2, y + 3.9, { tam: 8.5, negrita: true, color: col, alinear: 'center' });
    t(vPost, xPost + wCal / 2, y + 3.9, { tam: 8.5, negrita: true, color: col, alinear: 'center' });
    linea(xPre, y, xPre, y + alto);
    linea(xPost, y, xPost, y + alto);
    y += alto;
    linea(L, y, R, y);
  };
  cabItems();
  x.items.forEach((it, i) => {
    doc.setFontSize(8.5);
    const lin = doc.splitTextToSize(`${i + 1}. ${it.p.texto}`, AN - wCal * 2 - 3);
    const alto = Math.max(8, lin.length * 3.6 + 3);
    if (y + alto > H - 22) {
      // cierra el marco de esta página y sigue en otra
      paginas[paginas.length - 1].finY = y;
      doc.addPage();
      y = TOP;
      marcoPagina(TOP);
      cabItems();
    }
    t(lin, L + 0.8, y + (alto - lin.length * 3.6) / 2 + 2.6, { tam: 8.5 });
    t(String(it.califPre), xPre + wCal / 2, y + alto / 2 + 1.2, { tam: 8.5, alinear: 'center' });
    t(String(it.calif), xPost + wCal / 2, y + alto / 2 + 1.2, { tam: 8.5, alinear: 'center' });
    linea(xPre, y, xPre, y + alto);
    linea(xPost, y, xPost, y + alto);
    y += alto;
    linea(L, y, R, y);
  });
  const pctTxt = (v) => (v == null ? '—' : `${fmt(Math.round(v * 10) / 10)} %`);
  filaTotal('TOTAL DE PUNTOS', `${fmt(x.totalPreObtenido)} / ${fmt(x.totalPrePosible)}`, `${fmt(x.totalObtenido)} / ${fmt(x.totalPosible)}`, [242, 242, 242]);
  filaTotal('% RESULTADO', pctTxt(x.resultadoPre), pctTxt(x.totalPosible ? (x.totalObtenido / x.totalPosible) * 100 : null), NAVY);

  // ---------- Sistema de puntuación ----------
  if (y + 104 > H - 14) {
    paginas[paginas.length - 1].finY = y;
    doc.addPage();
    y = TOP;
    marcoPagina(TOP);
  }
  y += 5;
  doc.setFillColor(...NAVY);
  doc.rect(L + 2.5, y, 50, 4.4, 'F');
  t('SISTEMA DE PUNTUACION', L + 3.5, y + 3.3, { tam: 8.5, negrita: true, color: [255, 255, 255] });
  y += 11;

  const escala = [[['NA', 'No aplicable'], ['0', 'NO Cumple'], ['1', 'Cumple minimamente']], [['2', 'Cumple parcialmente'], ['3', 'Cumple plenamente'], ['4', 'Supera las espectativas']]];
  const wEsc = 43;
  const hEsc = 4.3;
  escala.forEach((col, c) => {
    const ex = L + 46 + c * (wEsc + 2.5);
    caja(ex, y, wEsc, hEsc * 3, null, 0.5);
    col.forEach(([v, txt], k) => {
      doc.setFillColor(...NAVY);
      doc.rect(ex, y + k * hEsc, 6, hEsc, 'F');
      t(v, ex + 3, y + k * hEsc + 3.1, { tam: 8, negrita: true, color: [255, 255, 255], alinear: 'center' });
      t(txt, ex + 7, y + k * hEsc + 3.1, { tam: 7, negrita: true });
      if (k < 2) linea(ex + 6, y + (k + 1) * hEsc, ex + wEsc, y + (k + 1) * hEsc, 0.25);
    });
  });
  y += hEsc * 3 + 9;

  // ---------- Fórmula ----------
  // Eficacia = Puntos POST obtenidos / Puntos máximos posibles × 100
  const ef = x.eficacia;
  const r1 = (v) => (v == null ? '—' : fmt(Math.round(v * 10) / 10));
  const pPost = x.totalPosible ? (x.totalObtenido / x.totalPosible) * 100 : null;
  t('EFICACIA DE LA EVALUACION =', L + 37, y + 5.2, { tam: 6.8, negrita: true, alinear: 'center' });
  const fx = L + 70;
  t(`Puntos POST obtenidos  ( ${fmt(x.totalObtenido)} )`, fx + 30, y + 1.8, { tam: 7.5, negrita: true, alinear: 'center' });
  doc.setLineDashPattern([0.8, 0.5], 0);
  linea(fx - 2, y + 4.6, fx + 62, y + 4.6, 0.35);
  doc.setLineDashPattern([], 0);
  t(`Puntos máximos posibles  ( ${fmt(x.totalPosible)} )`, fx + 30, y + 8.4, { tam: 7.5, negrita: true, alinear: 'center' });
  t('× 100 =', fx + 64, y + 5.6, { tam: 8, negrita: true });
  caja(fx + 76, y - 4, 18, 13, NAVY, 0.4);
  t(ef == null ? '—' : `${fmt(Math.round(ef * 10) / 10)} %`, fx + 85, y + 3.8, { tam: 10, negrita: true, color: [255, 255, 255], alinear: 'center' });
  y += 15;

  // Mejora del aprendizaje = % POST − % PRE (no afecta la calificación)
  const mj = x.mejora;
  t('MEJORA DEL APRENDIZAJE =', L + 37, y + 3.6, { tam: 6.8, negrita: true, alinear: 'center' });
  t(`% POST  ( ${r1(pPost)} )   -   % PRE  ( ${r1(x.resultadoPre)} )`, fx + 30, y + 3.6, { tam: 7.5, negrita: true, alinear: 'center' });
  t('=', fx + 68, y + 3.8, { tam: 9, negrita: true });
  caja(fx + 76, y - 1, 18, 8, null, 0.4);
  t(mj == null ? '—' : `${mj > 0 ? '+' : ''}${r1(mj)} pts`, fx + 85, y + 4, { tam: 8.5, negrita: true, alinear: 'center' });
  y += 14;

  // ---------- Rangos + calificación ----------
  caja(L + 5, y - 3.5, 70, 8.6, null, 0.5);
  t('EFICAZ', L + 10, y, { tam: 8.5, negrita: true });
  t('65     -     100', L + 66, y, { tam: 8.5, negrita: true, alinear: 'right' });
  t('INEFICAZ', L + 10, y + 4.2, { tam: 8.5, negrita: true });
  t('0     -     64,9', L + 66, y + 4.2, { tam: 8.5, negrita: true, alinear: 'right' });

  t('CANTIDAD DE PREGUNTAS APLICABLES', L + 87, y + 0.3, { tam: 6.5, negrita: true });
  t(`(  ${x.aplicables}  )`, L + 150, y + 0.3, { tam: 9, negrita: true, alinear: 'center' });
  const cy = y + 4;
  doc.setFillColor(...NAVY);
  doc.rect(L + 82, cy, 27, 4.6, 'F');
  t('CALIFICACION', L + 95.5, cy + 3.4, { tam: 8.5, negrita: true, color: [255, 255, 255], alinear: 'center' });
  const colCal = ef == null ? [255, 192, 0] : ef >= 65 ? [0, 255, 0] : [255, 0, 0];
  doc.setFillColor(...colCal);
  doc.rect(L + 109, cy, 40, 4.6, 'F');
  caja(L + 82, cy, 67, 4.6, null, 0.5);
  t(ef == null ? 'PENDIENTE' : ef >= 65 ? 'EFICAZ' : 'INEFICAZ', L + 129, cy + 3.4, { tam: 8.5, negrita: true, color: ef != null && ef < 65 ? [255, 255, 255] : NAVY, alinear: 'center' });
  y += 26;

  // ---------- Firmas ----------
  t('Responsables por la evaluación :', L + 3, y, { tam: 8.5 });
  y += 17;
  (await firmas()).forEach((fi, i) => {
    const cx = i === 0 ? L + 40 : R - 41.5;
    const wImg = Math.min(14 * fi.ratio, 58);
    doc.addImage(fi.dataUrl, 'PNG', cx - wImg / 2, y - wImg / fi.ratio - 0.5, wImg, wImg / fi.ratio);
  });
  linea(L + 7, y, L + 73, y, 0.3);
  linea(R - 76, y, R - 7, y, 0.3);
  t('Quien Diligencia', L + 40, y + 3.6, { tam: 8.5, negrita: true, alinear: 'center' });
  t('Lider del proceso', R - 41.5, y + 3.6, { tam: 8.5, negrita: true, alinear: 'center' });
  y += 9;
  paginas[paginas.length - 1].finY = y;

  // ---------- Marco exterior en cada página ----------
  for (const pg of paginas) {
    doc.setPage(pg.pagina);
    doc.setDrawColor(...NEGRO);
    doc.setLineWidth(0.6);
    doc.rect(L, pg.inicioY, AN, pg.finY - pg.inicioY);
  }
  doc.save(`FOR-GH-023_${limpiarNombreArchivo(x.nombre)}_${limpiarNombreArchivo(x.f.tituloBonito)}.pdf`);
}
