import { PenLine } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { usuarioActual } from '@/api/sesionUsuario';
import { Aviso, ChipVariacion, Espera, ListaTramos, ValorConIncertidumbre } from '@/componentes/basicos';
import { CredencialEntregada } from '@/componentes/CredencialEntregada';
import { GraficoEvolucion } from '@/componentes/GraficoEvolucion';
import { Firma } from '@/componentes/TarjetaConclusion';
import { parametro, useCarga } from '@/componentes/useCarga';
import { formatearFecha, formatearRango, nombreArticulacion } from '@/dominio/formato';
import type { Conclusion, Credencial, Evolucion as DatosEvolucion, Ficha, SesionEvolucion } from '@/dominio/tipos';
import { PanelConclusion } from './PanelConclusion';

/** Describe lo que se midió, sin las palabras "estancamiento" ni "retroceso" (RNF-06). */
function Avisos({ avisos, rangoObjetivo }: DatosEvolucion) {
  const { estancamiento, retrocesoSostenido, rangoObjetivoAlcanzado } = avisos;
  return (
    <>
      {rangoObjetivoAlcanzado && rangoObjetivo && (
        <Aviso>Las últimas 2 sesiones completas cubren el rango objetivo ({formatearRango(rangoObjetivo)}).</Aviso>
      )}
      {estancamiento.activo && (
        <Aviso>
          Sin cambio detectable en las últimas {estancamiento.umbral} sesiones. Umbral configurado: {estancamiento.umbral}.
        </Aviso>
      )}
      {retrocesoSostenido.activo && (
        <Aviso>
          Disminución detectable del ángulo máximo en las últimas {retrocesoSostenido.umbral} sesiones, respecto de la
          anterior a ellas. Umbral configurado: {retrocesoSostenido.umbral}.
        </Aviso>
      )}
    </>
  );
}

