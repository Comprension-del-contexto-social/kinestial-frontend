import { abrirPreparacion, boton, comenzar, expect, finalizar, test, vincularYCalibrar } from './apoyo';

const PERDIDA = 'Se perdió la señal de la cámara';

test.beforeEach(async ({ page }) => {
  await abrirPreparacion(page);
  // El formulario propone las de la última sesión, que pudo dejar otra prueba.
  await page.getByLabel('Repeticiones').fill('10');
  await vincularYCalibrar(page);
});

/** Mayor lapso entre dos fotogramas, en milisegundos. */
const mayorLapso = (puntos: { t: number }[]) => Math.max(...puntos.slice(1).map((p, i) => p.t - puntos[i].t));

test('la cámara vuelve sola a mitad de la captura y la sesión se guarda con el corte declarado', async ({ page }) => {
  await comenzar(page);
  await page.getByText('1 de 10').waitFor();
  await page.evaluate(() => window.camaras.desenchufar('integrada'));
  await page.getByText(`${PERDIDA}. El sensor sigue registrando. Se reconectará sola`).waitFor();
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.camaras.enchufar('integrada'));
  await page.getByText('La cámara se reconectó. Si cambió de posición, finaliza').waitFor();
  await page.getByText('3 de 10').waitFor();
  const { puntos, inercial, metricas, parametros, reconstruccion } = await finalizar(page);

  expect(mayorLapso(puntos)).toBeGreaterThan(1000);
  // Además del corte provocado, un equipo cargado puede tener otros: cuentan todos.
  const validos = reconstruccion.filter((f: { valido: boolean }) => f.valido).map((f: { t: number }) => f.t);
  const cortes = validos.slice(1).map((t: number, i: number) => t - validos[i]).filter((l: number) => l > parametros.corteSenalMs);
  const perdida = cortes.reduce((suma: number, l: number) => suma + l, 0);
  expect(Math.abs(metricas.senalPerdida - (perdida / metricas.duracionMs) * 100)).toBeLessThan(0.1);
  expect(puntos.every((p: { t: number }, i: number) => i === 0 || p.t > puntos[i - 1].t), 'el tiempo no retrocede').toBe(true);
  expect(mayorLapso(inercial), 'el sensor no se interrumpió').toBeLessThan(500);
  expect(metricas.anguloMaximo).toBeGreaterThan(93);
  expect(metricas.anguloMaximo).toBeLessThan(96);
});

test('una cámara congelada no inventa mediciones y se recupera', async ({ page }) => {
  await comenzar(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.camaras.congelar('integrada'));
  await page.getByText(PERDIDA).waitFor({ timeout: 2000 });
  await page.getByText('La cámara se reconectó').waitFor();
  await page.waitForTimeout(800);
  const { puntos, metricas } = await finalizar(page);
  expect(mayorLapso(puntos)).toBeGreaterThan(2500);
  expect(metricas.senalPerdida).toBeGreaterThan(10);
});

test('si la cámara no vuelve, lo medido se guarda igual', async ({ page }) => {
  await comenzar(page);
  await page.getByText('1 de 10').waitFor();
  await page.evaluate(() => window.camaras.desenchufar('integrada'));
  await page.getByText(PERDIDA).waitFor();
  const { metricas } = await finalizar(page);
  expect(metricas.repeticionesDetectadas).toBe(1);
  await page.getByText('Sesión incompleta').waitFor();
});

test('si se quita el permiso, se puede reconectar a mano', async ({ page }) => {
  await comenzar(page);
  await page.evaluate(() => { window.camaras.permitir(false); });
  await page.evaluate(() => { window.camaras.desenchufar('integrada'); window.camaras.enchufar('integrada'); });
  await page.getByText(PERDIDA).waitFor();
  await page.getByText('El navegador no tiene permiso para usar la cámara.').waitFor();
  await page.evaluate(() => window.camaras.permitir(true));
  await page.waitForTimeout(2500);
  await expect(page.getByText('La cámara se reconectó')).toHaveCount(0);
  await boton(page, 'Reconectar').click();
  await page.getByText('La cámara se reconectó').waitFor();
  await finalizar(page);
});

test('si vuelve con otra resolución no mezcla medidas', async ({ page }) => {
  await comenzar(page);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.camaras.desenchufar('integrada');
    window.camaras.enchufar('integrada', { ancho: 1280, alto: 720 });
  });
  await page.getByText('La cámara volvió con otra resolución.').waitFor();
  expect(await page.evaluate(() => window.camaras.vivas())).toEqual([]);
  const { puntos, parametros } = await finalizar(page);
  expect(parametros.camara).toEqual({ ancho: 640, alto: 480, fps: 15 });
  expect(puntos.at(-1).t).toBeLessThan(1500);
});

test('perder la cámara antes de comenzar bloquea la captura', async ({ page }) => {
  await boton(page, 'Iniciar medición').click();
  await page.evaluate(() => { window.camaras.desenchufar('integrada'); window.camaras.enchufar('integrada'); });
  await page.getByText('Los instrumentos dejaron de estar calibrados.').waitFor();
  await expect(boton(page, 'Comenzar captura')).toBeDisabled();
});

test('la frecuencia se sostiene y al finalizar la cámara se apaga', async ({ page }) => {
  await comenzar(page);
  await page.waitForTimeout(6000);
  const { puntos, metricas } = await finalizar(page);
  const fps = puntos.length / (metricas.duracionMs / 1000);
  expect(fps).toBeGreaterThan(14);
  expect(fps).toBeLessThan(16);
  expect(metricas.senalPerdida).toBeLessThan(5);
});
