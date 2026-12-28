import type { Page, TestInfo } from '@playwright/test';
import { esRutValido, formatearRut } from '../../src/dominio/rut';
import { ANA, boton, CAMILA, DANIELA, expect, ingresar, test } from './apoyo';

// Todo lo que cada persona puede abrir y hacer, y lo que no.

const MARIA = '44.444.444-4';
const AJENO = '11111111-2222-4333-8444-555555555555';
const MALICIOSO = '<img src=x onerror="window.atacado=1"><script>window.atacado=1</script>';
let siguiente = 30_000_000 + (Date.now() % 9_000_000);

function rutNuevo() {
  const numero = siguiente++;
  return formatearRut([...'0123456789K'].map((dv) => `${numero}-${dv}`).find(esRutValido)!);
}

/** Lo que debe cumplir cualquier pantalla. */
async function revisar(page: Page, info: TestInfo, nombre: string, minimo = 12) {
  await expect(page.getByText('Cargando…')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`${nombre}.png`), fullPage: true });
  const hallazgos = await page.evaluate((min) => {
    const visibles = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility() && !e.closest('.solo-lector'));
    const conTexto = visibles.filter((e) => !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
    const corto = (e: Element) => e.outerHTML.slice(0, 100);
    return {
      desborde: document.documentElement.scrollWidth > innerWidth ? [`${document.documentElement.scrollWidth} px`] : [],
      letraChica: conTexto.filter((e) => parseFloat(getComputedStyle(e).fontSize) < min).map(corto),
      areaChica: visibles.filter((e) => e.matches('button, select, .boton, input:not([type=radio], [type=checkbox])'))
        .filter((e) => e.getBoundingClientRect().height < 43.5).map(corto),
      sinNombre: visibles.filter((e) => e.matches('button, a')).filter((e) => !e.textContent!.trim() && !e.ariaLabel).map(corto),
      palabras: document.body.innerText.match(/estancamiento|retroceso|fracaso|diagn[oó]stic\w*|empeor\w*|undefined|NaN|\[object/gi) ?? [],
      atacado: 'atacado' in window ? ['se ejecutó código ajeno'] : [],
    };
  }, minimo);
  expect(hallazgos, nombre).toEqual({ desborde: [], letraChica: [], areaChica: [], sinNombre: [], palabras: [], atacado: [] });
}

const idDe = async (page: Page, nombre: string) =>
  new URL((await page.getByRole('link', { name: nombre, exact: true }).getAttribute('href'))!, 'http://x').searchParams.get('id')!;

async function crearFicha(page: Page, nombre: string, rut: string, contexto = 'Esguince.') {
  await page.goto('/pacientes/nuevo');
  await page.getByLabel('Nombre completo').fill(nombre);
  await page.getByLabel('RUT', { exact: true }).fill(rut);
  await page.getByLabel('Motivo de').fill(contexto);
}

test('sin sesión no se abre nada', async ({ page }, info) => {
  for (const ruta of ['/pacientes', '/pacientes/nuevo', `/paciente?id=${AJENO}`, `/paciente/consentimiento?id=${AJENO}`,
    `/sesion?id=${AJENO}`, `/sesion/resumen?id=${AJENO}&sesion=${AJENO}`, '/panel', '/panel/progreso']) {
    await page.goto(ruta);
    await page.waitForURL((url) => url.pathname === '/');
  }
  await page.getByLabel('RUT', { exact: true }).fill(CAMILA);
  await page.getByLabel('Contraseña').fill('otra');
  await boton(page, 'Ingresar').click();
  await page.getByText('RUT o contraseña incorrectos.').waitFor();
  await page.getByLabel('RUT', { exact: true }).fill('12.345.678-5');
  await boton(page, 'Ingresar').click();
  await page.getByText('RUT o contraseña incorrectos.').waitFor();
  await page.getByText('¿Problemas para ingresar?').click();
  await revisar(page, info, 'acceso');
});

test('activación: cada error se explica y no se pierde lo escrito', async ({ page }, info) => {
  await page.goto('/activar');
  await page.getByLabel('RUT', { exact: true }).fill('12.345.678-9');
  await page.getByLabel('Credencial').fill('inventada');
  await boton(page, 'Continuar').click();
  await page.getByText('el dígito verificador no coincide').waitFor();
  await page.getByLabel('RUT', { exact: true }).fill('12.345.678-5');
  await boton(page, 'Continuar').click();
  await page.getByLabel('Contraseña', { exact: true }).fill('contraseña1');
  await page.getByLabel('Confirma').fill('contraseña1');
  await boton(page, 'Activar mi cuenta').click();
  await page.getByText('La contraseña debe contener al menos 8 caracteres').waitFor();
  await page.getByLabel('Contraseña', { exact: true }).fill('rodilla-azul');
  await page.getByLabel('Confirma').fill('rodilla-roja');
  await boton(page, 'Activar mi cuenta').click();
  await page.getByText('Las contraseñas no coinciden.').waitFor();
  await revisar(page, info, 'activacion');
  await page.getByLabel('Confirma').fill('rodilla-azul');
  await boton(page, 'Activar mi cuenta').click();
  await page.getByText('No fue posible activar la cuenta.').waitFor();
  await expect(page.getByLabel('Credencial')).toHaveValue('inventada');
});

