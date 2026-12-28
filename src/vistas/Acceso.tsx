import { useEffect, useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { INICIO, usuarioActual } from '@/api/sesionUsuario';
import { Aviso, Campo } from '@/componentes/basicos';
import { formatearRut, normalizarRut } from '@/dominio/rut';

/** P-01. Un solo acceso: el rol lo decide la cuenta, no la persona. */
export default function Acceso() {
  const [rut, setRut] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Si ya hay una sesión abierta no se pide ingresar otra vez. Esta consulta además deja la cookie
  // con el token CSRF que necesita el formulario.
  useEffect(() => {
    usuarioActual().then(({ rol }) => location.replace(INICIO[rol]), () => {});
  }, []);

  const ingresar = async (evento: SubmitEvent) => {
    evento.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const { rol } = await api.ingresar(normalizarRut(rut), contrasena);
      location.href = INICIO[rol];
    } catch (e) {
      setError(mensajeDe(e));
      setEnviando(false);
    }
  };

  return (
    <form className="pila" onSubmit={ingresar}>
      <div className="pila-corta">
        <h1>Qué bueno verte</h1>
        <p className="secundario">Ingresa con tu RUT y contraseña.</p>
      </div>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="RUT" ayuda="Por ejemplo, 12.345.678-5">
        <input required autoComplete="username" value={rut} onInput={(e) => setRut(e.currentTarget.value)} onBlur={() => setRut(formatearRut(rut))} />
      </Campo>
      <Campo etiqueta="Contraseña">
        <input required type="password" autoComplete="current-password" value={contrasena} onInput={(e) => setContrasena(e.currentTarget.value)} />
      </Campo>
      <button className="boton boton-primario" disabled={enviando}>Ingresar</button>
      <a className="boton" href="/activar">Activar mi cuenta</a>
      <details>
        <summary className="opcion">¿Problemas para ingresar?</summary>
        <p className="secundario">
          Si olvidaste tu contraseña, pide a tu especialista que restablezca tu acceso. Te entregará una credencial para
          crear otra en "Activar mi cuenta". Si eres especialista, contacta a tu institución.
        </p>
      </details>
    </form>
  );
}
