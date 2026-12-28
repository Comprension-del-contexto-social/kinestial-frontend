import { Printer } from 'lucide-preact';
import { formatearFecha } from '@/dominio/formato';
import type { Credencial } from '@/dominio/tipos';
import { Aviso } from './basicos';

interface Props {
  credencial: Credencial;
  nombre: string;
  aviso?: string | null;
  /** Para crear otra contraseña, no para activar la cuenta. */
  restablece?: boolean;
  volver: { href: string; texto: string };
}

/** P-04b. La credencial se muestra una sola vez: el backend guarda solo su hash. */
export function CredencialEntregada({ credencial, nombre, aviso, restablece, volver }: Props) {
  return (
    <section className="tarjeta pila">
      <h1>{restablece ? 'Credencial para crear otra contraseña' : 'Credencial de activación'}</h1>
      {aviso && <Aviso>{aviso}</Aviso>}
      <p>Entrégala en persona a {nombre}. No se volverá a mostrar.</p>
      <p className="credencial">{credencial.credencial}</p>
      <p>
        {restablece ? 'Vigente por 24 horas.' : `Vigente hasta el ${formatearFecha(credencial.expiraEn)} (7 días).`} Se usa una sola vez.
      </p>
      {restablece && <p>Se usa en la página de ingreso, en "Activar mi cuenta". La contraseña anterior sirve hasta entonces.</p>}
      <div className="fila no-imprimir">
        <button type="button" className="boton" onClick={() => print()}>
          <Printer size={20} aria-hidden="true" /> Imprimir
        </button>
        <a className="boton boton-primario" href={volver.href}>{volver.texto}</a>
      </div>
    </section>
  );
}
