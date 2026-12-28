import { Activity, Camera, CloudOff } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { mensajeDe } from '@/api/cliente';
import { Captura } from '@/captura/captura';
import { guardarYEnviar } from '@/captura/envio';
import type { Instrumentos } from '@/captura/useInstrumentos';
import { ArcoMovimiento } from '@/componentes/ArcoMovimiento';
import { Aviso, ValorConIncertidumbre } from '@/componentes/basicos';
import { dibujarReconstruccion } from '@/dibujo/reconstruccion';
import { formatearDuracion, nombreArticulacion } from '@/dominio/formato';
import type { Ficha } from '@/dominio/tipos';
import { crearParametros, INCERTIDUMBRE } from '@/medicion/parametros';
import { agruparTramos } from '@/medicion/tramos';
import type { ConfiguracionSesion } from './Preparacion';

/** Sin datos por más de este tiempo se advierte la pérdida de señal (protocolo-sensor.md, 3). */
const SIN_SENAL_MS = 500;

type Fase = 'lista' | 'capturando' | 'pausada' | 'guardando' | 'en-equipo' | 'sin-mediciones';

interface Props {
  ficha: Ficha;
  autor: string;
  configuracion: ConfiguracionSesion;
  instrumentos: Instrumentos;
  alVolver: () => void;
}

