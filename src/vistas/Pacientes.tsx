import { UserPlus } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { api } from '@/api/cliente';
import { Campo, Espera } from '@/componentes/basicos';
import { useCarga } from '@/componentes/useCarga';
import { formatearFecha, iniciales, nombreArticulacion } from '@/dominio/formato';
import type { PacienteListado } from '@/dominio/tipos';

/** Ignora mayúsculas y tildes: "maria" encuentra a "María". */
const simplificar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function Fila({ paciente: p }: { paciente: PacienteListado }) {
  return (
    <tr>
      <td>
        <div className="fila" style={{ flexWrap: 'nowrap' }}>
          <span className="avatar" aria-hidden="true">{iniciales(p.nombre)}</span>
          <div>
            <a href={`/paciente?id=${p.id}`}>{p.nombre}</a>
            {p.relacion === 'ADYACENTE' && <div className="chico secundario">Como especialista adyacente</div>}
          </div>
        </div>
      </td>
      <td>{p.fechaUltimaSesion ? formatearFecha(p.fechaUltimaSesion) : 'Sin sesiones'}</td>
      <td>{nombreArticulacion(p)}</td>
      <td>
        <span className={p.consentimientoVigente ? 'chip' : 'chip chip-neutro'}>
          {p.consentimientoVigente ? 'En seguimiento' : 'Consentimiento pendiente'}
        </span>
      </td>
      <td>
        {p.consentimientoVigente ? (
          <a className="boton" href={`/sesion?id=${p.id}`}>Nueva sesión</a>
        ) : (
          <>
            <a className="boton boton-atenuado" href={`/paciente/consentimiento?id=${p.id}`}>Nueva sesión</a>
            <div className="chico secundario">Requiere consentimiento registrado</div>
          </>
        )}
      </td>
    </tr>
  );
}

/** P-03 */
export default function Pacientes() {
  const { datos: pacientes, error, recargar } = useCarga(api.pacientes);
  const [busqueda, setBusqueda] = useState('');
  if (!pacientes) return <Espera error={error} reintentar={recargar} />;

  const visibles = pacientes.filter((p) => simplificar(p.nombre).includes(simplificar(busqueda)));
  return (
    <>
      <div className="fila entre">
        <h1>Pacientes</h1>
        <a className="boton boton-primario" href="/pacientes/nuevo">
          <UserPlus size={20} aria-hidden="true" /> Agregar paciente
        </a>
      </div>
      <section className="tarjeta pila">
        <Campo etiqueta="Buscar por nombre">
          <input type="search" value={busqueda} onInput={(e) => setBusqueda(e.currentTarget.value)} />
        </Campo>
        {visibles.length === 0 ? (
          <p className="secundario">{busqueda ? 'Ningún paciente coincide con la búsqueda.' : 'Aún no hay pacientes registrados.'}</p>
        ) : (
          <div className="tabla-marco">
            <table>
              <thead>
                <tr><th>Paciente</th><th>Última sesión</th><th>Articulación</th><th>Estado</th><th>Sesión</th></tr>
              </thead>
              <tbody>{visibles.map((p) => <Fila key={p.id} paciente={p} />)}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
