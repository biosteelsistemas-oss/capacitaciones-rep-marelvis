import { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Send, CircleCheck, CircleX, CircleAlert, RotateCcw,
  TrendingUp, TrendingDown, Minus, UserRound,
} from 'lucide-react';
import { iconoDe, esCalificable, fmt } from '../datos.js';
import { enviarRespuesta } from '../api.js';

const OTRO = '__otro__';
const ETAPAS = [
  { key: 'pre', titulo: 'Pre evaluación', corto: 'Pre', ayuda: 'Responda antes de iniciar la capacitación.' },
  { key: 'test', titulo: 'Test general', corto: 'Test general', ayuda: 'Evaluación intermedia durante la capacitación.' },
  { key: 'post', titulo: 'Post evaluación', corto: 'Post', ayuda: 'Responda al finalizar la capacitación.' },
];
const RE_MOMENTO = /cuestionario deseas aplicar/i;

/* ---------- Pre-guardado silencioso (en este navegador) ---------- */
const claveBorrador = (formId) => `bsc-cap-borrador-${formId}`;
function leerBorrador(formId) {
  try {
    const b = JSON.parse(localStorage.getItem(claveBorrador(formId)) || 'null');
    // se descarta pasados 30 días
    return b && Date.now() - (b.guardado || 0) < 30 * 24 * 60 * 60 * 1000 ? b : null;
  } catch {
    return null;
  }
}
function guardarBorrador(formId, datos) {
  try { localStorage.setItem(claveBorrador(formId), JSON.stringify({ ...datos, guardado: Date.now() })); } catch { /* sin almacenamiento */ }
}
function borrarBorrador(formId) {
  try { localStorage.removeItem(claveBorrador(formId)); } catch { /* sin almacenamiento */ }
}
const tieneContenido = (resp) => Object.values(resp || {}).some((g) => Object.values(g || {}).some((v) => typeof v === 'string' ? v.trim() : v && !Array.isArray(v)));

// Orden de partida intercalado (distinto al correcto) para que el colaborador tenga que ordenar
function ordenInicial(p) {
  const idx = p.opciones.map((_, i) => i);
  return [...idx.filter((i) => i % 2 === 1), ...idx.filter((i) => i % 2 === 0).reverse()];
}
function inicialesDe(preguntas) {
  const ini = {};
  for (const p of preguntas) if (p.tipo === 'orden') ini[p.id] = ordenInicial(p);
  return ini;
}

function validar(preguntas, valores) {
  const err = {};
  for (const p of preguntas) {
    const v = valores[p.id];
    if (p.tipo === 'matriz') {
      if (p.obligatoria && p.filas.some((_, i) => !v || v[i] === undefined)) err[p.id] = 'Responda todas las filas.';
    } else if (p.obligatoria && p.tipo !== 'orden' && (v === undefined || v === '')) {
      err[p.id] = 'Esta pregunta es obligatoria.';
    } else if (p.tipo === 'correo' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
      err[p.id] = 'Escriba un correo válido.';
    }
  }
  return err;
}

