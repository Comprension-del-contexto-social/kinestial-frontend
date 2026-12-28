import { describe, expect, it } from 'vitest';
import type { MovimientoSeguido, ParametrosMedicion } from '@/dominio/tipos';
import { evaluarCalibracion } from '@/medicion/calibracion';
import { calcularAngulo } from '@/medicion/geometria';
import { medirSerie } from '@/medicion/medidor';
import { MOVIMIENTOS } from '@/medicion/movimientos';
import { CAMARA_POR_DEFECTO, crearParametros } from '@/medicion/parametros';
import { anguloSintetico, crearSerieSintetica, fotogramaEn, type OpcionesSerie } from '@/medicion/serieSintetica';
import { agruparTramos } from '@/medicion/tramos';

const rodilla: MovimientoSeguido = { articulacion: 'RODILLA', movimiento: 'FLEXION', lado: 'DERECHO' };
const parametros: ParametrosMedicion = crearParametros(CAMARA_POR_DEFECTO, { minimo: 0, maximo: 120 }, 3, {
  factorPermanencia: 2,
  factorVelocidad: 0.4,
  duracionMinimaTramoMs: 300,
});

function medir(opciones: OpcionesSerie) {
  const { puntos, duracionMs } = crearSerieSintetica(rodilla, opciones);
  return medirSerie(puntos, null, duracionMs, rodilla, parametros);
}

describe('ángulo', () => {
  it('la extremidad estirada mide 0° y en ángulo recto, 90°', () => {
    expect(calcularAngulo([[0, 0], [100, 0], [200, 0]], 'PROLONGACION')).toBeCloseTo(0);
    expect(calcularAngulo([[0, 0], [100, 0], [100, 100]], 'PROLONGACION')).toBeCloseTo(90);
  });

  it('en el hombro se mide desde el tronco', () => {
    expect(calcularAngulo([[0, 100], [0, 0], [100, 0]], 'PROXIMAL')).toBeCloseTo(90);
  });

  it.each(MOVIMIENTOS)('recupera el ángulo generado: $nombre', ({ articulacion, movimiento }) => {
    for (const lado of ['IZQUIERDO', 'DERECHO'] as const) {
      const seguido = { articulacion, movimiento, lado };
      const { puntos, duracionMs } = crearSerieSintetica(seguido, { maximo: 95, repeticiones: 2 });
      const { metricas } = medirSerie(puntos, null, duracionMs, seguido, parametros);
      expect(metricas!.anguloMaximo).toBeGreaterThan(91);
      expect(metricas!.anguloMaximo).toBeLessThanOrEqual(95.5);
    }
  });
});

describe('ángulo mínimo', () => {
  it.each([0, 2, 5])('coincide con la posición de partida aunque el movimiento sea lento (reposo de %i°)', (reposo) => {
    const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 95, reposo, velocidad: 30 });
    const { metricas } = medirSerie(puntos, null, duracionMs, rodilla, { ...parametros, anguloReposo: reposo });
    expect(Math.abs(metricas!.anguloMinimo - reposo)).toBeLessThan(0.5);
  });

  it('es el del regreso más bajo entre dos repeticiones', () => {
    const angulos = [6, 6, 6, 20, 60, 60, 60, 20, 6, 1, 1, 1, 6, 20, 60, 60, 60, 20, 6, 6, 6];
    const puntos = angulos.map((a, i) => fotogramaEn(i * 66, a, rodilla));
    const { metricas } = medirSerie(puntos, null, 1400, rodilla, parametros);
    expect(metricas!.repeticionesDetectadas).toBe(2);
    expect(metricas!.anguloMinimo).toBeCloseTo(1, 0);
  });
});

describe('repeticiones', () => {
  it('cuenta las diez del movimiento', () => {
    expect(medir({ maximo: 95 }).metricas!.repeticionesDetectadas).toBe(10);
  });

  it('una oscilación cerca del umbral no cuenta dos veces', () => {
    const angulos = [3, 3, 3, 10, 20, 17, 14, 17, 20, 30, 40, 40, 40, 20, 5, 3, 3];
    const puntos = angulos.map((a, i) => fotogramaEn(i * 66, a, rodilla));
    expect(medirSerie(puntos, null, 1200, rodilla, parametros).metricas!.repeticionesDetectadas).toBe(1);
  });
});

describe('tramos de dificultad (RF-05)', () => {
  it('una serie uniforme no marca ninguno', () => {
    expect(medir({ maximo: 95 }).tramos).toEqual([]);
  });

  it('una pausa marca solo el segmento de la pausa, en todas las repeticiones', () => {
    const { tramos } = medir({ maximo: 95, pausa: { angulo: 45, ms: 800 } });
    expect(agruparTramos(tramos)).toEqual([{ desde: 40, hasta: 50, repeticiones: 10 }]);
  });

  it('un corte de señal no se confunde con una pausa', () => {
    const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 95, repeticiones: 1 });
    // Se quitan los fotogramas de 40° a 60° de la ida: 400 ms sin señal.
    const cortada = puntos.filter((f) => {
      const angulo = anguloSintetico(f.t, { maximo: 95 });
      return !(f.t < 2400 && angulo > 40 && angulo < 60);
    });
    const { tramos, metricas } = medirSerie(cortada, null, duracionMs, rodilla, parametros);
    expect(tramos).toEqual([]);
    expect(metricas!.senalPerdida).toBeGreaterThan(5);
  });
});

