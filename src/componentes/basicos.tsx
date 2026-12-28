import { Info } from 'lucide-preact';
import { type ComponentChildren, type VNode, cloneElement } from 'preact';
import { useId } from 'preact/hooks';
import type { MedicionAngular, TramoAgrupado, VariacionAngular } from '@/dominio/tipos';

/** Única forma de mostrar un ángulo medido: siempre con su margen (RNF-01). */
export function ValorConIncertidumbre({ medicion, grande }: { medicion: MedicionAngular; grande?: boolean }) {
  return (
    <span className={grande ? 'valor valor-grande' : 'valor'}>
      {Math.round(medicion.valor)}° <span className="margen">± {medicion.incertidumbre}°</span>
    </span>
  );
}

/** Mismo color para aumento y disminución: la interpretación es del especialista (RNF-06). */
export function ChipVariacion({ variacion }: { variacion: VariacionAngular }) {
  if (!variacion.detectable) return <span className="chip chip-neutro">Sin cambio detectable</span>;
  const grados = Math.round(Math.abs(variacion.diferencia));
  return <span className="chip">{variacion.diferencia > 0 ? `Aumento de ${grados}°` : `Disminución de ${grados}°`}</span>;
}

export function ListaTramos({ tramos, total }: { tramos: TramoAgrupado[]; total: number }) {
  if (tramos.length === 0) return <span className="secundario">Ninguno</span>;
  return (
    <ul>
      {tramos.map((t) => (
        <li key={t.desde}>
          {t.desde}° a {t.hasta}°, en {t.repeticiones} de {total} repeticiones
        </li>
      ))}
    </ul>
  );
}

export function Aviso({ children }: { children: ComponentChildren }) {
  return (
    <div className="aviso" role="status">
      <Info size={20} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

/** Mientras carga, o si la carga falló. */
export function Espera({ error, reintentar }: { error: string | null; reintentar: () => void }) {
  if (!error) return <p className="secundario" role="status">Cargando…</p>;
  return (
    <Aviso>
      <p>{error}</p>
      <button type="button" className="boton-texto boton" onClick={reintentar}>Reintentar</button>
    </Aviso>
  );
}

interface PropsCampo {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  /** Un input, select o textarea. */
  children: VNode<Record<string, unknown>>;
}

/** Une la etiqueta, la ayuda y el error con su control, para que un lector de pantalla los lea juntos. */
export function Campo({ etiqueta, ayuda, error, children }: PropsCampo) {
  const id = useId();
  const descripcion = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': descripcion || undefined,
      })}
      {ayuda && <span id={`${id}-ayuda`} className="chico secundario">{ayuda}</span>}
      {error && <span id={`${id}-error`} className="error">{error}</span>}
    </div>
  );
}

interface PropsOpciones<T extends string> {
  titulo: string;
  valor: T;
  opciones: { valor: T; nombre: string }[];
  alCambiar: (valor: T) => void;
}

export function Opciones<T extends string>({ titulo, valor, opciones, alCambiar }: PropsOpciones<T>) {
  const nombre = useId();
  return (
    <fieldset>
      <legend>{titulo}</legend>
      <div className="fila">
        {opciones.map((o) => (
          <label key={o.valor} className="opcion">
            <input type="radio" name={nombre} checked={valor === o.valor} onChange={() => alCambiar(o.valor)} />
            {o.nombre}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
