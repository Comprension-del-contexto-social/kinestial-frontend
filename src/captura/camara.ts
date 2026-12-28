import type { FotogramaPuntos, MovimientoSeguido, ParametrosCamara } from '@/dominio/tipos';
import { redondear } from '@/medicion/geometria';
import { PRIMER_PUNTO, ULTIMO_PUNTO } from '@/medicion/movimientos';
import { anguloSintetico, fotogramaEn } from '@/medicion/serieSintetica';
import { buscarMisma, faltaPermiso, listarCamaras, type Dispositivo } from './dispositivos';

/** Recibe los puntos de cada fotograma, o null si no se ve a nadie. Nunca la imagen (RNF-03, D8). */
export type AlFotograma = (puntos: FotogramaPuntos['p'] | null, marca: number) => void;

/** `reconectando`: se está buscando sola. `perdida`: hace falta que alguien intervenga. */
export type EstadoCamara = { fase: 'conectada' } | { fase: 'reconectando' } | { fase: 'perdida'; causa: string };

export interface Camara {
  readonly dispositivo: Dispositivo;
  /** Tamaño real y frecuencia pedida: el equipo puede no aceptar la resolución elegida. */
  readonly parametros: ParametrosCamara;
  /** Imagen en vivo, para encuadrar en P-06. No se guarda ni se envía (RNF-03). La simulada no tiene. */
  readonly flujo: MediaStream | null;
  alFotograma: AlFotograma;
  alCambiarEstado: (estado: EstadoCamara) => void;
  reconectar: () => void;
  /** Solo la simulada lo usa, para moverse durante la captura y quedarse quieta al calibrar. */
  enCaptura: (activa: boolean) => void;
  detener: () => void;
}

const REINTENTO_MS = 2000;
/** Sin una imagen nueva por este tiempo, la cámara se da por desconectada aunque el sistema no avise. */
const CONGELADA_MS = 3000;
const ESPERA_IMAGEN_MS = 5000;
/** Cuánto esperar para volver a mirar si llegó la imagen que falta. */
const SONDEO_MS = 8;

/**
 * Llama a `tarea` con la frecuencia pedida. Si una vuelta tarda más, la siguiente parte de inmediato.
 * `tarea` devuelve false si todavía no había una imagen nueva, y se vuelve a mirar enseguida.
 */
function repetir(fps: number, tarea: () => boolean): () => void {
  const periodo = 1000 / fps;
  let siguiente = performance.now();
  let id: ReturnType<typeof setTimeout>;
  const vuelta = () => {
    const hecha = tarea();
    const ahora = performance.now();
    if (hecha) siguiente = Math.max(siguiente + periodo, ahora);
    id = setTimeout(vuelta, hecha ? siguiente - ahora : SONDEO_MS);
  };
  id = setTimeout(vuelta, 0);
  return () => clearTimeout(id);
}

async function abrirEstimador() {
  // Se carga aquí y no arriba: son varios MB que solo necesita esta pantalla.
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  const archivos = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  return PoseLandmarker.createFromOptions(archivos, {
    baseOptions: { modelAssetPath: '/mediapipe/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

const abrirFlujo = ({ ancho, alto, fps }: ParametrosCamara, id?: string) =>
  navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { deviceId: id ? { exact: id } : undefined, width: { ideal: ancho }, height: { ideal: alto }, frameRate: { ideal: fps } },
  });

/** Una cámara que se conecta pero no entrega imágenes dejaría `play` esperando para siempre. */
const conLimite = <T,>(espera: Promise<T>) =>
  Promise.race([espera, new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('Sin imagen')), ESPERA_IMAGEN_MS))]);

const apagar = (flujo: MediaStream) => flujo.getTracks().forEach((pista) => pista.stop());

/** Una cámara abierta que se recupera sola si se desconecta. Solo vuelve a la misma, nunca a otra. */
class CamaraFisica implements Camara {
  alFotograma: AlFotograma = () => {};
  alCambiarEstado: Camara['alCambiarEstado'] = () => {};
  enCaptura = () => {};
  dispositivo: Dispositivo = { id: '', nombre: '' };
  parametros: ParametrosCamara;