function limpiar(preguntas, valores) {
  const out = {};
  for (const p of preguntas) {
    const v = valores[p.id];
    if (v !== undefined && v !== '') out[p.id] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

export default function Formulario({ form, volver }) {
  const Icono = iconoDe(form.id);
  const calificable = esCalificable(form);
  const pMomento = form.preguntas.find((p) => RE_MOMENTO.test(p.texto));
  const conEtapas = Boolean(calificable && pMomento && pMomento.opciones.length >= 3);

  const pDatos = conEtapas ? form.preguntas.filter((p) => p !== pMomento && !(p.puntos > 0) && p.tipo !== 'matriz') : form.preguntas;
  const pEval = conEtapas ? form.preguntas.filter((p) => p !== pMomento && !pDatos.includes(p)) : [];
  const totalPuntos = form.preguntas.reduce((s, p) => s + (p.puntos || 0), 0);

  const estadoInicial = () => ({ datos: inicialesDe(pDatos), pre: inicialesDe(pEval), test: inicialesDe(pEval), post: inicialesDe(pEval) });
  const [borrador] = useState(() => leerBorrador(form.id));
  const [resp, setResp] = useState(() => (borrador?.resp ? { ...estadoInicial(), ...borrador.resp } : estadoInicial()));
  const [otros, setOtros] = useState(() => borrador?.otros || {});
  const [paso, setPaso] = useState(() => Math.min(borrador?.paso || 0, ETAPAS.length - 1));
  const [inicio, setInicio] = useState(() => borrador?.inicio || new Date().toISOString());
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState('');
  const [enviados, setEnviados] = useState(() => borrador?.enviados || {}); // etapa -> calificación (evita duplicar si hay que reintentar)
  const [resultado, setResultado] = useState(null);

  const poner = (grupo, id, v) => {
    setResp((r) => ({ ...r, [grupo]: { ...r[grupo], [id]: v } }));
    setErrores((e) => ({ ...e, [id]: undefined }));
  };
  const datosFinales = () => {
    const d = { ...resp.datos };
    for (const p of pDatos) if (d[p.id] === OTRO) d[p.id] = (otros[p.id] || '').trim();
    return d;
  };
  const irArriba = (err) => {
    const id = Object.keys(err)[0];
    document.getElementById(`q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Guarda el avance sin mostrar nada; se limpia al enviar
  useEffect(() => {
    if (resultado) return;
    if (tieneContenido(resp) || Object.keys(enviados).length) guardarBorrador(form.id, { resp, otros, paso, inicio, enviados });
  }, [form.id, resp, otros, paso, inicio, enviados, resultado]);

  const reiniciar = () => {
    borrarBorrador(form.id);
    setResp(estadoInicial());
    setOtros({});
    setPaso(0);
    setEnviados({});
    setResultado(null);
    setErrorEnvio('');
    setInicio(new Date().toISOString());
    window.scrollTo({ top: 0 });
  };

  /* ---------- Envío ---------- */
  const enviarSimple = async () => {
    const valores = datosFinales();
    const err = validar(pDatos, valores);
    setErrores(err);
    if (Object.keys(err).length) return irArriba(err);
    setEnviando(true);
    setErrorEnvio('');
    try {
      const { calificacion } = await enviarRespuesta(form.id, limpiar(pDatos, valores), inicio);
      borrarBorrador(form.id);
      setResultado({ simple: calificacion });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (er) {
      setErrorEnvio(`No se pudo enviar la respuesta: ${er.message}. Verifique su conexión e intente de nuevo.`);
    } finally {
      setEnviando(false);
    }
  };

  const siguiente = () => {
    const etapa = ETAPAS[paso];
    const err = {
      ...(paso === 0 ? validar(pDatos, datosFinales()) : {}),
      ...validar(pEval, resp[etapa.key]),
    };
    setErrores(err);
    if (Object.keys(err).length) return irArriba(err);
    setPaso(paso + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const enviarEtapas = async () => {
    const err = validar(pEval, resp.post);
    setErrores(err);
    if (Object.keys(err).length) return irArriba(err);
    setEnviando(true);
    setErrorEnvio('');
    const datos = limpiar(pDatos, datosFinales());
    const hechos = { ...enviados };
    try {
      for (const [i, etapa] of ETAPAS.entries()) {
        if (hechos[etapa.key]) continue;
        const respuestas = { ...datos, ...limpiar(pEval, resp[etapa.key]), [pMomento.id]: pMomento.opciones[i] };
        const { calificacion } = await enviarRespuesta(form.id, respuestas, inicio);
        hechos[etapa.key] = calificacion;
        setEnviados({ ...hechos });
      }
      borrarBorrador(form.id);
      setResultado({ etapas: hechos });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (er) {
      setErrorEnvio(`No se pudo enviar: ${er.message}. Pulse "Enviar respuesta" de nuevo; lo ya guardado no se duplica.`);
    } finally {
      setEnviando(false);
    }
  };

  /* ---------- Resultado ---------- */
  if (resultado) {
    return (
      <div className="hoja">
        <div className="resultado">
          <CircleCheck size={44} className="ok" strokeWidth={1.6} />
          <h2>{resultado.etapas ? 'Respuestas registradas' : 'Respuesta registrada'}</h2>
          <p>{form.tituloBonito}</p>
          {resultado.simple && <Resumen form={form} cal={resultado.simple} />}
          {resultado.etapas && <ResumenEtapas cals={resultado.etapas} />}
          <div className="acciones">
            <button className="btn" onClick={volver}><ArrowLeft size={17} /> Volver a capacitaciones</button>
            <button className="btn primario" onClick={reiniciar}><RotateCcw size={17} /> Nueva respuesta</button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Formulario ---------- */
  const etapa = conEtapas ? ETAPAS[paso] : null;
  const grupoEval = etapa?.key;
  const nombre = conEtapas ? Object.entries(resp.datos).find(([id]) => /nombre/i.test(pDatos.find((p) => p.id === id)?.texto || ''))?.[1] : '';
  const visibles = conEtapas ? (paso === 0 ? [...pDatos, ...pEval] : pEval) : pDatos;

  let n = 0;
  return (
    <form
      className="hoja"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!conEtapas) enviarSimple();
        else if (paso < ETAPAS.length - 1) siguiente();
        else enviarEtapas();
      }}
    >
      <button type="button" className="volver" onClick={volver}><ArrowLeft size={17} /> Capacitaciones</button>
      <div className="hoja-cabecera">
        <span className="tarjeta-icono grande"><Icono size={28} strokeWidth={1.7} /></span>
        <div>
          <h1>{form.tituloBonito}</h1>
          <p>
            {form.codigo && <span className="codigo">{form.codigo}{form.version ? ` · Versión ${form.version}` : ''}</span>}
            {calificable && <span>Total: {fmt(totalPuntos)} puntos por evaluación</span>}
          </p>
          {form.id.startsWith('verificacion') && <p className="escala">Sistema de puntuación — Eficaz: 65 a 100 · Ineficaz: 0 a 64,9</p>}
        </div>
      </div>

      {conEtapas && (
        <>
          <ol className="pasos">
            {ETAPAS.map((e, i) => (
              <li key={e.key} className={i === paso ? 'actual' : i < paso ? 'hecho' : ''}>
                <span className="paso-num">{i < paso ? <CircleCheck size={16} /> : i + 1}</span>
                <span className="paso-txt">{e.titulo}</span>
              </li>
            ))}
          </ol>
          <div className="etapa-cab">
            <strong>{etapa.titulo}</strong>
            <span>{etapa.ayuda}</span>
            {paso > 0 && nombre && <span className="etapa-quien"><UserRound size={15} /> {nombre}</span>}
          </div>
        </>
      )}
      <p className="obligatorio-nota"><span className="ast">*</span> Obligatorio</p>

      <div key={grupoEval || 'simple'}>
        {visibles.map((p) => {
          n++;
          const grupo = conEtapas && pEval.includes(p) ? grupoEval : 'datos';
          const esPrimeraEval = conEtapas && paso === 0 && p === pEval[0];
          return (
            <div key={p.id}>
              {esPrimeraEval && (
                <div className="seccion"><strong>{etapa.titulo}</strong><span>Preguntas de la evaluación</span></div>
              )}
              {p.seccion && !conEtapas && (
                <div className="seccion">
                  <strong>{p.seccion.nombre}</strong>
                  {p.seccion.descripcion && <span>{p.seccion.descripcion}</span>}
                </div>
              )}
              <fieldset id={`q-${p.id}`} className={errores[p.id] ? 'pregunta con-error' : 'pregunta'}>
                <legend>
                  <span className="num">{n}.</span> {p.texto}
                  {p.obligatoria && <span className="ast"> *</span>}
                  {p.puntos > 0 && <span className="pts">({fmt(p.puntos)} puntos)</span>}
                </legend>
                <Campo
                  p={p}
                  nombre={`${grupo}-${p.id}`}
                  valor={resp[grupo][p.id]}
                  poner={(v) => poner(grupo, p.id, v)}
                  otro={otros[p.id] || ''}
                  setOtro={(v) => setOtros((o) => ({ ...o, [p.id]: v }))}
                />
                {errores[p.id] && <p className="error">{errores[p.id]}</p>}
              </fieldset>
            </div>
          );
        })}
      </div>

      <div className="enviar">
        {errorEnvio && <p className="error" style={{ marginRight: 'auto' }}>{errorEnvio}</p>}
        {conEtapas && paso > 0 && (
          <button type="button" className="btn" disabled={enviando} onClick={() => { setPaso(paso - 1); setErrores({}); window.scrollTo({ top: 0 }); }}>
            <ArrowLeft size={17} /> Anterior
          </button>
        )}
        {conEtapas && paso < ETAPAS.length - 1 ? (
          <button type="submit" className="btn primario">Siguiente <ArrowRight size={17} /></button>
        ) : (
          <button type="submit" className="btn primario" disabled={enviando}>
            <Send size={17} /> {enviando ? 'Enviando…' : conEtapas ? 'Enviar respuesta' : 'Enviar'}
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------- Resúmenes de resultado ---------- */
function Resumen({ form, cal }) {
  const eficaz = cal.porcentaje >= 65;
  return (
    <>
      <div className="puntaje">
        <strong>{fmt(cal.obtenidos)}</strong>
        <span>de {fmt(cal.maximo)} puntos</span>
      </div>
      <span className={eficaz ? 'etiqueta ok' : 'etiqueta mal'}>{fmt(cal.porcentaje)} % · {eficaz ? 'Aprobado' : 'Por mejorar'}</span>
      {(cal.sinClave > 0 || cal.manual > 0) && (
        <p className="nota">
          {cal.manual > 0 && `${cal.manual} pregunta(s) abiertas requieren revisión manual. `}
          {cal.sinClave > 0 && `${cal.sinClave} pregunta(s) aún no tienen clave de respuesta.`}
        </p>
      )}
      <ul className="revision">
        {form.preguntas.filter((p) => cal.detalle[p.id]).map((p) => (
          <li key={p.id}>
            {cal.detalle[p.id] === 'ok' && <CircleCheck size={17} className="ok" />}
            {cal.detalle[p.id] === 'mal' && <CircleX size={17} className="mal" />}
            {(cal.detalle[p.id] === 'manual' || cal.detalle[p.id] === 'sin-clave') && <CircleAlert size={17} className="neutro" />}
            <span>{p.texto}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function ResumenEtapas({ cals }) {
  const pre = cals.pre?.porcentaje;
  const post = cals.post?.porcentaje;
  const mejora = pre != null && post != null ? post - pre : null;
  const IconoM = mejora > 0 ? TrendingUp : mejora < 0 ? TrendingDown : Minus;
  return (
    <>
      <div className="etapas-res">
        {ETAPAS.map((e) => {
          const c = cals[e.key];
          const ok = c && c.porcentaje >= 65;
          return (
            <div key={e.key} className="etapa-res">
              <small>{e.titulo}</small>
              <strong className={ok ? 'ok' : 'mal'}>{c ? `${fmt(c.porcentaje)} %` : '—'}</strong>
              <span>{c ? `${fmt(c.obtenidos)} de ${fmt(c.maximo)} pts` : ''}</span>
            </div>
          );
        })}
      </div>
      {mejora != null && (
        <span className={`mejora grande ${mejora > 0 ? 'sube' : mejora < 0 ? 'baja' : 'neutra'}`}>
          <IconoM size={18} /> Mejora de la pre a la post: {mejora > 0 ? '+' : ''}{fmt(mejora)} puntos porcentuales
        </span>
      )}
      {post != null && (
        <span className={post >= 65 ? 'etiqueta ok' : 'etiqueta mal'}>Eficacia: {post >= 65 ? 'Eficaz' : 'Ineficaz'} ({fmt(post)} %)</span>
      )}
    </>
  );
}

function Campo({ p, nombre, valor, poner, otro, setOtro }) {
  if (p.tipo === 'texto' || p.tipo === 'correo') {
    return (
      <input
        className="entrada"
        type={p.tipo === 'correo' ? 'email' : 'text'}
        value={valor || ''}
        onChange={(e) => poner(e.target.value)}
        placeholder="Escriba su respuesta"
        autoComplete="off"
      />
    );
  }

  if (p.tipo === 'opcion' && (p.catalogo || p.opciones.length > 8)) {
    return (
      <>
        <select className="entrada" value={valor || ''} onChange={(e) => poner(e.target.value || undefined)}>
          <option value="">Selecciona la respuesta</option>
          {p.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
          {p.permiteOtro && <option value={OTRO}>Otro…</option>}
        </select>
        {valor === OTRO && (
          <input className="entrada" style={{ marginTop: 8 }} value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="Escriba cuál" />
        )}
      </>
    );
  }

  if (p.tipo === 'opcion') {
    return (
      <div className="opciones">
        {p.opciones.map((o) => (
          <label key={o} className={valor === o ? 'opcion marcada' : 'opcion'}>
            <input type="radio" name={nombre} checked={valor === o} onChange={() => poner(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
    );
  }

  if (p.tipo === 'matriz') {
    const v = valor || {};
    return (
      <div className="matriz">
        <table>
          <thead>
            <tr>
              <th />
              {p.opciones.map((o) => <th key={o}>{o}</th>)}
            </tr>
          </thead>
          <tbody>
            {p.filas.map((fila, i) => (
              <tr key={i}>
                <td className="fila-txt">{fila}</td>
                {p.opciones.map((o) => (
                  <td key={o} data-op={o}>
                    <input
                      type="radio"
                      name={`${nombre}-${i}`}
                      aria-label={`${fila}: ${o}`}
                      checked={v[i] === o}
                      onChange={() => poner({ ...v, [i]: o })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (p.tipo === 'orden') {
    const orden = valor || p.opciones.map((_, i) => i);
    const mover = (i, d) => {
      const nuevo = [...orden];
      [nuevo[i], nuevo[i + d]] = [nuevo[i + d], nuevo[i]];
      poner(nuevo);
    };
    return (
      <ol className="orden">
        {orden.map((idx, i) => (
          <li key={idx}>
            <span className="pos">{i + 1}</span>
            <span className="orden-txt">{p.opciones[idx]}</span>
            <button type="button" className="icono-btn" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir"><ArrowUp size={16} /></button>
            <button type="button" className="icono-btn" disabled={i === orden.length - 1} onClick={() => mover(i, 1)} aria-label="Bajar"><ArrowDown size={16} /></button>
          </li>
        ))}
      </ol>
    );
  }
  return null;
}
