import type {
  FotogramaPuntos,
  FotogramaReconstruccion,
  Metricas,
  MovimientoSeguido,
  MuestraInercial,
  ParametrosMedicion,
  Tramo,
} from '@/dominio/tipos';
import { calcularAngulo, redondear, verticesDe, visibilidades } from './geometria';
import { definicionDe } from './movimientos';
import { detectarTramos, type AnguloEnTiempo } from './tramos';

/** Distancia al reposo bajo la cual se considera que la articulación está en la posición de partida. */
const CERCA_DEL_REPOSO = 5;

export interface Repeticion {
  numero: number;
  /** Desde la posición de partida hasta el ángulo máximo: es el arco que se analiza. */
  faseDeIda: AnguloEnTiempo[];
  /** Menor ángulo desde que terminó la repetición anterior (o empezó la captura) hasta que empezó esta. */
  anguloDePartida: number;
}

/**
 * Mide un movimiento fotograma a fotograma (arquitectura.md, 4.3). La captura en vivo y la revisión
 * usan esta misma clase, y cada resultado depende solo de fotogramas pasados: por eso la misma serie
 * produce siempre la misma representación (RF-04).
 */
export class Medidor {
  readonly reconstruccion: FotogramaReconstruccion[] = [];
  readonly repeticiones: Repeticion[] = [];
  readonly tramos: Tramo[] = [];

  private readonly definicion;
  /** Ángulos sin suavizar desde el último corte de señal. */
  private crudos: number[] = [];
  private readonly validos: AnguloEnTiempo[] = [];
  private enRepeticion = false;
  private inicioFase = 0;
  private indiceMaximo = 0;
  private anguloDePartida = 0;
  private finAnterior = 0;

  constructor(
    private readonly seguido: MovimientoSeguido,
    private readonly parametros: ParametrosMedicion,
  ) {
    this.definicion = definicionDe(seguido);
  }

  agregar(fotograma: FotogramaPuntos): FotogramaReconstruccion {
    const { definicion, parametros } = this;
    const vertices = verticesDe(fotograma, definicion, this.seguido.lado, parametros.camara);
    const valido = visibilidades(fotograma, definicion, this.seguido.lado).every(
      (v) => v >= parametros.visibilidadMinima,
    );

    let angulo: number | null = null;
    if (valido) {
      // Tras un corte se empieza de nuevo: promediar con lo anterior inventaría ángulos intermedios.
      const previo = this.validos[this.validos.length - 1];
      if (previo && fotograma.t - previo.t > parametros.corteSenalMs) this.crudos = [];
      this.crudos.push(calcularAngulo(vertices, definicion.referencia));
      const ventana = this.crudos.slice(-parametros.ventanaSuavizado);
      angulo = redondear(ventana.reduce((suma, a) => suma + a, 0) / ventana.length, 2);
      this.validos.push({ t: fotograma.t, angulo });
      this.seguirRepeticion();
    }

    const resultado = { t: fotograma.t, vertices, angulo, valido };
    this.reconstruccion.push(resultado);
    return resultado;
  }

  /** Dos umbrales distintos, 15° para empezar y 10° para terminar: una oscilación no cuenta doble. */
  private seguirRepeticion() {
    const { validos, parametros } = this;
    const actual = validos.length - 1;
    const sobreReposo = validos[actual].angulo - parametros.anguloReposo;

    if (!this.enRepeticion) {
      if (sobreReposo <= parametros.umbralInicioRepeticion) return;
      this.enRepeticion = true;
      this.inicioFase = this.buscarInicioFase(actual);
      this.anguloDePartida = validos
        .slice(this.finAnterior, actual + 1)
        .reduce((menor, v) => Math.min(menor, v.angulo), Infinity);
      this.indiceMaximo = actual;
      return;
    }

    if (validos[actual].angulo > validos[this.indiceMaximo].angulo) this.indiceMaximo = actual;
    if (sobreReposo >= parametros.umbralFinRepeticion) return;

    const numero = this.repeticiones.length + 1;
    const faseDeIda = validos.slice(this.inicioFase, this.indiceMaximo + 1);
    this.repeticiones.push({ numero, faseDeIda, anguloDePartida: this.anguloDePartida });
    this.tramos.push(...detectarTramos(faseDeIda, numero, parametros));
    this.enRepeticion = false;
    this.finAnterior = actual;
  }

