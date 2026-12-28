import { formatearFecha } from '@/dominio/formato';
import type { ConclusionPanel } from '@/dominio/tipos';

/** Toda conclusión lleva autor, especialidad y fecha (RNF-06). */
export const Firma = ({ autor, especialidad, fecha }: Pick<ConclusionPanel, 'autor' | 'especialidad' | 'fecha'>) => (
  <p className="chico secundario">{autor} · {especialidad} · {formatearFecha(fecha)}</p>
);

/** Conclusión del encargado con las notas adheridas debajo. La usan el panel y la vista previa. */
export function TarjetaConclusion({ conclusion, adheridas = [] }: { conclusion: ConclusionPanel; adheridas?: ConclusionPanel[] }) {
  return (
    <article className="tarjeta pila-media">
      <div className="pila-corta">
        <Firma {...conclusion} />
        {conclusion.observacion && <p className="conclusion-texto">{conclusion.observacion}</p>}
      </div>
      {adheridas.map((nota) => <NotaAdherida key={nota.autor + nota.fecha} nota={nota} />)}
    </article>
  );
}

export const NotaAdherida = ({ nota }: { nota: ConclusionPanel }) => (
  <div className="nota-adherida pila-corta">
    <Firma {...nota} />
    {nota.observacion && <p className="texto-libre">{nota.observacion}</p>}
    {nota.indicaciones && <p className="texto-libre">{nota.indicaciones}</p>}
  </div>
);

export const Indicaciones = ({ de }: { de: ConclusionPanel }) => (
  <section className="tarjeta pila-corta">
    <h2>Hasta la próxima sesión</h2>
    <p className="conclusion-texto">{de.indicaciones}</p>
    <Firma {...de} />
  </section>
);
