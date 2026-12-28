import { useState } from 'preact/hooks';
import { api } from '@/api/cliente';
import { autorDe, usuarioActual } from '@/api/sesionUsuario';
import { CAMARA_SIMULADA, useInstrumentos } from '@/captura/useInstrumentos';
import { Aviso, Espera } from '@/componentes/basicos';
import { parametro, useCarga } from '@/componentes/useCarga';
import type { Ficha } from '@/dominio/tipos';
import { EnVivo } from './EnVivo';
import { Preparacion, type ConfiguracionSesion } from './Preparacion';

function Medicion({ ficha, autor }: { ficha: Ficha; autor: string }) {
  const instrumentos = useInstrumentos(ficha);
  const [configuracion, setConfiguracion] = useState<ConfiguracionSesion | null>(null);
  return (
    <>
      {CAMARA_SIMULADA && <Aviso>Cámara simulada: el movimiento es generado y no corresponde a una persona.</Aviso>}
      {configuracion ? (
        <EnVivo ficha={ficha} autor={autor} configuracion={configuracion} instrumentos={instrumentos} alVolver={() => setConfiguracion(null)} />
      ) : (
        <Preparacion ficha={ficha} instrumentos={instrumentos} alIniciar={setConfiguracion} />
      )}
    </>
  );
}

/** P-06 y P-07 son una sola página: cambiar de página cerraría la cámara y borraría la calibración. */
export default function Sesion() {
  const id = parametro('id');
  const { datos, error, recargar } = useCarga(async () => {
    const [ficha, usuario] = await Promise.all([api.ficha(id), usuarioActual()]);
    if (!ficha.consentimientoVigente) location.replace(`/paciente/consentimiento?id=${id}`);
    return { ficha, autor: autorDe(usuario) };
  });
  if (!datos?.ficha.consentimientoVigente) return <Espera error={error} reintentar={recargar} />;
  return <Medicion {...datos} />;
}
