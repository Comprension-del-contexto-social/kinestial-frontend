import { useEffect, useState } from 'preact/hooks';
import { api, ErrorApi, mensajeDe } from '@/api/cliente';
import { usuarioActual } from '@/api/sesionUsuario';
import { Aviso, Campo } from '@/componentes/basicos';
import { esRutValido, formatearRut, normalizarRut } from '@/dominio/rut';

/** Los mismos requisitos que comprueba el backend. */
const REQUISITOS =
  'Debe contener al menos 8 caracteres, con 4 letras o números distintos. ' +
  'No puede incluir tu RUT ni ser solo una palabra o secuencia común, aunque termine en números, como "contraseña1" o "12345678".';

/** P-02. Tres pasos: credencial, contraseña y confirmación. */
export default function Activacion() {
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [rut, setRut] = useState('');
  const [credencial, setCredencial] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Deja la cookie con el token CSRF. Aquí lo normal es que no haya sesión.
  useEffect(() => void usuarioActual().catch(() => {}), []);

  const verificarRut = (evento: SubmitEvent) => {
    evento.preventDefault();
    if (!esRutValido(rut)) return setError('Revisa el RUT: el dígito verificador no coincide.');
    setError(null);
    setPaso(2);
  };

  const activar = async (evento: SubmitEvent) => {
    evento.preventDefault();
    if (contrasena !== repetida) return setError('Las contraseñas no coinciden.');
    try {
      await api.activar(normalizarRut(rut), credencial.trim(), contrasena);
      setError(null);
      setPaso(3);
    } catch (e) {
      // La contraseña no se aceptó: la credencial sigue sirviendo y basta con elegir otra.
      if (e instanceof ErrorApi && e.codigo === 'DATOS_INVALIDOS') return setError(e.message);
      setError(`${mensajeDe(e)} Revisa los datos o pide una credencial nueva a tu especialista.`);
      setPaso(1);
    }
  };

  if (paso === 3) {
    return (
      <div className="pila">
        <h1>Tu cuenta está activa</h1>
        <p>Desde ahora ingresas con tu RUT y la contraseña que creaste.</p>
        <a className="boton boton-primario" href="/">Ir a ingresar</a>
      </div>
    );
  }

  return (
    <form className="pila" onSubmit={paso === 1 ? verificarRut : activar}>
      <div className="pila-corta">
        <p className="secundario">Paso {paso} de 2</p>
        <h1>{paso === 1 ? 'Activa tu cuenta' : 'Crea tu contraseña'}</h1>
        {paso === 1 && <p className="secundario">Úsalo también si olvidaste tu contraseña y te dieron otra credencial.</p>}
      </div>
      {error && <Aviso>{error}</Aviso>}
      {paso === 1 ? (
        <>
          <Campo etiqueta="RUT" ayuda="Por ejemplo, 12.345.678-5">
            <input required autoComplete="username" value={rut} onInput={(e) => setRut(e.currentTarget.value)} onBlur={() => setRut(formatearRut(rut))} />
          </Campo>
          <Campo etiqueta="Credencial" ayuda="Es el código que te entregó tu especialista. Se usa una sola vez.">
            <input required autoComplete="off" autoCapitalize="none" spellcheck={false} value={credencial} onInput={(e) => setCredencial(e.currentTarget.value)} />
          </Campo>
          <button className="boton boton-primario">Continuar</button>
        </>
      ) : (
        <>
          <Campo etiqueta="Contraseña" ayuda={REQUISITOS}>
            <input required type="password" minLength={8} autoComplete="new-password" value={contrasena} onInput={(e) => setContrasena(e.currentTarget.value)} />
          </Campo>
          <Campo etiqueta="Confirma tu contraseña">
            <input required type="password" autoComplete="new-password" value={repetida} onInput={(e) => setRepetida(e.currentTarget.value)} />
          </Campo>
          <button className="boton boton-primario">Activar mi cuenta</button>
        </>
      )}
      <a href="/">Volver a ingresar</a>
    </form>
  );
}
