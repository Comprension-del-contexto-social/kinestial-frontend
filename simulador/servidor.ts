import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Conclusion, ConclusionPanel, MedicionAngular, ResumenSesion, SesionEvolucion } from '../src/dominio/tipos';
import { esRutValido } from '../src/dominio/rut';
import { MOVIMIENTOS } from '../src/medicion/movimientos';
import { INCERTIDUMBRE } from '../src/medicion/parametros';
import { agruparTramos } from '../src/medicion/tramos';
import { calcularAdherencia, calcularAvisos, variacionEntre, type SesionComparable } from './comparacion';
import {
  adyacentes,
  CONFIGURACION_INICIAL,
  cuentas,
  estaCompleta,
  pacientes,
  type ConclusionGuardada,
  type Cuenta,
  type Paciente,
  type SesionGuardada,
} from './datos';

// Sustituto del backend para desarrollo. Sigue contrato-api.md, con contraseñas en claro y sin
// base de datos: no es una referencia de seguridad.

class Rechazo extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

interface Contexto {
  yo: Cuenta;
  cuerpo: any;
  /** Lo que capturaron los paréntesis de la ruta. */
  partes: string[];
}

const sesionesWeb = new Map<string, Cuenta>();

const noExiste = () => new Rechazo(404, 'NO_ENCONTRADO', 'No se encontró lo que buscas.');
const invalido = (mensaje: string) => new Rechazo(400, 'DATOS_INVALIDOS', mensaje);
const angulo = (valor: number): MedicionAngular => ({ valor, incertidumbre: INCERTIDUMBRE });
const nuevaCredencial = (dias = 7) => ({
  valor: randomBytes(32).toString('base64url'),
  expiraEn: new Date(Date.now() + dias * 86_400_000).toISOString(),
});

const relacionCon = (p: Paciente, yo: Cuenta) =>
  p.encargado === yo ? 'ENCARGADO' : adyacentes.get(p.encargado)?.includes(yo) ? 'ADYACENTE' : null;

/** Para un especialista sin relación, el paciente no existe: 404 y no 403. */
function pacienteDe(yo: Cuenta, id: string): Paciente {
  const paciente = pacientes.find((p) => p.id === id);
  if (!paciente || !relacionCon(paciente, yo)) throw noExiste();
  return paciente;
}

function miFicha(yo: Cuenta): Paciente {
  const paciente = pacientes.find((p) => p.cuenta === yo);
  if (!paciente) throw noExiste();
  return paciente;
}

function sesionDe(paciente: Paciente, id: string): SesionGuardada {
  const sesion = paciente.sesiones.find((s) => s.id === id);
  if (!sesion) throw noExiste();
  return sesion;
}

const datosUsuario = (c: Cuenta) => ({
  nombre: c.nombre,
  rol: c.especialidad ? 'ESPECIALISTA' : 'PACIENTE',
  ...(c.especialidad && { especialidad: c.especialidad, institucion: 'Centro de Salud Providencia' }),
});

const comparable = ({ cuerpo, completa }: SesionGuardada): SesionComparable => ({
  fecha: cuerpo.inicio,
  completa,
  anguloMaximo: cuerpo.metricas.anguloMaximo,
  anguloMinimo: cuerpo.metricas.anguloMinimo,
});

const enOrden = (p: Paciente) => [...p.sesiones].sort((a, b) => a.cuerpo.inicio.localeCompare(b.cuerpo.inicio));

function sesionesConVariacion(p: Paciente): SesionEvolucion[] {
  let anterior: number | null = null;
  return enOrden(p).map(({ id, cuerpo, completa }) => {
    const maximo = cuerpo.metricas.anguloMaximo;
    const variacion = completa && anterior !== null ? variacionEntre(maximo, anterior) : null;
    if (completa) anterior = maximo;
    return {
      id,
      fecha: cuerpo.inicio,
      completa,
      repeticiones: { indicadas: cuerpo.repeticionesIndicadas, detectadas: cuerpo.metricas.repeticionesDetectadas },
      anguloMaximo: angulo(maximo),
      variacion,
      tramos: agruparTramos(cuerpo.tramos),
    };
  });
}

