// Qué cámaras hay conectadas y cómo reconocer a una que vuelve.

export interface Dispositivo {
  id: string;
  /** Vacío hasta que la persona da permiso: el navegador no revela los nombres antes. */
  nombre: string;
}

/** Cámaras que ve el navegador: integrada, USB, virtual o de red si el sistema la ofrece como cámara. */
export async function listarCamaras(): Promise<Dispositivo[]> {
  const todos = await navigator.mediaDevices.enumerateDevices();
  return todos
    .filter((d) => d.kind === 'videoinput' && d.deviceId && d.label)
    .map((d) => ({ id: d.deviceId, nombre: d.label }));
}

/** Hay cámaras, pero el navegador oculta sus nombres. */
export async function faltaPermiso(): Promise<boolean> {
  const camaras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  return camaras.length > 0 && camaras.every((d) => !d.label);
}

/**
 * Encuentra en `lista` la cámara `buscada`. Al enchufarla en otro puerto el sistema puede darle otro
 * identificador, y entonces se reconoce por el nombre. `otras` son las que ya estaban conectadas
 * junto a ella: sin descartarlas, una segunda cámara del mismo modelo se confundiría con la que falta.
 */
export function buscarMisma(lista: Dispositivo[], buscada: Dispositivo, otras: Dispositivo[] = []): Dispositivo | null {
  const mismoNombre = lista.filter((d) => d.nombre === buscada.nombre);
  const exacta = mismoNombre.find((d) => d.id === buscada.id);
  if (exacta) return exacta;
  const candidatas = mismoNombre.filter((d) => !otras.some((o) => o.id === d.id));
  return candidatas.length === 1 ? candidatas[0] : null;
}

/** Nombres para elegir, numerados si hay dos cámaras del mismo modelo. */
export const conNombresUnicos = (lista: Dispositivo[]): Dispositivo[] =>
  lista.map(({ id, nombre }, i) => {
    const anteriores = lista.slice(0, i).filter((d) => d.nombre === nombre).length;
    return { id, nombre: anteriores ? `${nombre} (${anteriores + 1})` : nombre };
  });

// La cámara elegida se recuerda en este equipo: es del equipo, no de la cuenta.
const CLAVE = 'kinestial.camara';

export function leerPreferida(): Dispositivo | null {
  try {
    const { id, nombre } = JSON.parse(localStorage.getItem(CLAVE) ?? '');
    return typeof id === 'string' && typeof nombre === 'string' && id && nombre ? { id, nombre } : null;
  } catch {
    return null;
  }
}

export function guardarPreferida(dispositivo: Dispositivo) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(dispositivo));
  } catch {
    // Sin almacenamiento disponible solo se pierde la comodidad de recordarla.
  }
}
