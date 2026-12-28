import { LogOut } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { exigirRol } from '@/api/sesionUsuario';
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
  const salir = async () => {
    await api.salir().catch(() => {});
    location.href = '/';
  };
  return (
    <button type="button" className="boton boton-texto" onClick={salir}>
      <LogOut size={20} aria-hidden="true" /> Cerrar sesión
    </button>
  );
}

export const FechaHoy = () => <span className="chico secundario">{formatearFechaDia(new Date())}</span>;

/** Reenvía las sesiones que quedaron en el equipo: al abrir la página, al volver la red o a mano. */
export function SesionesPendientes() {
  const [quedan, setQuedan] = useState(0);
  const [motivo, setMotivo] = useState<string | null>(null);
  const reenviar = async () => {
    const { quedan, error } = await reenviarPendientes();
    setQuedan(quedan);
    setMotivo(error ? mensajeDe(error) : null);
  };
  useEffect(() => {
    listarPendientes().then((lista) => (lista.length ? reenviar() : undefined)).catch(() => {});
    window.addEventListener('online', reenviar);
    return () => window.removeEventListener('online', reenviar);
  }, []);
  if (quedan === 0) return null;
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
