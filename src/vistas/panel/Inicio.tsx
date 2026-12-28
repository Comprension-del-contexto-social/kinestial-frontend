import { api } from '@/api/cliente';
import { ChipVariacion, Espera, ValorConIncertidumbre } from '@/componentes/basicos';
import { GraficoEvolucion } from '@/componentes/GraficoEvolucion';
import { Indicaciones, NotaAdherida, TarjetaConclusion } from '@/componentes/TarjetaConclusion';
import { useCarga } from '@/componentes/useCarga';
import { formatearFecha } from '@/dominio/formato';

/**
 * P-11. El orden es deliberado: primero lo que dice el especialista, después las mediciones. Es un
 * canal de comunicación clínica y no un tablero de rendimiento.
 */
export default function Inicio() {
  const { datos, error, recargar } = useCarga(api.miPanel);
  if (!datos) return <Espera error={error} reintentar={recargar} />;
  const { conclusionEncargado, conclusionesAdyacentes, ultimaMedicion, evolucion, rangoObjetivo, adherencia } = datos;

  return (
    <>
      <h1>{conclusionEncargado ? 'Lo que dice tu especialista' : 'Mi panel'}</h1>
      {conclusionEncargado ? (
        <TarjetaConclusion conclusion={conclusionEncargado} adheridas={conclusionEncargado.adheridas} />
      ) : (
        <section className="tarjeta"><p>Aún no hay comentarios de tu especialista.</p></section>
      )}
      {conclusionesAdyacentes.length > 0 && (
        <section className="tarjeta pila">
          <h2>Notas de tu equipo</h2>
          {conclusionesAdyacentes.map((nota) => <NotaAdherida key={nota.autor} nota={nota} />)}
        </section>
      )}
      {conclusionEncargado?.indicaciones && <Indicaciones de={conclusionEncargado} />}
      {ultimaMedicion ? (
        <section className="tarjeta pila">
          <h2>Tus mediciones</h2>
          <div className="pila-corta">
            <p className="secundario">Última medición, {formatearFecha(ultimaMedicion.fecha)}</p>
            <p><ValorConIncertidumbre grande medicion={ultimaMedicion.anguloMaximo} /></p>
            {ultimaMedicion.variacion && (
              <p>Respecto de la sesión anterior: <ChipVariacion variacion={ultimaMedicion.variacion} /></p>
            )}
          </div>
          {evolucion.length > 1 && <GraficoEvolucion puntos={evolucion} rango={rangoObjetivo} />}
        </section>
      ) : (
        <section className="tarjeta"><p>Aún no hay mediciones. Aparecerán aquí después de tu primera sesión.</p></section>
      )}
      {adherencia && (
        <section className="tarjeta pila-media">
          <h2>Sesiones realizadas</h2>
          <p>{adherencia.realizadas} de {adherencia.indicadas} en los últimos {adherencia.periodoDias} días</p>
          <div className="barra" aria-hidden="true">
            <div style={{ width: `${Math.min(100, (adherencia.realizadas / adherencia.indicadas) * 100)}%` }} />
          </div>
        </section>
      )}
    </>
  );
}
