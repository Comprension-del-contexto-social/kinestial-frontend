import { useRef, useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { Aviso, ChipVariacion, Espera, ListaTramos, ValorConIncertidumbre } from '@/componentes/basicos';
import { GraficoEvolucion } from '@/componentes/GraficoEvolucion';
import { Reproductor } from '@/componentes/Reproductor';
import { Firma } from '@/componentes/TarjetaConclusion';
import { useCarga } from '@/componentes/useCarga';
import { formatearFecha, formatearRango } from '@/dominio/formato';
import type { ResumenSesion } from '@/dominio/tipos';

/** P-12 */
export default function Progreso() {
  const { datos, error, recargar } = useCarga(async () => {
    const historial = await api.miHistorial();
    // La API entrega de la más reciente a la más antigua, y el gráfico avanza en el tiempo.
    return { ...historial, enOrden: [...historial.sesiones].reverse() };
  });
  const [abierta, setAbierta] = useState<ResumenSesion | null>(null);
  /** La última que se pidió: una respuesta atrasada no debe reemplazarla. */
  const pedida = useRef('');
  const [errorSesion, setErrorSesion] = useState<string | null>(null);
  if (!datos) return <Espera error={error} reintentar={recargar} />;
  const { sesiones, enOrden, conclusiones, rangoObjetivo } = datos;

  const abrir = (id: string) => {
    const cerrar = abierta?.id === id;
    pedida.current = cerrar ? '' : id;
    setErrorSesion(null);
    if (cerrar) return setAbierta(null);
    api.miSesion(id).then(
      (sesion) => pedida.current === id && setAbierta(sesion),
      (e) => pedida.current === id && setErrorSesion(mensajeDe(e)),
    );
  };

  return (
    <>
      <h1>Mi progreso</h1>
      <section className="tarjeta pila">
        <h2>Ángulo máximo por sesión</h2>
        {sesiones.length === 0 && <p>Aún no hay mediciones. Aparecerán aquí después de tu primera sesión.</p>}
        {sesiones.length > 0 && (
          <p>
            {rangoObjetivo && `Rango objetivo: ${formatearRango(rangoObjetivo)}. `}
            Última medición: <ValorConIncertidumbre medicion={sesiones[0].anguloMaximo} />
          </p>
        )}
        {enOrden.length > 1 && <GraficoEvolucion puntos={enOrden} rango={rangoObjetivo} />}
      </section>
      {sesiones.length > 0 && (
        <section className="tarjeta pila">
          <h2>Mis sesiones</h2>
          {errorSesion && <Aviso>{errorSesion}</Aviso>}
          <ul className="pila">
            {sesiones.map((s) => (
              <li key={s.id} className="pila-media">
                <div className="fila entre">
                  <div>
                    <p>{formatearFecha(s.fecha)}</p>
                    <p><ValorConIncertidumbre medicion={s.anguloMaximo} /> {s.variacion && <ChipVariacion variacion={s.variacion} />}</p>
                  </div>
                  <button type="button" className="boton" aria-expanded={abierta?.id === s.id} onClick={() => abrir(s.id)}>
                    {abierta?.id === s.id ? 'Ocultar movimiento' : 'Ver movimiento'}
                  </button>
                </div>
                {abierta?.id === s.id && (
                  <>
                    <Reproductor sesion={abierta} />
                    <div>
                      <h3>Tramos de dificultad</h3>
                      <ListaTramos tramos={abierta.tramos} total={abierta.repeticiones.detectadas} />
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="tarjeta pila">
        <h2>Conclusiones de tus especialistas</h2>
        {conclusiones.length === 0 && <p>Aún no hay comentarios de tu especialista.</p>}
        {conclusiones.map((c) => (
          <article key={c.autor + c.fecha} className="pila-corta">
            <Firma {...c} />
            {c.observacion && <p className="texto-libre">{c.observacion}</p>}
            {c.indicaciones && <p className="texto-libre"><strong>Hasta la próxima sesión:</strong> {c.indicaciones}</p>}
          </article>
        ))}
      </section>
    </>
  );
}
