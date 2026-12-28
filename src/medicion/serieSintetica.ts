import type { FotogramaPuntos, MovimientoSeguido, Punto } from '@/dominio/tipos';
import { puntoDistalEn, redondear, type Vertices } from './geometria';
import { definicionDe, PRIMER_PUNTO, ULTIMO_PUNTO } from './movimientos';
import { CAMARA_POR_DEFECTO } from './parametros';

// Movimiento generado por fórmula. Lo usan las pruebas, la API simulada y la cámara simulada de
// desarrollo; nunca una medición real.

export interface OpcionesSerie {
  maximo: number;
  reposo?: number;
  repeticiones?: number;
  /** Grados por segundo. */
  velocidad?: number;
  /** Detención durante la ida, para producir un tramo de dificultad conocido. */
  pausa?: { angulo: number; ms: number };
  fps?: number;
}

const DESCANSO_MS = 600;

/** Ángulo en el instante `t` de un movimiento que se repite: descanso, ida (con pausa) y vuelta. */
export function anguloSintetico(t: number, opciones: OpcionesSerie): number {
  const { maximo, reposo = 3, velocidad = 50, pausa } = opciones;
  const recorrido = ((maximo - reposo) / velocidad) * 1000;
  const msPausa = pausa?.ms ?? 0;
  let resto = t % duracionRepeticion(opciones);
  if (resto < DESCANSO_MS) return reposo;
  resto -= DESCANSO_MS;
  if (pausa) {
    const antes = ((pausa.angulo - reposo) / velocidad) * 1000;
    if (resto > antes) resto = resto < antes + msPausa ? antes : resto - msPausa;
  }
  if (resto < recorrido) return reposo + (resto / 1000) * velocidad;
  return Math.max(reposo, maximo - ((resto - recorrido) / 1000) * velocidad);
}

export function duracionRepeticion({ maximo, reposo = 3, velocidad = 50, pausa }: OpcionesSerie) {
  return DESCANSO_MS + 2 * ((maximo - reposo) / velocidad) * 1000 + (pausa?.ms ?? 0);
}

const POSTURAS: Record<MovimientoSeguido['articulacion'], { vertices: Vertices; sentido: 1 | -1 }> = {
  RODILLA: { vertices: [[200, 190], [340, 190], [470, 190]], sentido: 1 },
  CODO: { vertices: [[300, 130], [300, 250], [300, 360]], sentido: -1 },
  HOMBRO: { vertices: [[300, 390], [300, 210], [300, 320]], sentido: -1 },
};

export function fotogramaEn(t: number, angulo: number, seguido: MovimientoSeguido): FotogramaPuntos {
  const definicion = definicionDe(seguido);
  const { vertices, sentido } = POSTURAS[seguido.articulacion];
  const distal = puntoDistalEn(vertices, definicion.referencia, angulo, sentido);
  const p: FotogramaPuntos['p'] = Array.from({ length: ULTIMO_PUNTO - PRIMER_PUNTO + 1 }, () => [0, 0, 0]);
  const normalizar = ([x, y]: Punto): [number, number, number] => [
    redondear(x / CAMARA_POR_DEFECTO.ancho, 5),
    redondear(y / CAMARA_POR_DEFECTO.alto, 5),
    0.98,
  ];
  const [proximal, articulacion, movil] = definicion.puntos[seguido.lado];
  p[proximal - PRIMER_PUNTO] = normalizar(vertices[0]);
  p[articulacion - PRIMER_PUNTO] = normalizar(vertices[1]);
  p[movil - PRIMER_PUNTO] = normalizar(distal);
  return { t: Math.round(t), p };
}

export function crearSerieSintetica(seguido: MovimientoSeguido, opciones: OpcionesSerie) {
  const { repeticiones = 10, fps = CAMARA_POR_DEFECTO.fps } = opciones;
  const duracionMs = Math.round(duracionRepeticion(opciones) * repeticiones + DESCANSO_MS);
  const puntos: FotogramaPuntos[] = [];
  for (let t = 0; t <= duracionMs; t += 1000 / fps) puntos.push(fotogramaEn(t, anguloSintetico(t, opciones), seguido));
  return { puntos, duracionMs };
}