  private readonly video = document.createElement('video');
  private estimador: Awaited<ReturnType<typeof abrirEstimador>> | null = null;
  flujo: MediaStream | null = null;
  private otras: Dispositivo[] = [];
  private fase: EstadoCamara['fase'] = 'conectada';
  private detenida = false;
  private intentando = false;
  private reintento: ReturnType<typeof setTimeout> | undefined;
  private parar = () => {};
  /** Hay una imagen que todavía no se procesa. */
  private imagenNueva = false;
  private ultimaImagen = 0;

  constructor(private readonly pedidos: ParametrosCamara) {
    this.parametros = pedidos;
    // El video no se agrega a la página: solo alimenta al estimador.
    this.video.muted = true;
    this.video.playsInline = true;
  }

  async abrir(id?: string) {
    try {
      const pista = await this.usar(await abrirFlujo(this.pedidos, id));
      this.dispositivo = { id: pista.getSettings().deviceId ?? id ?? '', nombre: pista.label };
      this.parametros = { ancho: this.video.videoWidth, alto: this.video.videoHeight, fps: this.pedidos.fps };
      this.otras = (await listarCamaras()).filter((d) => d.id !== this.dispositivo.id);
      this.estimador = await abrirEstimador();
      if (this.fase !== 'conectada') throw new Error('La cámara se desconectó mientras se abría');
      this.ultimaImagen = performance.now();
      this.parar = repetir(this.pedidos.fps, () => this.procesar());
    } catch (error) {
      this.detener();
      throw error;
    }
  }

  private async usar(flujo: MediaStream) {
    this.flujo = flujo;
    const [pista] = flujo.getVideoTracks();
    // Se dispara si se desconecta el cable o se quita el permiso.
    pista.onended = () => this.perder(flujo);
    this.video.srcObject = flujo;
    await conLimite(this.video.play());
    this.ultimaImagen = performance.now();
    this.esperarImagen();
    return pista;
  }

  private esperarImagen() {
    const { flujo } = this;
    this.video.requestVideoFrameCallback(() => {
      if (flujo !== this.flujo) return;
      this.imagenNueva = true;
      this.esperarImagen();
    });
  }

  /** Mide la imagen solo si es nueva: repetir la última de una cámara congelada inventaría datos. */
  private procesar(): boolean {
    if (this.fase !== 'conectada') return true;
    const marca = performance.now();
    if (!this.imagenNueva) {
      // Con la pestaña oculta el navegador deja de avisar de las imágenes: ese tiempo no cuenta.
      if (document.hidden) this.ultimaImagen = marca;
      else if (marca - this.ultimaImagen > CONGELADA_MS) this.perder(this.flujo);
      return false;
    }
    this.imagenNueva = false;
    this.ultimaImagen = marca;
    const persona = this.estimador!.detectForVideo(this.video, marca).landmarks[0];
    const puntos = persona
      ?.slice(PRIMER_PUNTO, ULTIMO_PUNTO + 1)
      .map(({ x, y, visibility }): [number, number, number] => [
        redondear(x, 5),
        redondear(y, 5),
        redondear(visibility ?? 0, 2),
      ]);
    this.alFotograma(puntos ?? null, marca);
    return true;
  }

  private cambiar(estado: EstadoCamara) {
    this.fase = estado.fase;
    this.alCambiarEstado(estado);
  }

  private soltar() {
    if (this.flujo) apagar(this.flujo);
    this.flujo = null;
    this.video.srcObject = null;
    this.imagenNueva = false;
  }

  private perder(flujo: MediaStream | null) {
    if (this.detenida || this.fase !== 'conectada' || flujo !== this.flujo) return;
    this.soltar();
    this.cambiar({ fase: 'reconectando' });
    this.reconectar();
  }

