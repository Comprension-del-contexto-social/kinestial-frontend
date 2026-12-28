import { describe, expect, it } from 'vitest';
import { calcularAdherencia, calcularAvisos, variacionEntre } from '../simulador/comparacion';
import { CONFIGURACION_INICIAL } from '../simulador/datos';

const configuracion = { ...CONFIGURACION_INICIAL, rangoObjetivo: { minimo: 0, maximo: 120 } };
const serie = (...maximos: number[]) =>
  maximos.map((anguloMaximo) => ({ fecha: '2026-12-28T10:00:00Z', completa: true, anguloMaximo, anguloMinimo: 3 }));

describe('variación (RNF-01)', () => {
  it('bajo 5° no informa la diferencia; con 5° exactos, sí', () => {
    expect(variacionEntre(80, 75.1)).toEqual({ detectable: false, incertidumbre: 5 });
    expect(variacionEntre(89.1, 84.1)).toEqual({ detectable: true, diferencia: 5, incertidumbre: 5 });
  });
});

describe('avisos (RF-07)', () => {
  it('sin cambio: compara las 3 últimas con la anterior a ellas', () => {
    expect(calcularAvisos(serie(80, 82, 79, 83), configuracion).estancamiento.activo).toBe(true);
    expect(calcularAvisos(serie(82, 79, 83), configuracion).estancamiento.activo).toBe(false);
  });

  it('un aumento lento de 4° por sesión no se informa como falta de cambio (T13)', () => {
    expect(calcularAvisos(serie(80, 84, 88, 92), configuracion).estancamiento.activo).toBe(false);
  });

  it('disminución: las 2 últimas quedan 5° o más por debajo de la referencia', () => {
    expect(calcularAvisos(serie(90, 84, 83), configuracion).retrocesoSostenido.activo).toBe(true);
    expect(calcularAvisos(serie(90, 84, 87), configuracion).retrocesoSostenido.activo).toBe(false);
  });

  it('rango objetivo: dos sesiones seguidas, con tolerancia de 5°', () => {
    expect(calcularAvisos(serie(116, 118), configuracion).rangoObjetivoAlcanzado).toBe(true);
    expect(calcularAvisos(serie(114, 118), configuracion).rangoObjetivoAlcanzado).toBe(false);
  });
});

it('la adherencia cuenta las sesiones del periodo, completas o no', () => {
  const ahora = Date.parse('2026-12-28T12:00:00Z');
  const sesiones = [
    { fecha: '2026-11-01T10:00:00Z', completa: true, anguloMaximo: 80, anguloMinimo: 3 },
    { fecha: '2026-12-10T10:00:00Z', completa: false, anguloMaximo: 80, anguloMinimo: 3 },
    { fecha: '2026-12-20T10:00:00Z', completa: true, anguloMaximo: 80, anguloMinimo: 3 },
  ];
  expect(calcularAdherencia(sesiones, configuracion, ahora)).toEqual({ realizadas: 2, indicadas: 8, periodoDias: 30 });
});
