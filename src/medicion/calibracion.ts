import type { FotogramaPuntos, MovimientoSeguido, ParametrosCamara } from '@/dominio/tipos';
import { calcularAngulo, redondear, verticesDe, visibilidades } from './geometria';
import { definicionDe } from './movimientos';
import { CALIBRACION } from './parametros';

export const VISIBILIDAD_MINIMA = 0.5;

export type ResultadoCalibracion = { valida: true; anguloReposo: number } | { valida: false; causa: string };

/** Qué puntos del movimiento no se ven. Una lista vacía significa encuadre válido. */
export function puntosNoVisibles(fotograma: FotogramaPuntos | null, seguido: MovimientoSeguido): string[] {
  const definicion = definicionDe(seguido);
  if (!fotograma) return definicion.nombresPuntos;
  return visibilidades(fotograma, definicion, seguido.lado).flatMap((v, i) =>
    v < VISIBILIDAD_MINIMA ? [definicion.nombresPuntos[i]] : [],
  );
}

/** Evalúa los 2 s en la posición de partida (arquitectura.md, 4.2). `null` es un fotograma sin persona. */
export function evaluarCalibracion(
  fotogramas: (FotogramaPuntos | null)[],
  seguido: MovimientoSeguido,
  camara: ParametrosCamara,
): ResultadoCalibracion {
  if (fotogramas.length === 0) return { valida: false, causa: 'La cámara no entregó imágenes.' };
  const angulos: number[] = [];
  const definicion = definicionDe(seguido);
  for (const fotograma of fotogramas) {
    if (!fotograma) return { valida: false, causa: 'No se detectó a una persona en todo el lapso.' };
    const ocultos = puntosNoVisibles(fotograma, seguido);
    if (ocultos.length) return { valida: false, causa: `No fue visible: ${ocultos.join(', ')}.` };
    angulos.push(calcularAngulo(verticesDe(fotograma, definicion, seguido.lado, camara), definicion.referencia));
  }
  if (Math.max(...angulos) - Math.min(...angulos) >= CALIBRACION.variacionMaxima) {
    return { valida: false, causa: 'La posición cambió durante la calibración.' };
  }
  return { valida: true, anguloReposo: redondear(angulos.reduce((a, b) => a + b, 0) / angulos.length, 1) };
}
