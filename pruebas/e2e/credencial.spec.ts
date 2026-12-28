import type { Page } from '@playwright/test';
import { esRutValido } from '../../src/dominio/rut';
import { boton, CAMILA, DANIELA, expect, ingresar, test } from './apoyo';

// Un paciente nuevo en cada corrida: activar la cuenta no se puede deshacer.
const numero = 10_000_000 + (Date.now() % 9_000_000);
const RUT = [...'0123456789K'].map((dv) => `${numero}-${dv}`).find(esRutValido)!;
const PACIENTE = `Paciente ${numero}`;

async function crearPaciente(page: Page, rut = RUT, nombre = PACIENTE): Promise<{ id: string; credencial: string }> {
  await ingresar(page, CAMILA);
  const cookies = await page.context().cookies();
  const respuesta = await page.request.post('/api/pacientes', {
    headers: { 'X-XSRF-TOKEN': cookies.find((c) => c.name === 'XSRF-TOKEN')!.value },
    data: { rut, nombre, contextoClinico: '', articulacion: 'CODO', movimiento: 'FLEXION', lado: 'DERECHO' },
  });
  expect(respuesta.status()).toBe(201);
  return respuesta.json();
}

async function activar(page: Page, credencial: string, rut = RUT, contrasena = 'secreta123') {
  await page.goto('/activar');
  await page.getByLabel('RUT', { exact: true }).fill(rut);
  await page.getByLabel('Credencial').fill(credencial);
  await boton(page, 'Continuar').click();
  await page.getByLabel('Contraseña', { exact: true }).fill(contrasena);
  await page.getByLabel('Confirma').fill(contrasena);
  await boton(page, 'Activar mi cuenta').click();
}

test('emitir otra credencial anula la anterior, y con la cuenta activa ya no se ofrece', async ({ page, browser }) => {
  const emitir = async (rut: string) => {
    await ingresar(page, rut);
    await page.getByRole('link', { name: PACIENTE }).click();
    await boton(page, 'Generar credencial nueva').click();
    const valor = await page.locator('.credencial').innerText();
    expect(valor).toMatch(/^[\w-]{43}$/);
    await page.getByRole('link', { name: 'Volver a la ficha' }).click();
    await expect(boton(page, 'Generar credencial nueva')).toBeVisible();
    expect(await page.content(), 'se muestra una sola vez').not.toContain(valor);
    await boton(page, 'Cerrar sesión').click();
    await page.waitForURL('/');
    return valor;
  };
  await crearPaciente(page);
  const primera = await emitir(CAMILA);
  // También puede hacerlo un especialista adyacente.
  const segunda = await emitir(DANIELA);
  expect(segunda).not.toBe(primera);

  await ingresar(page, CAMILA);
  await page.getByRole('link', { name: PACIENTE }).click();
  await boton(page, 'Generar credencial nueva').waitFor();

  const paciente = await (await browser.newContext({ baseURL: 'http://localhost:4390', locale: 'es-CL' })).newPage();
  await activar(paciente, primera);
  await paciente.getByText('No fue posible activar la cuenta.').waitFor();
  await activar(paciente, segunda);
  await paciente.getByText('Tu cuenta está activa').waitFor();
  await activar(paciente, segunda);
  await paciente.getByText('No fue posible activar la cuenta.').waitFor();

  // La ficha que quedó abierta todavía mostraba el botón.
  await boton(page, 'Generar credencial nueva').click();
  await page.getByText('La cuenta ya está activa.').waitFor();
  await page.reload();
  await page.getByRole('heading', { name: PACIENTE }).waitFor();
  await expect(boton(page, 'Generar credencial nueva')).toHaveCount(0);
});

test('la encargada restablece el acceso de quien olvidó su contraseña', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const otro = numero + 9_000_000;
  const rut = [...'0123456789K'].map((dv) => `${otro}-${dv}`).find(esRutValido)!;
  const nombre = `Olvidadiza ${otro}`;
  const { credencial } = await crearPaciente(page, rut, nombre);
  const paciente = await (await browser.newContext({ baseURL: 'http://localhost:4390', locale: 'es-CL' })).newPage();
  await activar(paciente, credencial, rut);
  await paciente.getByText('Tu cuenta está activa').waitFor();
  await ingresar(paciente, rut, 'secreta123');

  // La adyacente ve la ficha, pero no puede restablecer el acceso.
  await ingresar(page, DANIELA);
  await page.getByRole('link', { name: nombre }).click();
  await page.getByRole('heading', { name: 'Notas de los especialistas' }).waitFor();
  await expect(page.getByText('olvidó su contraseña')).toHaveCount(0);

  await ingresar(page, CAMILA);
  await page.getByRole('link', { name: nombre }).click();
  await expect(boton(page, 'Restablecer acceso')).toBeHidden();
  await page.getByText('olvidó su contraseña').click();
  await boton(page, 'Restablecer acceso').click();
  await page.getByText('Vigente por 24 horas.').waitFor();
  const nueva = await page.locator('.credencial').innerText();

  // Hasta que se use, la persona sigue dentro.
  await paciente.reload();
  await paciente.getByText('Aún no hay comentarios').waitFor();
  const aparte = await (await browser.newContext({ baseURL: 'http://localhost:4390', locale: 'es-CL' })).newPage();
  await activar(aparte, nueva, rut, 'corta');
  await expect(aparte.getByText('Tu cuenta está activa')).toHaveCount(0);
  // Tras un rechazo, en la misma página basta con escribir una válida.
  await activar(aparte, nueva, rut, 'Kinestial123');
  await aparte.getByText('La contraseña debe contener al menos 8 caracteres').waitFor();
  await aparte.getByLabel('Contraseña', { exact: true }).fill('Kinestial123@1');
  await aparte.getByLabel('Confirma').fill('Kinestial123@1');
  await boton(aparte, 'Activar mi cuenta').click();
  await aparte.getByText('Tu cuenta está activa').waitFor();

  await paciente.reload();
  await paciente.waitForURL((url) => url.pathname === '/');
  await paciente.getByLabel('RUT', { exact: true }).fill(rut);
  await paciente.getByLabel('Contraseña').fill('secreta123');
  await boton(paciente, 'Ingresar').click();
  await paciente.getByText('RUT o contraseña incorrectos.').waitFor();
  await ingresar(paciente, rut, 'Kinestial123@1');
});
