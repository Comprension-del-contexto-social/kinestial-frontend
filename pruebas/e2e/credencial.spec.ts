import type { Page } from '@playwright/test';
import { esRutValido } from '../../src/dominio/rut';
import { boton, CAMILA, DANIELA, expect, ingresar, test } from './apoyo';

// Un paciente nuevo en cada corrida: activar la cuenta no se puede deshacer.
const numero = 10_000_000 + (Date.now() % 9_000_000);
const RUT = [...'0123456789K'].map((dv) => `${numero}-${dv}`).find(esRutValido)!;
const PACIENTE = `Paciente ${numero}`;

async function crearPaciente(page: Page) {
  await ingresar(page, CAMILA);
  const cookies = await page.context().cookies();
  const respuesta = await page.request.post('/api/pacientes', {
    headers: { 'X-XSRF-TOKEN': cookies.find((c) => c.name === 'XSRF-TOKEN')!.value },
    data: { rut: RUT, nombre: PACIENTE, contextoClinico: '', articulacion: 'CODO', movimiento: 'FLEXION', lado: 'DERECHO' },
  });
  expect(respuesta.status()).toBe(201);
}

async function activar(page: Page, credencial: string) {
  await page.goto('/activar');
  await page.getByLabel('RUT', { exact: true }).fill(RUT);
  await page.getByLabel('Credencial').fill(credencial);
  await boton(page, 'Continuar').click();
  await page.getByLabel('Contraseña', { exact: true }).fill('secreta123');
  await page.getByLabel('Confirma').fill('secreta123');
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
