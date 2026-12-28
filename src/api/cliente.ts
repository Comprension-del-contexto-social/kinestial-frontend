import type {
  Conclusion,
  ConfiguracionClinica,
  Credencial,
  CuerpoSesion,
  Evolucion,
  Ficha,
  MiHistorial,
  MiPanel,
  NuevoConsentimiento,
  NuevoPaciente,
  PacienteListado,
  ResumenSesion,
  TextoConclusion,
  Usuario,
} from '@/dominio/tipos';

/** Error con un mensaje que se puede mostrar tal cual. `estado` es 0 si no hubo respuesta. */
export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }

  /** Volver a intentar tiene sentido: el problema es la conexión o el servidor, no los datos. */
  get esTransitorio() {
    return this.estado === 0 || this.estado >= 500;
  }
}

export const mensajeDe = (error: unknown) =>
  error instanceof ErrorApi ? error.message : 'Ocurrió un problema inesperado. Intenta nuevamente.';

/** El backend deja el token CSRF en una cookie legible; hay que devolverlo en una cabecera. */
function tokenCsrf(): string {
  const cookie = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
  return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const cabeceras: Record<string, string> = {};
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  if (metodo !== 'GET') {
    // Quien ingresa muy rápido puede adelantarse a la consulta que deja la cookie: se pide de nuevo.
    if (!tokenCsrf()) await fetch('/api/autenticacion/yo').catch(() => {});
    cabeceras['X-XSRF-TOKEN'] = tokenCsrf();
  }

  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cabeceras,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, 'SIN_CONEXION', 'No hay conexión con el servidor.');
  }

  if (respuesta.ok) return respuesta.status === 204 ? (undefined as T) : respuesta.json();
  if (respuesta.status >= 500) {
    throw new ErrorApi(respuesta.status, 'SERVIDOR', 'El servidor no está disponible en este momento.');
  }
  const error = await respuesta.json().catch(() => ({}));
  throw new ErrorApi(respuesta.status, error.codigo ?? 'ERROR', error.mensaje ?? 'No fue posible completar la acción.');
}

export const api = {
  ingresar: (rut: string, contrasena: string) =>
    pedir<Usuario>('POST', '/autenticacion/ingresar', { rut, contrasena }),
  activar: (rut: string, credencial: string, contrasena: string) =>
    pedir<void>('POST', '/autenticacion/activar', { rut, credencial, contrasena }),
  salir: () => pedir<void>('POST', '/autenticacion/salir'),
  yo: () => pedir<Usuario>('GET', '/autenticacion/yo'),

  pacientes: () => pedir<PacienteListado[]>('GET', '/pacientes'),
  crearPaciente: (datos: NuevoPaciente) => pedir<Credencial & { id: string }>('POST', '/pacientes', datos),
  ficha: (id: string) => pedir<Ficha>('GET', `/pacientes/${id}`),
  registrarConsentimiento: (id: string, datos: NuevoConsentimiento) =>
    pedir<unknown>('POST', `/pacientes/${id}/consentimiento`, datos),
  emitirCredencial: (id: string) => pedir<Credencial>('POST', `/pacientes/${id}/credencial`),
  guardarConfiguracion: (id: string, datos: ConfiguracionClinica) =>
    pedir<unknown>('PUT', `/pacientes/${id}/configuracion`, datos),

  guardarSesion: (id: string, sesionId: string, cuerpo: CuerpoSesion) =>
    pedir<ResumenSesion>('PUT', `/pacientes/${id}/sesiones/${sesionId}`, cuerpo),
  sesion: (id: string, sesionId: string) => pedir<ResumenSesion>('GET', `/pacientes/${id}/sesiones/${sesionId}`),

  evolucion: (id: string) => pedir<Evolucion>('GET', `/pacientes/${id}/evolucion`),
  conclusiones: (id: string) => pedir<Conclusion[]>('GET', `/pacientes/${id}/conclusiones`),
  crearConclusion: (id: string, datos: TextoConclusion & { publicar: boolean }) =>
    pedir<Conclusion>('POST', `/pacientes/${id}/conclusiones`, datos),
  editarConclusion: (id: string, conclusionId: string, datos: TextoConclusion) =>
    pedir<Conclusion>('PUT', `/pacientes/${id}/conclusiones/${conclusionId}`, datos),
  publicarConclusion: (id: string, conclusionId: string) =>
    pedir<Conclusion>('POST', `/pacientes/${id}/conclusiones/${conclusionId}/publicar`),

  miPanel: () => pedir<MiPanel>('GET', '/mi-panel'),
  miHistorial: () => pedir<MiHistorial>('GET', '/mi-panel/historial'),
  miSesion: (sesionId: string) => pedir<ResumenSesion>('GET', `/mi-panel/sesiones/${sesionId}`),
};
