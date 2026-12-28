import { Circle, CircleCheck, CirclePlay, Link2, SlidersHorizontal, Unlink } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { conNombresUnicos } from '@/captura/dispositivos';
import type { Instrumentos } from '@/captura/useInstrumentos';
import { Aviso, Campo, ValorConIncertidumbre } from '@/componentes/basicos';
import { dibujarEncuadre, limpiar } from '@/dibujo/reconstruccion';
import { formatearFecha, nombreArticulacion } from '@/dominio/formato';
import type { Ficha, ParametrosCamara, Rango } from '@/dominio/tipos';
import { definicionDe } from '@/medicion/movimientos';
import { CAMARA_POR_DEFECTO, INCERTIDUMBRE } from '@/medicion/parametros';

export interface ConfiguracionSesion {
  repeticiones: number;
  rango: Rango;
  camara: ParametrosCamara;
}

const RESOLUCIONES = [[640, 480], [1280, 720]];
const FRECUENCIAS = [15, 30];

const Paso = ({ listo, children }: { listo: boolean; children: string }) => (
  <li className="estado-instrumento">
    {listo ? <CircleCheck size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
    <span>{children}<span className="solo-lector">{listo ? ': listo' : ': pendiente'}</span></span>
  </li>
);

interface Props {
  ficha: Ficha;
  instrumentos: Instrumentos;
  /** Lo elegido antes de pasar a P-07, si se volvió desde ahí. */
  previa: ConfiguracionSesion | null;
  alIniciar: (configuracion: ConfiguracionSesion) => void;
}

/** P-06. Configuración e instrumentos en una sola vista, para cumplir los dos minutos (RNF-05). */
export function Preparacion({ ficha, instrumentos: i, previa, alIniciar }: Props) {
  const { ultimaSesion, configuracion } = ficha;
  const [repeticiones, setRepeticiones] = useState(String(previa?.repeticiones ?? ultimaSesion?.repeticionesIndicadas ?? 10));
  const [camara, setCamara] = useState<ParametrosCamara>(previa?.camara ?? ultimaSesion?.camara ?? CAMARA_POR_DEFECTO);
  const [minimo, setMinimo] = useState(String(configuracion.rangoObjetivo?.minimo ?? ''));
  const [maximo, setMaximo] = useState(String(configuracion.rangoObjetivo?.maximo ?? ''));
  const [error, setError] = useState<string | null>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const imagen = useRef<HTMLVideoElement>(null);
  const definicion = definicionDe(ficha);

  useEffect(() => {
    if (i.estadoCamara !== 'vinculada') {
      if (lienzo.current) limpiar(lienzo.current);
      return;
    }
    let id = requestAnimationFrame(function dibujar() {
      // Al pasar a P-07 puede quedar un último cuadro pendiente, con el lienzo ya fuera de la página.
      if (i.camara.current && lienzo.current && imagen.current) {
        // El navegador muestra la imagen directamente, sin copiarla al lienzo: así casi no cuesta.
        if (imagen.current.srcObject !== i.camara.current.flujo) imagen.current.srcObject = i.camara.current.flujo;
        dibujarEncuadre(lienzo.current, i.ultimosPuntos.current, ficha, i.camara.current.parametros);
      }
      id = requestAnimationFrame(dibujar);
    });
    return () => {
      cancelAnimationFrame(id);
      if (imagen.current) imagen.current.srcObject = null;
    };
  }, [i.estadoCamara]);

  /** Otra resolución u otra frecuencia obliga a vincular y calibrar de nuevo. */
  const cambiarCamara = (nueva: ParametrosCamara) => {
    setCamara(nueva);
    i.desvincular();
  };

  const iniciar = async (evento: SubmitEvent) => {
    evento.preventDefault();
    const rango = { minimo: Number(minimo), maximo: Number(maximo) };
    if (rango.minimo >= rango.maximo) return setError('El mínimo del rango objetivo debe ser menor que el máximo.');
    const previo = configuracion.rangoObjetivo;
    try {
      if (previo?.minimo !== rango.minimo || previo.maximo !== rango.maximo) {
        await api.guardarConfiguracion(ficha.id, { ...configuracion, rangoObjetivo: rango });
      }
      alIniciar({ repeticiones: Number(repeticiones), rango, camara });
    } catch (e) {
      setError(mensajeDe(e));
    }
  };

  const causas = [i.calibracionCamara, i.calibracionSensor].flatMap((c) => (c && !c.valida ? [c.causa] : []));
  const resolucion = `${camara.ancho}x${camara.alto}`;
  // La sesión anterior pudo usar una resolución que no está en la lista: la que dio la cámara.
  const resoluciones = RESOLUCIONES.map(([ancho, alto]) => `${ancho}x${alto}`);
  if (!resoluciones.includes(resolucion)) resoluciones.push(resolucion);

  // Sin permiso todavía no hay nombres: se ofrece la del navegador y al vincularla aparecen todas.
  const camaras = conNombresUnicos(i.camaras);
  const conectada = camaras.some((c) => c.id === i.elegida?.id);
  if (!camaras.length || !i.elegida) camaras.unshift({ id: '', nombre: 'Predeterminada del navegador' });
  if (i.elegida && !conectada) camaras.push({ ...i.elegida, nombre: i.elegida.nombre + (i.camaras.length ? ' (no conectada)' : '') });

  return (
    <form className="pila" onSubmit={iniciar}>
      <div>
        <h1>Preparar sesión</h1>
        <p className="secundario">{ficha.nombre} · {nombreArticulacion(ficha)}</p>
      </div>
      <div className="columnas">
        <section className="tarjeta pila-media">
          <h2>Configuración de la sesión</h2>
          {ultimaSesion && <span className="chip" style={{ justifySelf: 'start' }}>Precargado de la sesión del {formatearFecha(ultimaSesion.fecha)}</span>}
          <dl className="datos">
            <div><dt>Articulación</dt><dd>{nombreArticulacion(ficha)}</dd></div>
            <div><dt>Movimiento</dt><dd>{definicion.nombre}</dd></div>
          </dl>
          <Campo etiqueta="Repeticiones">
            <input type="number" required min={1} max={50} value={repeticiones} onInput={(e) => setRepeticiones(e.currentTarget.value)} />
          </Campo>
          <fieldset className="pila-corta">
            <legend>Rango objetivo (criterio de alta)</legend>
            <div className="columnas" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <Campo etiqueta="Mínimo (°)">
                <input type="number" required min={0} max={180} value={minimo} onInput={(e) => setMinimo(e.currentTarget.value)} />
              </Campo>
              <Campo etiqueta="Máximo (°)">
                <input type="number" required min={0} max={180} value={maximo} onInput={(e) => setMaximo(e.currentTarget.value)} />
              </Campo>
            </div>
          </fieldset>
          <div className="columnas" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Campo etiqueta="Resolución">
              <select value={resolucion} onChange={(e) => {
                const [ancho, alto] = e.currentTarget.value.split('x').map(Number);
                cambiarCamara({ ...camara, ancho, alto });
              }}>
                {resoluciones.map((r) => <option key={r} value={r}>{r.replace('x', ' × ')}</option>)}
              </select>
            </Campo>
            <Campo etiqueta="Fotogramas por segundo">
              <select value={camara.fps} onChange={(e) => cambiarCamara({ ...camara, fps: Number(e.currentTarget.value) })}>
                {FRECUENCIAS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </Campo>
          </div>
        </section>

        <section className="tarjeta pila-media">
          <h2>Instrumentos y calibración</h2>
          <Campo etiqueta="Cámara" ayuda={i.camaras.length ? undefined : 'Al vincular, el navegador pide permiso y aquí aparecen todas las cámaras conectadas.'}>
            <select value={i.elegida?.id ?? ''} disabled={i.calibrando} onChange={(e) => i.elegir(e.currentTarget.value, camara)}>
              {camaras.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Campo>
          <p>Deben verse {definicion.encuadre}</p>
          <div className="encuadre">
            <video ref={imagen} muted autoPlay playsInline aria-hidden="true" />
            <canvas ref={lienzo} className="lienzo" width={640} height={480} role="img" aria-label="Vista de encuadre con los puntos que se miden" />
          </div>
          <p className="chico secundario">La imagen solo se usa para encuadrar: no se guarda ni sale de este equipo.</p>
          <p role="status">
            {i.estadoCamara === 'abriendo' && 'Abriendo la cámara…'}
            {i.estadoCamara === 'reconectando' && 'La cámara se desconectó. Se vinculará sola cuando vuelva.'}
            {i.estadoCamara === 'sin-vincular' && `Ubica la cámara de forma ${definicion.vista} al paciente y vincúlala.`}
            {i.estadoCamara === 'vinculada' &&
              (i.encuadreValido
                ? `Encuadre válido: ${definicion.nombresPuntos.join(', ')} visibles.`
                : `Falta ver: ${i.ocultos.join(', ')}.`)}
          </p>
          <ul className="pila-corta">
            <Paso listo={i.estadoCamara === 'vinculada'}>Cámara vinculada</Paso>
            <Paso listo={i.encuadreValido}>Encuadre válido</Paso>
            <Paso listo={i.calibracionCamara?.valida === true}>Cámara calibrada</Paso>
            <Paso listo={i.sensorConectado}>{i.sensorObligatorio ? 'Sensor conectado' : 'Sensor conectado (opcional en este modo)'}</Paso>
            <Paso listo={i.calibracionSensor?.valida === true}>Sensor calibrado</Paso>
          </ul>
          {i.calibracionCamara?.valida && (
            <p>
              Posición de partida: <ValorConIncertidumbre medicion={{ valor: i.calibracionCamara.anguloReposo, incertidumbre: INCERTIDUMBRE }} />.
              Si no es la que corresponde, acomoda al paciente y calibra de nuevo.
            </p>
          )}
          {i.errorCamara && <Aviso>{i.errorCamara}</Aviso>}
          {causas.length > 0 && <Aviso>{causas.join(' ')} Intenta de nuevo.</Aviso>}
          <div className="fila">
            <button type="button" className="boton" disabled={i.estadoCamara === 'abriendo' || i.calibrando} onClick={() => i.vincular(camara)}>
              <Link2 size={20} aria-hidden="true" /> {i.estadoCamara === 'vinculada' ? 'Volver a vincular' : 'Vincular cámara'}
            </button>
            {i.estadoCamara !== 'sin-vincular' && (
              <button type="button" className="boton" disabled={i.calibrando} onClick={i.desvincular}>
                <Unlink size={20} aria-hidden="true" /> Desvincular
              </button>
            )}
            <button type="button" className="boton" disabled={!i.encuadreValido || i.calibrando} onClick={i.calibrar}>
              <SlidersHorizontal size={20} aria-hidden="true" /> {i.calibrando ? 'Calibrando…' : 'Calibrar'}
            </button>
          </div>
          <p className="chico secundario">
            Al calibrar, el paciente se mantiene quieto 2 segundos en la posición de partida: con {definicion.partida}, hasta donde pueda.
          </p>
        </section>
      </div>
      {error && <Aviso>{error}</Aviso>}
      <div className="fila entre">
        <p className="secundario">
          {i.listo ? 'Todo listo para medir.' : 'Para iniciar, vincula la cámara, valida el encuadre y calibra los instrumentos.'}
        </p>
        <button className="boton boton-primario" disabled={!i.listo}>
          <CirclePlay size={20} aria-hidden="true" /> Iniciar medición
        </button>
      </div>
    </form>
  );
}
