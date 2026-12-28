import { abrirPreparacion, boton, calibrar, comenzar, expect, test } from './apoyo';

const vivo = (v: HTMLVideoElement) => v.srcObject !== null && !v.paused && v.videoWidth > 0;

test('la imagen se ve solo al encuadrar, y un punto fuera de cuadro no vale', async ({ page }) => {
  await abrirPreparacion(page);
  const imagen = page.locator('.encuadre video');
  await page.getByText('Deben verse desde los hombros hasta los pies.').waitFor();
  expect(await imagen.evaluate(vivo), 'nada antes de vincular').toBe(false);

  await boton(page, 'Vincular cámara').click();
  await page.getByText(/^Encuadre válido: .* visibles/).waitFor();
  await expect.poll(() => imagen.evaluate(vivo)).toBe(true);

  await page.evaluate(() => { window.fueraDeCuadro = true; });
  await page.getByText('Falta ver: tobillo.').waitFor();
  await expect(boton(page, 'Calibrar')).toBeDisabled();
  await page.evaluate(() => { window.fueraDeCuadro = false; });
  await page.getByText(/^Encuadre válido: .* visibles/).waitFor();

  // Al desconectarse no queda congelada la última imagen, y al volver se ve otra vez.
  await page.evaluate(() => window.camaras.desenchufar('integrada'));
  await expect.poll(() => imagen.evaluate((v: HTMLVideoElement) => v.srcObject === null)).toBe(true);
  await page.evaluate(() => window.camaras.enchufar('integrada'));
  await expect.poll(() => imagen.evaluate(vivo), { timeout: 15_000 }).toBe(true);

  await boton(page, 'Desvincular').click();
  await expect.poll(() => imagen.evaluate((v: HTMLVideoElement) => v.srcObject === null)).toBe(true);
  await boton(page, 'Vincular cámara').click();
  await page.getByText(/^Encuadre válido: .* visibles/).waitFor();
  await calibrar(page);
  await page.getByText(/Posición de partida: 3°\s*± 5°/).waitFor();
  await comenzar(page);
  await expect(page.locator('video'), 'al medir no hay imagen').toHaveCount(0);
});
