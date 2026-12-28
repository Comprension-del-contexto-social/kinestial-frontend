/** Complemento de Vite que responde /api desde simulador/servidor.ts durante el desarrollo. */
export const apiSimulada = () => ({
  name: 'kinestial-api-simulada',
  apply: 'serve',
  configureServer(servidor) {
    servidor.middlewares.use(async (peticion, respuesta, siguiente) => {
      if (!peticion.url.startsWith('/api/')) return siguiente();
      try {
        const { responder } = await servidor.ssrLoadModule('/simulador/servidor.ts');
        await responder(peticion, respuesta);
      } catch (error) {
        siguiente(error);
      }
    });
  },
});