const resumen = ({ id, cuerpo, completa, especialista }: SesionGuardada): ResumenSesion => ({
  id,
  fecha: cuerpo.inicio,
  articulacion: cuerpo.articulacion,
  movimiento: cuerpo.movimiento,
  lado: cuerpo.lado,
  completa,
  repeticiones: { indicadas: cuerpo.repeticionesIndicadas, detectadas: cuerpo.metricas.repeticionesDetectadas },
  anguloMaximo: angulo(cuerpo.metricas.anguloMaximo),
  anguloMinimo: angulo(cuerpo.metricas.anguloMinimo),
  velocidadMedia: cuerpo.metricas.velocidadMedia,
  velocidadMediaSensor: cuerpo.metricas.velocidadMediaSensor,
  senalPerdida: cuerpo.metricas.senalPerdida,
  duracionMs: cuerpo.metricas.duracionMs,
  conSensor: cuerpo.inercial !== null,
  versionAlgoritmo: cuerpo.versionAlgoritmo,
  especialista: { nombre: especialista.nombre, especialidad: especialista.especialidad! },
  rangoObjetivo: cuerpo.parametros.rangoObjetivo,
  camara: cuerpo.parametros.camara,
  tramos: agruparTramos(cuerpo.tramos),
  reconstruccion: cuerpo.reconstruccion,
});

const conclusionCompleta = (p: Paciente, c: ConclusionGuardada): Conclusion => ({
  ...c,
  autor: { nombre: c.autor.nombre, especialidad: c.autor.especialidad!, esEncargado: c.autor === p.encargado },
});

const conclusionPanel = (c: ConclusionGuardada): ConclusionPanel => ({
  autor: c.autor.nombre,
  especialidad: c.autor.especialidad!,
  fecha: c.fecha,
  observacion: c.observacion,
  indicaciones: c.indicaciones,
});

const publicadas = (p: Paciente) =>
  p.conclusiones.filter((c) => c.estado === 'PUBLICADA').sort((a, b) => b.fecha.localeCompare(a.fecha));

function validarConclusion(p: Paciente, yo: Cuenta, { observacion, indicaciones, adheridaA }: any) {
  if (!observacion?.trim() && !indicaciones?.trim()) throw invalido('Escribe al menos uno de los dos textos.');
  const destino = adheridaA && publicadas(p).find((c) => c.id === adheridaA);
  if (adheridaA && (yo === p.encargado || destino?.autor !== p.encargado)) throw invalido('La conclusión a la que se adhiere no es válida.');
  return { observacion: observacion.trim(), indicaciones: indicaciones.trim(), adheridaA: adheridaA ?? null };
}

function borradorPropio(p: Paciente, yo: Cuenta, id: string) {
  const conclusion = p.conclusiones.find((c) => c.id === id && c.autor === yo);
  if (!conclusion) throw noExiste();
  if (conclusion.estado === 'PUBLICADA') throw new Rechazo(409, 'YA_PUBLICADA', 'La conclusión ya está publicada.');
  return conclusion;
}

type Ruta = [metodo: string, patron: RegExp, acceso: 'ESPECIALISTA' | 'PACIENTE' | 'AMBOS', (c: Contexto) => [number, unknown?]];

