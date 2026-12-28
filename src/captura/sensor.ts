import type { MuestraInercial } from '@/dominio/tipos';

// Lado navegador de protocolo-sensor.md, sección 3.

const DIRECCION = 'ws://127.0.0.1:8765';
const REINTENTO_MS = 2000;
const ESPERA_CALIBRACION_MS = 5000;

type MensajeMiddleware =
  | { tipo: 'estado'; sensor: 'conectado' | 'desconectado' }
  | ({ tipo: 'muestra' } & Omit<MuestraInercial, 't'>)
  | { tipo: 'calibracion'; resultado: 'valida' | 'fallida'; causa?: string };

const esTerna = (valor: unknown) => Array.isArray(valor) && valor.length === 3 && valor.every(Number.isFinite);

/** Cualquier programa del equipo puede ocupar el puerto: lo que no cumple el protocolo se descarta. */
export function leerMensaje(texto: unknown): MensajeMiddleware | null {
  let m;
  try {
    m = JSON.parse(String(texto));
  } catch {
    return null;
  }
  if (m?.tipo === 'estado' || m?.tipo === 'calibracion') return m;
  const muestraValida =
    m?.tipo === 'muestra' && Number.isFinite(m.ms) && esTerna(m.acel) && esTerna(m.giro) && typeof m.mov === 'boolean';
  return muestraValida ? m : null;
}

export type ResultadoSensor = { valida: true } | { valida: false; causa: string };

const CAUSAS: Record<string, string> = { MOVIMIENTO: 'El sensor se movió durante la calibración.' };

export class Sensor {
  alCambiarEstado: (conectado: boolean) => void = () => {};
  /** `marca` es el reloj del navegador al recibir la muestra: el mismo que usa la cámara (T7). */
  alRecibirMuestra: (muestra: Omit<MuestraInercial, 't'>, marca: number) => void = () => {};

  private socket: WebSocket | null = null;
  private reintento: ReturnType<typeof setTimeout> | undefined;
  private responder: ((resultado: ResultadoSensor) => void) | null = null;
  private cerrado = false;

  conectar() {
    this.cerrado = false;
    this.socket = new WebSocket(DIRECCION);
    this.socket.onmessage = (evento) => {
      const mensaje = leerMensaje(evento.data);
      if (mensaje) this.recibir(mensaje);
    };
    this.socket.onclose = () => {
      this.alCambiarEstado(false);
      this.responder?.({ valida: false, causa: 'Se perdió la conexión con el sensor.' });
      if (!this.cerrado) this.reintento = setTimeout(() => this.conectar(), REINTENTO_MS);
    };
  }

  private recibir(mensaje: MensajeMiddleware) {
    const marca = performance.now();
    if (mensaje.tipo === 'estado') {
      this.alCambiarEstado(mensaje.sensor === 'conectado');
    } else if (mensaje.tipo === 'muestra') {
      const { ms, acel, giro, mov } = mensaje;
      this.alRecibirMuestra({ ms, acel, giro, mov }, marca);
    } else {
      this.responder?.(
        mensaje.resultado === 'valida'
          ? { valida: true }
          : { valida: false, causa: CAUSAS[mensaje.causa ?? ''] ?? 'El sensor no completó la calibración.' },
      );
    }
  }

  calibrar(): Promise<ResultadoSensor> {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ valida: false, causa: 'El sensor no está conectado.' });
    }
    return new Promise((resolver) => {
      const limite = setTimeout(
        () => this.responder?.({ valida: false, causa: 'El sensor no respondió.' }),
        ESPERA_CALIBRACION_MS,
      );
      this.responder = (resultado) => {
        clearTimeout(limite);
        this.responder = null;
        resolver(resultado);
      };
      this.socket!.send(JSON.stringify({ tipo: 'calibrar' }));
    });
  }

  cerrar() {
    this.cerrado = true;
    clearTimeout(this.reintento);
    this.socket?.close();
  }
}
