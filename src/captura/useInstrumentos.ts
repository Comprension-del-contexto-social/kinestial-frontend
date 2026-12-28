import { useEffect, useRef, useState } from 'preact/hooks';
import type { FotogramaPuntos, MovimientoSeguido, MuestraInercial, ParametrosCamara } from '@/dominio/tipos';
import { evaluarCalibracion, puntosNoVisibles, type ResultadoCalibracion } from '@/medicion/calibracion';
import { CALIBRACION } from '@/medicion/parametros';
import { abrirCamara, abrirCamaraSimulada, causaErrorCamara, SIMULADA, type Camara, type EstadoCamara } from './camara';
import { buscarMisma, guardarPreferida, leerPreferida, listarCamaras, type Dispositivo } from './dispositivos';
import { Sensor, type ResultadoSensor } from './sensor';

export const CAMARA_SIMULADA = import.meta.env.DEV && import.meta.env.PUBLIC_CAMARA_SIMULADA === 'true';
const SENSOR_OBLIGATORIO = import.meta.env.PUBLIC_SENSOR_OBLIGATORIO !== 'false';

/** Quien recibe los datos de los instrumentos mientras hay una captura. */
export interface Receptor {
  puntos: (p: FotogramaPuntos['p'] | null, marca: number) => void;
  muestra: (m: Omit<MuestraInercial, 't'>, marca: number) => void;
}

/**
 * Cámara y sensor: conexión, encuadre y calibración. Viven aquí, y no en P-06 o P-07, porque ambas
 * pantallas usan la misma cámara abierta y la misma calibración.
 */
