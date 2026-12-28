import type { FotogramaPuntos, FotogramaReconstruccion, MovimientoSeguido, ParametrosCamara, Punto } from '@/dominio/tipos';
import { puntoDistalEn, sentidoDeGiro } from '@/medicion/geometria';
import { definicionDe, PRIMER_PUNTO } from '@/medicion/movimientos';
import { color } from './colores';

// Dibujo de la reconstrucción en Canvas 2D, sin WebGL (RNF-04). La captura en vivo y la revisión
// llaman a la misma función.

/** Bajo este ángulo los segmentos están casi alineados y no se distingue hacia qué lado se abre. */
const ANGULO_CON_SENTIDO = 10;

function linea(ctx: CanvasRenderingContext2D, a: Punto, b: Punto, trazo: string, ancho: number) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = trazo;
  ctx.lineWidth = ancho;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function circulo(ctx: CanvasRenderingContext2D, [x, y]: Punto, radio: number, relleno: string) {
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fillStyle = relleno;
  ctx.fill();
}

export const limpiar = (lienzo: HTMLCanvasElement) => lienzo.getContext('2d')!.clearRect(0, 0, lienzo.width, lienzo.height);

/** Limpia el lienzo y deja las coordenadas en píxeles de la cámara, con cualquier tamaño de pantalla. */
function preparar(lienzo: HTMLCanvasElement, camara: ParametrosCamara): CanvasRenderingContext2D {
  const ancho = Math.round(lienzo.clientWidth * devicePixelRatio) || camara.ancho;
  const alto = Math.round((ancho * camara.alto) / camara.ancho);
  if (lienzo.width !== ancho || lienzo.height !== alto) {
    lienzo.width = ancho;
    lienzo.height = alto;
  }
  const ctx = lienzo.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  limpiar(lienzo);
  // Los trazos se definen para 640 px de ancho y se escalan con la imagen.
  ctx.scale(ancho / camara.ancho, ancho / camara.ancho);
  return ctx;
}

/** Hacia qué lado se abre el ángulo, según el último fotograma en que se distinguía. */
function sentidoHasta(fotogramas: FotogramaReconstruccion[], indice: number, seguido: MovimientoSeguido) {
  const { referencia } = definicionDe(seguido);
  for (let i = indice; i >= 0; i--) {
    const { angulo, vertices } = fotogramas[i];
    if (angulo !== null && angulo > ANGULO_CON_SENTIDO) return sentidoDeGiro(vertices, referencia);
  }
  return null;
}

export function dibujarReconstruccion(
  lienzo: HTMLCanvasElement,
  fotogramas: FotogramaReconstruccion[],
  indice: number,
  seguido: MovimientoSeguido,
  camara: ParametrosCamara,
  objetivo: number,
) {
  const ctx = preparar(lienzo, camara);
  const fotograma = fotogramas[indice];
  if (!fotograma) return;
  const escala = camara.ancho / 640;
  const { vertices, valido } = fotograma;
  const [proximal, articulacion, distal] = vertices;

  // Pose objetivo en trazo claro: el segmento móvil en el límite superior del rango (T9).
  const sentido = sentidoHasta(fotogramas, indice, seguido);
  if (sentido) {
    const meta = puntoDistalEn(vertices, definicionDe(seguido).referencia, objetivo, sentido);
    linea(ctx, articulacion, meta, color('marca'), 10 * escala);
  }

  // Un fotograma no válido se dibuja atenuado: la posición es dudosa.
  ctx.globalAlpha = valido ? 1 : 0.3;
  linea(ctx, proximal, articulacion, color('texto-secundario'), 10 * escala);
  linea(ctx, articulacion, distal, color('serie'), 10 * escala);
  for (const punto of vertices) circulo(ctx, punto, 10 * escala, color('texto-destacado'));
  circulo(ctx, articulacion, 5 * escala, color('superficie'));
  ctx.globalAlpha = 1;
}

/** Segmentos del cuerpo entre los puntos 11 y 32 de MediaPipe. */
const SEGMENTOS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32],
];

/** Vista de encuadre de P-06: la figura de puntos y segmentos, nunca la imagen de la persona. */
export function dibujarEncuadre(
  lienzo: HTMLCanvasElement,
  puntos: FotogramaPuntos['p'] | null,
  seguido: MovimientoSeguido,
  camara: ParametrosCamara,
) {
  const ctx = preparar(lienzo, camara);
  if (!puntos) return;
  const escala = camara.ancho / 640;
  const usados = definicionDe(seguido).puntos[seguido.lado];
  const punto = (n: number): Punto => [
    puntos[n - PRIMER_PUNTO][0] * camara.ancho,
    puntos[n - PRIMER_PUNTO][1] * camara.alto,
  ];
  const visible = (n: number) => puntos[n - PRIMER_PUNTO][2] >= 0.5;
  for (const [a, b] of SEGMENTOS) {
    if (visible(a) && visible(b)) linea(ctx, punto(a), punto(b), color('borde'), 8 * escala);
  }
  for (const [a, b] of [usados.slice(0, 2), usados.slice(1)]) {
    if (visible(a) && visible(b)) linea(ctx, punto(a), punto(b), color('serie'), 10 * escala);
  }
  for (const n of usados) if (visible(n)) circulo(ctx, punto(n), 10 * escala, color('texto-destacado'));
}
