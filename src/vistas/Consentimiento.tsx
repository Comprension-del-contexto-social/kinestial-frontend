import { useState, type SubmitEvent } from 'react';
import { api, mensajeDe } from '@/api/cliente';
import { Aviso, Espera } from '@/componentes/basicos';
import { CamposConsentimiento, consentimientoVacio, paraEnviar, rutTerceroValido } from '@/componentes/CamposConsentimiento';
import { parametro, useCarga } from '@/componentes/useCarga';
import { nombreArticulacion } from '@/dominio/formato';

/** P-05. Explica el bloqueo y permite resolverlo en la misma pantalla. */
export default function Consentimiento() {
  const id = parametro('id');
  const { datos: ficha, error: errorCarga, recargar } = useCarga(() => api.ficha(id));
  const [datos, setDatos] = useState(consentimientoVacio);
  const [error, setError] = useState<string | null>(null);
  if (!ficha) return <Espera error={errorCarga} reintentar={recargar} />;

  const registrar = async (evento: SubmitEvent) => {
    evento.preventDefault();
    if (!rutTerceroValido(datos)) return setError('Revisa el RUT del tercero.');
    try {
      await api.registrarConsentimiento(id, paraEnviar(datos));
      location.href = `/sesion?id=${id}`;
    } catch (e) {
      setError(mensajeDe(e));
    }
  };

  return (
    <>
      <div>
        <h1>{ficha.nombre}</h1>
        <p className="secundario">{nombreArticulacion(ficha)}</p>
      </div>
      {ficha.consentimientoVigente ? (
        <section className="tarjeta pila">
          <p>La ficha ya tiene un consentimiento vigente.</p>
          <div><a className="boton boton-primario" href={`/sesion?id=${id}`}>Preparar sesión</a></div>
        </section>
      ) : (
        <form className="pila" onSubmit={registrar}>
          <Aviso>No es posible iniciar una medición: falta registrar el consentimiento informado.</Aviso>
          <section className="tarjeta pila-media">
            <h2>Consentimiento informado</h2>
            <CamposConsentimiento datos={datos} alCambiar={setDatos} />
          </section>
          {error && <Aviso>{error}</Aviso>}
          <div className="fila">
            <button className="boton boton-primario">Registrar consentimiento</button>
            <a className="boton" href="/pacientes">Volver a Pacientes</a>
          </div>
        </form>
      )}
    </>
  );
}
