import { test as base, expect, type Page } from '@playwright/test';

export { expect };

/** Cámaras de mentira que se manejan desde la prueba. Corre dentro de la página. */
function instalarCamaras() {
  interface Aparato { id: string; nombre: string; ancho: number; alto: number }
  const equipo: Aparato[] = [
    { id: 'integrada', nombre: 'Cámara integrada (0001:0001)', ancho: 640, alto: 480 },
    { id: 'usb', nombre: 'Cámara USB (0002:0002)', ancho: 640, alto: 480 },
    { id: 'red', nombre: 'Cámara de red', ancho: 640, alto: 480 },
  ];
  let conectadas = [...equipo];
  let permiso = localStorage.getItem('prueba.permiso') !== 'no';
  let demora = 0;
  const abiertas: { aparato: Aparato; pista: MediaStreamTrack; reloj: number }[] = [];
  const pedidos: string[] = [];
  const avisar = () => navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
  const cortar = (id: string) => {
    for (const a of abiertas.filter((x) => x.aparato.id === id && x.pista.readyState === 'live')) {
      clearInterval(a.reloj);
      a.pista.stop();
      a.pista.dispatchEvent(new Event('ended'));
    }
  };

  navigator.mediaDevices.enumerateDevices = async () =>
    conectadas.map(({ id, nombre }) => ({
      kind: 'videoinput', deviceId: permiso ? id : '', label: permiso ? nombre : '', groupId: '', toJSON: () => ({}),
    }) as MediaDeviceInfo);
  navigator.mediaDevices.getUserMedia = async (restricciones) => {
    if (demora) await new Promise((r) => setTimeout(r, demora));
    if (!permiso) throw new DOMException('', 'NotAllowedError');
    const video = restricciones!.video as MediaTrackConstraints;
    const exacta = (video.deviceId as ConstrainDOMStringParameters | undefined)?.exact;
    pedidos.push(String(exacta ?? ''));
    const aparato = exacta ? conectadas.find((c) => c.id === exacta) : conectadas[0];
    if (!aparato) throw new DOMException('', exacta ? 'OverconstrainedError' : 'NotFoundError');
    const lienzo = document.createElement('canvas');
    lienzo.width = aparato.ancho;
    lienzo.height = aparato.alto;
    const ctx = lienzo.getContext('2d')!;
    let n = 0;
    const pintar = () => {
      ctx.fillStyle = n++ % 2 ? '#111' : '#eee';
      ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    };
    pintar();
    const flujo = lienzo.captureStream();
    const pista = flujo.getVideoTracks()[0];
    const ajustes = pista.getSettings.bind(pista);
    pista.getSettings = () => ({ ...ajustes(), deviceId: aparato.id });
    Object.defineProperty(pista, 'label', { value: aparato.nombre });
    abiertas.push({ aparato, pista, reloj: window.setInterval(pintar, 33) });
    return flujo;
  };

  Object.assign(window, {
    camaras: {
      desenchufar(id: string) {
        conectadas = conectadas.filter((c) => c.id !== id);
        cortar(id);
        avisar();
      },
      enchufar(id: string, cambios: Partial<Aparato> = {}) {
        conectadas.push({ ...equipo.find((c) => c.id === id)!, ...cambios });
        avisar();
      },
      reemplazar(lista: Aparato[]) { conectadas = lista; avisar(); },
      /** La pista sigue viva, pero no llegan imágenes nuevas. */
      congelar(id: string) { for (const a of abiertas) if (a.aparato.id === id) clearInterval(a.reloj); },
      permitir(valor: boolean) { permiso = valor; localStorage.setItem('prueba.permiso', valor ? 'si' : 'no'); },
      demorar(ms: number) { demora = ms; },
      vivas: () => abiertas.filter((a) => a.pista.readyState === 'live').map((a) => a.aparato.id),
      pedidos: () => pedidos,
    },
  });
}

