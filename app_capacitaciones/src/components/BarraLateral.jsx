import { GraduationCap, ListChecks, Lock, LogOut, Gauge } from 'lucide-react';

export default function BarraLateral({ formularios, vista, ir, desbloqueado, bloquear }) {
  const enCapacitaciones = vista.nombre === 'inicio' || vista.nombre === 'formulario';

  return (
    <aside className="lateral">
      <button className="lateral-marca" onClick={() => ir('inicio')} aria-label="Ir al inicio">
        <img src="/logo.png" alt="BioSteel de Colombia" />
        <span className="nombre-app">Seguimiento de<b>Capacitaciones</b></span>
      </button>

      <nav className="lateral-nav">
        <button className={enCapacitaciones ? 'item grande activo' : 'item grande'} onClick={() => ir('inicio')}>
          <GraduationCap size={20} /> <span>Capacitaciones</span>
          <em className="cuenta">{formularios.length}</em>
        </button>
        <button className={vista.nombre === 'eficacia' ? 'item grande activo' : 'item grande'} onClick={() => ir('eficacia')}>
          <Gauge size={20} /> <span>Verificación / Eficacia</span>
          {!desbloqueado && <Lock size={15} className="candado" />}
        </button>
      </nav>

      <div className="bloque-abajo">
        <button className={vista.nombre === 'respuestas' ? 'item grande activo' : 'item grande'} onClick={() => ir('respuestas')}>
          <ListChecks size={20} /> <span>Respuestas</span>
          {!desbloqueado && <Lock size={15} className="candado" />}
        </button>
        {desbloqueado && (
          <button className="item tenue" onClick={bloquear}>
            <LogOut size={16} /> <span>Cerrar acceso</span>
          </button>
        )}
      </div>
    </aside>
  );
}
