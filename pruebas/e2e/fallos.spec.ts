import type { Page } from '@playwright/test';
import { esRutValido } from '../../src/dominio/rut';
import { abrirPreparacion, ANA, boton, CAMILA, comenzar, DANIELA, expect, finalizar, ingresar, test, vincularYCalibrar } from './apoyo';

/** Reemplaza al sensor. `alCalibrar` decide qué pasa después de responder. */
async function conSensor(page: Page, alCalibrar: (cerrar: () => void, callar: () => void) => void) {
  await page.routeWebSocket('ws://127.0.0.1:8765', (ws) => {
    const enviar = (m: unknown) => ws.send(JSON.stringify(m));
    enviar({ tipo: 'estado', sensor: 'conectado' });
    const reloj = setInterval(() => enviar({ tipo: 'muestra', ms: Date.now(), acel: [0, 9.8, 0], giro: [0, 20, 0], mov: true }), 20);
    ws.onClose(() => clearInterval(reloj));
    ws.onMessage(() => {
      enviar({ tipo: 'calibracion', resultado: 'valida' });
      alCalibrar(() => { clearInterval(reloj); void ws.close(); }, () => clearInterval(reloj));
    });
  });
}

test('si el sensor calla al empezar, la sesión se guarda sin sus datos', async ({ page }) => {
  await conSensor(page, (_, callar) => callar());
  await abrirPreparacion(page);
  await page.getByLabel('Repeticiones').fill('1');
  await vincularYCalibrar(page);
  await comenzar(page);
  await page.getByText('Se perdió la señal del sensor. La cámara sigue midiendo.').waitFor();
  await page.getByText('1 de 1').waitFor();
  const { inercial, metricas } = await finalizar(page);
  expect(inercial, 'el backend no admite una serie vacía').toBeNull();
  expect(metricas.velocidadMediaSensor).toBeNull();
});

test('un sensor que se corta durante la calibración no queda calibrado', async ({ page }) => {
  await conSensor(page, (cerrar) => setTimeout(cerrar, 800));
  await abrirPreparacion(page);
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/^Encuadre válido: .* visibles/).waitFor();
  await boton(page, 'Calibrar').click();
  await page.getByText('Cámara calibrada: listo').waitFor();
  await expect(page.getByText('Sensor calibrado: pendiente')).toBeVisible();
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
});

test('un borrador adherido se publica con la conclusión vigente del encargado', async ({ page }) => {
  test.setTimeout(90_000);
  const numero = 10_000_000 + (Date.now() % 9_000_000);
  const rut = [...'0123456789K'].map((dv) => `${numero}-${dv}`).find(esRutValido)!;
  const enviar = async (ruta: string, data: unknown) => {
    const token = (await page.context().cookies()).find((c) => c.name === 'XSRF-TOKEN')!.value;
    const r = await page.request.post(`/api${ruta}`, { headers: { 'X-XSRF-TOKEN': token }, data });
    expect(r.status()).toBe(201);
    return r.json();
  };
  const nombre = `Adhesión ${numero}`;
  await ingresar(page, CAMILA);
  const { id } = await enviar('/pacientes', { rut, nombre, contextoClinico: '', articulacion: 'CODO', movimiento: 'FLEXION', lado: 'DERECHO' });
  const publicar = (observacion: string) =>
    enviar(`/pacientes/${id}/conclusiones`, { observacion, indicaciones: '', adheridaA: null, publicar: true });
  await publicar('Primera.');

  await ingresar(page, DANIELA);
  await page.getByRole('link', { name: nombre }).click();
  await boton(page, 'Registrar conclusión').click();
  await page.getByLabel('Qué se observó').fill('Nota adherida.');
  await page.getByText('Adherida a la de Camila Rojas').click();
  await boton(page, 'Guardar borrador').click();
  await page.getByText('Borrador, solo tú lo ves').waitFor();

  await ingresar(page, CAMILA);
  const vigente = await publicar('Segunda.');
  await ingresar(page, DANIELA);
  await page.getByRole('link', { name: nombre }).click();
  await boton(page, 'Continuar').click();
  await boton(page, 'Publicar').click();
  await expect(page.getByText('Borrador, solo tú lo ves')).toHaveCount(0);
  const todas = await (await page.request.get(`/api/pacientes/${id}/conclusiones`)).json();
  expect(todas.find((c: { observacion: string }) => c.observacion === 'Nota adherida.').adheridaA).toBe(vigente.id);
});

test('con el servidor caído se avisa que quedaron sesiones en el equipo', async ({ page }) => {
  await abrirPreparacion(page);
  await page.getByLabel('Repeticiones').fill('1');
  await vincularYCalibrar(page);
  await comenzar(page);
  await page.getByText('1 de 1').waitFor();
  // Solo la API: en desarrollo, los módulos de src/api/ también se piden por la red.
  const deLaApi = (url: URL) => url.pathname.startsWith('/api/');
  await page.route(deLaApi, (r) => r.fulfill({ status: 503, body: '' }));
  await boton(page, 'Finalizar').click();
  await page.getByText('La sesión quedó en este equipo').waitFor();
  await page.getByRole('link', { name: 'Volver a Pacientes' }).click();
  await page.getByText('Hay 1 sesión pendiente de envío').waitFor();
  await page.unroute(deLaApi);
  await boton(page, 'Reintentar').first().click();
  await expect(page.getByText('pendiente de envío')).toHaveCount(0);
});

test('se abre el último movimiento pedido, aunque el anterior responda después', async ({ page }) => {
  await ingresar(page, ANA);
  await page.goto('/panel/progreso');
  const botones = page.getByRole('button', { name: /(Ver|Ocultar) movimiento/ });
  await botones.nth(1).waitFor();
  let primera = true;
  await page.route('**/api/mi-panel/sesiones/*', async (r) => {
    if (primera) {
      primera = false;
      await new Promise((listo) => setTimeout(listo, 1500));
    }
    await r.continue();
  });
  await botones.nth(0).click();
  await botones.nth(1).click();
  await expect(botones.nth(1)).toHaveText('Ocultar movimiento');
  await page.waitForTimeout(2000);
  await expect(botones.nth(1)).toHaveText('Ocultar movimiento');
});
