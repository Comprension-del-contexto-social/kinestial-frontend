import { api } from '@/api/cliente';
import { borrarPendiente, guardarPendiente, listarPendientes, type SesionPendiente } from './almacenLocal';

/** Envía una sesión y borra la copia local solo cuando el backend confirmó que la tiene. */
async function enviar({ pacienteId, sesionId, cuerpo }: SesionPendiente) {
  await api.guardarSesion(pacienteId, sesionId, cuerpo);
  await borrarPendiente(sesionId);
}

/** Primero la copia local y después el envío: si algo falla entre medio, la sesión no se pierde. */
export async function guardarYEnviar(sesion: SesionPendiente) {
  await guardarPendiente(sesion);
  await enviar(sesion);
}

/**
 * Reenvía lo que quedó en el equipo. Repetir un envío es seguro: el identificador lo generó el
 * navegador y el backend no duplica una sesión que ya tiene (T6). Las que midió otra persona en el
 * mismo equipo se dejan: enviarlas ahora las registraría a nombre de quien ingresó.
 */
export async function reenviarPendientes(autor: string): Promise<{ quedan: number; ajenas: number; error: unknown }> {
  let error: unknown = null;
  for (const sesion of await listarPendientes()) {
    if (sesion.autor !== autor) continue;
    try {
      await enviar(sesion);
    } catch (e) {
      error = e;
    }
  }
  const restantes = await listarPendientes();
  const quedan = restantes.filter((s) => s.autor === autor).length;
  return { quedan, ajenas: restantes.length - quedan, error };
}
