import { useEffect, useMemo, useState } from 'react';
import {
  Search, ArrowLeft, Download, LoaderCircle, FileSpreadsheet, FileText,
  CircleCheck, CircleX, CircleAlert,
} from 'lucide-react';
import { fmt, fechaCorta, iconoDe, FIRMAS } from '../datos.js';
import { sinTildes } from '../resultados.js';
import { construirEficacia, ESTADOS, ESCALA, UMBRAL_EFICAZ } from '../eficacia.js';
import { descargarVerificacionPDF } from '../pdf.js';
import { descargarVerificacionExcel, exportarTablaExcel } from '../excel.js';

function ResultadoFinal({ x }) {
  if (x.eficacia == null) return <span className="mejora neutra">—</span>;
  const est = ESTADOS[x.estado];
  return <span className={`resultado-final ${est.cls}`}>{fmt(Math.round(x.eficacia * 10) / 10)} % <em>{est.t}</em></span>;
}

const pct = (v) => (v == null ? '—' : `${fmt(v)} %`);

function MenuDescarga({ fila, className }) {
  const [abierto, setAbierto] = useState(false);
  const [gen, setGen] = useState('');
  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = () => setAbierto(false);
    const tecla = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('click', cerrar);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('click', cerrar); document.removeEventListener('keydown', tecla); };
  }, [abierto]);
  const bajar = async (e, tipo) => {
    e.stopPropagation();
    setAbierto(false);
    if (gen) return;
    setGen(tipo);
    try {
      if (tipo === 'pdf') await descargarVerificacionPDF(fila);
      else await descargarVerificacionExcel(fila);
    } catch (err) {
      alert(`No se pudo generar el archivo: ${err.message}`);
    } finally {
      setGen('');
    }
  };
  return (
    <div className={`menu-descarga ${className || ''} ${abierto ? 'abierto' : ''}`} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="menu-descarga-btn"
        onClick={() => setAbierto(!abierto)}
        title="Descargar"
        aria-label={`Descargar verificación de ${fila.nombre}`}
        aria-haspopup="menu"
        aria-expanded={abierto}
      >
        {gen ? <LoaderCircle size={18} className="gira" /> : <Download size={18} />}
      </button>
      {abierto && (
        <div className="menu-descarga-lista" role="menu">
          <button type="button" role="menuitem" onClick={(e) => bajar(e, 'pdf')}><FileText size={16} /> PDF</button>
          <button type="button" role="menuitem" onClick={(e) => bajar(e, 'excel')}><FileSpreadsheet size={16} /> Excel</button>
        </div>
      )}
    </div>
  );
}

function Barra({ etiqueta, valor }) {
  return (
    <div className="barra-pct">
      <span className="barra-et">{etiqueta}</span>
      <span className="barra-pista">
        {valor != null && <span className={`barra-relleno ${valor >= UMBRAL_EFICAZ ? 'ok' : 'mal'}`} style={{ width: `${Math.max(2, Math.min(100, valor))}%` }} />}
        <span className="barra-umbral" style={{ left: `${UMBRAL_EFICAZ}%` }} />
      </span>
      <span className="barra-val">{pct(valor)}</span>
    </div>
  );
}

