import type { Adherencia, ConfiguracionClinica, Evolucion, Rango, VariacionAngular } from '../src/dominio/tipos';
import { INCERTIDUMBRE } from '../src/medicion/parametros';

// Comparación entre sesiones (arquitectura.md, 4.5). En el sistema real la calcula el backend.

export interface SesionComparable {
  fecha: string;
  completa: boolean;
  anguloMaximo: number;
  anguloMinimo: number;
}

/** Se redondea a un decimal, el de los ángulos guardados: 89,1 menos 84,1 no da 5 exacto en binario. */
const diferencia = (a: number, b: number) => Math.round((a - b) * 10) / 10;

export function variacionEntre(actual: number, anterior: number): VariacionAngular {
  const cambio = diferencia(actual, anterior);
  return Math.abs(cambio) >= INCERTIDUMBRE
    ? { detectable: true, diferencia: cambio, incertidumbre: INCERTIDUMBRE }
    : { detectable: false, incertidumbre: INCERTIDUMBRE };
}

/** Las últimas `n` sesiones cumplen la condición frente a la sesión anterior a ellas (T13). */
function cumplenUltimas(completas: SesionComparable[], n: number, condicion: (cambio: number) => boolean): boolean {
  if (completas.length < n + 1) return false;
  const referencia = completas[completas.length - n - 1].anguloMaximo;
  return completas.slice(-n).every((s) => condicion(diferencia(s.anguloMaximo, referencia)));
}

function rangoAlcanzado(completas: SesionComparable[], rango: Rango | null): boolean {
  if (!rango || completas.length < 2) return false;
  return completas
    .slice(-2)
    .every((s) => s.anguloMaximo >= rango.maximo - INCERTIDUMBRE && s.anguloMinimo <= rango.minimo + INCERTIDUMBRE);
}

/** `completas` va de la más antigua a la más reciente, sin las sesiones incompletas (T14). */
export function calcularAvisos(completas: SesionComparable[], configuracion: ConfiguracionClinica): Evolucion['avisos'] {
  const { sesionesSinCambio, sesionesConDisminucion, rangoObjetivo } = configuracion;
  return {
    estancamiento: {
      activo: cumplenUltimas(completas, sesionesSinCambio, (cambio) => Math.abs(cambio) < INCERTIDUMBRE),
      umbral: sesionesSinCambio,
    },
    retrocesoSostenido: {
      activo: cumplenUltimas(completas, sesionesConDisminucion, (cambio) => cambio <= -INCERTIDUMBRE),
      umbral: sesionesConDisminucion,
    },
    rangoObjetivoAlcanzado: rangoAlcanzado(completas, rangoObjetivo),
  };
}

export function calcularAdherencia(
  sesiones: SesionComparable[],
  { sesionesIndicadas, periodoAdherenciaDias }: ConfiguracionClinica,
  ahora = Date.now(),
): Adherencia {
  const desde = ahora - periodoAdherenciaDias * 86_400_000;
  return {
    realizadas: sesiones.filter((s) => Date.parse(s.fecha) >= desde).length,
    indicadas: sesionesIndicadas,
    periodoDias: periodoAdherenciaDias,
  };
}
