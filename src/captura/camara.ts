import type { FotogramaPuntos, MovimientoSeguido, ParametrosCamara } from '@/dominio/tipos';
import { redondear } from '@/medicion/geometria';
import { PRIMER_PUNTO, ULTIMO_PUNTO } from '@/medicion/movimientos';
import { anguloSintetico, fotogramaEn } from '@/medicion/serieSintetica';

/** Recibe los puntos de cada fotograma, o null si no se ve a nadie. Nunca la imagen (RNF-03, D8). */
export type AlFotograma = (puntos: FotogramaPuntos['p'] | null, marca: number) => void;

export interface Camara {
  /** Tamaño y frecuencia reales: el equipo puede no aceptar los pedidos. */
  parametros: ParametrosCamara;
  alFotograma: AlFotograma;
  alDesconectar: () => void;
  /** Solo la simulada lo usa, para moverse durante la captura y quedarse quieta al calibrar. */
  enCaptura: (activa: boolean) => void;
  detener: () => void;
}

/** Llama a `tarea` con la frecuencia pedida. Si una vuelta tarda más, la siguiente parte de inmediato. */
function repetir(fps: number, tarea: () => void): () => void {
  const periodo = 1000 / fps;
  let siguiente = performance.now();
  let id: ReturnType<typeof setTimeout>;
  const vuelta = () => {
    tarea();
    siguiente = Math.max(siguiente + periodo, performance.now());
    id = setTimeout(vuelta, siguiente - performance.now());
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

export async function abrirCamara(pedidos: ParametrosCamara): Promise<Camara> {
  const flujo = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: pedidos.ancho }, height: { ideal: pedidos.alto }, frameRate: { ideal: pedidos.fps } },
  });
  const pista = flujo.getVideoTracks()[0];

  try {
    // El video no se agrega a la página: solo alimenta al estimador.
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = flujo;
    await video.play();
    const estimador = await abrirEstimador();

    const camara: Camara = {
      parametros: { ancho: video.videoWidth, alto: video.videoHeight, fps: pedidos.fps },
      alFotograma: () => {},
      alDesconectar: () => {},
      enCaptura: () => {},
      detener: () => {
        parar();
        pista.stop();
        video.srcObject = null;
        estimador.close();
      },
    };

    const parar = repetir(pedidos.fps, () => {
      if (pista.readyState === 'ended') return;
      const marca = performance.now();
      const persona = estimador.detectForVideo(video, marca).landmarks[0];
      const puntos = persona
        ?.slice(PRIMER_PUNTO, ULTIMO_PUNTO + 1)
        .map(({ x, y, visibility }): [number, number, number] => [
          redondear(x, 5),
          redondear(y, 5),
          redondear(visibility ?? 0, 2),
        ]);
      camara.alFotograma(puntos ?? null, marca);
    });
    // Se dispara si se desconecta el cable o se quita el permiso.
    pista.onended = () => camara.alDesconectar();
    return camara;
  } catch (error) {
    pista.stop();
    throw error;
  }
}

/** Movimiento generado, para trabajar en la interfaz sin pararse frente a la cámara. */
export async function abrirCamaraSimulada(pedidos: ParametrosCamara, seguido: MovimientoSeguido): Promise<Camara> {
  let inicio: number | null = null;
  const parar = repetir(pedidos.fps, () => {
    const marca = performance.now();
    const angulo =
      inicio === null ? 3 : anguloSintetico(marca - inicio, { maximo: 97, pausa: { angulo: 65, ms: 700 } });
    camara.alFotograma(fotogramaEn(0, angulo, seguido).p, marca);
  });
  const camara: Camara = {
    // La serie se genera para 640 x 480.
    parametros: { ancho: 640, alto: 480, fps: pedidos.fps },
    alFotograma: () => {},
    alDesconectar: () => {},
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
  if (nombre === 'NotReadableError') return 'Otra aplicación está usando la cámara. Ciérrala e intenta de nuevo.';
  return 'No fue posible iniciar la cámara. Intenta de nuevo.';
}
