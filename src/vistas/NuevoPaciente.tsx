import { useState } from 'preact/hooks';
import { api, mensajeDe } from '@/api/cliente';
import { Aviso, Campo, Opciones } from '@/componentes/basicos';
import { CamposConsentimiento, consentimientoVacio, paraEnviar, rutTerceroValido } from '@/componentes/CamposConsentimiento';
import { CredencialEntregada } from '@/componentes/CredencialEntregada';
import { esRutValido, formatearRut, normalizarRut } from '@/dominio/rut';
import type { Credencial, Lado } from '@/dominio/tipos';
import { MOVIMIENTOS } from '@/medicion/movimientos';

/** P-04 */
export default function NuevoPaciente() {
  const [nombre, setNombre] = useState('');
  const [rut, setRut] = useState('');
  const [contexto, setContexto] = useState('');
  const [movimiento, setMovimiento] = useState(0);
  const [lado, setLado] = useState<Lado>('DERECHO');
  const [estado, setEstado] = useState<'OTORGADO' | 'PENDIENTE'>('OTORGADO');
  const [consentimiento, setConsentimiento] = useState(consentimientoVacio);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [creado, setCreado] = useState<{ credencial: Credencial; aviso: string | null } | null>(null);

  const registrar = async (evento: SubmitEvent) => {
    evento.preventDefault();
    const otorgado = estado === 'OTORGADO';
    if (!esRutValido(rut)) return setError('Revisa el RUT del paciente: el dígito verificador no coincide.');
    if (otorgado && !rutTerceroValido(consentimiento)) return setError('Revisa el RUT del tercero.');
    setEnviando(true);
    setError(null);
    try {
      const { articulacion, movimiento: tipo } = MOVIMIENTOS[movimiento];
      const { id, ...credencial } = await api.crearPaciente({
        rut: normalizarRut(rut),
        nombre: nombre.trim(),
        contextoClinico: contexto.trim(),
        articulacion,
        movimiento: tipo,
        lado,
      });
      // La ficha ya existe. Si falla el consentimiento, igual hay que mostrar la credencial:
      // es la única vez que se puede ver.
      const aviso = otorgado
        ? await api.registrarConsentimiento(id, paraEnviar(consentimiento)).then(
            () => null,
            () => 'La ficha se creó, pero el consentimiento no quedó registrado. Regístralo desde el listado de pacientes.',
          )
        : 'El consentimiento quedó pendiente. Hasta registrarlo no se podrán hacer mediciones.';
      setCreado({ credencial, aviso });
    } catch (e) {
      setError(mensajeDe(e));
      setEnviando(false);
    }
  };

  if (creado) return <CredencialEntregada {...creado} nombre={nombre} volver={{ href: '/pacientes', texto: 'Volver a Pacientes' }} />;

  return (
    <form className="pila" onSubmit={registrar}>
      <h1>Nuevo paciente</h1>
      <div className="columnas">
        <section className="tarjeta pila-media">
          <h2>Identificación</h2>
          <Campo etiqueta="Nombre completo">
            <input required autoComplete="off" value={nombre} onInput={(e) => setNombre(e.currentTarget.value)} />
          </Campo>
          <Campo etiqueta="RUT" ayuda="Por ejemplo, 12.345.678-5" error={rut && !esRutValido(rut) ? 'El dígito verificador no coincide.' : null}>
            <input required autoComplete="off" value={rut} onInput={(e) => setRut(e.currentTarget.value)} onBlur={() => setRut(formatearRut(rut))} />
          </Campo>
          <p className="chico secundario">Los datos de identificación se guardan separados de los registros de movimiento.</p>
        </section>
        <section className="tarjeta pila-media">
          <h2>Contexto clínico</h2>
          <Campo etiqueta="Movimiento en tratamiento" ayuda="Cada ficha sigue un solo movimiento.">
            <select value={movimiento} onChange={(e) => setMovimiento(Number(e.currentTarget.value))}>
              {MOVIMIENTOS.map((m, i) => <option key={m.nombre} value={i}>{m.nombre}</option>)}
            </select>
          </Campo>
          <Opciones titulo="Lado" valor={lado} opciones={[{ valor: 'DERECHO', nombre: 'Derecho' }, { valor: 'IZQUIERDO', nombre: 'Izquierdo' }]} alCambiar={setLado} />
          <Campo etiqueta="Motivo de derivación y observaciones">
            <textarea required rows={3} value={contexto} onInput={(e) => setContexto(e.currentTarget.value)} />
          </Campo>
        </section>
      </div>
      <section className="tarjeta pila-media">
        <h2>Consentimiento informado</h2>
        <Opciones titulo="Estado" valor={estado} opciones={[{ valor: 'OTORGADO', nombre: 'Otorgado' }, { valor: 'PENDIENTE', nombre: 'Pendiente' }]} alCambiar={setEstado} />
        {estado === 'OTORGADO' ? (
          <CamposConsentimiento datos={consentimiento} alCambiar={setConsentimiento} />
        ) : (
          <Aviso>El paciente se registra, pero no se puede medir hasta que el consentimiento quede registrado.</Aviso>
        )}
      </section>
      {error && <Aviso>{error}</Aviso>}
      <div className="fila">
        <button className="boton boton-primario" disabled={enviando}>Registrar paciente</button>
        <a className="boton" href="/pacientes">Cancelar</a>
      </div>
    </form>
  );
}
