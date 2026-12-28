import { randomUUID } from 'node:crypto';
import type { Conclusion, ConfiguracionClinica, CuerpoSesion, MovimientoSeguido, NuevoConsentimiento } from '../src/dominio/tipos';
import { medirSerie } from '../src/medicion/medidor';
import { CAMARA_POR_DEFECTO, crearParametros, VERSION_ALGORITMO } from '../src/medicion/parametros';
import { crearSerieSintetica, type OpcionesSerie } from '../src/medicion/serieSintetica';

// Personas ficticias, las mismas del Figma. Todo vive en memoria: al reiniciar vuelve a este estado.

export interface Cuenta {
  rut: string;
  nombre: string;
  /** null hasta que la persona activa la cuenta. */
  contrasena: string | null;
  especialidad?: string;
}

export interface SesionGuardada {
  id: string;
  cuerpo: CuerpoSesion;
  completa: boolean;
  especialista: Cuenta;
}

export interface ConclusionGuardada extends Omit<Conclusion, 'autor'> {
  autor: Cuenta;
}

export interface Paciente extends MovimientoSeguido {
  id: string;
  cuenta: Cuenta;
  contextoClinico: string;
  encargado: Cuenta;
  consentimiento: NuevoConsentimiento | null;
  credencial: { valor: string; expiraEn: string } | null;
  configuracion: ConfiguracionClinica;
  sesiones: SesionGuardada[];
  conclusiones: ConclusionGuardada[];
}

export const CONFIGURACION_INICIAL: ConfiguracionClinica = {
  rangoObjetivo: null,
  sesionesSinCambio: 3,
  sesionesConDisminucion: 2,
  sesionesIndicadas: 8,
  periodoAdherenciaDias: 30,
  adherenciaVisible: true,
  factorPermanencia: 2,
  factorVelocidad: 0.4,
  duracionMinimaTramoMs: 300,
};

const CONTRASENA = 'kinestial';
const haceDias = (dias: number, hora = 10) => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  fecha.setHours(hora, 0, 0, 0);
  return fecha.toISOString();
};

const camila: Cuenta = { rut: '11111111-1', nombre: 'Camila Rojas', contrasena: CONTRASENA, especialidad: 'Kinesiología' };
const daniela: Cuenta = { rut: '22222222-2', nombre: 'Daniela Muñoz', contrasena: CONTRASENA, especialidad: 'Enfermería' };
const ana: Cuenta = { rut: '33333333-3', nombre: 'Ana Torres', contrasena: CONTRASENA };
const maria: Cuenta = { rut: '44444444-4', nombre: 'María Soto', contrasena: CONTRASENA };
const manuel: Cuenta = { rut: '55555555-5', nombre: 'Manuel González', contrasena: null };
const jose: Cuenta = { rut: '66666666-6', nombre: 'José Rojas', contrasena: null };

export const cuentas: Cuenta[] = [camila, daniela, ana, maria, manuel, jose];

/** Encargado y sus adyacentes (RF-10). */
export const adyacentes = new Map<Cuenta, Cuenta[]>([[camila, [daniela]]]);

export const estaCompleta = ({ metricas, repeticionesIndicadas }: CuerpoSesion) =>
  metricas.repeticionesDetectadas >= repeticionesIndicadas && metricas.senalPerdida <= 10;

/** Genera una sesión con el mismo módulo de medición que usa la captura. */
function sesion(paciente: Paciente, dias: number, opciones: OpcionesSerie): SesionGuardada {
  const { articulacion, movimiento, lado, configuracion } = paciente;
  const seguido = { articulacion, movimiento, lado };
  const { puntos, duracionMs } = crearSerieSintetica(seguido, opciones);
  const parametros = crearParametros(CAMARA_POR_DEFECTO, configuracion.rangoObjetivo!, 3, configuracion);
  const { reconstruccion, metricas, tramos } = medirSerie(puntos, null, duracionMs, seguido, parametros);
  const inicio = haceDias(dias);
  const cuerpo: CuerpoSesion = {
    ...seguido,
    inicio,
    fin: new Date(Date.parse(inicio) + duracionMs).toISOString(),
    repeticionesIndicadas: 10,
    versionAlgoritmo: VERSION_ALGORITMO,
    parametros,
    puntos,
    inercial: null,
    reconstruccion,
    metricas: metricas!,
    tramos,
  };
  return { id: randomUUID(), cuerpo, completa: estaCompleta(cuerpo), especialista: camila };
}

