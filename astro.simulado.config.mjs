// Igual que la configuración normal, pero responde /api con datos ficticios en memoria.
// Se usa con `npm run dev:simulado`, mientras el backend no está disponible.
import base from './astro.config.mjs';
import { apiSimulada } from './simulador/plugin.mjs';

process.env.PUBLIC_CAMARA_SIMULADA ??= 'true';
process.env.PUBLIC_SENSOR_OBLIGATORIO ??= 'false';

export default {
  ...base,
  vite: { ...base.vite, server: {}, plugins: [apiSimulada()] },
};