/** Reemplaza MediaPipe: una rodilla quieta en 3° o, durante la captura, flexiones de 3 s hasta 95°. */
const ESTIMADOR = `
export const FilesetResolver = { forVisionTasks: async () => ({}) };
export const PoseLandmarker = { createFromOptions: async () => ({
  close() {},
  detectForVideo(video, marca) {
    if (window.sinPersona) return { landmarks: [] };
    const t = window.enMovimiento === undefined ? null : marca - window.enMovimiento;
    const grados = t === null ? 3 : 3 + 92 * (0.5 - 0.5 * Math.cos((t / 3000) * 2 * Math.PI));
    const a = (grados * Math.PI) / 180;
    const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    const poner = (n, x, y) => { p[n] = { x: x / 640, y: y / 480, visibility: 0.9 }; };
    for (const lado of [0, 1]) {
      poner(23 + lado, 320, 120);
      poner(25 + lado, 320, 240);
      poner(27 + lado, 320 + 120 * Math.sin(a), 240 + 120 * Math.cos(a));
    }
    // El modelo adivina lo que queda fuera de cuadro, y dice que lo ve.
    if (window.fueraDeCuadro) for (const n of [27, 28]) p[n] = { x: 0.5, y: 1.1, visibility: 0.94 };
    return { landmarks: [p] };
  },
}) };`;

export interface ControlCamaras {
  desenchufar(id: string): void;
  enchufar(id: string, cambios?: { id?: string; nombre?: string; ancho?: number; alto?: number }): void;
  reemplazar(lista: { id: string; nombre: string; ancho: number; alto: number }[]): void;
  congelar(id: string): void;
  permitir(valor: boolean): void;
  demorar(ms: number): void;
  vivas(): string[];
  pedidos(): string[];
}
declare global {
  interface Window { camaras: ControlCamaras; enMovimiento?: number; sinPersona?: boolean; fueraDeCuadro?: boolean }
}

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, usar) => {
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    page.on('request', (r) => {
      if (!/^(http:\/\/localhost:4390|data:|blob:)/.test(r.url())) errores.push(`Petición externa: ${r.url()}`);
    });
    await page.addInitScript(instalarCamaras);
    await page.route(/@mediapipe_tasks-vision/, (r) => r.fulfill({ contentType: 'text/javascript', body: ESTIMADOR }));
    await page.routeWebSocket('ws://127.0.0.1:8765', (ws) => {
      const enviar = (m: unknown) => ws.send(JSON.stringify(m));
      const inicio = Date.now();
      enviar({ tipo: 'estado', sensor: 'conectado' });
      const reloj = setInterval(
        () => enviar({ tipo: 'muestra', ms: Date.now() - inicio, acel: [0, 9.8, 0], giro: [0, 20, 0], mov: true }), 20,
      );
      ws.onClose(() => clearInterval(reloj));
      ws.onMessage(() => void setTimeout(() => enviar({ tipo: 'calibracion', resultado: 'valida' }), 2000));
    });
    await usar(page);
    expect(errores, 'errores de la página o peticiones externas').toEqual([]);
  },
});

export const CAMILA = '11.111.111-1';
export const DANIELA = '22.222.222-2';
export const ANA = '33.333.333-3';

export async function ingresar(page: Page, rut: string, contrasena = 'kinestial') {
  // Se sale antes de borrar la sesión: si no, la página anterior redirige sola y corta la navegación.
  await page.goto('/favicon.svg');
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByLabel('RUT', { exact: true }).fill(rut);
  await page.getByLabel('Contraseña').fill(contrasena);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(/pacientes|panel/);
}

export async function abrirPreparacion(page: Page, paciente = 'Ana Torres') {
  await ingresar(page, CAMILA);
  await page.getByRole('row', { name: paciente }).getByRole('link', { name: 'Nueva sesión' }).click();
  await page.getByRole('heading', { name: 'Preparar sesión' }).waitFor();
}

export const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

export async function calibrar(page: Page) {
  await boton(page, 'Calibrar').click();
  await page.getByText('Todo listo para medir.').waitFor();
}

export async function vincularYCalibrar(page: Page) {
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/^Encuadre válido: .* visibles\.$/).waitFor();
  await calibrar(page);
}

export async function comenzar(page: Page) {
  await boton(page, 'Iniciar medición').click();
  await page.evaluate(() => { window.enMovimiento = performance.now(); });
  await boton(page, 'Comenzar captura').click();
}

/** Finaliza y devuelve la sesión tal como se envió a la API. */
export async function finalizar(page: Page) {
  const peticion = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/sesiones/'));
  await boton(page, 'Finalizar').click();
  const cuerpo = (await peticion).postDataJSON();
  await page.waitForURL(/resumen/);
  return cuerpo;
}
