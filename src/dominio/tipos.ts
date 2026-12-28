// Tipos del contrato de API (contrato-api.md). Los nombres de campos son los del JSON.

export type Rol = 'ESPECIALISTA' | 'PACIENTE';
export type Articulacion = 'RODILLA' | 'CODO' | 'HOMBRO';
export type Movimiento = 'FLEXION' | 'ABDUCCION';
export type Lado = 'IZQUIERDO' | 'DERECHO';

/** Todo ángulo que se muestra llega con su incertidumbre (RNF-01). */
export interface MedicionAngular {
  valor: number;
  incertidumbre: number;
}

/** Si no es detectable, la API no envía la diferencia: así no se puede mostrar por error. */
export type VariacionAngular =
  | { detectable: true; diferencia: number; incertidumbre: number }
  | { detectable: false; incertidumbre: number };

export interface Rango {
  minimo: number;
  maximo: number;
}

export interface Usuario {
  nombre: string;
  rol: Rol;
  especialidad?: string;
  institucion?: string;
}

/** El movimiento que sigue una ficha. Cada paciente tiene uno (ADR 0001, T17). */
export interface MovimientoSeguido {
  articulacion: Articulacion;
  movimiento: Movimiento;
  lado: Lado;
}

export interface PacienteListado extends MovimientoSeguido {
  id: string;
  nombre: string;
  consentimientoVigente: boolean;
  fechaUltimaSesion: string | null;
  relacion: 'ENCARGADO' | 'ADYACENTE';
}

export interface ConfiguracionClinica {
  rangoObjetivo: Rango | null;
  sesionesSinCambio: number;
  sesionesConDisminucion: number;
  sesionesIndicadas: number;
  periodoAdherenciaDias: number;
  adherenciaVisible: boolean;
  factorPermanencia: number;
  factorVelocidad: number;
  duracionMinimaTramoMs: number;
}

export interface ParametrosCamara {
  ancho: number;
  alto: number;
  fps: number;
}

export interface Ficha extends MovimientoSeguido {
  id: string;
  nombre: string;
  rut: string;
  contextoClinico: string;
  relacion: 'ENCARGADO' | 'ADYACENTE';
  consentimientoVigente: boolean;
  estadoCuenta: 'PENDIENTE' | 'ACTIVA' | 'BLOQUEADA';
  configuracion: ConfiguracionClinica;
  ultimaSesion: { fecha: string; repeticionesIndicadas: number; camara: ParametrosCamara } | null;
}

export interface NuevoPaciente extends MovimientoSeguido {
  rut: string;
  nombre: string;
  contextoClinico: string;
}

export interface NuevoConsentimiento {
  fecha: string;
  modalidad: 'ESCRITO' | 'DIGITAL';
  titular: 'PACIENTE' | 'TERCERO';
  tercero?: { nombre: string; rut: string; relacion: string };
}

export interface Credencial {
  credencial: string;
  expiraEn: string;
}

// Sesión de medición: cuerpo del PUT

/** `p` lleva los puntos 11 a 32 de MediaPipe, en orden, como [x, y, visibilidad]. */
export interface FotogramaPuntos {
  t: number;
  p: [number, number, number][];
}

export interface MuestraInercial {
  t: number;
  ms: number;
  acel: [number, number, number];
  giro: [number, number, number];
  mov: boolean;
}

export type Punto = [number, number];

export interface FotogramaReconstruccion {
  t: number;
  /** Los tres puntos del movimiento, en píxeles: proximal, articulación y distal. */
  vertices: [Punto, Punto, Punto];
  /** Ángulo suavizado. Es null si el fotograma no es válido. */
  angulo: number | null;
  valido: boolean;
}

export interface ParametrosMedicion {
  camara: ParametrosCamara;
  rangoObjetivo: Rango;
  anguloReposo: number;
  factorPermanencia: number;
  factorVelocidad: number;
  duracionMinimaTramoMs: number;
  visibilidadMinima: number;
  ventanaSuavizado: number;
  umbralInicioRepeticion: number;
  umbralFinRepeticion: number;
  corteSenalMs: number;
  correccionCamaraMs: number;
  incertidumbre: number;
}

