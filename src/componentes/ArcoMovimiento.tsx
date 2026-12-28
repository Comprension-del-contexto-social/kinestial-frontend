import { INCERTIDUMBRE } from '@/medicion/parametros';
import type { Rango } from '@/dominio/tipos';

const CENTRO = { x: 160, y: 160 };

/** 0° a la izquierda, 90° arriba y 180° a la derecha. */
function punto(angulo: number, radio: number) {
  const radianes = Math.PI - (Math.min(180, Math.max(0, angulo)) * Math.PI) / 180;
  return `${(CENTRO.x + radio * Math.cos(radianes)).toFixed(1)} ${(CENTRO.y - radio * Math.sin(radianes)).toFixed(1)}`;
}
const arco = (desde: number, hasta: number, radio: number) =>
  `M ${punto(desde, radio)} A ${radio} ${radio} 0 0 1 ${punto(hasta, radio)}`;

interface Props {
  angulo: number | null;
  rango: Rango;
  tramos: { desde: number; hasta: number }[];
}

/** Arco de 0° a 180° con el rango objetivo, los tramos de dificultad y el ángulo con su margen. */
export function ArcoMovimiento({ angulo, rango, tramos }: Props) {
  const descripcion =
    `Arco de movimiento. Rango objetivo de ${rango.minimo}° a ${rango.maximo}°. ` +
    (tramos.length ? `Tramos de dificultad: ${tramos.map((t) => `${t.desde}° a ${t.hasta}°`).join(', ')}.` : '');
  return (
    <div className="pila-corta">
      <svg viewBox="0 0 320 190" role="img" aria-label={descripcion} fill="none">
        <path d={arco(0, 180, 112)} stroke="var(--pagina)" stroke-width="24" />
        <path d={arco(rango.minimo, rango.maximo, 134)} stroke="var(--marca)" stroke-width="8" />
        {tramos.map((t) => (
          <path key={t.desde} d={arco(t.desde, t.hasta, 112)} stroke="var(--tramo)" stroke-width="24" />
        ))}
        {angulo !== null && (
          <>
            <path
              d={`${arco(angulo - INCERTIDUMBRE, angulo + INCERTIDUMBRE, 124)} L ${CENTRO.x} ${CENTRO.y} Z`}
              fill="var(--secundario)"
              opacity="0.35"
            />
            <path d={`M ${CENTRO.x} ${CENTRO.y} L ${punto(angulo, 124)}`} stroke="var(--texto)" stroke-width="4" />
          </>
        )}
        <circle cx={CENTRO.x} cy={CENTRO.y} r="8" fill="var(--texto)" />
        <g fill="var(--texto-secundario)" font-size="16" text-anchor="middle">
          <text x="42" y="182">0°</text>
          <text x="160" y="16">90°</text>
          <text x="278" y="182">180°</text>
        </g>
      </svg>
      <ul className="leyenda">
        <li><i className="marca-rango" />Rango objetivo</li>
        <li><i className="marca-tramo" />Tramo de dificultad</li>
      </ul>
    </div>
  );
}
