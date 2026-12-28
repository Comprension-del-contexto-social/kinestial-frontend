import { useState } from 'preact/hooks';
import { api } from '@/api/cliente';
import { autorDe, usuarioActual } from '@/api/sesionUsuario';
import { CAMARA_SIMULADA, useInstrumentos } from '@/captura/useInstrumentos';
import { Aviso, Espera } from '@/componentes/basicos';
import { parametro, useCarga } from '@/componentes/useCarga';
import type { Ficha } from '@/dominio/tipos';
import { EnVivo } from './EnVivo';
import { Preparacion, type ConfiguracionSesion } from './Preparacion';

function Medicion({ ficha: inicial, autor }: { ficha: Ficha; autor: string }) {
  const instrumentos = useInstrumentos(inicial);
  const [ficha, setFicha] = useState(inicial);
  const [configuracion, setConfiguracion] = useState<ConfiguracionSesion | null>(null);
  const [midiendo, setMidiendo] = useState(false);

  const iniciar = (nueva: ConfiguracionSesion) => {
    // El rango ya quedó guardado: si se vuelve a P-06, hay que comparar contra este y no contra el inicial.
    setFicha({ ...ficha, configuracion: { ...ficha.configuracion, rangoObjetivo: nueva.rango } });
    setConfiguracion(nueva);
    setMidiendo(true);
  };
  return (
    <>
      {CAMARA_SIMULADA && <Aviso>Cámara simulada: el movimiento es generado y no corresponde a una persona.</Aviso>}
      {configuracion && midiendo ? (
        <EnVivo ficha={ficha} autor={autor} configuracion={configuracion} instrumentos={instrumentos} alVolver={() => setMidiendo(false)} />
      ) : (
        <Preparacion ficha={ficha} instrumentos={instrumentos} previa={configuracion} alIniciar={iniciar} />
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
