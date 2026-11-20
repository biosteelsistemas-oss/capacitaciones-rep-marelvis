// Exportaciones a Excel (.xlsx real, UTF-8, con estilos y fórmulas). exceljs se carga solo al descargar.
const NAVY = 'FF002060';
const BLANCO = 'FFFFFFFF';
const NEGRO = 'FF000000';
const GRIS = 'FFF2F2F2';

const borde = (g = 'thin') => ({ style: g, color: { argb: NEGRO } });
const bordes = (g = 'thin') => ({ top: borde(g), left: borde(g), bottom: borde(g), right: borde(g) });
const relleno = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const fuente = (extra = {}) => ({ name: 'Arial', size: 10, ...extra });

const limpiarNombre = (s) =>
  String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

async function cargarExcelJS() {
  const mod = await import('exceljs');
  return mod.default || mod;
}

async function logoBase64(url = '/logo.png') {
  const blob = await (await fetch(url)).blob();
  return new Promise((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1]);
    fr.readAsDataURL(blob);
  });
}

async function descargar(wb, nombre) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Tabla simple con encabezado azul (para "Exportar a Excel" de las listas) */
export async function exportarTablaExcel({ hoja, titulo, columnas, filas, archivo }) {
  const ExcelJS = await cargarExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Seguimiento de Capacitaciones · BioSteel de Colombia';
  const ws = wb.addWorksheet(hoja.slice(0, 31));
  ws.addRow([titulo]);
  ws.mergeCells(1, 1, 1, columnas.length);
  ws.getCell(1, 1).font = fuente({ bold: true, size: 13, color: { argb: NAVY } });
  ws.getRow(1).height = 22;
  ws.addRow([`Generado: ${new Date().toLocaleString('es-CO')}`]);
  ws.getCell(2, 1).font = fuente({ italic: true, size: 9, color: { argb: 'FF5B6B82' } });
  ws.addRow([]);
  const cab = ws.addRow(columnas.map((c) => c.titulo));
  cab.eachCell((c) => {
    c.font = fuente({ bold: true, color: { argb: BLANCO } });
    c.fill = relleno(NAVY);
    c.alignment = { vertical: 'middle', wrapText: true };
    c.border = bordes();
  });
  cab.height = 20;
  for (const f of filas) {
    const r = ws.addRow(columnas.map((c) => f[c.clave] ?? ''));
    r.eachCell({ includeEmpty: true }, (c, i) => {
      c.font = fuente();
      c.border = bordes();
      c.alignment = { vertical: 'top', wrapText: true };
      const col = columnas[i - 1];
      if (col?.formato) c.numFmt = col.formato;
    });
  }
  columnas.forEach((c, i) => { ws.getColumn(i + 1).width = c.ancho || 18; });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: columnas.length } };
  await descargar(wb, archivo);
}