describe('señal perdida', () => {
  it('es cero sin cortes', () => {
    expect(medir({ maximo: 95 }).metricas!.senalPerdida).toBe(0);
  });

  it('los fotogramas con un punto poco visible no son válidos', () => {
    const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 95, repeticiones: 1 });
    for (const f of puntos.slice(10, 20)) f.p[26 - 11][2] = 0.3;
    const { reconstruccion, metricas } = medirSerie(puntos, null, duracionMs, rodilla, parametros);
    expect(reconstruccion.filter((f) => !f.valido)).toHaveLength(10);
    expect(reconstruccion[12].angulo).toBeNull();
    expect(metricas!.senalPerdida).toBeGreaterThan(10);
  });

  it('cuenta también lo que se perdió al empezar y al terminar', () => {
    const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 95, repeticiones: 2 });
    const perdida = (serie: typeof puntos) => medirSerie(serie, null, duracionMs, rodilla, parametros).metricas!.senalPerdida;
    const mitad = duracionMs / 2;
    expect(perdida(puntos.filter((f) => f.t < mitad)), 'salió y no volvió').toBeCloseTo(50, -1);
    expect(perdida(puntos.filter((f) => f.t > mitad)), 'llegó tarde').toBeCloseTo(50, -1);
  });

  it('tras un corte no mezcla los ángulos de antes', () => {
    const puntos = [60, 60, 60, 4, 4, 4].map((a, i) => fotogramaEn(i * 66 + (i > 2 ? 1000 : 0), a, rodilla));
    const { reconstruccion } = medirSerie(puntos, null, 1400, rodilla, parametros);
    expect(reconstruccion.map((f) => Math.round(f.angulo!))).toEqual([60, 60, 60, 4, 4, 4]);
  });

  it.each([[1.02, 0.5], [-0.01, 0.5], [0.5, 1.2], [0.5, -0.3]])(
    'un punto fuera de la imagen (%d, %d) no es válido aunque diga ser visible', (x, y) => {
      const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 95, repeticiones: 1 });
      for (const f of puntos.slice(10, 20)) f.p[28 - 11] = [x, y, 0.94];
      const { reconstruccion } = medirSerie(puntos, null, duracionMs, rodilla, parametros);
      expect(reconstruccion.filter((f) => !f.valido)).toHaveLength(10);
      expect(evaluarCalibracion([puntos[10]], rodilla, CAMARA_POR_DEFECTO)).toMatchObject({ causa: 'No fue visible: tobillo.' });
    });
});

it('regenerar una sesión guardada da el mismo resultado (RF-06)', () => {
  const { puntos, duracionMs } = crearSerieSintetica(rodilla, { maximo: 88, pausa: { angulo: 62, ms: 700 } });
  const original = medirSerie(puntos, null, duracionMs, rodilla, parametros);
  const guardada = JSON.parse(JSON.stringify({ puntos, parametros, ...original }));
  const { reconstruccion, metricas, tramos } = guardada;
  expect(medirSerie(guardada.puntos, null, duracionMs, rodilla, guardada.parametros)).toEqual({
    reconstruccion,
    metricas,
    tramos,
  });
});

describe('calibración', () => {
  const quieto = Array.from({ length: 30 }, (_, i) => fotogramaEn(i * 66, 3, rodilla));

  it('es válida con el paciente quieto y entrega el ángulo de reposo', () => {
    const resultado = evaluarCalibracion(quieto, rodilla, CAMARA_POR_DEFECTO);
    expect(resultado).toEqual({ valida: true, anguloReposo: 3 });
  });

  it('falla si la posición cambia 10° o más, si falta la persona o si no se ve un punto', () => {
    const movido = [...quieto, fotogramaEn(2000, 14, rodilla)];
    expect(evaluarCalibracion(movido, rodilla, CAMARA_POR_DEFECTO)).toMatchObject({ valida: false });
    expect(evaluarCalibracion([...quieto, null], rodilla, CAMARA_POR_DEFECTO)).toMatchObject({ valida: false });
    const oculto = fotogramaEn(0, 3, rodilla);
    oculto.p[24 - 11][2] = 0.1;
    expect(evaluarCalibracion([oculto], rodilla, CAMARA_POR_DEFECTO)).toEqual({
      valida: false,
      causa: 'No fue visible: cadera.',
    });
  });
});
