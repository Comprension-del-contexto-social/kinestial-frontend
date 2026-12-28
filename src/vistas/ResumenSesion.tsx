import { api } from '@/api/cliente';
import { Espera, ListaTramos, ValorConIncertidumbre } from '@/componentes/basicos';
import { Reproductor } from '@/componentes/Reproductor';
import { parametro, useCarga } from '@/componentes/useCarga';
import { formatearDuracion, formatearFecha, formatearVelocidad, nombreArticulacion, nombreMovimiento } from '@/dominio/formato';
import type { ResumenSesion as Resumen } from '@/dominio/tipos';

function motivoIncompleta({ repeticiones, senalPerdida }: Resumen): string {
  const motivos = [];
  if (repeticiones.detectadas < repeticiones.indicadas) {
    motivos.push(`${repeticiones.detectadas} de ${repeticiones.indicadas} repeticiones`);
  }
  if (senalPerdida > 10) motivos.push(`señal perdida durante el ${Math.round(senalPerdida)} % de la captura`);
  return motivos.join(' y ');
}

/** P-08 */
export default function ResumenSesion() {
  const id = parametro('id');
  const { datos: s, error, recargar } = useCarga(() => api.sesion(id, parametro('sesion')));
  if (!s) return <Espera error={error} reintentar={recargar} />;
  return (
    <>
      <div className="fila entre">
        <div>
          <h1>Resumen de la sesión</h1>
          <p className="secundario">{nombreArticulacion(s)} · {formatearFecha(s.fecha)}</p>
        </div>
        <a className="boton boton-primario" href={`/paciente?id=${id}`}>Ver evolución</a>
      </div>
      <section className="tarjeta pila">
        <div className="fila entre">
          <h2>Mediciones</h2>
          <span className={s.completa ? 'chip' : 'chip chip-neutro'} style={{ whiteSpace: 'normal' }}>
            {s.completa ? 'Sesión completa' : `Sesión incompleta: ${motivoIncompleta(s)}`}
          </span>
        </div>
        <dl className="datos">
          <div><dt>Ángulo máximo</dt><dd><ValorConIncertidumbre grande medicion={s.anguloMaximo} /></dd></div>
          <div><dt>Ángulo mínimo</dt><dd><ValorConIncertidumbre grande medicion={s.anguloMinimo} /></dd></div>
          <div><dt>Velocidad media</dt><dd className="valor-grande">{formatearVelocidad(s.velocidadMedia)}</dd></div>
          <div><dt>Repeticiones</dt><dd className="valor-grande">{s.repeticiones.detectadas} de {s.repeticiones.indicadas}</dd></div>
          <div><dt>Duración</dt><dd className="valor-grande">{formatearDuracion(s.duracionMs)}</dd></div>
        </dl>
      </section>
      <section className="tarjeta pila">
        <h2>Reconstrucción del movimiento</h2>
        <Reproductor sesion={s} />
        <div className="pila-corta">
          <h3>Tramos de dificultad</h3>
          <ListaTramos tramos={s.tramos} total={s.repeticiones.detectadas} />
        </div>
      </section>
      <section className="tarjeta pila">
        <h2>Registro</h2>
        <dl className="datos">
          <div><dt>Fecha</dt><dd>{formatearFecha(s.fecha)}</dd></div>
          <div><dt>Articulación</dt><dd>{nombreArticulacion(s)}</dd></div>
          <div><dt>Movimiento</dt><dd>{nombreMovimiento(s)}</dd></div>
          <div><dt>Versión del algoritmo</dt><dd>{s.versionAlgoritmo}</dd></div>
          <div><dt>Especialista responsable</dt><dd>{s.especialista.nombre} · {s.especialista.especialidad}</dd></div>
          <div>
            <dt>Sensor inercial</dt>
            <dd>{s.velocidadMediaSensor === null ? 'Sesión sin sensor' : `Velocidad media de ${formatearVelocidad(s.velocidadMediaSensor)}`}</dd>
          </div>
        </dl>
        <p className="chico secundario">No se guardó video. Solo se almacenaron los puntos y la reconstrucción geométrica.</p>
      </section>
    </>
  );
}