export interface Metricas {
  anguloMaximo: number;
  anguloMinimo: number;
  velocidadMedia: number;
  repeticionesDetectadas: number;
  senalPerdida: number;
  duracionMs: number;
  velocidadMediaSensor: number | null;
  tiempoEnMovimientoMs: number | null;
}

export interface Tramo {
  repeticion: number;
  desde: number;
  hasta: number;
  criterio: 'PERMANENCIA' | 'VELOCIDAD' | 'AMBOS';
  tiempoMs: number;
}

export interface CuerpoSesion extends MovimientoSeguido {
  inicio: string;
  fin: string;
  repeticionesIndicadas: number;
  versionAlgoritmo: string;
  parametros: ParametrosMedicion;
  puntos: FotogramaPuntos[];
  inercial: MuestraInercial[] | null;
  reconstruccion: FotogramaReconstruccion[];
  metricas: Metricas;
  tramos: Tramo[];
}

// Sesiones guardadas

/** Un segmento de 10° marcado, con el número de repeticiones en que apareció. */
export interface TramoAgrupado {
  desde: number;
  hasta: number;
  repeticiones: number;
}

export interface ResumenSesion extends MovimientoSeguido {
  id: string;
  fecha: string;
  completa: boolean;
  repeticiones: { indicadas: number; detectadas: number };
  anguloMaximo: MedicionAngular;
  anguloMinimo: MedicionAngular;
  velocidadMedia: number;
  velocidadMediaSensor: number | null;
  senalPerdida: number;
  duracionMs: number;
  conSensor: boolean;
  versionAlgoritmo: string;
  especialista: { nombre: string; especialidad: string };
  rangoObjetivo: Rango;
  camara: ParametrosCamara;
  tramos: TramoAgrupado[];
  reconstruccion: FotogramaReconstruccion[];
}

// Evolución y conclusiones

export interface SesionEvolucion {
  id: string;
  fecha: string;
  completa: boolean;
  repeticiones: { indicadas: number; detectadas: number };
  anguloMaximo: MedicionAngular;
  variacion: VariacionAngular | null;
  tramos: TramoAgrupado[];
}

export interface Adherencia {
  realizadas: number;
  indicadas: number;
  periodoDias: number;
}

export interface Evolucion extends MovimientoSeguido {
  rangoObjetivo: Rango | null;
  sesiones: SesionEvolucion[];
  basal: { sesionId: string; anguloMaximo: MedicionAngular } | null;
  avisos: {
    estancamiento: { activo: boolean; umbral: number };
    retrocesoSostenido: { activo: boolean; umbral: number };
    rangoObjetivoAlcanzado: boolean;
  };
  adherencia: Adherencia;
}

export interface Conclusion {
  id: string;
  autor: { nombre: string; especialidad: string; esEncargado: boolean };
  adheridaA: string | null;
  observacion: string;
  indicaciones: string;
  estado: 'BORRADOR' | 'PUBLICADA';
  fecha: string;
}

export interface TextoConclusion {
  observacion: string;
  indicaciones: string;
  adheridaA: string | null;
}

// Panel del paciente

export interface ConclusionPanel {
  autor: string;
  especialidad: string;
  fecha: string;
  observacion: string;
  indicaciones: string;
}

export interface PuntoEvolucion {
  fecha: string;
  anguloMaximo: MedicionAngular;
}

export interface MiPanel {
  conclusionEncargado: (ConclusionPanel & { adheridas: ConclusionPanel[] }) | null;
  conclusionesAdyacentes: ConclusionPanel[];
  ultimaMedicion: (PuntoEvolucion & { variacion: VariacionAngular | null }) | null;
  evolucion: PuntoEvolucion[];
  rangoObjetivo: Rango | null;
  /** Ausente si el especialista ocultó el indicador (RF-09). */
  adherencia?: Adherencia;
}

export interface MiHistorial {
  conclusiones: ConclusionPanel[];
  sesiones: (PuntoEvolucion & { id: string; variacion: VariacionAngular | null })[];
  rangoObjetivo: Rango | null;
}
