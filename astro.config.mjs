import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import { loadEnv } from 'vite';

const entorno = loadEnv('development', process.cwd(), '');

// La página solo puede conectarse a su propio origen y al sensor local. Sin esto, MediaPipe envía
// métricas de uso a Google; no incluyen imágenes, pero nada de una sesión debe salir (RNF-03).
const CONEXIONES = "connect-src 'self' ws://127.0.0.1:8765";

// Sitio estático: no hay servidor de Astro en producción, cada isla pide sus datos a la API.
export default defineConfig({
  output: 'static',
  integrations: [preact()],
  devToolbar: { enabled: false },
  security: {
    // Astro agrega el hash de cada script y estilo en línea que genera; cualquier otro queda bloqueado.
    csp: {
      directives: [
        "default-src 'self'",
        CONEXIONES,
        "img-src 'self' data:",
        "font-src 'self' data:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ],
      // MediaPipe compila WebAssembly. Este permiso no habilita eval().
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] },
      styleDirective: { resources: ["'self'"] },
    },
  },
  vite: {
    define: { 'import.meta.env.CONEXIONES': JSON.stringify(CONEXIONES) },
    server: {
      // La web y la API comparten origen: la cookie de sesión funciona sin CORS.
      proxy: { '/api': entorno.URL_BACKEND ?? 'http://localhost:8080' },
    },
  },
});
