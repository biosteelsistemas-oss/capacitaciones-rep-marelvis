import { useMemo, useState } from 'react';
import {
  Search, FileSpreadsheet, Trash2, ArrowLeft, Download, LoaderCircle, CircleCheck, CircleX, CircleAlert,
  UserRound, CalendarDays, Building2, ClipboardCheck,
} from 'lucide-react';
import { fmt, fechaCorta, nombreDe, valorDe, iconoDe, firmasDe } from '../datos.js';
import { sinTildes, nombrePropio, textoRespuesta, puntajeDe, momentoCorto } from '../resultados.js';
import { descargarHojaPDF } from '../pdf.js';
import { exportarTablaExcel } from '../excel.js';

function BotonDescargar({ x, className, conTexto }) {
  const [generando, setGenerando] = useState(false);
  const descargar = async (e) => {
    e.stopPropagation();
    if (generando) return;
    setGenerando(true);
    try {
      await descargarHojaPDF(x);
    } catch (err) {
      alert(`No se pudo generar el PDF: ${err.message}`);
    } finally {
      setGenerando(false);
    }
  };
  return (
    <button type="button" className={className} onClick={descargar} title="Descargar hoja de respuesta (PDF)" aria-label={`Descargar hoja de respuesta de ${x.nombre}`}>
      {generando ? <LoaderCircle size={17} className="gira" /> : <Download size={17} />}
      {conTexto && <span>{generando ? 'Generando…' : 'Descargar PDF'}</span>}
    </button>
  );
}

// Mismas reglas de cálculo que Verificación / Eficacia (módulo compartido)