  /** Último fotograma cerca del reposo; si no hubo, el de ángulo más bajo desde la repetición anterior. */
  private buscarInicioFase(actual: number): number {
    let masBajo = actual;
    for (let i = actual; i >= this.finAnterior; i--) {
      const { angulo } = this.validos[i];
      if (Math.abs(angulo - this.parametros.anguloReposo) < CERCA_DEL_REPOSO) return i;
      if (angulo < this.validos[masBajo].angulo) masBajo = i;
    }
    return masBajo;
  }

  /** Lapsos de más de 200 ms sin un fotograma válido, también al empezar y al terminar, como porcentaje de la captura. */
  private senalPerdida(duracionMs: number): number {
    const instantes = [0, ...this.validos.map((v) => v.t), duracionMs];
    let perdida = 0;
    for (let i = 1; i < instantes.length; i++) {
      const lapso = instantes[i] - instantes[i - 1];
      if (lapso > this.parametros.corteSenalMs) perdida += lapso;
    }
    return duracionMs > 0 ? (perdida / duracionMs) * 100 : 0;
  }

  /** Devuelve null si no hubo ningún fotograma válido: no hay nada que informar. */
  metricas(duracionMs: number, inercial: MuestraInercial[] | null): Metricas | null {
    if (this.validos.length === 0) return null;
    const fases = this.repeticiones.map((r) => ({ inicio: r.faseDeIda[0], fin: r.faseDeIda[r.faseDeIda.length - 1] }));
    const angulos = this.validos.map((v) => v.angulo);
    // Sin repeticiones terminadas se informan los extremos de toda la captura.
    const maximos = fases.length ? fases.map((f) => f.fin.angulo) : angulos;
    const minimos = fases.length ? this.repeticiones.map((r) => r.anguloDePartida) : angulos;
    const grados = fases.reduce((suma, f) => suma + f.fin.angulo - f.inicio.angulo, 0);
    const segundos = fases.reduce((suma, f) => suma + f.fin.t - f.inicio.t, 0) / 1000;

    return {
      anguloMaximo: redondear(maximos.reduce((a, b) => Math.max(a, b)), 1),
      anguloMinimo: redondear(minimos.reduce((a, b) => Math.min(a, b)), 1),
      velocidadMedia: segundos > 0 ? redondear(grados / segundos, 1) : 0,
      repeticionesDetectadas: this.repeticiones.length,
      senalPerdida: redondear(this.senalPerdida(duracionMs), 1),
      duracionMs: Math.round(duracionMs),
      ...metricasSensor(inercial),
    };
  }
}

function metricasSensor(inercial: MuestraInercial[] | null) {
  if (!inercial) return { velocidadMediaSensor: null, tiempoEnMovimientoMs: null };
  const enMovimiento = inercial.filter((m) => m.mov);
  const suma = enMovimiento.reduce((total, m) => total + Math.hypot(...m.giro), 0);
  // El sensor muestrea a 50 Hz: cada muestra representa 20 ms.
  return {
    velocidadMediaSensor: enMovimiento.length ? redondear(suma / enMovimiento.length, 1) : 0,
    tiempoEnMovimientoMs: enMovimiento.length * 20,
  };
}

/** Mide una serie ya capturada. Sirve para regenerar una sesión guardada (RF-06). */
export function medirSerie(
  puntos: FotogramaPuntos[],
  inercial: MuestraInercial[] | null,
  duracionMs: number,
  seguido: MovimientoSeguido,
  parametros: ParametrosMedicion,
) {
  const medidor = new Medidor(seguido, parametros);
  for (const fotograma of puntos) medidor.agregar(fotograma);
  return {
    reconstruccion: medidor.reconstruccion,
    metricas: medidor.metricas(duracionMs, inercial),
    tramos: medidor.tramos,
  };
}
