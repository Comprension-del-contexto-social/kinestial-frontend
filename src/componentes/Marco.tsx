import { LogOut } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { api, ErrorApi, mensajeDe } from '@/api/cliente';
import { autorDe, exigirRol, usuarioActual } from '@/api/sesionUsuario';
import { listarPendientes } from '@/captura/almacenLocal';
import { reenviarPendientes } from '@/captura/envio';
import { formatearFechaDia, iniciales } from '@/dominio/formato';
import type { Rol, Usuario } from '@/dominio/tipos';
import { Aviso } from './basicos';

/** Además de mostrar quién ingresó, saca de la página a quien no corresponde. */
export function TarjetaUsuario({ rol }: { rol: Rol }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  useEffect(() => {
    exigirRol(rol).then(setUsuario, () => {});
    // Al volver atrás, el navegador puede mostrar la página tal como quedó, aunque la sesión ya se cerró.
    const revisar = (evento: PageTransitionEvent) => evento.persisted && location.reload();
    window.addEventListener('pageshow', revisar);
    return () => window.removeEventListener('pageshow', revisar);
  }, [rol]);
  if (!usuario) return null;
  return (
    <>
      <span className="avatar" aria-hidden="true">{iniciales(usuario.nombre)}</span>
      <div>
        <div>{usuario.nombre}</div>
        <div className="chico secundario">{usuario.especialidad ?? 'Paciente'}</div>
      </div>
    </>
  );
}

export function Salir() {
  const [error, setError] = useState<string | null>(null);
  const salir = async () => {
    try {
      await api.salir();
    } catch (e) {
      // En un equipo compartido hay que saber que la sesión sigue abierta. Con un 401 ya estaba cerrada.
      if (!(e instanceof ErrorApi && e.estado === 401)) return setError(`La sesión no se cerró. ${mensajeDe(e)}`);
    }
    location.href = '/';
  };
  return (
    <>
      {error && <p role="alert" className="chico">{error}</p>}
      <button type="button" className="boton boton-texto" onClick={salir}>
        <LogOut size={20} aria-hidden="true" /> Cerrar sesión
      </button>
    </>
  );
}

export const FechaHoy = () => <span className="chico secundario">{formatearFechaDia(new Date())}</span>;

/** Reenvía las sesiones que quedaron en el equipo: al abrir la página, al volver la red o a mano. */
export function SesionesPendientes() {
  const [{ quedan, ajenas }, setCuenta] = useState({ quedan: 0, ajenas: 0 });
  const [motivo, setMotivo] = useState<string | null>(null);
  const reenviar = async () => {
    try {
      const { error, ...cuenta } = await reenviarPendientes(autorDe(await usuarioActual()));
      setCuenta(cuenta);
      setMotivo(error ? mensajeDe(error) : null);
    } catch (e) {
      // Sin saber quién ingresó no se puede enviar, pero hay que avisar que la medición sigue aquí.
      setCuenta({ quedan: (await listarPendientes()).length, ajenas: 0 });
      setMotivo(mensajeDe(e));
    }
  };
  useEffect(() => {
    listarPendientes().then((lista) => (lista.length ? reenviar() : undefined)).catch(() => {});
    const alVolver = () => void reenviar().catch(() => {});
    window.addEventListener('online', alVolver);
    return () => window.removeEventListener('online', alVolver);
  }, []);
  if (quedan === 0) {
    return ajenas > 0 ? (
      <Aviso>En este equipo hay mediciones de otro especialista sin enviar. Se enviarán cuando esa persona ingrese.</Aviso>
    ) : null;
  }
  return (
    <Aviso>
      <p>
        {quedan === 1 ? 'Hay 1 sesión pendiente de envío' : `Hay ${quedan} sesiones pendientes de envío`} en este
        equipo. {motivo}
      </p>
      <button type="button" className="boton boton-texto" onClick={reenviar}>Reintentar</button>
    </Aviso>
  );
}
