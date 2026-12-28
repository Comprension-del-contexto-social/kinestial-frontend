import { abrirPreparacion, boton, calibrar, expect, test, vincularYCalibrar } from './apoyo';

const vivas = (page: import('@playwright/test').Page) => page.evaluate(() => window.camaras.vivas());

test('se elige entre las conectadas, y la elegida se recuerda', async ({ page }) => {
  await abrirPreparacion(page);
  const selector = page.getByLabel('Cámara', { exact: true });
  await expect(selector.locator('option')).toHaveText([
    'Predeterminada del navegador', 'Cámara integrada (0001:0001)', 'Cámara USB (0002:0002)', 'Cámara de red',
  ]);
  await selector.selectOption('usb');
  expect(await vivas(page)).toEqual([]);
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/visibles\.$/).waitFor();
  expect(await vivas(page)).toEqual(['usb']);
  await page.reload();
  await expect(selector).toHaveValue('usb');
});

test('cambiar de cámara apaga la anterior y pide calibrar de nuevo', async ({ page }) => {
  await abrirPreparacion(page);
  await vincularYCalibrar(page);
  await page.getByLabel('Cámara', { exact: true }).selectOption('red');
  await page.getByText(/visibles\.$/).waitFor();
  await expect.poll(() => vivas(page)).toEqual(['red']);
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
  await calibrar(page);
  await expect(boton(page, 'Iniciar medición')).toBeEnabled();
});

test('desvincular apaga la cámara', async ({ page }) => {
  await abrirPreparacion(page);
  await vincularYCalibrar(page);
  await boton(page, 'Desvincular').click();
  expect(await vivas(page)).toEqual([]);
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
  await expect(boton(page, 'Desvincular')).toHaveCount(0);
});

test('si se desconecta antes de medir, vuelve sola y pide calibrar', async ({ page }) => {
  await abrirPreparacion(page);
  await vincularYCalibrar(page);
  await page.evaluate(() => window.camaras.desenchufar('integrada'));
  await page.getByText('Se vinculará sola cuando vuelva.').waitFor();
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
  await page.waitForTimeout(2500);
  expect(await vivas(page), 'no salta a otra cámara').toEqual([]);
  await page.evaluate(() => window.camaras.enchufar('integrada', { id: 'otro-puerto' }));
  await page.getByText(/visibles\.$/).waitFor();
  await expect(page.getByLabel('Cámara', { exact: true })).toHaveValue('otro-puerto');
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
  await calibrar(page);
});

test('con dos cámaras del mismo modelo no se confunde la que falta con la que queda', async ({ page }) => {
  await abrirPreparacion(page);
  await page.evaluate(() => window.camaras.reemplazar(['x', 'y'].map((id) => ({ id, nombre: 'Gemela', ancho: 640, alto: 480 }))));
  const selector = page.getByLabel('Cámara', { exact: true });
  await expect(selector.locator('option')).toHaveText(['Predeterminada del navegador', 'Gemela', 'Gemela (2)']);
  await selector.selectOption('x');
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/visibles\.$/).waitFor();
  await page.evaluate(() => window.camaras.desenchufar('x'));
  await page.waitForTimeout(3000);
  expect(await vivas(page)).toEqual([]);
  await expect(selector.locator('option:checked')).toHaveText('Gemela (no conectada)');
});

test('la cámara no queda encendida si se cancela mientras abre', async ({ page }) => {
  await abrirPreparacion(page);
  await page.evaluate(() => window.camaras.demorar(800));
  await boton(page, 'Vincular cámara').click();
  await boton(page, 'Desvincular').click();
  await page.waitForTimeout(1500);
  expect(await vivas(page)).toEqual([]);
  await expect(boton(page, 'Vincular cámara')).toBeEnabled();
});

test('cambiar de cámara varias veces seguidas deja encendida solo la última', async ({ page }) => {
  await abrirPreparacion(page);
  await page.evaluate(() => window.camaras.demorar(300));
  await boton(page, 'Vincular cámara').click();
  for (const id of ['usb', 'red', 'integrada', 'usb']) await page.getByLabel('Cámara', { exact: true }).selectOption(id);
  await page.getByText(/visibles\.$/).waitFor();
  await page.waitForTimeout(800);
  expect(await vivas(page)).toEqual(['usb']);
});

test('sin permiso explica qué hacer, y al darlo aparecen los nombres', async ({ page }) => {
  await abrirPreparacion(page);
  await page.evaluate(() => window.camaras.permitir(false));
  await page.reload();
  await expect(page.getByLabel('Cámara', { exact: true }).locator('option')).toHaveText(['Predeterminada del navegador']);
  await boton(page, 'Vincular cámara').click();
  await page.getByText('El navegador no tiene permiso para usar la cámara.').waitFor();
  await page.evaluate(() => window.camaras.permitir(true));
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/visibles\.$/).waitFor();
  await expect(page.getByLabel('Cámara', { exact: true }).locator('option')).toHaveCount(3);
});

test('perder la cámara mientras se calibra invalida la calibración', async ({ page }) => {
  await abrirPreparacion(page);
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/visibles\.$/).waitFor();
  await boton(page, 'Calibrar').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.camaras.desenchufar('integrada'); window.camaras.enchufar('integrada'); });
  await page.getByText('La cámara se desconectó durante la calibración.').waitFor();
  await expect(boton(page, 'Iniciar medición')).toBeDisabled();
});
