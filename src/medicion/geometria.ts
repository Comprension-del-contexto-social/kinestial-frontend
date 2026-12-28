import type { FotogramaPuntos, Lado, ParametrosCamara, Punto } from '@/dominio/tipos';
import { PRIMER_PUNTO, type DefinicionMovimiento } from './movimientos';

export type Vertices = [Punto, Punto, Punto];

export const redondear = (valor: number, decimales: number) => {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
};

/**
 * Los tres puntos del movimiento, en píxeles. MediaPipe entrega x e y entre 0 y 1; hay que
 * multiplicar cada uno por su lado de la imagen, porque en una imagen de 640 x 480 la misma
 * fracción no mide lo mismo a lo ancho que a lo alto y el ángulo saldría deformado.
 */
export function verticesDe(
  fotograma: FotogramaPuntos,
  definicion: DefinicionMovimiento,
  lado: Lado,
  camara: ParametrosCamara,
): Vertices {
  return definicion.puntos[lado].map((n) => {
    const [x, y] = fotograma.p[n - PRIMER_PUNTO];
    return [redondear(x * camara.ancho, 1), redondear(y * camara.alto, 1)];
  }) as Vertices;
}

/**
 * Visibilidad de los tres puntos. MediaPipe adivina los que quedan fuera de la imagen y puede darles
 * más de 0,9: esos no se ven, aunque diga lo contrario.
 */
export function visibilidades(fotograma: FotogramaPuntos, definicion: DefinicionMovimiento, lado: Lado) {
  return definicion.puntos[lado].map((n) => {
    const [x, y, visibilidad] = fotograma.p[n - PRIMER_PUNTO];
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? visibilidad : 0;
  });
}

/** Dirección en que apunta el segmento móvil cuando el ángulo es 0°. */
function direccionCero([proximal, articulacion]: Vertices, referencia: DefinicionMovimiento['referencia']): Punto {
  const haciaProximal: Punto = [proximal[0] - articulacion[0], proximal[1] - articulacion[1]];
  return referencia === 'PROXIMAL' ? haciaProximal : [-haciaProximal[0], -haciaProximal[1]];
}

/**
 * Ángulo articular en grados: el que forma el segmento móvil con su dirección de 0°. En rodilla y
 * codo equivale a 180° menos el ángulo interno de la articulación.
 */
export function calcularAngulo(vertices: Vertices, referencia: DefinicionMovimiento['referencia']): number {
  const cero = direccionCero(vertices, referencia);
  const movil: Punto = [vertices[2][0] - vertices[1][0], vertices[2][1] - vertices[1][1]];
  const largo = Math.hypot(...cero) * Math.hypot(...movil);
  if (largo === 0) return 0;
  const coseno = (cero[0] * movil[0] + cero[1] * movil[1]) / largo;
  return (Math.acos(Math.min(1, Math.max(-1, coseno))) * 180) / Math.PI;
}

/** Hacia qué lado de la pantalla se abre el ángulo: 1 o -1. Depende de hacia dónde mira la persona. */
export function sentidoDeGiro(vertices: Vertices, referencia: DefinicionMovimiento['referencia']): 1 | -1 {
  const cero = direccionCero(vertices, referencia);
  const movil: Punto = [vertices[2][0] - vertices[1][0], vertices[2][1] - vertices[1][1]];
  return cero[0] * movil[1] - cero[1] * movil[0] >= 0 ? 1 : -1;
}

/** Dónde quedaría el punto distal si la articulación estuviera en `angulo`. Dibuja la pose objetivo (T9). */
export function puntoDistalEn(
  vertices: Vertices,
  referencia: DefinicionMovimiento['referencia'],
  angulo: number,
  sentido: 1 | -1,
): Punto {
  const [, articulacion, distal] = vertices;
  const cero = direccionCero(vertices, referencia);
  const largoCero = Math.hypot(...cero) || 1;
  const largo = Math.hypot(distal[0] - articulacion[0], distal[1] - articulacion[1]);
  const giro = (sentido * angulo * Math.PI) / 180;
  const x = (cero[0] * Math.cos(giro) - cero[1] * Math.sin(giro)) / largoCero;
  const y = (cero[0] * Math.sin(giro) + cero[1] * Math.cos(giro)) / largoCero;
  return [articulacion[0] + x * largo, articulacion[1] + y * largo];
}
