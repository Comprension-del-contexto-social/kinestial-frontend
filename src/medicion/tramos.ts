import type { ParametrosMedicion, Tramo, TramoAgrupado } from '@/dominio/tipos';
import { ANCHO_SEGMENTO } from './parametros';

export interface AnguloEnTiempo {
  t: number;
  angulo: number;
}

type ParametrosTramo = Pick<
  ParametrosMedicion,
  'factorPermanencia' | 'factorVelocidad' | 'duracionMinimaTramoMs' | 'corteSenalMs'
>;

function mediana(valores: number[]): number {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2;
}

/**
 * Divide el paso de un ángulo a otro en los segmentos de 10° que atraviesa. El tiempo se reparte en
 * proporción a los grados recorridos en cada uno.
 */
function repartir(a: number, b: number, duracion: number): { segmento: number; ms: number }[] {
  if (a === b) return [{ segmento: Math.floor(a / ANCHO_SEGMENTO), ms: duracion }];
  const [bajo, alto] = a < b ? [a, b] : [b, a];
  const cortes = [bajo];
  for (let c = (Math.floor(bajo / ANCHO_SEGMENTO) + 1) * ANCHO_SEGMENTO; c < alto; c += ANCHO_SEGMENTO) cortes.push(c);
  cortes.push(alto);
  const partes = cortes.slice(1).map((fin, i) => ({
    segmento: Math.floor((cortes[i] + fin) / 2 / ANCHO_SEGMENTO),
    ms: (duracion * (fin - cortes[i])) / (alto - bajo),
  }));
  return a < b ? partes : partes.reverse();
}

/**
 * Tramos de dificultad de la fase de ida de una repetición. Aplica la definición operacional de
 * requerimientos.md, sección 2: permanencia prolongada, o velocidad baja sostenida.
 */
export function detectarTramos(fase: AnguloEnTiempo[], repeticion: number, parametros: ParametrosTramo): Tramo[] {
  if (fase.length < 2) return [];
  const primero = fase[0];
  const ultimo = fase[fase.length - 1];
  const velocidadMedia = (ultimo.angulo - primero.angulo) / (ultimo.t - primero.t);
  const velocidadBaja = velocidadMedia * parametros.factorVelocidad;

  const tiempos = new Map<number, number>();
  const rachas = new Map<number, number>();
  let racha = { segmento: NaN, ms: 0 };

  for (let i = 1; i < fase.length; i++) {
    const duracion = fase[i].t - fase[i - 1].t;
    // Sin señal no se sabe qué hizo la articulación: ese lapso no cuenta como dificultad.
    if (duracion > parametros.corteSenalMs) {
      racha = { segmento: NaN, ms: 0 };
      continue;
    }
    const lento = (fase[i].angulo - fase[i - 1].angulo) / duracion < velocidadBaja;
    for (const { segmento, ms } of repartir(fase[i - 1].angulo, fase[i].angulo, duracion)) {
      tiempos.set(segmento, (tiempos.get(segmento) ?? 0) + ms);
      if (!lento) {
        racha = { segmento: NaN, ms: 0 };
        continue;
      }
      racha = racha.segmento === segmento ? { segmento, ms: racha.ms + ms } : { segmento, ms };
      rachas.set(segmento, Math.max(rachas.get(segmento) ?? 0, racha.ms));
    }
  }

  const tramos: Tramo[] = [];
  for (const [segmento, tiempo] of [...tiempos].sort(([a], [b]) => a - b)) {
    const otros = [...tiempos].filter(([s]) => s !== segmento).map(([, ms]) => ms);
    const permanencia = otros.length > 0 && tiempo > parametros.factorPermanencia * mediana(otros);
    const velocidad = (rachas.get(segmento) ?? 0) >= parametros.duracionMinimaTramoMs;
    if (!permanencia && !velocidad) continue;
    tramos.push({
      repeticion,
      desde: segmento * ANCHO_SEGMENTO,
      hasta: (segmento + 1) * ANCHO_SEGMENTO,
      criterio: permanencia && velocidad ? 'AMBOS' : permanencia ? 'PERMANENCIA' : 'VELOCIDAD',
      tiempoMs: Math.round(tiempo),
    });
  }
  return tramos;
}

/** Junta los tramos de todas las repeticiones: "40° a 50°, en 4 repeticiones". */
export function agruparTramos(tramos: Tramo[]): TramoAgrupado[] {
  const grupos = new Map<number, TramoAgrupado>();
  for (const { desde, hasta } of tramos) {
    const grupo = grupos.get(desde) ?? { desde, hasta, repeticiones: 0 };
    grupos.set(desde, { ...grupo, repeticiones: grupo.repeticiones + 1 });
  }
  return [...grupos.values()].sort((a, b) => a.desde - b.desde);
}