test('la encargada: listado, ficha nueva, tercero y textos hostiles', async ({ page }, info) => {
  test.setTimeout(90_000);
  await ingresar(page, CAMILA);
  await page.getByLabel('Buscar').fill('maria');
  await expect(page.getByRole('link', { name: 'María Soto' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ana Torres' })).toHaveCount(0);
  await page.getByLabel('Buscar').fill('zzz');
  await page.getByText('Ningún paciente coincide').waitFor();
  await page.getByLabel('Buscar').fill('');
  await revisar(page, info, 'pacientes');

  const rut = rutNuevo();
  const nombre = `${MALICIOSO} ${rut}`;
  await crearFicha(page, nombre, '12.345.678-9', MALICIOSO);
  await page.getByText('El dígito verificador no coincide.').waitFor();
  await page.getByLabel('RUT', { exact: true }).fill(rut);
  await page.getByLabel('Tercero').check();
  await revisar(page, info, 'ficha-nueva');
  await page.getByLabel('Nombre del tercero').fill(MALICIOSO);
  await page.getByLabel('RUT del tercero').fill('12.345.678-9');
  await page.getByLabel('Vínculo con el paciente').fill('Madre');
  await page.getByLabel('El consentimiento incluye').check();
  await boton(page, 'Registrar paciente').click();
  await page.getByText('Revisa el RUT del tercero.').waitFor();
  await page.getByLabel('RUT del tercero').fill('12.345.678-5');
  await boton(page, 'Registrar paciente').dblclick();
  await page.locator('.credencial').waitFor();
  await revisar(page, info, 'credencial');

  // El mismo RUT no crea otra ficha.
  await crearFicha(page, 'Repetida', rut);
  await page.getByLabel('Pendiente').check();
  await boton(page, 'Registrar paciente').click();
  await page.getByText('No fue posible crear la ficha').waitFor();

  await page.goto('/pacientes');
  await page.getByRole('link', { name: nombre }).click();
  await page.getByText('Aún no hay sesiones registradas.').waitFor();
  await boton(page, 'Registrar conclusión').click();
  await page.getByLabel('Qué se observó').fill(MALICIOSO);
  await page.getByLabel('Qué trabajar').fill(MALICIOSO);
  await revisar(page, info, 'conclusion');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await boton(page, 'Registrar conclusión').click();
  await expect(page.getByLabel('Qué se observó')).toHaveValue('');
  await page.getByLabel('Qué se observó').fill(MALICIOSO);
  await boton(page, 'Publicar').click();
  await page.locator('article').getByText(MALICIOSO).waitFor();
  await revisar(page, info, 'ficha-sin-sesiones');
});

test('la encargada abre cada paciente y cada sesión', async ({ page }, info) => {
  test.setTimeout(90_000);
  await ingresar(page, CAMILA);
  for (const nombre of ['Ana Torres', 'María Soto', 'Manuel González', 'José Rojas']) {
    await page.goto('/pacientes');
    const id = await idDe(page, nombre);
    await page.goto(`/paciente?id=${id}`);
    await page.getByRole('heading', { name: 'Notas de los especialistas' }).waitFor();
    await revisar(page, info, `ficha ${nombre}`);
    const sesiones = await page.locator('a[href*="/sesion/resumen"]').evaluateAll((l) => l.map((a) => (a as HTMLAnchorElement).href));
    for (const [i, sesion] of sesiones.entries()) {
      await page.goto(sesion);
      await boton(page, 'Reproducir').click();
      await boton(page, 'Pausar').click();
      await revisar(page, info, `sesion ${nombre} ${i}`);
    }
    await page.goto(`/paciente/consentimiento?id=${id}`);
    await page.getByText(/ya tiene un consentimiento|No es posible iniciar/).waitFor();
    await revisar(page, info, `consentimiento ${nombre}`);
    await page.goto(`/sesion?id=${id}`);
    await page.getByText(/Preparar sesión|No es posible iniciar/).first().waitFor();
    await revisar(page, info, `preparar ${nombre}`);
  }
  // Una sesión de Ana no se abre desde la ficha de otra persona, ni un identificador inventado.
  await page.goto('/pacientes');
  const [ana, maria] = [await idDe(page, 'Ana Torres'), await idDe(page, 'María Soto')];
  await page.goto(`/paciente?id=${ana}`);
  const sesion = new URL(await page.locator('a[href*="/sesion/resumen"]').first().evaluate((a) => (a as HTMLAnchorElement).href)).searchParams.get('sesion');
  for (const ruta of [`/sesion/resumen?id=${maria}&sesion=${sesion}`, `/paciente?id=${AJENO}`, '/paciente?id=../mi-panel', '/paciente', `/sesion?id=${AJENO}`]) {
    await page.goto(ruta);
    await boton(page, 'Reintentar').waitFor();
  }
  await page.goto('/panel');
  await page.waitForURL(/pacientes/);
});

test('la adyacente ve a los pacientes de su encargada y adhiere su nota', async ({ page }, info) => {
  await ingresar(page, DANIELA);
  await page.getByText('Como especialista adyacente').first().waitFor();
  await revisar(page, info, 'adyacente-pacientes');
  await page.getByRole('link', { name: 'Ana Torres' }).click();
  await boton(page, 'Registrar conclusión').click();
  await page.getByLabel(/Adherida a la de/).check();
  const texto = `Nota adherida ${Date.now()}`;
  await page.getByLabel('Qué se observó').fill(texto);
  await revisar(page, info, 'adyacente-adherida');
  await boton(page, 'Publicar').click();
  await page.locator('.nota-adherida').getByText(texto).waitFor();
  await ingresar(page, ANA);
  await page.getByText(texto).first().waitFor();
});

for (const [equipo, viewport] of Object.entries({ teléfono: { width: 390, height: 844 }, escritorio: { width: 1280, height: 832 } })) {
  test(`los pacientes ven solo lo suyo, en ${equipo}`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    for (const [rut, nombre] of [[ANA, 'Ana'], [MARIA, 'María']]) {
      await ingresar(page, rut);
      await page.getByRole('heading', { name: 'Tus mediciones' }).waitFor();
      await revisar(page, info, `panel ${nombre}`, 16);
      await page.goto('/panel/progreso');
      const ver = page.getByRole('button', { name: 'Ver movimiento' });
      await ver.first().waitFor();
      for (let i = 0, n = await ver.count(); i < n; i++) {
        await ver.nth(i).click();
        await page.locator('input[type=range]').waitFor();
        await boton(page, 'Reproducir').click();
        if (i === 0) await revisar(page, info, `progreso ${nombre}`, 16);
        await boton(page, 'Ocultar movimiento').click();
      }
      for (const ruta of ['/pacientes', '/pacientes/nuevo', `/paciente?id=${AJENO}`, `/sesion?id=${AJENO}`]) {
        await page.goto(ruta);
        await page.waitForURL(/\/panel/);
      }
    }
  });
}

test('un paciente recién activado, sin mediciones ni notas', async ({ page }, info) => {
  const rut = rutNuevo();
  await ingresar(page, CAMILA);
  await crearFicha(page, 'Recién Activado', rut);
  await page.getByLabel('Pendiente').check();
  await boton(page, 'Registrar paciente').click();
  const credencial = await page.locator('.credencial').innerText();
  await page.context().clearCookies();
  await page.goto('/activar');
  await page.getByLabel('RUT', { exact: true }).fill(rut);
  await page.getByLabel('Credencial').fill(` ${credencial} `);
  await boton(page, 'Continuar').click();
  await page.getByLabel('Contraseña', { exact: true }).fill('rodilla-azul');
  await page.getByLabel('Confirma').fill('rodilla-azul');
  await boton(page, 'Activar mi cuenta').click();
  await page.getByText('Tu cuenta está activa').waitFor();
  await ingresar(page, rut, 'rodilla-azul');
  await page.getByText('Aún no hay comentarios de tu especialista.').waitFor();
  await revisar(page, info, 'panel vacío', 16);
  await page.goto('/panel/progreso');
  await page.getByText('Aún no hay mediciones.').waitFor();
  await revisar(page, info, 'progreso vacío', 16);
});

test('sesión vencida, servidor caído y volver atrás', async ({ page }) => {
  await ingresar(page, CAMILA);
  await page.route('**/api/pacientes', (r) => r.fulfill({ status: 503, body: '' }));
  await page.goto('/pacientes');
  await page.getByText('El servidor no está disponible').waitFor();
  await page.unroute('**/api/pacientes');
  await boton(page, 'Reintentar').click();
  await page.getByRole('link', { name: 'María Soto' }).click();

  // La sesión vence mientras se escribe: el texto no se pierde y se puede guardar al ingresar de nuevo.
  await boton(page, 'Registrar conclusión').click();
  await page.getByLabel('Qué se observó').fill('Texto largo que costó escribir.');
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await boton(page, 'Guardar borrador').click();
  await page.getByRole('dialog').getByRole('status').last().waitFor();
  await expect(page.getByLabel('Qué se observó')).toHaveValue('Texto largo que costó escribir.');
  await page.context().addCookies(cookies);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  await page.goBack();
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByText('María Soto')).toHaveCount(0);
});
