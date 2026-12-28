import type { CuerpoSesion, FotogramaPuntos, MovimientoSeguido, MuestraInercial, ParametrosMedicion } from '@/dominio/tipos';
import { Medidor } from '@/medicion/medidor';
import { VERSION_ALGORITMO } from '@/medicion/parametros';

/**
 * Una captura en curso: junta las dos series sobre un mismo reloj y arma el cuerpo de la sesión.
 * El reloj se detiene en las pausas, para que una pausa no cuente como señal perdida.
 */
export class Captura {
  readonly sesionId = crypto.randomUUID();
  readonly medidor: Medidor;
  private readonly puntos: FotogramaPuntos[] = [];
  private readonly inercial: MuestraInercial[] = [];
  private readonly inicio = new Date();
  private acumulado = 0;
  private desde: number | null;

  constructor(
    private readonly seguido: MovimientoSeguido,
    private readonly parametros: ParametrosMedicion,
    private readonly repeticionesIndicadas: number,
    private readonly conSensor: boolean,
    private readonly reloj = () => performance.now(),
  ) {
    this.medidor = new Medidor(seguido, parametros);
    this.desde = reloj();
  }

  get pausada() {
    return this.desde === null;
  }

  /** Milisegundos de captura, sin contar las pausas, en el instante `marca`. */
  tiempo(marca = this.reloj()) {
    return this.acumulado + (this.desde === null ? 0 : Math.max(0, marca - this.desde));
  }

  pausar() {
    this.acumulado = this.tiempo();
    this.desde = null;
  }

  reanudar() {
    this.desde = this.reloj();
  }

  /** Un fotograma sin persona no se guarda: el hueco que deja ya cuenta como señal perdida. */
  agregarPuntos(p: FotogramaPuntos['p'] | null, marca: number) {
    if (this.pausada || !p) return;
    const fotograma = { t: Math.round(this.tiempo(marca) - this.parametros.correccionCamaraMs), p };
    this.puntos.push(fotograma);
    this.medidor.agregar(fotograma);
  }

  agregarMuestra(muestra: Omit<MuestraInercial, 't'>, marca: number) {
    if (!this.pausada) this.inercial.push({ t: Math.round(this.tiempo(marca)), ...muestra });
  }

  /** Devuelve null si nunca se vio la articulación: no hay medición que guardar. */
  finalizar(): CuerpoSesion | null {
    if (!this.pausada) this.pausar();
    // Un sensor calibrado que no llegó a enviar nada equivale a medir sin él: el backend no admite una serie vacía.
    const inercial = this.conSensor && this.inercial.length > 0 ? this.inercial : null;
    const metricas = this.medidor.metricas(this.acumulado, inercial);
    if (!metricas) return null;
    const { articulacion, movimiento, lado } = this.seguido;
    return {
      inicio: this.inicio.toISOString(),
      fin: new Date().toISOString(),
      articulacion,
      movimiento,
      lado,
      repeticionesIndicadas: this.repeticionesIndicadas,
      versionAlgoritmo: VERSION_ALGORITMO,
      parametros: this.parametros,
      puntos: this.puntos,
      inercial,
      reconstruccion: this.medidor.reconstruccion,
      metricas,
      tramos: this.medidor.tramos,
    };
  }
}