export default function Eficacia({ formularios, respuestas }) {
  const filas = useMemo(() => construirEficacia(formularios, respuestas), [formularios, respuestas]);
  const [formId, setFormId] = useState('');
  const [estado, setEstado] = useState('');
  const [q, setQ] = useState('');
  const [abierta, setAbierta] = useState(null);

  const capacitaciones = useMemo(() => {
    const ids = new Set(filas.map((x) => x.f.id));
    return formularios.filter((f) => ids.has(f.id));
  }, [filas, formularios]);

  const visibles = filas.filter(
    (x) =>
      (!formId || x.f.id === formId) &&
      (!estado || x.estado === estado) &&
      (!q || sinTildes(`${x.nombre} ${x.proceso} ${x.f.titulo}`).includes(sinTildes(q))),
  );

  const conPost = visibles.filter((x) => x.eficacia != null);
  const eficaces = conPost.filter((x) => x.estado === 'eficaz').length;
  const promEf = conPost.length ? conPost.reduce((s, x) => s + x.eficacia, 0) / conPost.length : null;

  const porCapacitacion = useMemo(() => {
    const m = new Map();
    for (const x of filas) {
      const e = m.get(x.f.id) || { f: x.f, total: 0, conPost: 0, eficaces: 0, suma: 0, sumaPre: 0, nPre: 0 };
      e.total++;
      if (x.eficacia != null) { e.conPost++; e.suma += x.eficacia; if (x.estado === 'eficaz') e.eficaces++; }
      if (x.porcPre != null) { e.sumaPre += x.porcPre; e.nPre++; }
      m.set(x.f.id, e);
    }
    return [...m.values()].sort((a, b) => a.f.tituloBonito.localeCompare(b.f.tituloBonito, 'es'));
  }, [filas]);

  const exportar = () =>
    exportarTablaExcel({
      hoja: 'Eficacia',
      titulo: 'Verificación de la eficacia de capacitaciones (FOR-GH-023)',
      archivo: `verificacion_eficacia_${new Date().toISOString().slice(0, 10)}.xlsx`,
      columnas: [
        { clave: 'nombre', titulo: 'Colaborador', ancho: 30 },
        { clave: 'cap', titulo: 'Capacitación', ancho: 38 },
        { clave: 'proceso', titulo: 'Proceso', ancho: 20 },
        { clave: 'facilitador', titulo: 'Facilitador', ancho: 24 },
        { clave: 'fecha', titulo: 'Fecha', ancho: 13, formato: 'dd/mm/yyyy' },
        { clave: 'pre', titulo: 'Resultado Pre', ancho: 13, formato: '0.0%' },
        { clave: 'post', titulo: 'Resultado Post', ancho: 13, formato: '0.0%' },
        { clave: 'mejora', titulo: 'Mejora (pts)', ancho: 13, formato: '+0.0;-0.0;0.0' },
        { clave: 'final', titulo: 'Resultado final', ancho: 14, formato: '0.0%' },
        { clave: 'estado', titulo: 'Calificación', ancho: 14 },
      ],
      filas: visibles.map((x) => ({
        nombre: x.nombre,
        cap: x.f.tituloBonito,
        proceso: x.proceso,
        facilitador: x.facilitador,
        fecha: x.fecha ? new Date(x.fecha) : '',
        pre: x.porcPre == null ? '' : x.porcPre / 100,
        post: x.porcPost == null ? '' : x.porcPost / 100,
        mejora: x.mejora == null ? '' : Math.round(x.mejora * 10) / 10,
        final: x.eficacia == null ? '' : x.eficacia / 100,
        estado: ESTADOS[x.estado].t,
      })),
    }).catch((e) => alert(`No se pudo exportar: ${e.message}`));


  if (abierta) return <HojaVerificacion fila={abierta} volver={() => { setAbierta(null); window.scrollTo({ top: 0 }); }} />;

  return (
    <>
      <section className="portada">
        <div>
          <p className="portada-pre">FOR-GH-023 · Versión 2.0</p>
          <h1>Verificación / Eficacia</h1>
          <p>Compara la pre y la post evaluación de cada colaborador. La eficacia es el resultado de la post evaluación (puntos POST obtenidos ÷ puntos máximos × 100): eficaz de 65 a 100, ineficaz de 0 a 64,9. La mejora (% POST − % PRE) muestra cuánto avanzó, sin afectar la calificación.</p>
        </div>
        <div className="kpis">
          <div className="kpi"><span><strong>{visibles.length}</strong> colaboradores</span></div>
          <div className="kpi"><span><strong>{conPost.length ? `${fmt((eficaces / conPost.length) * 100)} %` : '—'}</strong> eficaces</span></div>
          <div className="kpi"><span>Eficacia <strong>{pct(promEf)}</strong></span></div>

        </div>
      </section>

      <section className="resumen-cap">
        <h2>Resumen por capacitación</h2>
        <div className="tabla-caja">
          <table className="tabla-resumen">
            <thead>
              <tr><th>Capacitación</th><th className="der">Colaboradores</th><th className="der">Pre prom.</th><th className="der">Eficacia prom.</th><th className="der">Eficaces</th></tr>
            </thead>
            <tbody>
              {porCapacitacion.map((e) => {
                const Icono = iconoDe(e.f.id);
                const prom = e.conPost ? e.suma / e.conPost : null;
                return (
                  <tr key={e.f.id} className={formId === e.f.id ? 'sel' : ''} onClick={() => setFormId(formId === e.f.id ? '' : e.f.id)}>
                    <td><span className="celda-form"><Icono size={15} /> {e.f.tituloBonito}</span></td>
                    <td className="der">{e.total}</td>
                    <td className="der">{pct(e.nPre ? e.sumaPre / e.nPre : null)}</td>
                    <td className="der"><span className={prom == null ? '' : prom >= UMBRAL_EFICAZ ? 'txt-ok' : 'txt-mal'}>{pct(prom)}</span></td>
                    <td className="der">{e.conPost ? `${e.eficaces} / ${e.conPost}` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="filtros fila">
        <select className="entrada" value={formId} onChange={(e) => setFormId(e.target.value)}>
          <option value="">Todas las capacitaciones</option>
          {capacitaciones.map((f) => <option key={f.id} value={f.id}>{f.tituloBonito}</option>)}
        </select>
        <select className="entrada corto" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
        </select>
        <label className="buscador">
          <Search size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar colaborador o proceso…" />
        </label>
        <button className="btn" onClick={exportar} disabled={!visibles.length}><FileSpreadsheet size={17} /> Exportar a Excel</button>
      </div>

      {!visibles.length && <p className="vacio">No hay colaboradores para este filtro.</p>}

      <div className="contenedores">
        {visibles.map((x) => {
          const Icono = iconoDe(x.f.id);
          const est = ESTADOS[x.estado];
          return (
            <div key={x.id} className="contenedor-caja">
              <button className="contenedor" onClick={() => { setAbierta(x); window.scrollTo({ top: 0 }); }}>
                <span className="contenedor-cab">
                  <span className="contenedor-nombres">
                    <strong>{x.nombre}</strong>
                    <span className="contenedor-cap"><Icono size={14} /> {x.f.tituloBonito}</span>
                  </span>
                </span>
                <span className="barras">
                  <Barra etiqueta="Pre" valor={x.porcPre} />
                  <Barra etiqueta="Post" valor={x.porcPost} />
                </span>
                <span className="contenedor-pie">
                  <span className="meta">Resultado final</span>
                  <span className={`etiqueta ${est.cls}`}>{x.eficacia != null ? `${fmt(Math.round(x.eficacia * 10) / 10)} % · ` : ''}{est.t}</span>
                </span>
              </button>
              {x.post && <MenuDescarga fila={x} className="en-tarjeta" />}
            </div>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Hoja FOR-GH-023 (réplica del formato en Excel) ---------- */
const fechaFormato = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

function HojaVerificacion({ fila: x, volver }) {
  const pPost = x.totalPosible ? (x.totalObtenido / x.totalPosible) * 100 : null;
  const pPre = x.resultadoPre;
  const ef = x.eficacia; // % POST = puntos POST obtenidos / puntos máximos × 100
  const eficaz = ef != null && ef >= UMBRAL_EFICAZ;
  const r1 = (v) => (v == null ? '—' : fmt(Math.round(v * 10) / 10));
  return (
    <>
      <div className="hoja-barra">
        <button className="volver" onClick={volver}><ArrowLeft size={17} /> Verificación / Eficacia</button>
        {x.post && <MenuDescarga fila={x} />}
      </div>

      {/* Resumen pre / post (fuera del formato) */}
      <div className="f023-apoyo">
        <div className="f023-comp">
          <div className="ver-compara">
            <div><small>Pre evaluación</small><strong>{pct(x.porcPre)}</strong>{x.pre && <span>{fechaCorta(x.pre.r.fin)}</span>}</div>
            <div><small>Post evaluación</small><strong>{pct(x.porcPost)}</strong>{x.post && <span>{fechaCorta(x.post.r.fin)}</span>}</div>
            <div><small>Mejora</small><strong>{x.mejora == null ? '—' : `${x.mejora > 0 ? '+' : ''}${fmt(Math.round(x.mejora * 10) / 10)} pts`}</strong></div>
            <div><small>Resultado final</small><ResultadoFinal x={x} /></div>
          </div>
        </div>
      </div>

      {/* ===== Formato FOR-GH-023 ===== */}
      <div className="f023-marco">
        <div className="f023">
          <table className="f023-cab">
            <tbody>
              <tr>
                <td className="f023-logo"><img src="/logo.png" alt="BioSteel de Colombia" /></td>
                <td className="f023-titulo">FORMATO DE VERIFICACIÓN DE LA EFICACIA DE<br />CAPACITACIONES</td>
                <td className="f023-cod">Código: FOR-GH-023<br />Versión: 2.0<br />Páginas : 1</td>
              </tr>
            </tbody>
          </table>

          <table className="f023-datos">
            <tbody>
              <tr><th>Tema:</th><td>{x.f.tituloBonito}</td></tr>
              <tr><th>Facilitador o Docente</th><td>{x.facilitador}</td></tr>
              <tr><th>Colaborador:</th><td>{x.nombre}</td></tr>
              <tr><th>Fecha:</th><td>{fechaFormato(x.fecha)}</td></tr>
              <tr className="f023-vacia"><th /><td /></tr>
            </tbody>
          </table>
          <div className="f023-franja" />

          <table className="f023-items">
            <thead>
              <tr>
                <th>Por favor diligencie los items a evaluar y proporcione una calificación.</th>
                <th className="f023-calif">Calif.<br />Pre</th>
                <th className="f023-calif">Calif.<br />Post</th>
              </tr>
            </thead>
            <tbody>
              {x.items.map((it, i) => (
                <tr key={it.p.id}>
                  <td>{i + 1}. {it.p.texto}</td>
                  <td className="f023-calif">{it.califPre}</td>
                  <td className="f023-calif">{it.calif}</td>
                </tr>
              ))}
              <tr className="f023-total">
                <td>TOTAL DE PUNTOS</td>
                <td className="f023-calif">{fmt(x.totalPreObtenido)} / {fmt(x.totalPrePosible)}</td>
                <td className="f023-calif">{fmt(x.totalObtenido)} / {fmt(x.totalPosible)}</td>
              </tr>
              <tr className="f023-total f023-pct">
                <td>% RESULTADO</td>
                <td className="f023-calif">{pPre == null ? '—' : `${r1(pPre)} %`}</td>
                <td className="f023-calif">{pPost == null ? '—' : `${r1(pPost)} %`}</td>
              </tr>
            </tbody>
          </table>

          <div className="f023-puntuacion">
            <span className="f023-etq">SISTEMA DE PUNTUACION</span>
            <div className="f023-escala">
              <table>
                <tbody>
                  <tr><th>NA</th><td>No aplicable</td></tr>
                  <tr><th>0</th><td>NO Cumple</td></tr>
                  <tr><th>1</th><td>Cumple minimamente</td></tr>
                </tbody>
              </table>
              <table>
                <tbody>
                  <tr><th>2</th><td>Cumple parcialmente</td></tr>
                  <tr><th>3</th><td>Cumple plenamente</td></tr>
                  <tr><th>4</th><td>Supera las espectativas</td></tr>
                </tbody>
              </table>
            </div>

            <div className="f023-formula">
              <span className="f023-ef-txt">EFICACIA DE LA EVALUACION =</span>
              <div className="f023-frac">
                <div><span>Puntos POST obtenidos</span><b>( {fmt(x.totalObtenido)} )</b></div>
                <div className="f023-raya" />
                <div><span>Puntos máximos posibles</span><b>( {fmt(x.totalPosible)} )</b></div>
              </div>
              <span className="f023-x">× 100 =</span>
              <span className="f023-res">{r1(ef)} %</span>
            </div>

            <div className="f023-formula">
              <span className="f023-ef-txt">MEJORA DEL APRENDIZAJE =</span>
              <div className="f023-frac">
                <div><span>% POST</span><b>( {r1(pPost)} )</b><span>−</span><span>% PRE</span><b>( {r1(pPre)} )</b></div>
              </div>
              <span className="f023-x">=</span>
              <span className="f023-res">{x.mejora == null ? '—' : `${x.mejora > 0 ? '+' : ''}${r1(x.mejora)}`}<br /><small>puntos porc.</small></span>
            </div>

            <div className="f023-fila-final">
              <table className="f023-rangos">
                <tbody>
                  <tr><th>EFICAZ</th><td>65</td><td>-</td><td>100</td></tr>
                  <tr><th>INEFICAZ</th><td>0</td><td>-</td><td>64,9</td></tr>
                </tbody>
              </table>
              <div className="f023-derecha">
                <div className="f023-aplicables"><span>CANTIDAD DE PREGUNTAS APLICABLES</span><b>( {x.aplicables} )</b></div>
                <div className="f023-calificacion">
                  <span>CALIFICACION</span>
                  <b className={ef == null ? 'pend' : eficaz ? 'ok' : 'mal'}>{ef == null ? 'PENDIENTE' : eficaz ? 'EFICAZ' : 'INEFICAZ'}</b>
                </div>
              </div>
            </div>
          </div>

          <div className="f023-firmas">
            <p>Responsables por la evaluación :</p>
            <div>
              {FIRMAS.map((fi) => (
                <div key={fi.rol}><img className="firma-img" src={fi.img} alt={`Firma ${fi.rol}`} /><span className="f023-linea" /><b>{fi.rol}</b></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
