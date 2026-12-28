import { afterEach, describe, expect, it, vi } from 'vitest';
import { buscarMisma, conNombresUnicos, faltaPermiso, guardarPreferida, leerPreferida, listarCamaras } from '@/captura/dispositivos';

const integrada = { id: 'a', nombre: 'Integrada' };
const usb = { id: 'b', nombre: 'USB' };
const gemela = { id: 'c', nombre: 'USB' };

describe('reconocer la cámara que vuelve', () => {
  it.each([
    ['la misma en el mismo puerto', [integrada, usb], usb, [integrada], usb],
    ['la misma en otro puerto', [integrada, { ...usb, id: 'z' }], usb, [integrada], { ...usb, id: 'z' }],
    ['no está', [integrada], usb, [integrada], null],
    ['queda una gemela que ya estaba conectada', [gemela], usb, [gemela], null],
    ['vuelve en otro puerto junto a una gemela', [gemela, { ...usb, id: 'z' }], usb, [gemela], { ...usb, id: 'z' }],
    ['dos candidatas iguales: no se adivina', [gemela, { ...usb, id: 'z' }], usb, [], null],
    ['otra cámara tomó su identificador', [{ id: 'b', nombre: 'Integrada' }], usb, [], null],
    ['sin cámaras', [], usb, [], null],
  ])('%s', (_, lista, buscada, otras, esperada) => {
    expect(buscarMisma(lista, buscada, otras)).toEqual(esperada);
  });
});

it('numera las cámaras del mismo modelo sin tocar sus identificadores', () => {
  expect(conNombresUnicos([usb, integrada, gemela])).toEqual([usb, integrada, { id: 'c', nombre: 'USB (2)' }]);
});

describe('con el navegador', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('omite micrófonos y cámaras sin nombre, porque falta el permiso', async () => {
    const dispositivo = (kind: string, deviceId: string, label: string) => ({ kind, deviceId, label });
    const enumerateDevices = async () => [
      dispositivo('audioinput', 'm', 'Micrófono'), dispositivo('videoinput', '', ''), dispositivo('videoinput', 'a', 'Integrada'),
    ];
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices } });
    expect(await listarCamaras()).toEqual([integrada]);
    expect(await faltaPermiso()).toBe(false);
  });

  it.each([
    ['cámaras sin nombre', [{ kind: 'videoinput', label: '' }], true],
    ['ninguna cámara', [{ kind: 'audioinput', label: '' }], false],
  ])('falta el permiso: %s', async (_, dispositivos, esperado) => {
    vi.stubGlobal('navigator', { mediaDevices: { enumerateDevices: async () => dispositivos } });
    expect(await faltaPermiso()).toBe(esperado);
  });

  it('recuerda la elegida y descarta un valor alterado', () => {
    let valor: string | null = null;
    vi.stubGlobal('localStorage', { getItem: () => valor, setItem: (_: string, v: string) => (valor = v) });
    expect(leerPreferida()).toBeNull();
    guardarPreferida({ ...usb, extra: 1 } as typeof usb);
    expect(leerPreferida()).toEqual(usb);
    for (valor of ['', '{', 'null', '[]', '7', '{"id":1,"nombre":"x"}', '{"id":"a"}', '{"id":"","nombre":""}', '{"id":{"exact":"a"},"nombre":"x"}']) {
      expect(leerPreferida(), valor!).toBeNull();
    }
  });

  it('sin almacenamiento no falla', () => {
    const bloqueado = () => { throw new DOMException('', 'SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: bloqueado, setItem: bloqueado });
    expect(() => guardarPreferida(usb)).not.toThrow();
    expect(leerPreferida()).toBeNull();
  });
});
