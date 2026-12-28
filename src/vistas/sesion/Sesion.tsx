import { useState } from 'preact/hooks';
import { api } from '@/api/cliente';
import { CAMARA_SIMULADA, useInstrumentos } from '@/captura/useInstrumentos';
import { Aviso, Espera } from '@/componentes/basicos';
import { parametro, useCarga } from '@/componentes/useCarga';
import type { Ficha } from '@/dominio/tipos';
import { EnVivo } from './EnVivo';
import { Preparacion, type ConfiguracionSesion } from './Preparacion';

function Medicion({ ficha }: { ficha: Ficha }) {
  const instrumentos = useInstrumentos(ficha);
  const [configuracion, setConfiguracion] = useState<ConfiguracionSesion | null>(null);
  return (
    <>
      {CAMARA_SIMULADA && <Aviso>Cámara simulada: el movimiento es generado y no corresponde a una persona.</Aviso>}
      {configuracion ? (
        <EnVivo ficha={ficha} configuracion={configuracion} instrumentos={instrumentos} alVolver={() => setConfiguracion(null)} />
      ) : (
        <Preparacion ficha={ficha} instrumentos={instrumentos} alIniciar={setConfiguracion} />
      )}
    </>
  );
}

/** P-06 y P-07 son una sola página: cambiar de página cerraría la cámara y borraría la calibración. */
export default function Sesion() {
  const id = parametro('id');
  const { datos: ficha, error, recargar } = useCarga(async () => {
    const ficha = await api.ficha(id);
    if (!ficha.consentimientoVigente) location.replace(`/paciente/consentimiento?id=${id}`);
    return ficha;
  });
  if (!ficha?.consentimientoVigente) return <Espera error={error} reintentar={recargar} />;
  return <Medicion ficha={ficha} />;
}
