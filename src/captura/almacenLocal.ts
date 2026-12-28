import type { CuerpoSesion } from '@/dominio/tipos';

// Copia de cada sesión en IndexedDB hasta que el backend la recibe. localStorage no sirve: admite
// unos 5 MB en total y una sesión ocupa entre 1 y 2.

export interface SesionPendiente {
  sesionId: string;
  /** Quién midió. Solo esa persona puede enviarla: el backend firma la sesión con la cuenta abierta. */
  autor: string;
  pacienteId: string;
  cuerpo: CuerpoSesion;
}

const BASE = 'kinestial';
const ALMACEN = 'sesionesPendientes';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(BASE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore(ALMACEN, { keyPath: 'sesionId' });
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });
}

async function operar<T>(modo: IDBTransactionMode, accion: (almacen: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await abrir();
  try {
    return await new Promise<T>((resolver, rechazar) => {
      const transaccion = base.transaction(ALMACEN, modo);
      const peticion = accion(transaccion.objectStore(ALMACEN));
      // Se espera el fin de la transacción, no de la petición: recién ahí está escrito en disco.
      transaccion.oncomplete = () => resolver(peticion.result);
      transaccion.onerror = () => rechazar(transaccion.error);
      transaccion.onabort = () => rechazar(transaccion.error);
    });
  } finally {
    base.close();
  }
}

export const guardarPendiente = (sesion: SesionPendiente) => operar('readwrite', (a) => a.put(sesion));
export const borrarPendiente = (sesionId: string) => operar('readwrite', (a) => a.delete(sesionId));
export const listarPendientes = () => operar<SesionPendiente[]>('readonly', (a) => a.getAll());
