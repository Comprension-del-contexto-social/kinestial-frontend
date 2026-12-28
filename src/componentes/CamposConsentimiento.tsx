import { hoyParaCampo } from '@/dominio/formato';
import { esRutValido, formatearRut, normalizarRut } from '@/dominio/rut';
import type { NuevoConsentimiento } from '@/dominio/tipos';
import { Campo, Opciones } from './basicos';

export interface DatosConsentimiento {
  fecha: string;
  modalidad: NuevoConsentimiento['modalidad'];
  titular: NuevoConsentimiento['titular'];
  tercero: { nombre: string; rut: string; relacion: string };
  incluyeCamara: boolean;
}

export const consentimientoVacio = (): DatosConsentimiento => ({
  fecha: hoyParaCampo(),
  modalidad: 'ESCRITO',
  titular: 'PACIENTE',
  tercero: { nombre: '', rut: '', relacion: '' },
  incluyeCamara: false,
});

export const rutTerceroValido = (d: DatosConsentimiento) => d.titular === 'PACIENTE' || esRutValido(d.tercero.rut);

/** El tercero solo viaja si es el titular: la API rechaza los campos que no espera. */
export const paraEnviar = ({ fecha, modalidad, titular, tercero }: DatosConsentimiento): NuevoConsentimiento => ({
  fecha,
  modalidad,
  titular,
  ...(titular === 'TERCERO' && { tercero: { ...tercero, rut: normalizarRut(tercero.rut) } }),
});

interface Props {
  datos: DatosConsentimiento;
  alCambiar: (datos: DatosConsentimiento) => void;
}

/** Lo comparten P-04 y P-05. */
export function CamposConsentimiento({ datos, alCambiar }: Props) {
  const cambiar = (parte: Partial<DatosConsentimiento>) => alCambiar({ ...datos, ...parte });
  const cambiarTercero = (parte: Partial<DatosConsentimiento['tercero']>) =>
    cambiar({ tercero: { ...datos.tercero, ...parte } });
  const { tercero } = datos;

  return (
    <div className="pila-media">
      <div className="columnas">
        <Campo etiqueta="Fecha">
          <input type="date" required max={hoyParaCampo()} value={datos.fecha} onChange={(e) => cambiar({ fecha: e.currentTarget.value })} />
        </Campo>
        <Campo etiqueta="Modalidad">
          <select value={datos.modalidad} onChange={(e) => cambiar({ modalidad: e.currentTarget.value as DatosConsentimiento['modalidad'] })}>
            <option value="ESCRITO">Escrito</option>
            <option value="DIGITAL">Digital</option>
          </select>
        </Campo>
      </div>
      <Opciones
        titulo="Titular del consentimiento"
        valor={datos.titular}
        opciones={[{ valor: 'PACIENTE', nombre: 'Paciente' }, { valor: 'TERCERO', nombre: 'Tercero' }]}
        alCambiar={(titular) => cambiar({ titular })}
      />
      {datos.titular === 'TERCERO' && (
        <div className="columnas">
          <Campo etiqueta="Nombre del tercero">
            <input required value={tercero.nombre} onInput={(e) => cambiarTercero({ nombre: e.currentTarget.value })} />
          </Campo>
          <Campo etiqueta="RUT del tercero" error={tercero.rut && !rutTerceroValido(datos) ? 'El dígito verificador no coincide.' : null}>
            <input required value={tercero.rut} onInput={(e) => cambiarTercero({ rut: e.currentTarget.value })} onBlur={() => cambiarTercero({ rut: formatearRut(tercero.rut) })} />
          </Campo>
          <Campo etiqueta="Vínculo con el paciente">
            <input required value={tercero.relacion} onInput={(e) => cambiarTercero({ relacion: e.currentTarget.value })} />
          </Campo>
        </div>
      )}
      <label className="opcion">
        <input type="checkbox" required checked={datos.incluyeCamara} onChange={(e) => cambiar({ incluyeCamara: e.currentTarget.checked })} />
        El consentimiento incluye el uso de cámara durante las sesiones.
      </label>
      <p className="chico secundario">No se guarda video: solo los puntos y ángulos del movimiento.</p>
    </div>
  );
}