export default function Respuestas({ formularios, respuestas, filtroInicial, borrar }) {
  const [formId, setFormId] = useState(filtroInicial || '');
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [abierta, setAbierta] = useState(null);

  const porId = useMemo(() => Object.fromEntries(formularios.map((f) => [f.id, f])), [formularios]);

  const filas = useMemo(() => {
    const t = sinTildes(q);
    return respuestas
      .filter((r) => porId[r.formId] && (!formId || r.formId === formId))
      .map((r) => {
        const f = porId[r.formId];
        return {
          r,
          f,
          nombre: nombrePropio(nombreDe(f, r.respuestas)),
          proceso: valorDe(f, r.respuestas, /^(proceso|dependencia)/i),
          momento: momentoCorto(valorDe(f, r.respuestas, /cuestionario deseas aplicar|cuestionario a verificar/i)),
          puntaje: puntajeDe(f, r),
        };
      })
      .filter((x) => !t || sinTildes(`${x.nombre} ${x.proceso} ${x.f.titulo}`).includes(t))
      .filter((x) => !tipo || (x.momento && sinTildes(x.momento).startsWith(tipo)))
      .sort((a, b) => String(b.r.fin || '').localeCompare(String(a.r.fin || '')));
  }, [respuestas, porId, formId, q, tipo]);

  const promedio = useMemo(() => {
    const c = filas.filter((x) => x.puntaje && x.puntaje.porcentaje != null);
    return c.length ? c.reduce((s, x) => s + x.puntaje.porcentaje, 0) / c.length : null;
  }, [filas]);
  const personas = useMemo(() => new Set(filas.map((x) => sinTildes(x.nombre))).size, [filas]);

  const exportar = () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const pct = (x) => (x.puntaje && x.puntaje.porcentaje != null ? x.puntaje.porcentaje / 100 : '');
    let columnas;
    let datos;
    if (formId) {
      const f = porId[formId];
      columnas = [
        { clave: 'fecha', titulo: 'Fecha', ancho: 17, formato: 'dd/mm/yyyy hh:mm' },
        { clave: 'origen', titulo: 'Origen', ancho: 14 },
        ...f.preguntas.map((p) => ({ clave: p.id, titulo: p.texto, ancho: p.puntos > 0 ? 30 : 22 })),
        { clave: 'puntos', titulo: 'Puntos', ancho: 9, formato: '0.0' },
        { clave: 'maximo', titulo: 'Máximo', ancho: 9, formato: '0.0' },
        { clave: 'pct', titulo: 'Resultado', ancho: 11, formato: '0.0%' },
      ];
      datos = filas.map((x) => {
        const o = { fecha: x.r.fin ? new Date(x.r.fin) : '', origen: x.r.origen, puntos: x.puntaje?.obtenidos ?? '', maximo: x.puntaje?.maximo ?? '', pct: pct(x) };
        for (const p of f.preguntas) o[p.id] = textoRespuesta(p, x.r.respuestas[p.id]);
        return o;
      });
    } else {
      columnas = [
        { clave: 'nombre', titulo: 'Nombre', ancho: 30 },
        { clave: 'cap', titulo: 'Capacitación', ancho: 38 },
        { clave: 'fecha', titulo: 'Fecha', ancho: 17, formato: 'dd/mm/yyyy hh:mm' },
        { clave: 'proceso', titulo: 'Proceso', ancho: 20 },
        { clave: 'momento', titulo: 'Cuestionario', ancho: 16 },
        { clave: 'puntos', titulo: 'Puntos', ancho: 9, formato: '0.0' },
        { clave: 'maximo', titulo: 'Máximo', ancho: 9, formato: '0.0' },
        { clave: 'pct', titulo: 'Resultado', ancho: 11, formato: '0.0%' },
        { clave: 'origen', titulo: 'Origen', ancho: 14 },
      ];
      datos = filas.map((x) => ({
        nombre: x.nombre, cap: x.f.tituloBonito, fecha: x.r.fin ? new Date(x.r.fin) : '', proceso: x.proceso, momento: x.momento || '',
        puntos: x.puntaje?.obtenidos ?? '', maximo: x.puntaje?.maximo ?? '', pct: pct(x), origen: x.r.origen,
      }));
    }
    exportarTablaExcel({
      hoja: 'Respuestas',
      titulo: formId ? `Respuestas · ${porId[formId].tituloBonito}` : 'Respuestas de capacitaciones',
      archivo: `respuestas_${formId || 'todas'}_${hoy}.xlsx`,
      columnas,
      filas: datos,
    }).catch((e) => alert(`No se pudo exportar: ${e.message}`));
  };


  if (abierta) {
    return (
      <HojaRespuesta
        x={abierta}
        volver={() => { setAbierta(null); window.scrollTo({ top: 0 }); }}
        borrar={(id) => { borrar(id); setAbierta(null); }}
      />
    );
  }

  return (
    <>
      <section className="portada">
        <div>
          <p className="portada-pre">Resultados</p>
          <h1>Respuestas</h1>
          <p>Cada tarjeta es la respuesta de una persona. Ábrala para ver su hoja de respuestas.</p>
        </div>
        <div className="kpis">
          <div className="kpi"><span><strong>{filas.length}</strong> respuestas</span></div>
          <div className="kpi"><span><strong>{personas}</strong> personas</span></div>
          <div className="kpi"><span>Promedio <strong>{promedio == null ? '—' : `${fmt(promedio)} %`}</strong></span></div>
        </div>
      </section>

      <div className="filtros fila">
        <select className="entrada" value={formId} onChange={(e) => setFormId(e.target.value)}>
          <option value="">Todas las capacitaciones</option>
          {formularios.map((f) => <option key={f.id} value={f.id}>{f.tituloBonito}</option>)}
        </select>
        <select className="entrada corto" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Pre, test y post</option>
          <option value="pre">Pre evaluación</option>
          <option value="test">Test general</option>
          <option value="post">Post evaluación</option>
        </select>
        <label className="buscador">
          <Search size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o proceso…" />
        </label>
        <button className="btn" onClick={exportar} disabled={!filas.length}><FileSpreadsheet size={17} /> Exportar a Excel</button>
      </div>

      {!filas.length && <p className="vacio">No hay respuestas para este filtro.</p>}

      <div className="contenedores">
        {filas.map((x) => {
          const Icono = iconoDe(x.f.id);
          const aprobado = x.puntaje && x.puntaje.porcentaje >= 65;
          return (
            <div key={x.r.id} className="contenedor-caja">
            <button className="contenedor" onClick={() => { setAbierta(x); window.scrollTo({ top: 0 }); }}>
              <span className="contenedor-cab">
                <span className="avatar">{iniciales(x.nombre)}</span>
                <span className="contenedor-nombres">
                  <strong>{x.nombre}</strong>
                  <span className="contenedor-cap"><Icono size={14} /> {x.f.tituloBonito}</span>
                </span>
              </span>
              <span className="contenedor-pie">
                <span className="meta">{fechaCorta(x.r.fin)}</span>
                {x.momento && <span className="meta">{x.momento.replace(' evaluación', '')}</span>}
                {x.puntaje && (
                  <span className={aprobado ? 'etiqueta ok' : 'etiqueta mal'}>{fmt(x.puntaje.obtenidos)} / {fmt(x.puntaje.maximo)}</span>
                )}
              </span>
            </button>
            <BotonDescargar x={x} className="descargar-hover" />
            </div>
          );
        })}
      </div>
    </>
  );
}

function iniciales(nombre) {
  const p = nombre.split(' ').filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 2 ? p[2][0] : p[1]?.[0] || '')).toUpperCase() || '?';
}

