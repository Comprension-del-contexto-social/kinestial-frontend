import type { ConfiguracionClinica, ParametrosCamara, ParametrosMedicion, Rango } from '@/dominio/tipos';

/** Cambiar una fórmula o un valor fijo obliga a subir esta versión (RNF-07). */
export const VERSION_ALGORITMO = '1.0.0';

export const INCERTIDUMBRE = 5;
export const ANCHO_SEGMENTO = 10;

export const CALIBRACION = { duracionMs: 2000, variacionMaxima: 10 };

export const CAMARA_POR_DEFECTO: ParametrosCamara = { ancho: 640, alto: 480, fps: 15 };

/** Valores fijos de la versión 1 (arquitectura.md, 4.7). */
const FIJOS = {
  visibilidadMinima: 0.5,
  ventanaSuavizado: 3,
  umbralInicioRepeticion: 15,
  umbralFinRepeticion: 10,
  corteSenalMs: 200,
  correccionCamaraMs: 0,
  incertidumbre: INCERTIDUMBRE,
};

type FactoresTramo = Pick<ConfiguracionClinica, 'factorPermanencia' | 'factorVelocidad' | 'duracionMinimaTramoMs'>;

export function crearParametros(
  camara: ParametrosCamara,
  rangoObjetivo: Rango,
  anguloReposo: number,
  { factorPermanencia, factorVelocidad, duracionMinimaTramoMs }: FactoresTramo,
): ParametrosMedicion {
  return { camara, rangoObjetivo, anguloReposo, factorPermanencia, factorVelocidad, duracionMinimaTramoMs, ...FIJOS };
}
