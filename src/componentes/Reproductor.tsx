import { Pause, Play } from 'lucide-preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { dibujarReconstruccion } from '@/dibujo/reconstruccion';
import type { ResumenSesion } from '@/dominio/tipos';
import { ArcoMovimiento } from './ArcoMovimiento';
import { ValorConIncertidumbre } from './basicos';

/** Fotograma más cercano al instante `t`, por búsqueda binaria. */
function indiceEn(fotogramas: ResumenSesion['reconstruccion'], t: number) {
  let [bajo, alto] = [0, fotogramas.length - 1];
  while (bajo < alto) {
    const medio = Math.ceil((bajo + alto) / 2);
    if (fotogramas[medio].t <= t) bajo = medio;
    else alto = medio - 1;
  }
  return bajo;
}

/** Revisión de una sesión: sirve para mostrarle al paciente dónde apareció la dificultad (D1). */
export function Reproductor({ sesion }: { sesion: ResumenSesion }) {
  const { reconstruccion, camara, rangoObjetivo, tramos } = sesion;
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [reproduciendo, setReproduciendo] = useState(false);
  // Parte en el ángulo máximo, que es lo que resume la sesión.
  const inicial = useMemo(
    () => reconstruccion.reduce((mejor, f, i) => ((f.angulo ?? -1) > (reconstruccion[mejor].angulo ?? -1) ? i : mejor), 0),
    [reconstruccion],
  );
  const [indice, setIndice] = useState(inicial);
  const angulo = reconstruccion[indice].angulo;

  useEffect(() => {
    dibujarReconstruccion(lienzo.current!, reconstruccion, indice, sesion, camara, rangoObjetivo.maximo);
  }, [indice, sesion]);

  useEffect(() => {
    if (!reproduciendo) return;
    const ultimo = reconstruccion.length - 1;
    const desde = reconstruccion[indice === ultimo ? 0 : indice].t;
    const partida = performance.now();
    let id = requestAnimationFrame(function avanzar(ahora) {
      const siguiente = indiceEn(reconstruccion, desde + ahora - partida);
      setIndice(siguiente);
      if (siguiente === ultimo) setReproduciendo(false);
      else id = requestAnimationFrame(avanzar);
    });
    return () => cancelAnimationFrame(id);
  }, [reproduciendo]);

  return (
    <div className="columnas">
      <div className="pila-corta">
        <canvas
          ref={lienzo}
          className="lienzo"
          width={camara.ancho}
          height={camara.alto}
          role="img"
          aria-label="Reconstrucción del movimiento con puntos y segmentos"
        />
        <div className="fila" style={{ flexWrap: 'nowrap' }}>
          <button type="button" className="boton" onClick={() => setReproduciendo(!reproduciendo)}>
            {reproduciendo ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
            {reproduciendo ? 'Pausar' : 'Reproducir'}
          </button>
          <input
            type="range"
            aria-label="Momento de la sesión"
            style={{ flex: 1, minWidth: '0', minHeight: '44px', accentColor: 'var(--texto-marca)' }}
            min={0}
            max={reconstruccion.length - 1}
            value={indice}
            onInput={(e) => {
              setReproduciendo(false);
              setIndice(Number(e.currentTarget.value));
            }}
          />
        </div>
        <p className="chico secundario">El trazo menta muestra la posición del rango objetivo.</p>
      </div>
      <div className="pila-corta">
        <ArcoMovimiento angulo={angulo} rango={rangoObjetivo} tramos={tramos} />
        <p>
          Ángulo en este momento:{' '}
          {angulo === null ? (
            'sin señal'
          ) : (
            <ValorConIncertidumbre medicion={{ valor: angulo, incertidumbre: sesion.anguloMaximo.incertidumbre }} />
          )}
        </p>
      </div>
    </div>
  );
}
