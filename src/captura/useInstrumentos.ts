import { useEffect, useRef, useState } from 'preact/hooks';
import type { FotogramaPuntos, MovimientoSeguido, MuestraInercial, ParametrosCamara } from '@/dominio/tipos';
import { evaluarCalibracion, puntosNoVisibles, type ResultadoCalibracion } from '@/medicion/calibracion';
import { CALIBRACION } from '@/medicion/parametros';
import { abrirCamara, abrirCamaraSimulada, causaErrorCamara, type Camara } from './camara';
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

  const [estadoCamara, setEstadoCamara] = useState<'sin-vincular' | 'abriendo' | 'vinculada'>('sin-vincular');
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  const [ocultos, setOcultos] = useState<string[]>([]);
  const [sensorConectado, setSensorConectado] = useState(false);
  const [calibrando, setCalibrando] = useState(false);
  const [calibracionCamara, setCalibracionCamara] = useState<ResultadoCalibracion | null>(null);
  const [calibracionSensor, setCalibracionSensor] = useState<ResultadoSensor | null>(null);

  const desvincular = () => {
    camara.current?.detener();
    camara.current = null;
    ultimosPuntos.current = null;
    setEstadoCamara('sin-vincular');
    setCalibracionCamara(null);
  };

  useEffect(() => {
    const s = new Sensor();
    sensor.current = s;
    s.alCambiarEstado = (conectado) => {
      setSensorConectado(conectado);
      if (!conectado) setCalibracionSensor(null);
    };
    s.alRecibirMuestra = (muestra, marca) => receptor.current?.muestra(muestra, marca);
    s.conectar();
    return () => {
      s.cerrar();
      camara.current?.detener();
    };
  }, []);

  const vincular = async (pedidos: ParametrosCamara) => {
    desvincular();
    setEstadoCamara('abriendo');
    setErrorCamara(null);
    try {
      const nueva = await (CAMARA_SIMULADA ? abrirCamaraSimulada(pedidos, seguido) : abrirCamara(pedidos));
      camara.current = nueva;
      nueva.alFotograma = (p, marca) => {
        ultimosPuntos.current = p;
        receptor.current?.puntos(p, marca);
        muestrasCalibracion.current?.push(p && { t: marca, p });
      };
      nueva.alDesconectar = () => {
        ultimosPuntos.current = null;
        setErrorCamara('La cámara se desconectó. Conéctala y vincúlala de nuevo.');
        // Durante una captura no se desvincula: el sensor sigue registrando y P-07 lo advierte.
        if (!receptor.current) desvincular();
      };
      setEstadoCamara('vinculada');
    } catch (error) {
      setErrorCamara(causaErrorCamara(error));
      setEstadoCamara('sin-vincular');
    }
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
    muestrasCalibracion.current = [];
    const [, delSensor] = await Promise.all([
      new Promise((listo) => setTimeout(listo, CALIBRACION.duracionMs)),
      sensorConectado ? sensor.current!.calibrar() : null,
    ]);
    const fotogramas = muestrasCalibracion.current;
    muestrasCalibracion.current = null;
    if (camara.current) setCalibracionCamara(evaluarCalibracion(fotogramas, seguido, camara.current.parametros));
    setCalibracionSensor(delSensor);
    setCalibrando(false);
  };

  const encuadreValido = estadoCamara === 'vinculada' && ocultos.length === 0;
  // Un sensor opcional pero conectado también tiene que quedar bien calibrado.
  const sensorListo = calibracionSensor?.valida ?? (!SENSOR_OBLIGATORIO && !sensorConectado);
  return {
    camara, ultimosPuntos, receptor,
    estadoCamara, errorCamara, ocultos, encuadreValido, sensorConectado,
    calibrando, calibracionCamara, calibracionSensor,
    vincular, desvincular, calibrar,
    listo: encuadreValido && !calibrando && calibracionCamara?.valida === true && sensorListo,
    sensorObligatorio: SENSOR_OBLIGATORIO,
  };
}

export type Instrumentos = ReturnType<typeof useInstrumentos>;