function paciente(
  cuenta: Cuenta,
  seguido: MovimientoSeguido,
  contextoClinico: string,
  rango: [number, number] | null,
  mediciones: [number, OpcionesSerie][],
): Paciente {
  const nuevo: Paciente = {
    id: randomUUID(),
    cuenta,
    ...seguido,
    contextoClinico,
    encargado: camila,
    consentimiento: rango ? { fecha: haceDias(30).slice(0, 10), modalidad: 'ESCRITO', titular: 'PACIENTE' } : null,
    credencial: null,
    configuracion: {
      ...CONFIGURACION_INICIAL,
      rangoObjetivo: rango && { minimo: rango[0], maximo: rango[1] },
    },
    sesiones: [],
    conclusiones: [],
  };
  nuevo.sesiones = mediciones.map(([dias, opciones]) => sesion(nuevo, dias, opciones));
  return nuevo;
}

const deAna = paciente(
  ana,
  { articulacion: 'RODILLA', movimiento: 'FLEXION', lado: 'DERECHO' },
  'Postoperatorio de ligamento cruzado anterior.',
  [0, 120],
  [
    [23, { maximo: 72, pausa: { angulo: 45, ms: 900 } }],
    [17, { maximo: 79, pausa: { angulo: 45, ms: 800 } }],
    [12, { maximo: 81, pausa: { angulo: 56, ms: 700 } }],
    [6, { maximo: 90, pausa: { angulo: 65, ms: 700 } }],
    [2, { maximo: 97, pausa: { angulo: 65, ms: 700 } }],
  ],
);

const primeraConclusion = randomUUID();
const ultimaConclusion = randomUUID();
deAna.conclusiones.push(
  {
    id: primeraConclusion,
    autor: camila,
    adheridaA: null,
    observacion: 'Hoy hicimos la primera medición de tu rodilla. Nos va a servir como punto de partida para comparar.',
    indicaciones: 'Camina en terreno plano durante 15 minutos al día.',
    estado: 'PUBLICADA',
    fecha: haceDias(23, 12),
  },
  {
    id: ultimaConclusion,
    autor: camila,
    adheridaA: null,
    observacion:
      'Doblas la rodilla más que en la sesión pasada. Entre los 60 y los 70 grados todavía te detienes un momento, y en esa parte del movimiento vamos a trabajar.',
    indicaciones: 'Dos series de diez flexiones lentas, mañana y tarde. Si aparece dolor, detente y descansa.',
    estado: 'PUBLICADA',
    fecha: haceDias(2, 12),
  },
  {
    id: randomUUID(),
    autor: daniela,
    adheridaA: ultimaConclusion,
    observacion: 'Revisé la zona de la cirugía durante la sesión. Mantén el vendaje como lo conversamos.',
    indicaciones: '',
    estado: 'PUBLICADA',
    fecha: haceDias(2, 13),
  },
);

export const pacientes: Paciente[] = [
  deAna,
  // Una sola sesión completa y otra interrumpida: la evolución todavía no puede comparar.
  paciente(
    maria,
    { articulacion: 'CODO', movimiento: 'FLEXION', lado: 'IZQUIERDO' },
    'Fractura de radio, sin inmovilización desde hace dos semanas.',
    [0, 135],
    [
      [9, { maximo: 88 }],
      [4, { maximo: 80, repeticiones: 4 }],
    ],
  ),
  // Cuatro sesiones sin cambio detectable: activa el aviso.
  paciente(
    manuel,
    { articulacion: 'HOMBRO', movimiento: 'FLEXION', lado: 'DERECHO' },
    'Lesión del manguito rotador, tratamiento sin cirugía.',
    [0, 160],
    [
      [20, { maximo: 102, pausa: { angulo: 85, ms: 800 } }],
      [15, { maximo: 104, pausa: { angulo: 85, ms: 800 } }],
      [10, { maximo: 101, pausa: { angulo: 85, ms: 900 } }],
      [5, { maximo: 103, pausa: { angulo: 85, ms: 800 } }],
    ],
  ),
  // Sin consentimiento: no se puede medir (RF-01).
  paciente(jose, { articulacion: 'HOMBRO', movimiento: 'ABDUCCION', lado: 'IZQUIERDO' }, 'Luxación de hombro.', null, []),
];