const RUTAS: Ruta[] = [
  ['GET', /^\/autenticacion\/yo$/, 'AMBOS', ({ yo }) => [200, datosUsuario(yo)]],

  ['GET', /^\/pacientes$/, 'ESPECIALISTA', ({ yo }) => [
    200,
    pacientes
      .filter((p) => relacionCon(p, yo))
      .map((p) => ({
        id: p.id,
        nombre: p.cuenta.nombre,
        articulacion: p.articulacion,
        movimiento: p.movimiento,
        lado: p.lado,
        consentimientoVigente: p.consentimiento !== null,
        fechaUltimaSesion: enOrden(p).at(-1)?.cuerpo.inicio ?? null,
        relacion: relacionCon(p, yo),
      })),
  ]],
  ['POST', /^\/pacientes$/, 'ESPECIALISTA', ({ yo, cuerpo }) => {
    const { rut, nombre, contextoClinico, articulacion, movimiento, lado } = cuerpo;
    if (!esRutValido(rut ?? '')) throw invalido('El RUT no es válido.');
    if (!MOVIMIENTOS.some((m) => m.articulacion === articulacion && m.movimiento === movimiento)) {
      throw invalido('El movimiento no corresponde a la articulación.');
    }
    if (cuentas.some((c) => c.rut === rut)) {
      throw new Rechazo(409, 'FICHA_NO_CREADA', 'No fue posible crear la ficha con ese RUT.');
    }
    const cuenta: Cuenta = { rut, nombre, contrasena: null };
    const credencial = nuevaCredencial();
    const id = randomUUID();
    cuentas.push(cuenta);
    pacientes.push({
      id, cuenta, articulacion, movimiento, lado, contextoClinico, credencial,
      encargado: yo,
      consentimiento: null,
      configuracion: { ...CONFIGURACION_INICIAL },
      sesiones: [],
      conclusiones: [],
    });
    return [201, { id, credencial: credencial.valor, expiraEn: credencial.expiraEn }];
  }],
  ['GET', /^\/pacientes\/([^/]+)$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    const ultima = enOrden(p).at(-1)?.cuerpo;
    return [200, {
      id: p.id,
      nombre: p.cuenta.nombre,
      rut: p.cuenta.rut,
      contextoClinico: p.contextoClinico,
      articulacion: p.articulacion,
      movimiento: p.movimiento,
      lado: p.lado,
      relacion: relacionCon(p, yo),
      consentimientoVigente: p.consentimiento !== null,
      estadoCuenta: p.cuenta.contrasena ? 'ACTIVA' : 'PENDIENTE',
      configuracion: p.configuracion,
      ultimaSesion: ultima
        ? { fecha: ultima.inicio, repeticionesIndicadas: ultima.repeticionesIndicadas, camara: ultima.parametros.camara }
        : null,
    }];
  }],
  ['POST', /^\/pacientes\/([^/]+)\/consentimiento$/, 'ESPECIALISTA', ({ yo, partes, cuerpo }) => {
    const p = pacienteDe(yo, partes[0]);
    if (p.consentimiento) throw new Rechazo(409, 'YA_REGISTRADO', 'La ficha ya tiene un consentimiento vigente.');
    p.consentimiento = cuerpo;
    return [201, cuerpo];
  }],
  ['POST', /^\/pacientes\/([^/]+)\/credencial$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    if (p.cuenta.contrasena) throw new Rechazo(409, 'CUENTA_ACTIVA', 'La cuenta ya está activa.');
    p.credencial = nuevaCredencial();
    return [201, { credencial: p.credencial.valor, expiraEn: p.credencial.expiraEn }];
  }],
  ['POST', /^\/pacientes\/([^/]+)\/restablecimiento$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    if (p.encargado !== yo) throw new Rechazo(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.');
    if (!p.cuenta.contrasena) throw new Rechazo(409, 'CUENTA_PENDIENTE', 'La cuenta todavía no se activa.');
    p.credencial = nuevaCredencial(1);
    return [201, { credencial: p.credencial.valor, expiraEn: p.credencial.expiraEn }];
  }],
  ['PUT', /^\/pacientes\/([^/]+)\/configuracion$/, 'ESPECIALISTA', ({ yo, partes, cuerpo }) => {
    const p = pacienteDe(yo, partes[0]);
    const { minimo, maximo } = cuerpo.rangoObjetivo ?? { minimo: 0, maximo: 180 };
    if (minimo === null || !(minimo >= 0 && minimo < maximo && maximo <= 180)) throw invalido('El rango objetivo debe estar entre 0° y 180°.');
    p.configuracion = cuerpo;
    return [200, p.configuracion];
  }],

  ['PUT', /^\/pacientes\/([^/]+)\/sesiones\/([^/]+)$/, 'ESPECIALISTA', ({ yo, partes, cuerpo }) => {
    const p = pacienteDe(yo, partes[0]);
    if (!p.consentimiento) {
      throw new Rechazo(403, 'CONSENTIMIENTO_REQUERIDO', 'La ficha no tiene un consentimiento vigente.');
    }
    const existente = p.sesiones.find((s) => s.id === partes[1]);
    if (existente) return [200, resumen(existente)];
    if (!cuerpo.puntos?.length || !cuerpo.reconstruccion?.length || cuerpo.inercial?.length === 0) throw invalido('La sesión no tiene mediciones.');
    const nueva = { id: partes[1], cuerpo, completa: estaCompleta(cuerpo), especialista: yo };
    p.sesiones.push(nueva);
    return [201, resumen(nueva)];
  }],
  ['GET', /^\/pacientes\/([^/]+)\/sesiones\/([^/]+)$/, 'ESPECIALISTA', ({ yo, partes }) => [
    200,
    resumen(sesionDe(pacienteDe(yo, partes[0]), partes[1])),
  ]],
  ['GET', /^\/pacientes\/([^/]+)\/sesiones\/([^/]+)\/captura$/, 'ESPECIALISTA', ({ yo, partes }) => [
    200,
    sesionDe(pacienteDe(yo, partes[0]), partes[1]).cuerpo,
  ]],

  ['GET', /^\/pacientes\/([^/]+)\/evolucion$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    const sesiones = sesionesConVariacion(p);
    const basal = sesiones.find((s) => s.completa);
    const comparables = enOrden(p).map(comparable);
    return [200, {
      articulacion: p.articulacion,
      movimiento: p.movimiento,
      lado: p.lado,
      rangoObjetivo: p.configuracion.rangoObjetivo,
      sesiones,
      basal: basal ? { sesionId: basal.id, anguloMaximo: basal.anguloMaximo } : null,
      avisos: calcularAvisos(comparables.filter((s) => s.completa), p.configuracion),
      adherencia: calcularAdherencia(comparables, p.configuracion),
    }];
  }],
  ['GET', /^\/pacientes\/([^/]+)\/conclusiones$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    const visibles = p.conclusiones.filter((c) => c.estado === 'PUBLICADA' || c.autor === yo);
    return [200, visibles.sort((a, b) => b.fecha.localeCompare(a.fecha)).map((c) => conclusionCompleta(p, c))];
  }],
  ['POST', /^\/pacientes\/([^/]+)\/conclusiones$/, 'ESPECIALISTA', ({ yo, partes, cuerpo }) => {
    const p = pacienteDe(yo, partes[0]);
    const nueva: ConclusionGuardada = {
      id: randomUUID(),
      autor: yo,
      ...validarConclusion(p, yo, cuerpo),
      estado: cuerpo.publicar ? 'PUBLICADA' : 'BORRADOR',
      fecha: new Date().toISOString(),
    };
    p.conclusiones.push(nueva);
    return [201, conclusionCompleta(p, nueva)];
  }],
  ['PUT', /^\/pacientes\/([^/]+)\/conclusiones\/([^/]+)$/, 'ESPECIALISTA', ({ yo, partes, cuerpo }) => {
    const p = pacienteDe(yo, partes[0]);
    const borrador = Object.assign(borradorPropio(p, yo, partes[1]), validarConclusion(p, yo, cuerpo));
    return [200, conclusionCompleta(p, borrador)];
  }],
  ['POST', /^\/pacientes\/([^/]+)\/conclusiones\/([^/]+)\/publicar$/, 'ESPECIALISTA', ({ yo, partes }) => {
    const p = pacienteDe(yo, partes[0]);
    const conclusion = borradorPropio(p, yo, partes[1]);
    conclusion.estado = 'PUBLICADA';
    conclusion.fecha = new Date().toISOString();
    return [200, conclusionCompleta(p, conclusion)];
  }],

  ['GET', /^\/mi-panel$/, 'PACIENTE', ({ yo }) => {
    const p = miFicha(yo);
    const notas = publicadas(p);
    const delEncargado = notas.find((c) => c.autor === p.encargado);
    const sueltas = notas.filter((c) => c.autor !== p.encargado && !c.adheridaA);
    const completas = sesionesConVariacion(p).filter((s) => s.completa);
    const ultima = completas.at(-1);
    return [200, {
      conclusionEncargado: delEncargado
        ? {
            ...conclusionPanel(delEncargado),
            adheridas: notas.filter((c) => c.adheridaA === delEncargado.id).map(conclusionPanel),
          }
        : null,
      // La más reciente de cada adyacente.
      conclusionesAdyacentes: sueltas
        .filter((c, i) => sueltas.findIndex((otra) => otra.autor === c.autor) === i)
        .map(conclusionPanel),
      ultimaMedicion: ultima
        ? { fecha: ultima.fecha, anguloMaximo: ultima.anguloMaximo, variacion: ultima.variacion }
        : null,
      evolucion: completas.map(({ fecha, anguloMaximo }) => ({ fecha, anguloMaximo })),
      rangoObjetivo: p.configuracion.rangoObjetivo,
      ...(p.configuracion.adherenciaVisible && {
        adherencia: calcularAdherencia(p.sesiones.map(comparable), p.configuracion),
      }),
    }];
  }],
  ['GET', /^\/mi-panel\/historial$/, 'PACIENTE', ({ yo }) => {
    const p = miFicha(yo);
    return [200, {
      conclusiones: publicadas(p).map(conclusionPanel),
      sesiones: sesionesConVariacion(p)
        .filter((s) => s.completa)
        .map(({ id, fecha, anguloMaximo, variacion }) => ({ id, fecha, anguloMaximo, variacion }))
        .reverse(),
      rangoObjetivo: p.configuracion.rangoObjetivo,
    }];
  }],
  ['GET', /^\/mi-panel\/sesiones\/([^/]+)$/, 'PACIENTE', ({ yo, partes }) => [200, resumen(sesionDe(miFicha(yo), partes[0]))]],
];

