import { boton, abrirPreparacion, comenzar, expect, finalizar, test, vincularYCalibrar } from './apoyo';

test('al volver de P-07, la preparación conserva lo que se eligió y la sesión usa el rango guardado', async ({ page }) => {
  await abrirPreparacion(page);
  await page.getByLabel('Máximo (°)').fill('130');
  await page.getByLabel('Repeticiones').fill('1');
  await vincularYCalibrar(page);
  await boton(page, 'Iniciar medición').click();
  await boton(page, 'Volver').click();
  await expect.soft(page.getByLabel('Máximo (°)')).toHaveValue('130');
  await expect.soft(page.getByLabel('Repeticiones')).toHaveValue('1');

  await comenzar(page);
  await page.getByText('1 de 1').waitFor();
  const cuerpo = await finalizar(page);
  const id = new URL(page.url()).searchParams.get('id');
  const ficha = await (await page.request.get(`/api/pacientes/${id}`)).json();
  expect(cuerpo.parametros.rangoObjetivo).toEqual(ficha.configuracion.rangoObjetivo);
});

test('volver al rango original después de cambiarlo también se guarda', async ({ page }) => {
  await abrirPreparacion(page, 'Manuel González');
  await vincularYCalibrar(page);
  const id = new URL(page.url()).searchParams.get('id');
  const maximoGuardado = async () =>
    (await (await page.request.get(`/api/pacientes/${id}`)).json()).configuracion.rangoObjetivo.maximo;
  for (const maximo of [150, 160]) {
    await page.getByLabel('Máximo (°)').fill(String(maximo));
    await boton(page, 'Iniciar medición').click();
    await boton(page, 'Volver').click();
    expect(await maximoGuardado()).toBe(maximo);
  }
});
