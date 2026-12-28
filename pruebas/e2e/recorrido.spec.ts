import { esRutValido, formatearRut } from '../../src/dominio/rut';
import { boton, CAMILA, comenzar, DANIELA, expect, finalizar, ingresar, test, vincularYCalibrar } from './apoyo';

// Un paciente nuevo en cada corrida, para no depender de lo que dejó otra.
const numero = 10_000_000 + (Date.now() % 9_000_000);
const RUT = [...'0123456789K'].map((dv) => `${numero}-${dv}`).find(esRutValido)!;
const NOMBRE = `Elena ${numero}`;

test('de la ficha nueva al panel del paciente', async ({ page }) => {
  test.setTimeout(90_000);
  await ingresar(page, CAMILA);
  await page.goto('/pacientes/nuevo');
  await page.getByLabel('Nombre completo').fill(NOMBRE);
  await page.getByLabel('RUT', { exact: true }).fill(formatearRut(RUT));
  await page.getByLabel('Motivo de').fill('Esguince.');
  await page.getByLabel('Pendiente').check();
  await boton(page, 'Registrar paciente').click();
  const credencial = await page.locator('.credencial').innerText();

  // Sin consentimiento no se mide (RF-01).
  await page.goto('/pacientes');
  await page.getByRole('row', { name: NOMBRE }).getByRole('link', { name: 'Nueva sesión' }).click();
  await page.getByText('No es posible iniciar').waitFor();
  await page.getByLabel('El consentimiento incluye').check();
  await boton(page, 'Registrar consentimiento').click();
  await page.waitForURL(/\/sesion\?/);

  await page.getByLabel('Mínimo (°)').fill('0');
  await page.getByLabel('Máximo (°)').fill('120');
  await page.getByLabel('Repeticiones').fill('1');
  await vincularYCalibrar(page);
  await comenzar(page);
  await page.getByText('1 de 1').waitFor();
  await finalizar(page);
  await page.getByText('± 5°').first().waitFor();

  await page.getByRole('link', { name: 'Ver evolución' }).click();
  await boton(page, 'Registrar conclusión').click();
  await expect(page.getByLabel('Qué se observó')).toHaveValue('');
  await page.getByLabel('Qué se observó').fill('Primera medición <b>registrada</b>.');
  await boton(page, 'Guardar borrador').click();
  await page.getByText('Borrador, solo tú lo ves').waitFor();

  // La adyacente no ve el borrador y deja su propia nota.
  await ingresar(page, DANIELA);
  await page.getByRole('link', { name: NOMBRE }).click();
  await page.getByRole('heading', { name: 'Notas de los especialistas' }).waitFor();
  await expect(page.getByText('Primera medición')).toHaveCount(0);
  await boton(page, 'Registrar conclusión').click();
  await page.getByLabel('Qué se observó').fill('Nota de enfermería.');
  await boton(page, 'Publicar').click();
  await page.getByText('Nota de enfermería.').first().waitFor();

  await page.context().clearCookies();
  await page.goto('/activar');
  await page.getByLabel('RUT', { exact: true }).fill(RUT);
  await page.getByLabel('Credencial').fill(credencial);
  await boton(page, 'Continuar').click();
  await page.getByLabel('Contraseña', { exact: true }).fill('secreta123');
  await page.getByLabel('Confirma').fill('secreta123');
  await boton(page, 'Activar mi cuenta').click();
  await page.getByText('Tu cuenta está activa').waitFor();

  await ingresar(page, RUT, 'secreta123');
  await page.getByText('Nota de enfermería.').first().waitFor();
  await expect(page.getByText('Primera medición')).toHaveCount(0);

  // La encargada publica su borrador, y recién ahí le llega.
  await ingresar(page, CAMILA);
  await page.getByRole('link', { name: NOMBRE }).click();
  await boton(page, 'Continuar').click();
  await boton(page, 'Publicar').click();
  await expect(page.getByText('Borrador, solo tú lo ves')).toHaveCount(0);
  await ingresar(page, RUT, 'secreta123');
  await page.getByText('Primera medición <b>registrada</b>.').first().waitFor();
  await page.goto('/panel/progreso');
  await boton(page, 'Ver movimiento').first().click();
  await page.locator('input[type=range]').waitFor();
  await page.goto('/pacientes');
  await page.waitForURL(/panel/);
});
