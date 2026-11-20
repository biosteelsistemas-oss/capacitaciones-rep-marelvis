import { useState } from 'react';
import { Search, ChevronRight, ClipboardList, Award, Layers } from 'lucide-react';
import { iconoDe, esCalificable, fmt, ORDEN_CATEGORIAS } from '../datos.js';

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Inicio({ formularios, abrir }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Todas');

  const categorias = ORDEN_CATEGORIAS.filter((c) => formularios.some((f) => f.categoria === c));
  const visibles = formularios.filter(
    (f) => (cat === 'Todas' || f.categoria === cat) && sinTildes(f.titulo).includes(sinTildes(q)),
  );
  const grupos = categorias.map((c) => [c, visibles.filter((f) => f.categoria === c)]).filter(([, l]) => l.length);
  const evaluaciones = formularios.filter(esCalificable).length;

  return (
    <>
      <section className="portada">
        <div>
          <p className="portada-pre">Seguimiento de Capacitaciones · Gestión Humana</p>
          <h1>Capacitaciones</h1>
          <p>Seleccione la capacitación y diligencie el formulario. Las evaluaciones se califican automáticamente al enviarlas.</p>
        </div>
        <div className="kpis">
          <div className="kpi"><ClipboardList size={20} /><span><strong>{formularios.length}</strong> formularios</span></div>
          <div className="kpi"><Award size={20} /><span><strong>{evaluaciones}</strong> evaluaciones</span></div>
          <div className="kpi"><Layers size={20} /><span><strong>{categorias.length}</strong> categorías</span></div>
        </div>
      </section>

      <div className="filtros">
        <label className="buscador">
          <Search size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar capacitación…" />
        </label>
        <div className="chips">
          {['Todas', ...categorias].map((c) => (
            <button key={c} className={cat === c ? 'chip activo' : 'chip'} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
      </div>

      {grupos.length === 0 && <p className="vacio">No hay capacitaciones que coincidan con la búsqueda.</p>}

      {grupos.map(([c, lista]) => (
        <section key={c} className="grupo">
          <h2>{c} <span>{lista.length}</span></h2>
          <div className="tarjetas">
            {lista.map((f) => {
              const Icono = iconoDe(f.id);
              const n = f.preguntas.filter((p) => p.puntos > 0).length;
              const total = f.preguntas.reduce((s, p) => s + (p.puntos || 0), 0);
              return (
                <button key={f.id} className="tarjeta" onClick={() => abrir(f.id)}>
                  <span className="tarjeta-icono"><Icono size={22} strokeWidth={1.8} /></span>
                  <span className="tarjeta-cuerpo">
                    <strong>{f.tituloBonito}</strong>
                    <small>
                      {f.codigo
                        ? `${f.codigo}${f.version ? ` · Versión ${f.version}` : ''}`
                        : `${n} preguntas · ${fmt(total)} puntos`}
                    </small>
                  </span>
                  <ChevronRight size={18} className="tarjeta-flecha" />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
