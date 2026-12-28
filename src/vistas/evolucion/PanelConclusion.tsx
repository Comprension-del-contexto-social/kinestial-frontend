import { useEffect, useRef, useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { Aviso, Campo, Opciones } from '@/componentes/basicos';
import { Indicaciones, NotaAdherida, TarjetaConclusion } from '@/componentes/TarjetaConclusion';
import { formatearFecha } from '@/dominio/formato';
import type { Conclusion, Usuario } from '@/dominio/tipos';

interface Props {
  pacienteId: string;
  usuario: Usuario;
  /** Un borrador propio que se retoma, o null para empezar una nueva. */
  borrador: Conclusion | null;
  /** Última conclusión publicada del encargado. Es null si no hay, o si quien escribe es el encargado. */
  delEncargado: Conclusion | null;
  alCerrar: () => void;
  alGuardar: () => void;
}

/** P-10. Los campos parten vacíos y sin ningún texto sugerido: es la regla central de RNF-06. */
export function PanelConclusion({ pacienteId, usuario, borrador, delEncargado, alCerrar, alGuardar }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [observacion, setObservacion] = useState(borrador?.observacion ?? '');
  const [indicaciones, setIndicaciones] = useState(borrador?.indicaciones ?? '');
  const [tipo, setTipo] = useState<'AISLADA' | 'ADHERIDA'>(borrador?.adheridaA ? 'ADHERIDA' : 'AISLADA');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // showModal deja el foco dentro del panel y lo cierra con Escape, sin código propio.
  useEffect(() => dialogo.current!.showModal(), []);

  const vacia = !observacion.trim() && !indicaciones.trim();
  // Siempre a la vigente: el panel del paciente no muestra las notas adheridas a una conclusión anterior.
  const adheridaA = tipo === 'ADHERIDA' ? (delEncargado?.id ?? borrador?.adheridaA ?? null) : null;

  const guardar = async (publicar: boolean) => {
    setEnviando(true);
    setError(null);
    const datos = { observacion, indicaciones, adheridaA };
    try {
      if (borrador) {
        await api.editarConclusion(pacienteId, borrador.id, datos);
        if (publicar) await api.publicarConclusion(pacienteId, borrador.id);
      } else {
        await api.crearConclusion(pacienteId, { ...datos, publicar });
      }
      alGuardar();
    } catch (e) {
      setError(mensajeDe(e));
      setEnviando(false);
    }
  };

  const vista = {
    autor: usuario.nombre,
    especialidad: usuario.especialidad ?? '',
    fecha: new Date().toISOString(),
    observacion,
    indicaciones,
  };

  return (
    <dialog ref={dialogo} className="panel-lateral" aria-labelledby="titulo-conclusion" onClose={alCerrar}>
      <form className="pila" onSubmit={(e: SubmitEvent) => { e.preventDefault(); guardar(true); }}>
        <h1 id="titulo-conclusion">Registrar conclusión</h1>
        <Campo etiqueta="Qué se observó">
          <textarea rows={4} value={observacion} onInput={(e) => setObservacion(e.currentTarget.value)} />
        </Campo>
        <Campo etiqueta="Qué trabajar hasta la próxima sesión">
          <textarea rows={4} value={indicaciones} onInput={(e) => setIndicaciones(e.currentTarget.value)} />
        </Campo>
        {delEncargado && (
          <Opciones
            titulo="Tipo de conclusión"
            valor={tipo}
            opciones={[
              { valor: 'AISLADA', nombre: 'Aislada' },
              { valor: 'ADHERIDA', nombre: `Adherida a la de ${delEncargado.autor.nombre}` },
            ]}
            alCambiar={setTipo}
          />
        )}
        <p className="chico secundario">
          Se publicará como: {usuario.nombre} · {usuario.especialidad} · {formatearFecha(vista.fecha)}
        </p>
        {!vacia && (
          <section className="pila-media">
            <h2>Así lo verá el paciente</h2>
            {tipo === 'ADHERIDA' ? (
              <NotaAdherida nota={vista} />
            ) : (
              <>
                <TarjetaConclusion conclusion={vista} />
                {indicaciones.trim() && <Indicaciones de={vista} />}
              </>
            )}
          </section>
        )}
        {error && <Aviso>{error}</Aviso>}
        <div className="fila">
          <button className="boton boton-primario" disabled={vacia || enviando}>Publicar</button>
          <button type="button" className="boton" disabled={vacia || enviando} onClick={() => guardar(false)}>Guardar borrador</button>
          <button type="button" className="boton boton-texto" onClick={() => dialogo.current!.close()}>Cancelar</button>
        </div>
      </form>
    </dialog>
  );
}