function activar({ rut, credencial, contrasena }: any) {
  const p = pacientes.find((x) => x.cuenta.rut === rut);
  const guardada = p?.credencial;
  const vigente = guardada && guardada.valor === credencial && Date.parse(guardada.expiraEn) > Date.now();
  if (!(contrasena?.length >= 8) || new Set(contrasena).size < 4 || contrasena.includes(String(rut).split('-')[0]) || /^(contraseña|kinestial|12345678)\d*$/i.test(contrasena)) {
    throw invalido('La contraseña debe contener al menos 8 caracteres, con 4 letras o números distintos. No puede incluir tu RUT ni ser solo una palabra o secuencia común, aunque termine en números, como "contraseña1" o "12345678".');
  }
  if (!p || !vigente) {
    throw new Rechazo(400, 'ACTIVACION_RECHAZADA', 'No fue posible activar la cuenta.');
  }
  p.cuenta.contrasena = contrasena;
  p.credencial = null;
  for (const [id, cuenta] of sesionesWeb) if (cuenta === p.cuenta) sesionesWeb.delete(id);
}

async function leerCuerpo(peticion: IncomingMessage) {
  const partes: Buffer[] = [];
  for await (const parte of peticion) partes.push(parte as Buffer);
  return partes.length ? JSON.parse(Buffer.concat(partes).toString()) : {};
}

