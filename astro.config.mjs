import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import { loadEnv } from 'vite';

const entorno = loadEnv('development', process.cwd(), '');

// Sitio estático: no hay servidor de Astro en producción, cada isla pide sus datos a la API.
export default defineConfig({
  output: 'static',
  integrations: [preact()],
  devToolbar: { enabled: false },
  vite: {
    server: {
      // La web y la API comparten origen: la cookie de sesión funciona sin CORS.
      proxy: { '/api': entorno.URL_BACKEND ?? 'http://localhost:8080' },
    },
  },
});
