import type { Articulacion, Lado, Movimiento, MovimientoSeguido } from '@/dominio/tipos';

/** Posición del primer punto que se conserva: del 0 al 10 son de la cara y se descartan (T10). */
export const PRIMER_PUNTO = 11;
export const ULTIMO_PUNTO = 32;

export interface DefinicionMovimiento {
  articulacion: Articulacion;
  movimiento: Movimiento;
  nombre: string;
  /** Números de MediaPipe: punto proximal, articulación y punto distal. */
  puntos: Record<Lado, [number, number, number]>;
  nombresPuntos: [string, string, string];
  vista: 'lateral' | 'frontal';
  /**
   * PROLONGACION: el ángulo se mide desde la extremidad estirada (rodilla y codo).
   * PROXIMAL: se mide desde el tronco (hombro).
   */
  referencia: 'PROLONGACION' | 'PROXIMAL';
}

const PUNTOS_HOMBRO: DefinicionMovimiento['puntos'] = { IZQUIERDO: [23, 11, 13], DERECHO: [24, 12, 14] };

/** Los cuatro movimientos del prototipo (arquitectura.md, 4.1). */
export const MOVIMIENTOS: DefinicionMovimiento[] = [
  {
    articulacion: 'RODILLA',
    movimiento: 'FLEXION',
    nombre: 'Flexión de rodilla',
    puntos: { IZQUIERDO: [23, 25, 27], DERECHO: [24, 26, 28] },
    nombresPuntos: ['cadera', 'rodilla', 'tobillo'],
    vista: 'lateral',
    referencia: 'PROLONGACION',
  },
  {
    articulacion: 'CODO',
    movimiento: 'FLEXION',
    nombre: 'Flexión de codo',
    puntos: { IZQUIERDO: [11, 13, 15], DERECHO: [12, 14, 16] },
    nombresPuntos: ['hombro', 'codo', 'muñeca'],
    vista: 'lateral',
    referencia: 'PROLONGACION',
  },
  {
    articulacion: 'HOMBRO',
    movimiento: 'FLEXION',
    nombre: 'Flexión de hombro',
    puntos: PUNTOS_HOMBRO,
    nombresPuntos: ['cadera', 'hombro', 'codo'],
    vista: 'lateral',
    referencia: 'PROXIMAL',
  },
  {
    articulacion: 'HOMBRO',
    movimiento: 'ABDUCCION',
    nombre: 'Abducción de hombro',
    puntos: PUNTOS_HOMBRO,
    nombresPuntos: ['cadera', 'hombro', 'codo'],
    vista: 'frontal',
    referencia: 'PROXIMAL',
  },
];

export function definicionDe({ articulacion, movimiento }: Pick<MovimientoSeguido, 'articulacion' | 'movimiento'>) {
  const definicion = MOVIMIENTOS.find((m) => m.articulacion === articulacion && m.movimiento === movimiento);
  if (!definicion) throw new Error(`Movimiento sin definición: ${articulacion} ${movimiento}`);
  return definicion;
}
