import { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';
import { iniciarSesion } from '../api.js';

export default function Acceso({ desbloquear, titulo = 'Respuestas' }) {
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e) => {
    e.preventDefault();
    if (!clave.trim()) return;
    setEnviando(true);
    try {
      await iniciarSesion(clave);
      desbloquear();
    } catch (err) {
      setError(err.status === 401 ? 'Clave incorrecta.' : `No se pudo validar la clave (${err.message}).`);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="acceso" onSubmit={entrar}>
      <span className="acceso-icono"><Lock size={26} strokeWidth={1.7} /></span>
      <h1>{titulo}</h1>
      <p>Esta sección es de uso exclusivo de Gestión Humana. Ingrese la clave para continuar.</p>
      <label className="acceso-campo">
        <input
          type={ver ? 'text' : 'password'}
          value={clave}
          onChange={(e) => { setClave(e.target.value); setError(''); }}
          placeholder="Clave de acceso"
          autoFocus
          autoComplete="off"
        />
        <button type="button" className="ver" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'}>
          {ver ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="btn primario ancho" disabled={enviando}>{enviando ? 'Validando…' : 'Ingresar'}</button>
    </form>
  );
}