/* ---------- Hoja de respuesta ---------- */
function HojaRespuesta({ x, volver, borrar }) {
  const { f, r, puntaje } = x;
  const Icono = iconoDe(f.id);
  const aprobado = puntaje && puntaje.porcentaje >= 65;
  const datos = f.preguntas.filter((p) => !(p.puntos > 0) && p.tipo !== 'matriz');
  const cuerpo = f.preguntas.filter((p) => p.puntos > 0 || p.tipo === 'matriz');

  return (
    <>
      <div className="hoja-barra">
        <button className="volver" onClick={volver}><ArrowLeft size={17} /> Todas las respuestas</button>
        <div className="hoja-barra-acc">
          <BotonDescargar x={x} className="btn primario" conTexto />
          {r.origen === 'Aplicativo' && (
            <button className="btn peligro" onClick={() => confirm('¿Eliminar esta respuesta?') && borrar(r.id)}>
              <Trash2 size={16} /> Eliminar
            </button>
          )}
        </div>
      </div>

      <article className="hoja hoja-resp">
        <header className="hr-cab">
          <img src="/logo.png" alt="BioSteel de Colombia" />
          <div>
            <p className="portada-pre">Hoja de respuesta</p>
            <h1><Icono size={22} /> {f.tituloBonito}</h1>
            {f.codigo && <p className="codigo">{f.codigo}{f.version ? ` · Versión ${f.version}` : ''}</p>}
          </div>
        </header>

        <section className="hr-persona">
          <div className="hr-dato principal"><UserRound size={18} /><span><small>Nombre y apellido</small><strong>{x.nombre}</strong></span></div>
          {x.proceso && <div className="hr-dato"><Building2 size={18} /><span><small>Proceso</small><strong>{x.proceso}</strong></span></div>}
          <div className="hr-dato"><CalendarDays size={18} /><span><small>Fecha</small><strong>{fechaCorta(r.fin)}</strong></span></div>
          {x.momento && <div className="hr-dato"><ClipboardCheck size={18} /><span><small>Cuestionario</small><strong>{x.momento}</strong></span></div>}
          {puntaje && (
            <div className={aprobado ? 'hr-puntaje ok' : 'hr-puntaje mal'}>
              <strong>{fmt(puntaje.obtenidos)}<small> / {fmt(puntaje.maximo)}</small></strong>
              <span>{fmt(puntaje.porcentaje)} % · {aprobado ? 'Aprobado' : 'Por mejorar'}</span>
            </div>
          )}
        </section>

        {datos.filter((p) => !/nombre y apellido|^proceso$|cuestionario deseas aplicar|cuestionario a verificar|^colaborador$/i.test(p.texto)).length > 0 && (
          <section className="hr-otros">
            {datos
              .filter((p) => !/nombre y apellido|^proceso$|cuestionario deseas aplicar|cuestionario a verificar|^colaborador$/i.test(p.texto))
              .map((p) => (
                <div key={p.id}><small>{p.texto}</small><strong>{textoRespuesta(p, r.respuestas[p.id]) || '—'}</strong></div>
              ))}
          </section>
        )}

        <ol className="hr-preguntas">
          {cuerpo.map((p) => {
            const est = puntaje?.detalle[p.id];
            const v = r.respuestas[p.id];
            return (
              <li key={p.id} className={`hr-preg ${est || ''}`}>
                <div className="hr-preg-cab">
                  <span className="hr-preg-txt">{p.texto}</span>
                  {est === 'ok' && <span className="hr-estado ok"><CircleCheck size={15} /> Correcta</span>}
                  {est === 'mal' && <span className="hr-estado mal"><CircleX size={15} /> Incorrecta</span>}
                  {est === 'manual' && <span className="hr-estado neutro"><CircleAlert size={15} /> Revisión manual</span>}
                  {est === 'sin-clave' && <span className="hr-estado neutro"><CircleAlert size={15} /> Sin clave</span>}
                  {p.puntos > 0 && <span className="pts">{fmt(est === 'ok' ? p.puntos : est === 'manual' ? (r.puntos?.[p.id] ?? 0) : 0)} / {fmt(p.puntos)} pts</span>}
                </div>

                {p.tipo === 'opcion' && (
                  <ul className="hr-opciones">
                    {p.opciones.map((o, i) => {
                      const elegida = v === o;
                      const correcta = p.correcta === i;
                      const cls = elegida && correcta ? 'elegida correcta' : elegida ? 'elegida erronea' : correcta && est === 'mal' ? 'correcta' : '';
                      return (
                        <li key={i} className={cls}>
                          <span className="marca-op" />
                          <span>{o}</span>
                          {elegida && <em>Su respuesta</em>}
                          {!elegida && correcta && est === 'mal' && <em>Respuesta correcta</em>}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {p.tipo === 'matriz' && (
                  <table className="hr-matriz">
                    <tbody>
                      {p.filas.map((fila, i) => (
                        <tr key={i}><td>{fila}</td><td><strong>{v?.[i] ?? '—'}</strong></td></tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {p.tipo === 'orden' && (
                  <ol className="hr-orden">{(Array.isArray(v) ? v : []).map((i) => <li key={i}>{p.opciones[i]}</li>)}</ol>
                )}

                {(p.tipo === 'texto' || p.tipo === 'correo') && <p className="hr-abierta">{v || '—'}</p>}
              </li>
            );
          })}
        </ol>

        {firmasDe(f) && (
          <section className="hr-firmas">
            <p>Responsables por la evaluación:</p>
            <div>
              {firmasDe(f).map((fi) => (
                <div key={fi.rol}><img className="firma-img" src={fi.img} alt={`Firma ${fi.rol}`} /><span className="hr-firma-linea" /><b>{fi.rol}</b></div>
              ))}
            </div>
          </section>
        )}

        <footer className="hr-pie">Origen: {r.origen} · Seguimiento de Capacitaciones — BioSteel de Colombia</footer>
      </article>
    </>
  );
}
