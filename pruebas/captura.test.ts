import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/cliente';
import { Captura } from '@/captura/captura';
import { listarPendientes } from '@/captura/almacenLocal';
import { leerMensaje } from '@/captura/sensor';
import { guardarYEnviar, reenviarPendientes } from '@/captura/envio';
import { esRutValido, formatearRut, normalizarRut } from '@/dominio/rut';
import type { MovimientoSeguido } from '@/dominio/tipos';
import { CAMARA_POR_DEFECTO, crearParametros } from '@/medicion/parametros';
import { fotogramaEn } from '@/medicion/serieSintetica';

const seguido: MovimientoSeguido = { articulacion: 'RODILLA', movimiento: 'FLEXION', lado: 'DERECHO' };
const factores = { factorPermanencia: 2, factorVelocidad: 0.4, duracionMinimaTramoMs: 300 };
const parametros = crearParametros(CAMARA_POR_DEFECTO, { minimo: 0, maximo: 120 }, 3, factores);
const puntos = (angulo: number) => fotogramaEn(0, angulo, seguido).p;

function capturaCorta() {
  let ahora = 1000;
  const captura = new Captura(seguido, parametros, 10, false, () => ahora);
  const avanzar = (ms: number) => (ahora += ms);
  return { captura, avanzar };
}

describe('captura', () => {
  it('una pausa no cuenta en la duración ni como señal perdida', () => {
    const { captura, avanzar } = capturaCorta();
    captura.agregarPuntos(puntos(3), avanzar(100));
    captura.pausar();
    captura.agregarPuntos(puntos(50), avanzar(60_000));
    captura.reanudar();
    captura.agregarPuntos(puntos(3), avanzar(100));
    const cuerpo = captura.finalizar()!;
    expect(cuerpo.puntos.map((p) => p.t)).toEqual([100, 200]);
    expect(cuerpo.metricas).toMatchObject({ duracionMs: 200, senalPerdida: 0 });
  });

  it('sin ningún fotograma válido no hay sesión que guardar', () => {
    const { captura, avanzar } = capturaCorta();
    captura.agregarPuntos(null, avanzar(100));
    expect(captura.finalizar()).toBeNull();
  });
});

describe('envío (RNF-04)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin conexión la sesión queda en el equipo y se envía al reintentar', async () => {
    vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=abc' });
    const { captura, avanzar } = capturaCorta();
    captura.agregarPuntos(puntos(3), avanzar(100));
    const sesion = { sesionId: captura.sesionId, autor: 'Camila', pacienteId: 'p1', cuerpo: captura.finalizar()! };

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('sin red')));
    await expect(guardarYEnviar(sesion)).rejects.toMatchObject({ esTransitorio: true });
    expect(await listarPendientes()).toEqual([sesion]);

    const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    // Otra persona ingresó en el mismo equipo: la sesión no se envía a su nombre.
    expect(await reenviarPendientes('Daniela')).toEqual({ quedan: 0, ajenas: 1, error: null });
    expect(fetch).not.toHaveBeenCalled();
    expect(await reenviarPendientes('Camila')).toEqual({ quedan: 0, ajenas: 0, error: null });
    expect(fetch.mock.calls[0][0]).toBe(`/api/pacientes/p1/sesiones/${sesion.sesionId}`);
  });
});

describe('seguridad', () => {
  it('un identificador alterado no cambia la ruta de la petición', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await api.ficha('../autenticacion/salir#');
    expect(fetch.mock.calls[0][0]).toBe('/api/pacientes/..%2Fautenticacion%2Fsalir%23');
    vi.unstubAllGlobals();
  });

  it('descarta los mensajes del sensor que no cumplen el protocolo', () => {
    const muestra = { tipo: 'muestra', ms: 1, acel: [0, 9.8, 0], giro: [0, 1, 0], mov: true };
    expect(leerMensaje(JSON.stringify(muestra))).toEqual(muestra);
    for (const malo of ['{', 'null', '[]', '{"tipo":"otro"}', JSON.stringify({ ...muestra, giro: [0, '1', 0] }), JSON.stringify({ ...muestra, acel: null })]) {
      expect(leerMensaje(malo)).toBeNull();
    }
  });
});

describe('RUT', () => {
  it('normaliza, formatea y comprueba el dígito verificador', () => {
    expect(normalizarRut('12.345.678-5')).toBe('12345678-5');
    expect(formatearRut('123456785')).toBe('12.345.678-5');
    expect(esRutValido('12.345.678-5')).toBe(true);
    expect(esRutValido('12.345.678-9')).toBe(false);
    expect(esRutValido('10.000.013-K')).toBe(true);
  });
});
