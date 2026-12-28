import { defineConfig } from '@playwright/test';

const PUERTO = 4390;

// Recorridos en un navegador real contra la API simulada. La API guarda en memoria y la comparten todos.
export default defineConfig({
  testDir: 'pruebas/e2e',
  workers: 2,
  fullyParallel: true,
  timeout: 45_000,
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: 'es-CL',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
    viewport: { width: 1280, height: 832 },
    permissions: ['camera'],
    // Sin WebGL: la web tiene que funcionar igual (RNF-04). El estimador se reemplaza en apoyo.ts.
    launchOptions: { args: ['--disable-3d-apis'] },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run modelos && npx astro dev --config astro.simulado.config.mjs --port ${PUERTO}`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    env: { PUBLIC_CAMARA_SIMULADA: 'false', PUBLIC_SENSOR_OBLIGATORIO: 'true' },
  },
});