/** P-07. Instrumento de captura: sobrio y con controles grandes. */
export function EnVivo({ ficha, autor, configuracion, instrumentos: i, alVolver }: Props) {
  const { rango, repeticiones } = configuracion;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const captura = useRef<Captura | null>(null);
  const marcas = useRef({ camara: 0, sensor: 0 });
  const [fase, setFase] = useState<Fase>('lista');
  const [angulo, setAngulo] = useState<number | null>(null);
  const [tiempo, setTiempo] = useState(0);
  const [sinSenal, setSinSenal] = useState({ camara: false, sensor: false });
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  const [error, setError] = useState<string | null>(null);
  // La captura con sensor se decide al empezar y no cambia si después se desconecta.
  const conSensor = useRef(i.calibracionSensor?.valida === true).current;
  const medidor = captura.current?.medidor;
  const camaraPerdida = i.estadoCamara === 'reconectando' || i.estadoCamara === 'perdida';
  const [seReconecto, setSeReconecto] = useState(false);

  useEffect(() => {
    const actualizar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
      i.receptor.current = null;
    };
  }, []);

  useEffect(() => {
    if (fase !== 'capturando') return;
    const id = setInterval(() => {
      const ahora = performance.now();
      setTiempo(captura.current!.tiempo());
      setSinSenal({
        camara: ahora - marcas.current.camara > SIN_SENAL_MS,
        sensor: conSensor && ahora - marcas.current.sensor > SIN_SENAL_MS,
      });
    }, 250);
    return () => clearInterval(id);
  }, [fase]);

  // Se avisa cuando vuelve, no mientras falta.
  const faltaba = useRef(false);
  useEffect(() => {
    if (faltaba.current && !camaraPerdida && captura.current) setSeReconecto(true);
    faltaba.current = camaraPerdida;
  }, [camaraPerdida]);

  // Cerrar la pestaña con una captura a medias la perdería: el navegador pide confirmar.
  useEffect(() => {
    if (fase !== 'capturando' && fase !== 'pausada') return;
    const confirmar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener('beforeunload', confirmar);
    return () => window.removeEventListener('beforeunload', confirmar);
  }, [fase]);

  const comenzar = () => {
    const calibracion = i.calibracionCamara;
    if (!i.camara.current || !calibracion?.valida) return;
    const camara = i.camara.current;
    const parametros = crearParametros(camara.parametros, rango, calibracion.anguloReposo, ficha.configuracion);
    const nueva = new Captura(ficha, parametros, repeticiones, conSensor);
    captura.current = nueva;
    marcas.current = { camara: performance.now(), sensor: performance.now() };
    i.receptor.current = {
      puntos: (p, marca) => {
        nueva.agregarPuntos(p, marca);
        const fotogramas = nueva.medidor.reconstruccion;
        const ultimo = fotogramas.at(-1);
        if (nueva.pausada || !p || !ultimo || !lienzo.current) return;
        if (ultimo.valido) marcas.current.camara = marca;
        setAngulo(ultimo.angulo);
        dibujarReconstruccion(lienzo.current, fotogramas, fotogramas.length - 1, ficha, camara.parametros, rango.maximo);
      },
      muestra: (m, marca) => {
        marcas.current.sensor = marca;
        nueva.agregarMuestra(m, marca);
      },
    };
    camara.enCaptura(true);
    setFase('capturando');
  };

  const alternarPausa = () => {
    if (fase === 'capturando') {
      captura.current!.pausar();
      setFase('pausada');
    } else {
      captura.current!.reanudar();
      marcas.current = { camara: performance.now(), sensor: performance.now() };
      setFase('capturando');
    }
  };

  const finalizar = async () => {
    const { sesionId } = captura.current!;
    const cuerpo = captura.current!.finalizar();
    i.receptor.current = null;
    i.camara.current?.enCaptura(false);
    if (!cuerpo) return setFase('sin-mediciones');
    setFase('guardando');
    i.desvincular();
    try {
      await guardarYEnviar({ sesionId, autor, pacienteId: ficha.id, cuerpo });
      location.href = `/sesion/resumen?id=${ficha.id}&sesion=${sesionId}`;
    } catch (e) {
      setError(mensajeDe(e));
      setFase('en-equipo');
    }
  };

  if (fase === 'sin-mediciones') {
    return (
      <section className="tarjeta pila">
        <h1>No se registraron mediciones</h1>
        <p>La cámara no vio la articulación en ningún momento, así que no hay una sesión que guardar.</p>
        <div><button type="button" className="boton boton-primario" onClick={alVolver}>Volver a la preparación</button></div>
      </section>
    );
  }
  if (fase === 'en-equipo') {
    return (
      <section className="tarjeta pila">
        <h1>La sesión quedó en este equipo</h1>
        <p>{error} La medición no se perdió: se enviará sola al volver la conexión, o desde el aviso que aparece en el listado de pacientes.</p>
        <div><a className="boton boton-primario" href="/pacientes">Volver a Pacientes</a></div>
      </section>
    );
  }

  const hechas = medidor?.repeticiones.length ?? 0;
  const activa = fase === 'capturando' || fase === 'pausada';
  const tramos = agruparTramos(medidor?.tramos ?? []);
  return (
    <>
      <div>
        <h1>Sesión en vivo</h1>
        <p className="secundario">{ficha.nombre} · {nombreArticulacion(ficha)}</p>
      </div>
      {!enLinea && <Aviso>Sin conexión. La captura se guarda en este equipo y se sincronizará al reconectar.</Aviso>}
      {activa && (camaraPerdida || (fase === 'capturando' && sinSenal.camara)) && (
        <Aviso>
          <p>
            Se perdió la señal de la cámara. {fase === 'capturando' && conSensor && !sinSenal.sensor && 'El sensor sigue registrando. '}
            {i.estadoCamara === 'reconectando' && 'Se reconectará sola cuando vuelva.'}
            {i.errorCamara}
          </p>
          {i.estadoCamara === 'perdida' && <button type="button" className="boton boton-texto" onClick={i.reconectar}>Reconectar</button>}
        </Aviso>
      )}
      {activa && seReconecto && !camaraPerdida && (
        <Aviso>La cámara se reconectó. Si cambió de posición, finaliza y calibra de nuevo.</Aviso>
      )}
      {fase === 'lista' && !i.listo && (
        <Aviso>Los instrumentos dejaron de estar calibrados. Vuelve a la preparación para calibrarlos.</Aviso>
      )}
      {fase === 'capturando' && sinSenal.sensor && <Aviso>Se perdió la señal del sensor. {!sinSenal.camara && 'La cámara sigue midiendo.'}</Aviso>}
      <div className="vivo">
        <section className="tarjeta">
          <canvas ref={lienzo} className="lienzo" width={640} height={480} role="img" aria-label="Reconstrucción del movimiento con puntos y segmentos" />
        </section>
        <section className="tarjeta pila-media">
          <ArcoMovimiento angulo={angulo} rango={rango} tramos={tramos} />
          <p style={{ minHeight: '3.5rem' }}>
            {angulo !== null && <ValorConIncertidumbre grande medicion={{ valor: angulo, incertidumbre: INCERTIDUMBRE }} />}
          </p>
          <dl className="datos" style={{ fontSize: '1.25rem' }}>
            <div><dt>Repeticiones</dt><dd>{hechas} de {repeticiones}</dd></div>
            <div><dt>Tiempo</dt><dd className="valor">{formatearDuracion(tiempo)}</dd></div>
          </dl>
          <ul className="pila-corta">
            <li className="estado-instrumento"><Camera size={20} aria-hidden="true" />{camaraPerdida || sinSenal.camara ? 'Cámara sin señal' : 'Cámara conectada'}</li>
            <li className="estado-instrumento">
              <Activity size={20} aria-hidden="true" />
              {!conSensor ? 'Sesión sin sensor' : sinSenal.sensor ? 'Sensor sin señal' : 'Sensor conectado'}
            </li>
            {!enLinea && <li className="estado-instrumento"><CloudOff size={20} aria-hidden="true" />Sin conexión</li>}
          </ul>
        </section>
      </div>
      <div className="fila" style={{ justifyContent: 'center' }}>
        {fase === 'lista' && (
          <>
            <button type="button" className="boton boton-grande" onClick={alVolver}>Volver</button>
            <button type="button" className="boton boton-primario boton-grande" disabled={!i.listo} onClick={comenzar}>Comenzar captura</button>
          </>
        )}
        {activa && (
          <>
            <button type="button" className="boton boton-grande" onClick={alternarPausa}>{fase === 'pausada' ? 'Reanudar' : 'Pausar'}</button>
            <button type="button" className="boton boton-primario boton-grande" onClick={finalizar}>Finalizar</button>
          </>
        )}
        {fase === 'guardando' && <p role="status">Guardando la sesión…</p>}
      </div>
    </>
  );
}
