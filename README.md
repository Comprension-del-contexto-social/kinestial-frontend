# Kinestial: Frontend

Web de Kinestial, la plataforma para el seguimiento cuantitativo del rango de movimiento en rehabilitación. Contiene las vistas del especialista y del paciente, y la captura del movimiento con la cámara.

Astro en modo estático, con islas de Preact y TypeScript. La especificación y el diseño técnico están en [`kinestial-docs`](https://github.com/Comprension-del-contexto-social/kinestial-docs).

## Puesta en marcha

Requiere Node 22.23.4 o superior.

```bash
npm ci                 # instala exactamente las versiones del package-lock.json
npm run dev:simulado   # sin backend: API con datos ficticios en memoria y cámara simulada
npm run dev            # con el backend en http://localhost:8080
```

La web queda en http://localhost:4321.

Cuentas de la API simulada, todas con la contraseña `kinestial`:

| RUT | Persona | Rol |
|---|---|---|
| 11.111.111-1 | Camila Rojas | Especialista encargada |
| 22.222.222-2 | Daniela Muñoz | Especialista adyacente |
| 33.333.333-3 | Ana Torres | Paciente |

## Comandos

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del módulo de medición, la captura y la comparación |
| `npm run test:e2e` | Recorridos en Chromium con cámaras simuladas (una vez: `npx playwright install chromium-headless-shell`) |
| `npm run check` | Revisión de tipos |
| `npm run build` | Compila el sitio en `dist/` |
| `npm run sensor:simulado` | Imita al middleware del sensor en el puerto 8765 |

Las variables de entorno están explicadas en `.env.example`.

## Organización

| Carpeta | Contenido |
|---|---|
| `src/pages` | Una página por ruta: solo elige la plantilla y la vista |
| `src/vistas` | Las pantallas P-01 a P-12 |
| `src/componentes` | Piezas compartidas, como el valor con incertidumbre y el gráfico |
| `src/medicion` | Algoritmo de medición, sin dependencias del navegador |
| `src/captura` | Cámara, sensor, sesión en curso y envío |
| `src/dibujo` | Reconstrucción en Canvas 2D |
| `src/api` | Cliente de la API |
| `src/dominio` | Tipos del contrato, formatos y RUT |
| `src/estilos` | Tokens de diseño y estilos |
| `simulador` | API simulada para desarrollo |

## Privacidad

La imagen de la cámara no sale del navegador ni se guarda. Una política de seguridad de contenido limita las conexiones de la página a su propio origen y al sensor local, y bloquea los scripts que no son del sitio.