function leerCookies(peticion: IncomingMessage) {
  return Object.fromEntries((peticion.headers.cookie ?? '').split('; ').map((c) => c.split('=')));
}

export async function responder(peticion: IncomingMessage, respuesta: ServerResponse) {
  const metodo = peticion.method!;
  const ruta = new URL(peticion.url!, 'http://local').pathname.replace(/^\/api/, '');
  const cookies = leerCookies(peticion);
  const nuevas: string[] = [];
  if (!cookies['XSRF-TOKEN']) nuevas.push(`XSRF-TOKEN=${randomUUID()}; Path=/; SameSite=Lax`);

  const terminar = (estado: number, cuerpo?: unknown) => {
    if (nuevas.length) respuesta.setHeader('Set-Cookie', nuevas);
    respuesta.statusCode = estado;
    if (cuerpo === undefined) return respuesta.end();
    respuesta.setHeader('Content-Type', 'application/json; charset=utf-8');
    respuesta.end(JSON.stringify(cuerpo));
  };

  try {
    const cuerpo = await leerCuerpo(peticion);
    if (metodo !== 'GET' && (!cookies['XSRF-TOKEN'] || peticion.headers['x-xsrf-token'] !== cookies['XSRF-TOKEN'])) {
      throw new Rechazo(403, 'CSRF', 'La página venció. Recárgala e intenta de nuevo.');
    }

    if (metodo === 'POST' && ruta === '/autenticacion/ingresar') {
      const cuenta = cuentas.find((c) => c.rut === cuerpo.rut);
      if (!cuenta?.contrasena || cuenta.contrasena !== cuerpo.contrasena) {
        throw new Rechazo(401, 'CREDENCIALES', 'RUT o contraseña incorrectos.');
      }
      const id = randomUUID();
      sesionesWeb.set(id, cuenta);
      nuevas.push(`SESION=${id}; Path=/; HttpOnly; SameSite=Lax`);
      return terminar(200, datosUsuario(cuenta));
    }
    if (metodo === 'POST' && ruta === '/autenticacion/activar') {
      activar(cuerpo);
      return terminar(204);
    }
    if (metodo === 'POST' && ruta === '/autenticacion/salir') {
      sesionesWeb.delete(cookies.SESION);
      nuevas.push('SESION=; Path=/; Max-Age=0');
      return terminar(204);
    }

    const yo = sesionesWeb.get(cookies.SESION);
    if (!yo) throw new Rechazo(401, 'SIN_SESION', 'Ingresa para continuar.');
    for (const [m, patron, acceso, accion] of RUTAS) {
      const partes = m === metodo && patron.exec(ruta);
      if (!partes) continue;
      if (acceso !== 'AMBOS' && acceso !== datosUsuario(yo).rol) {
        throw new Rechazo(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.');
      }
      return terminar(...accion({ yo, cuerpo, partes: partes.slice(1) }));
    }
    throw noExiste();
  } catch (error) {
    if (!(error instanceof Rechazo)) throw error;
    terminar(error.estado, { codigo: error.codigo, mensaje: error.message });
  }
}
