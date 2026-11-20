import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu } from 'lucide-react';
import { construirFormularios, aplicarClaves } from './datos.js';
import { tokenGuardado, cerrarSesion, listarRespuestas, eliminarRespuesta } from './api.js';
import BarraLateral from './components/BarraLateral.jsx';
import Inicio from './components/Inicio.jsx';
import Formulario from './components/Formulario.jsx';
import Respuestas from './components/Respuestas.jsx';
import Acceso from './components/Acceso.jsx';
import Eficacia from './components/Eficacia.jsx';

export default function App() {
  const [vista, setVista] = useState({ nombre: 'inicio' });
  const [desbloqueado, setDesbloqueado] = useState(() => Boolean(tokenGuardado()));
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [datos, setDatos] = useState(null); // { respuestas, claves }
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const formularios = useMemo(() => construirFormularios(), []);
  const formsConClaves = useMemo(
    () => (datos ? formularios.map((f) => aplicarClaves(f, datos.claves)) : formularios),
    [formularios, datos],
  );

  const ir = (nombre, extra = {}) => {
    setVista({ nombre, ...extra });
    setMenuAbierto(false);
    window.scrollTo({ top: 0 });
  };

  const bloquear = useCallback(() => {
    cerrarSesion();
    setDesbloqueado(false);
    setDatos(null);
  }, []);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setDatos(await listarRespuestas());
    } catch (e) {
      if (e.status === 401) bloquear();
      else setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [bloquear]);

  useEffect(() => {
    if ((vista.nombre === 'respuestas' || vista.nombre === 'eficacia') && desbloqueado) cargar();
  }, [vista.nombre, desbloqueado, cargar]);

  const borrar = async (id) => {
    try {
      await eliminarRespuesta(id);
      setDatos((d) => ({ ...d, respuestas: d.respuestas.filter((r) => r.id !== id) }));
    } catch (e) {
      alert(`No se pudo eliminar: ${e.message}`);
    }
  };

  const form = vista.formId && formularios.find((f) => f.id === vista.formId);

  return (
    <div className={menuAbierto ? 'app menu-abierto' : 'app'}>
      <BarraLateral
        formularios={formularios}
        vista={vista}
        ir={ir}
        desbloqueado={desbloqueado}
        bloquear={() => { bloquear(); ir('inicio'); }}
      />
      <div className="velo" onClick={() => setMenuAbierto(false)} />

      <div className="principal">
        <header className="barra-movil">
          <button className="icono-btn" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú"><Menu size={20} /></button>
          <img src="/logo.png" alt="BioSteel de Colombia" />
          <strong>Seguimiento de Capacitaciones</strong>
        </header>

        <main className="contenido">
          {vista.nombre === 'inicio' && (
            <Inicio formularios={formularios} abrir={(id) => ir('formulario', { formId: id })} />
          )}
          {vista.nombre === 'formulario' && form && (
            <Formulario key={form.id} form={form} volver={() => ir('inicio')} />
          )}
          {(vista.nombre === 'respuestas' || vista.nombre === 'eficacia') && !desbloqueado && (
            <Acceso desbloquear={() => setDesbloqueado(true)} titulo={vista.nombre === 'eficacia' ? 'Verificación / Eficacia' : 'Respuestas'} />
          )}
          {(vista.nombre === 'respuestas' || vista.nombre === 'eficacia') && desbloqueado && (
            datos ? (
              vista.nombre === 'respuestas'
                ? <Respuestas formularios={formsConClaves} respuestas={datos.respuestas} borrar={borrar} />
                : <Eficacia formularios={formsConClaves} respuestas={datos.respuestas} />
            ) : (
              <div className="cargando">
                {error ? <><p className="error">{error}</p><button className="btn" onClick={cargar}>Reintentar</button></> : cargando ? 'Cargando respuestas…' : null}
              </div>
            )
          )}
        </main>

        <footer className="pie">Seguimiento de Capacitaciones · BioSteel de Colombia · Gestión Humana</footer>
      </div>
    </div>
  );
}