export function useInstrumentos(seguido: MovimientoSeguido) {
  const camara = useRef<Camara | null>(null);
  const sensor = useRef<Sensor | null>(null);
  const ultimosPuntos = useRef<FotogramaPuntos['p'] | null>(null);
  const receptor = useRef<Receptor | null>(null);
  const muestrasCalibracion = useRef<(FotogramaPuntos | null)[] | null>(null);

  /** Cambia con cada vinculación o pérdida: lo que se empezó antes ya no vale. */
  const vinculo = useRef(0);
  const cortesSensor = useRef(0);
  const preferidaBuscada = useRef(false);

  const [estadoCamara, setEstadoCamara] = useState<'sin-vincular' | 'abriendo' | 'vinculada' | 'reconectando' | 'perdida'>('sin-vincular');
  const [camaras, setCamaras] = useState<Dispositivo[]>([]);
  const [elegida, setElegida] = useState<Dispositivo | null>(CAMARA_SIMULADA ? SIMULADA : leerPreferida);
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const [ocultos, setOcultos] = useState<string[]>([]);
  const [sensorConectado, setSensorConectado] = useState(false);
  const [calibrando, setCalibrando] = useState(false);
  const [calibracionCamara, setCalibracionCamara] = useState<ResultadoCalibracion | null>(null);
  const [calibracionSensor, setCalibracionSensor] = useState<ResultadoSensor | null>(null);

  const desvincular = () => {
    vinculo.current++;
    camara.current?.detener();
    camara.current = null;
    ultimosPuntos.current = null;
    setEstadoCamara('sin-vincular');
    setErrorCamara(null);
    setCalibracionCamara(null);
  };

  const actualizarLista = () =>
    (CAMARA_SIMULADA ? Promise.resolve([SIMULADA]) : listarCamaras()).then((lista) => {
      setCamaras(lista);
      // La recordada pudo cambiar de puerto desde la última vez. Se busca una sola vez: después, si la
      // elegida se desconecta, no hay que confundirla con otra del mismo modelo.
      if (lista.length && !preferidaBuscada.current) {
        preferidaBuscada.current = true;
        setElegida((actual) => actual && (buscarMisma(lista, actual) ?? actual));
      }
    }, () => {});

  useEffect(() => {
    const s = new Sensor();
    sensor.current = s;
    s.alCambiarEstado = (conectado) => {
      setSensorConectado(conectado);
      if (conectado) return;
      cortesSensor.current++;
      setCalibracionSensor(null);
    };
    s.alRecibirMuestra = (muestra, marca) => receptor.current?.muestra(muestra, marca);
    s.conectar();
    actualizarLista();
    navigator.mediaDevices?.addEventListener('devicechange', actualizarLista);
    return () => {
      s.cerrar();
      navigator.mediaDevices?.removeEventListener('devicechange', actualizarLista);
      vinculo.current++;
      camara.current?.detener();
    };
  }, []);

  const recordar = (dispositivo: Dispositivo) => {
    setElegida(dispositivo);
    if (!CAMARA_SIMULADA) guardarPreferida(dispositivo);
  };

  const alCambiarEstado = (estado: EstadoCamara) => {
    setEstadoCamara(estado.fase === 'conectada' ? 'vinculada' : estado.fase);
    setErrorCamara(estado.fase === 'perdida' ? estado.causa : null);
    if (estado.fase === 'conectada') return recordar(camara.current!.dispositivo);
    // Al volver puede haber quedado en otra posición: hay que calibrar otra vez.
    vinculo.current++;
    ultimosPuntos.current = null;
    setCalibracionCamara(null);
  };

  /** Abre la cámara indicada, o la que el navegador tenga por defecto. */
  const vincular = async (pedidos: ParametrosCamara, pedida = elegida) => {
    desvincular();
    const intento = vinculo.current;
    setEstadoCamara('abriendo');
    try {
      const nueva = await (CAMARA_SIMULADA ? abrirCamaraSimulada(pedidos, seguido) : abrirCamara(pedidos, pedida?.id));
      // Mientras abría se eligió otra o se salió de la página: esta no debe quedar encendida.
      if (intento !== vinculo.current) return nueva.detener();
      camara.current = nueva;
      nueva.alFotograma = (p, marca) => {
        ultimosPuntos.current = p;
        receptor.current?.puntos(p, marca);
        muestrasCalibracion.current?.push(p && { t: marca, p });
      };
      nueva.alCambiarEstado = alCambiarEstado;
      preferidaBuscada.current = true;
      recordar(nueva.dispositivo);
      setEstadoCamara('vinculada');
    } catch (error) {
      if (intento !== vinculo.current) return;
      setErrorCamara(causaErrorCamara(error));
      setEstadoCamara('sin-vincular');
    }
    // Con el permiso recién dado ya se conocen los nombres.
    actualizarLista();
  };

  /** Si ya había una vinculada, se cambia de inmediato. */
  const elegir = (id: string, pedidos: ParametrosCamara) => {
    const nueva = camaras.find((c) => c.id === id) ?? null;
    setElegida(nueva);
    if (estadoCamara === 'sin-vincular') setErrorCamara(null);
    else vincular(pedidos, nueva);
  };

  // El encuadre se revisa cuatro veces por segundo: a cada fotograma el texto parpadearía.
  useEffect(() => {
    if (estadoCamara !== 'vinculada') return;
    const id = setInterval(() => {
      const p = ultimosPuntos.current;
      const nuevos = puntosNoVisibles(p && { t: 0, p }, seguido);
      setOcultos((previos) => (previos.join() === nuevos.join() ? previos : nuevos));
    }, 250);
    return () => clearInterval(id);
  }, [estadoCamara]);

  /** Calibra los dos instrumentos a la vez, durante los mismos 2 s (arquitectura.md, 4.2). */
  const calibrar = async () => {
    setCalibrando(true);
    const intento = vinculo.current;
    const cortes = cortesSensor.current;
    muestrasCalibracion.current = [];
    const [, delSensor] = await Promise.all([
      new Promise((listo) => setTimeout(listo, CALIBRACION.duracionMs)),
      sensorConectado ? sensor.current!.calibrar() : null,
    ]);
    const fotogramas = muestrasCalibracion.current;
    muestrasCalibracion.current = null;
    setCalibracionCamara(
      camara.current && intento === vinculo.current
        ? evaluarCalibracion(fotogramas, seguido, camara.current.parametros)
        : { valida: false, causa: 'La cámara se desconectó durante la calibración.' },
    );
    // Pudo responder y cortarse antes de que terminaran los 2 s.
    setCalibracionSensor(cortes === cortesSensor.current ? delSensor : null);
    setCalibrando(false);
  };

  const encuadreValido = estadoCamara === 'vinculada' && ocultos.length === 0;
  // Un sensor opcional pero conectado también tiene que quedar bien calibrado.
  const sensorListo = calibracionSensor?.valida ?? (!SENSOR_OBLIGATORIO && !sensorConectado);
  return {
    camara, ultimosPuntos, receptor, camaras, elegida,
    estadoCamara, errorCamara, ocultos, encuadreValido, sensorConectado,
    calibrando, calibracionCamara, calibracionSensor,
    vincular, desvincular, elegir, calibrar,
    reconectar: () => camara.current?.reconectar(),
    listo: encuadreValido && !calibrando && calibracionCamara?.valida === true && sensorListo,
    sensorObligatorio: SENSOR_OBLIGATORIO,
  };
}

export type Instrumentos = ReturnType<typeof useInstrumentos>;