/** FOR-GH-023 de una persona, con calificación pre/post y fórmulas */
export async function descargarVerificacionExcel(x) {
  const ExcelJS = await cargarExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Seguimiento de Capacitaciones · BioSteel de Colombia';
  const ws = wb.addWorksheet('FOR-GH-023', {
    pageSetup: { paperSize: 1, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
    views: [{ showGridLines: false }],
  });
  // Columnas: A etiqueta/ítem · B valor (continúa ítem) · C Calif. Pre · D Calif. Post
  ws.columns = [{ width: 24 }, { width: 62 }, { width: 11 }, { width: 11 }];

  const estilo = (celda, { negrita = false, tam = 10, color, fondo, alin = 'left', wrap = true, b = 'thin' } = {}) => {
    const c = ws.getCell(celda);
    c.font = fuente({ bold: negrita, size: tam, ...(color ? { color: { argb: color } } : {}) });
    if (fondo) c.fill = relleno(fondo);
    c.alignment = { horizontal: alin, vertical: 'middle', wrapText: wrap };
    if (b) c.border = bordes(b);
    return c;
  };

  // ---------- Encabezado ----------
  ws.mergeCells('A1:A3');
  ws.mergeCells('B1:B3');
  ws.mergeCells('C1:D1');
  ws.mergeCells('C2:D2');
  ws.mergeCells('C3:D3');
  ['A1', 'B1'].forEach((c) => estilo(c, { b: 'medium' }));
  ws.getCell('B1').value = 'FORMATO DE VERIFICACIÓN DE LA EFICACIA DE\nCAPACITACIONES';
  estilo('B1', { negrita: true, tam: 12, alin: 'center', b: 'medium' });
  ws.getCell('C1').value = 'Código: FOR-GH-023';
  ws.getCell('C2').value = 'Versión: 2.0';
  ws.getCell('C3').value = 'Páginas : 1';
  ['C1', 'C2', 'C3'].forEach((c) => estilo(c, { tam: 9, b: 'thin' }));
  [1, 2, 3].forEach((r) => { ws.getRow(r).height = 16; });
  try {
    const img = wb.addImage({ base64: await logoBase64(), extension: 'png' });
    ws.addImage(img, { tl: { col: 0.35, row: 0.25 }, ext: { width: 95, height: 57 } });
  } catch { /* sin logo */ }

  // ---------- Datos ----------
  const fecha = x.fecha ? new Date(x.fecha) : null;
  const datos = [
    ['Tema:', x.f.tituloBonito],
    ['Facilitador o Docente', x.facilitador || ''],
    ['Colaborador:', x.nombre],
    ['Fecha:', fecha],
  ];
  let fila = 4;
  for (const [k, v] of datos) {
    ws.mergeCells(`B${fila}:D${fila}`);
    ws.getCell(`A${fila}`).value = k;
    ws.getCell(`B${fila}`).value = v;
    estilo(`A${fila}`, { negrita: true });
    estilo(`B${fila}`);
    if (v instanceof Date) ws.getCell(`B${fila}`).numFmt = 'dd/mm/yyyy';
    fila++;
  }
  fila++; // fila vacía
  ws.mergeCells(`A${fila}:D${fila}`);
  estilo(`A${fila}`, { fondo: NAVY });
  ws.getRow(fila).height = 14;
  fila++;

  // ---------- Ítems ----------
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = 'Por favor diligencie los items a evaluar y proporcione una calificación.';
  ws.getCell(`C${fila}`).value = 'Calif. Pre';
  ws.getCell(`D${fila}`).value = 'Calif. Post';
  estilo(`A${fila}`, { negrita: true });
  estilo(`C${fila}`, { negrita: true, alin: 'center' });
  estilo(`D${fila}`, { negrita: true, alin: 'center' });
  ws.getRow(fila).height = 28;
  fila++;
  const primeraItem = fila;
  x.items.forEach((it, i) => {
    ws.mergeCells(`A${fila}:B${fila}`);
    ws.getCell(`A${fila}`).value = `${i + 1}. ${it.p.texto}`;
    estilo(`A${fila}`);
    ws.getCell(`C${fila}`).value = it.califPre;
    ws.getCell(`D${fila}`).value = it.calif;
    estilo(`C${fila}`, { alin: 'center' });
    estilo(`D${fila}`, { alin: 'center' });
    ws.getRow(fila).height = Math.max(22, Math.ceil(it.p.texto.length / 95) * 14 + 8);
    fila++;
  });
  const ultimaItem = fila - 1;
  // Validación: solo NA, 0, 1, 2, 3, 4
  for (let r = primeraItem; r <= ultimaItem; r++) {
    for (const col of ['C', 'D']) {
      ws.getCell(`${col}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"NA,0,1,2,3,4"'] };
    }
  }

  const rango = (col) => `${col}${primeraItem}:${col}${ultimaItem}`;
  const filaTot = fila;
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = 'TOTAL DE PUNTOS OBTENIDOS';
  ws.getCell(`C${fila}`).value = { formula: `SUM(${rango('C')})`, result: x.totalPreObtenido };
  ws.getCell(`D${fila}`).value = { formula: `SUM(${rango('D')})`, result: x.totalObtenido };
  [`A${fila}`, `C${fila}`, `D${fila}`].forEach((c, i) => estilo(c, { negrita: true, fondo: GRIS, alin: i ? 'center' : 'left' }));
  fila++;
  const filaPos = fila;
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = 'TOTAL DE PUNTOS POSIBLES (preguntas aplicables × 4)';
  ws.getCell(`C${fila}`).value = { formula: `COUNT(${rango('C')})*4`, result: x.totalPrePosible };
  ws.getCell(`D${fila}`).value = { formula: `COUNT(${rango('D')})*4`, result: x.totalPosible };
  [`A${fila}`, `C${fila}`, `D${fila}`].forEach((c, i) => estilo(c, { negrita: true, fondo: GRIS, alin: i ? 'center' : 'left' }));
  fila++;
  const filaPct = fila;
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = '% RESULTADO';
  const pctPre = x.totalPrePosible ? x.totalPreObtenido / x.totalPrePosible : '';
  const pctPost = x.totalPosible ? x.totalObtenido / x.totalPosible : '';
  ws.getCell(`C${fila}`).value = { formula: `IF(C${filaPos}=0,"",C${filaTot}/C${filaPos})`, result: pctPre };
  ws.getCell(`D${fila}`).value = { formula: `IF(D${filaPos}=0,"",D${filaTot}/D${filaPos})`, result: pctPost };
  [`A${fila}`, `C${fila}`, `D${fila}`].forEach((c, i) => {
    estilo(c, { negrita: true, fondo: NAVY, color: BLANCO, alin: i ? 'center' : 'left' });
    if (i) ws.getCell(c).numFmt = '0.0%';
  });
  fila++;
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = 'MEJORA DEL APRENDIZAJE = % POST − % PRE (puntos porcentuales)';
  ws.mergeCells(`C${fila}:D${fila}`);
  const mejora = pctPre !== '' && pctPost !== '' ? Math.round((pctPost - pctPre) * 1000) / 10 : '';
  ws.getCell(`C${fila}`).value = {
    formula: `IF(OR(C${filaPct}="",D${filaPct}=""),"",ROUND((D${filaPct}-C${filaPct})*100,1))`,
    result: mejora,
  };
  estilo(`A${fila}`, { negrita: true });
  estilo(`C${fila}`, { negrita: true, alin: 'center', tam: 11 });
  ws.getCell(`C${fila}`).numFmt = '+0.0;-0.0;0.0';
  fila += 2;
  // Resultado final = % POST (puntos POST obtenidos / puntos máximos posibles)
  const promedio = pctPost;

  // ---------- Sistema de puntuación ----------
  ws.getCell(`A${fila}`).value = 'SISTEMA DE PUNTUACION';
  estilo(`A${fila}`, { negrita: true, fondo: NAVY, color: BLANCO, b: null });
  fila += 2;
  const escala = [['NA', 'No aplicable'], ['0', 'NO Cumple'], ['1', 'Cumple minimamente'], ['2', 'Cumple parcialmente'], ['3', 'Cumple plenamente'], ['4', 'Supera las espectativas']];
  for (const [v, txt] of escala) {
    ws.getCell(`A${fila}`).value = v;
    ws.mergeCells(`B${fila}:D${fila}`);
    ws.getCell(`B${fila}`).value = txt;
    estilo(`A${fila}`, { negrita: true, fondo: NAVY, color: BLANCO, alin: 'center' });
    estilo(`B${fila}`, { negrita: true, tam: 9 });
    fila++;
  }
  fila++;

  // ---------- Eficacia ----------
  ws.mergeCells(`A${fila}:B${fila}`);
  ws.getCell(`A${fila}`).value = 'EFICACIA DE LA EVALUACION = Puntos POST obtenidos / Puntos máximos posibles × 100';
  estilo(`A${fila}`, { negrita: true, tam: 9, b: null });
  ws.mergeCells(`C${fila}:D${fila}`);
  ws.getCell(`C${fila}`).value = { formula: `IF(D${filaPos}=0,"",ROUND(D${filaTot}/D${filaPos}*100,1))`, result: promedio !== '' ? Math.round(promedio * 1000) / 10 : '' };
  estilo(`C${fila}`, { negrita: true, tam: 14, fondo: NAVY, color: BLANCO, alin: 'center', b: 'medium' });
  ws.getRow(fila).height = 30;
  const filaEf = fila;
  fila += 2;

  ws.getCell(`A${fila}`).value = 'EFICAZ';
  ws.getCell(`B${fila}`).value = '65   -   100';
  estilo(`A${fila}`, { negrita: true, tam: 11 });
  estilo(`B${fila}`, { negrita: true, tam: 11 });
  ws.getCell(`C${fila}`).value = 'APLICABLES';
  ws.getCell(`D${fila}`).value = { formula: `COUNT(${rango('D')})`, result: x.aplicables };
  estilo(`C${fila}`, { negrita: true, tam: 8 });
  estilo(`D${fila}`, { negrita: true, alin: 'center' });
  fila++;
  ws.getCell(`A${fila}`).value = 'INEFICAZ';
  ws.getCell(`B${fila}`).value = '0   -   64,9';
  estilo(`A${fila}`, { negrita: true, tam: 11 });
  estilo(`B${fila}`, { negrita: true, tam: 11 });
  fila += 2;

  ws.getCell(`A${fila}`).value = 'CALIFICACION';
  estilo(`A${fila}`, { negrita: true, fondo: NAVY, color: BLANCO, b: 'medium' });
  ws.mergeCells(`B${fila}:D${fila}`);
  const ef = promedio !== '' ? promedio * 100 : null;
  ws.getCell(`B${fila}`).value = {
    formula: `IF(C${filaEf}="","PENDIENTE",IF(C${filaEf}>=65,"EFICAZ","INEFICAZ"))`,
    result: ef == null ? 'PENDIENTE' : ef >= 65 ? 'EFICAZ' : 'INEFICAZ',
  };
  const colorIni = ef == null ? 'FFFFC000' : ef >= 65 ? 'FF00FF00' : 'FFFF0000';
  estilo(`B${fila}`, { negrita: true, alin: 'center', b: 'medium', color: ef != null && ef < 65 ? BLANCO : NAVY, fondo: colorIni });
  // Verde si eficaz, rojo si ineficaz (se actualiza solo al cambiar calificaciones)
  ws.addConditionalFormatting({
    ref: `B${fila}:D${fila}`,
    rules: [
      { type: 'expression', priority: 1, formulae: [`AND(ISNUMBER($C$${filaEf}),$C$${filaEf}<65)`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFF0000' } }, font: { color: { argb: BLANCO }, bold: true } } },
      { type: 'expression', priority: 2, formulae: [`AND(ISNUMBER($C$${filaEf}),$C$${filaEf}>=65)`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FF00FF00' } }, font: { color: { argb: NAVY }, bold: true } } },
    ],
  });
  fila += 3;

  // ---------- Firmas ----------
  ws.getCell(`A${fila}`).value = 'Responsables por la evaluación :';
  ws.getCell(`A${fila}`).font = fuente();
  fila += 1;
  ws.getRow(fila + 1).height = 42;
  // Imágenes de las firmas sobre cada línea (A = Quien diligencia · C:D = Líder del proceso)
  try {
    const pos = [{ col: 0.2, ancho: 140 }, { col: 2.1, ancho: 140 }];
    for (const [i, url] of ['/firma_bastidas.png', '/firma_buelvas.png'].entries()) {
      const img = wb.addImage({ base64: await logoBase64(url), extension: 'png' });
      ws.addImage(img, { tl: { col: pos[i].col, row: fila + 0.1 }, ext: { width: pos[i].ancho, height: 50 } });
    }
  } catch { /* sin firmas */ }
  fila += 2;
  ws.getCell(`A${fila}`).border = { bottom: borde() };
  ws.getCell(`B${fila}`).border = {};
  ws.mergeCells(`C${fila}:D${fila}`);
  ws.getCell(`C${fila}`).border = { bottom: borde() };
  fila++;
  ws.getCell(`A${fila}`).value = 'Quien Diligencia';
  ws.getCell(`C${fila}`).value = 'Lider del proceso';
  ws.mergeCells(`C${fila}:D${fila}`);
  [`A${fila}`, `C${fila}`].forEach((c) => { ws.getCell(c).font = fuente({ bold: true }); ws.getCell(c).alignment = { horizontal: 'center' }; });

  ws.pageSetup.printArea = `A1:D${fila}`;
  await descargar(wb, `FOR-GH-023_${limpiarNombre(x.nombre)}_${limpiarNombre(x.f.tituloBonito)}.xlsx`);
}