  reconectar = async () => {
    if (this.detenida || this.intentando || this.fase === 'conectada') return;
    clearTimeout(this.reintento);
    this.intentando = true;
    const causa = await this.intentar();
    this.intentando = false;
    if (this.detenida) return this.soltar();
    if (causa === null) return this.cambiar({ fase: 'conectada' });
    this.soltar();
    if (causa) return this.cambiar({ fase: 'perdida', causa });
    if (this.fase === 'perdida') this.cambiar({ fase: 'reconectando' });
    this.reintento = setTimeout(this.reconectar, REINTENTO_MS);
  };

  /** null: volvió. Un texto: necesita que alguien intervenga. '': todavía no está, hay que reintentar. */
  private async intentar(): Promise<string | null> {
    try {
      // Si se quitó el permiso no se la puede reconocer en la lista: al pedirla, el navegador pregunta o lo niega.
      const encontrada = (await faltaPermiso())
        ? this.dispositivo
        : buscarMisma(await listarCamaras(), this.dispositivo, this.otras);
      if (!encontrada) return '';
      const pista = await this.usar(await abrirFlujo(this.pedidos, encontrada.id));
      if (pista.readyState === 'ended' || pista.label !== encontrada.nombre) return '';
      const { ancho, alto } = this.parametros;
      if (this.video.videoWidth !== ancho || this.video.videoHeight !== alto) {
        return 'La cámara volvió con otra resolución. Vincúlala y calibra de nuevo.';
      }
      this.dispositivo = encontrada;
      return null;
    } catch (error) {
      return error instanceof DOMException && error.name === 'NotAllowedError' ? causaErrorCamara(error) : '';
    }
  }

  detener() {
    this.detenida = true;
    this.parar();
    clearTimeout(this.reintento);
    this.soltar();
    this.estimador?.close();
    this.estimador = null;
  }
}

/** Sin `id` se abre la que el navegador tenga por defecto. */
export async function abrirCamara(pedidos: ParametrosCamara, id?: string): Promise<Camara> {
  const camara = new CamaraFisica(pedidos);
  await camara.abrir(id);
  return camara;
}

export const SIMULADA: Dispositivo = { id: 'simulada', nombre: 'Cámara simulada' };

/** Movimiento generado, para trabajar en la interfaz sin pararse frente a la cámara. */
export async function abrirCamaraSimulada(pedidos: ParametrosCamara, seguido: MovimientoSeguido): Promise<Camara> {
  let inicio: number | null = null;
  const parar = repetir(pedidos.fps, () => {
    const marca = performance.now();
    const angulo =
      inicio === null ? 3 : anguloSintetico(marca - inicio, { maximo: 97, pausa: { angulo: 65, ms: 700 } });
    camara.alFotograma(fotogramaEn(0, angulo, seguido).p, marca);
    return true;
  });
  const camara: Camara = {
    dispositivo: SIMULADA,
    // La serie se genera para 640 x 480.
    parametros: { ancho: 640, alto: 480, fps: pedidos.fps },
    flujo: null,
    alFotograma: () => {},
    alCambiarEstado: () => {},
    reconectar: () => {},
    enCaptura: (activa) => {
      inicio = activa ? performance.now() : null;
    },
    detener: () => parar(),
  };
  return camara;
}

/** Traduce el error del navegador a algo que el especialista pueda resolver. */
export function causaErrorCamara(error: unknown): string {
  const nombre = error instanceof DOMException ? error.name : '';
  if (nombre === 'NotAllowedError') return 'El navegador no tiene permiso para usar la cámara. Habilítalo e intenta de nuevo.';
  if (nombre === 'NotFoundError') return 'No se encontró una cámara. Conéctala al equipo e intenta de nuevo.';
  if (nombre === 'OverconstrainedError') return 'La cámara elegida no está conectada. Conéctala o elige otra.';
  if (nombre === 'NotReadableError') return 'Otra aplicación está usando la cámara. Ciérrala e intenta de nuevo.';
  return 'No fue posible iniciar la cámara. Intenta de nuevo.';
}