function TablaSesiones({ sesiones, pacienteId }: { sesiones: SesionEvolucion[]; pacienteId: string }) {
  return (
    <div className="tabla-marco">
      <table>
        <thead>
          <tr><th>Fecha</th><th>Ángulo máximo</th><th>Respecto de la anterior</th><th>Tramos de dificultad</th></tr>
        </thead>
        <tbody>
          {[...sesiones].reverse().map((s) => (
            <tr key={s.id}>
              <td><a href={`/sesion/resumen?id=${pacienteId}&sesion=${s.id}`}>{formatearFecha(s.fecha)}</a></td>
              <td><ValorConIncertidumbre medicion={s.anguloMaximo} /></td>
              <td>
                {s.variacion ? <ChipVariacion variacion={s.variacion} /> : <span className="secundario">{s.completa ? 'Primera sesión' : 'Incompleta, no se compara'}</span>}
              </td>
              <td><ListaTramos tramos={s.tramos} total={s.repeticiones.detectadas} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Nota({ nota, alRetomar }: { nota: Conclusion; alRetomar: () => void }) {
  const borrador = nota.estado === 'BORRADOR';
  return (
    <div className="pila-corta">
      <Firma autor={nota.autor.nombre} especialidad={nota.autor.especialidad} fecha={nota.fecha} />
      {nota.observacion && <p className="texto-libre">{nota.observacion}</p>}
      {nota.indicaciones && <p className="texto-libre"><strong>Hasta la próxima sesión:</strong> {nota.indicaciones}</p>}
      {borrador && (
        <div className="fila">
          <span className="chip chip-neutro">Borrador, solo tú lo ves</span>
          <button type="button" className="boton" onClick={alRetomar}>Continuar</button>
        </div>
      )}
    </div>
  );
}

/** La credencial inicial puede vencer o perderse antes de que el paciente active su cuenta (CU-01, 5.a). */
function CuentaPendiente({ ficha, alEmitir }: { ficha: Ficha; alEmitir: (credencial: Credencial) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const emitir = () => {
    setEnviando(true);
    setError(null);
    api.emitirCredencial(ficha.id).then(alEmitir, (e) => {
      setError(mensajeDe(e));
      setEnviando(false);
    });
  };
  return (
    <Aviso>
      <p>
        {ficha.nombre} todavía no activa su cuenta. Si la credencial venció o se perdió, genera otra: la anterior deja
        de servir.
      </p>
      <button type="button" className="boton boton-texto" disabled={enviando} onClick={emitir}>Generar credencial nueva</button>
      {error && <p role="alert">{error}</p>}
    </Aviso>
  );
}

/** Plegado: se usa poco, y abrirlo evita emitir una credencial por error. */
function AccesoPaciente({ ficha, alEmitir }: { ficha: Ficha; alEmitir: (credencial: Credencial) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const restablecer = () => {
    setEnviando(true);
    setError(null);
    api.restablecerAcceso(ficha.id).then(alEmitir, (e) => {
      setError(mensajeDe(e));
      setEnviando(false);
    });
  };
  return (
    <details className="tarjeta">
      <summary className="opcion">¿{ficha.nombre} olvidó su contraseña?</summary>
      <div className="pila-media">
        <p>
          Genera una credencial de un solo uso para que cree otra, y entrégasela en persona. Al usarla se cierran las
          sesiones que tenga abiertas. Queda registrado quién la generó.
        </p>
        <div><button type="button" className="boton" disabled={enviando} onClick={restablecer}>Restablecer acceso</button></div>
        {error && <Aviso>{error}</Aviso>}
      </div>
    </details>
  );
}

/** P-09. La pantalla de más peso para el especialista (D1). */
export default function Evolucion() {
  const id = parametro('id');
  const { datos, error, recargar } = useCarga(async () => {
    const [ficha, evolucion, conclusiones, usuario] = await Promise.all([
      api.ficha(id), api.evolucion(id), api.conclusiones(id), usuarioActual(),
    ]);
    return { ficha, evolucion, conclusiones, usuario };
  });
  // undefined: panel cerrado. null: conclusión nueva. Un objeto: se retoma ese borrador.
  const [editando, setEditando] = useState<Conclusion | null | undefined>(undefined);
  const [credencial, setCredencial] = useState<Credencial | null>(null);
  if (!datos) return <Espera error={error} reintentar={recargar} />;

  const { ficha, evolucion, conclusiones, usuario } = datos;
  const { sesiones, basal, rangoObjetivo, adherencia } = evolucion;
  if (credencial) {
    return <CredencialEntregada credencial={credencial} nombre={ficha.nombre} restablece={ficha.estadoCuenta !== 'PENDIENTE'} volver={{ href: `/paciente?id=${id}`, texto: 'Volver a la ficha' }} />;
  }
  const completas = sesiones.filter((s) => s.completa);
  const ultima = completas.at(-1);
  // Las adheridas se muestran debajo de la que acompañan.
  const principales = conclusiones.filter((c) => !c.adheridaA);
  const delEncargado = conclusiones.find((c) => c.autor.esEncargado && c.estado === 'PUBLICADA') ?? null;

  return (
    <>
      <div className="fila entre">
        <div>
          <h1>{ficha.nombre}</h1>
          <p className="secundario">{nombreArticulacion(ficha)} · {ficha.contextoClinico}</p>
        </div>
        <div className="fila">
          <a className="boton" href={`/sesion?id=${id}`}>Nueva sesión</a>
          <button type="button" className="boton boton-primario" onClick={() => setEditando(null)}>
            <PenLine size={20} aria-hidden="true" /> Registrar conclusión
          </button>
        </div>
      </div>
      {ficha.estadoCuenta === 'PENDIENTE' && <CuentaPendiente ficha={ficha} alEmitir={setCredencial} />}
      <Avisos {...evolucion} />

      <section className="tarjeta pila">
        <h2>Evolución del ángulo máximo</h2>
        {completas.length < 2 && <p>La comparación requiere al menos dos sesiones completas.</p>}
        {ultima && (
          <>
            <dl className="datos">
              <div><dt>Última sesión completa</dt><dd><ValorConIncertidumbre grande medicion={ultima.anguloMaximo} /></dd></div>
              {basal && <div><dt>Primera sesión</dt><dd><ValorConIncertidumbre grande medicion={basal.anguloMaximo} /></dd></div>}
              {rangoObjetivo && <div><dt>Rango objetivo</dt><dd className="valor-grande">{formatearRango(rangoObjetivo)}</dd></div>}
              <div>
                <dt>Sesiones en {adherencia.periodoDias} días</dt>
                <dd className="valor-grande">{adherencia.realizadas} de {adherencia.indicadas}</dd>
              </div>
            </dl>
            {completas.length > 1 && <GraficoEvolucion puntos={completas} rango={rangoObjetivo} conBasal />}
          </>
        )}
      </section>

      <section className="tarjeta pila-media">
        <h2>Sesiones</h2>
        {sesiones.length ? <TablaSesiones sesiones={sesiones} pacienteId={id} /> : <p className="secundario">Aún no hay sesiones registradas.</p>}
      </section>

      <section className="tarjeta pila">
        <h2>Notas de los especialistas</h2>
        {principales.length === 0 && <p className="secundario">Aún no hay notas registradas.</p>}
        {principales.map((nota) => (
          <article key={nota.id} className="pila-media">
            <Nota nota={nota} alRetomar={() => setEditando(nota)} />
            {conclusiones.filter((c) => c.adheridaA === nota.id).map((c) => (
              <div key={c.id} className="nota-adherida"><Nota nota={c} alRetomar={() => setEditando(c)} /></div>
            ))}
          </article>
        ))}
      </section>

      {ficha.estadoCuenta !== 'PENDIENTE' && ficha.relacion === 'ENCARGADO' && <AccesoPaciente ficha={ficha} alEmitir={setCredencial} />}

      {editando !== undefined && (
        <PanelConclusion
          pacienteId={id}
          usuario={usuario}
          borrador={editando}
          delEncargado={ficha.relacion === 'ENCARGADO' ? null : delEncargado}
          alCerrar={() => setEditando(undefined)}
          alGuardar={() => {
            setEditando(undefined);
            recargar();
          }}
        />
      )}
    </>
  );
}
