import type { Rol, Usuario } from '@/dominio/tipos';
import { api, ErrorApi } from './cliente';

export const INICIO: Record<Rol, string> = { ESPECIALISTA: '/pacientes', PACIENTE: '/panel' };

let consulta: Promise<Usuario> | null = null;

/** Las islas de una página comparten este módulo: se consulta una sola vez quién ingresó. */
export function usuarioActual(): Promise<Usuario> {
  consulta ??= api.yo().catch((error) => {
    consulta = null;
    throw error;
  });
  return consulta;
}

/** Distingue a los especialistas que comparten un equipo. La API no entrega un identificador de cuenta. */
export const autorDe = ({ nombre, especialidad, institucion }: Usuario) => [nombre, especialidad, institucion].join('|');

/**
 * Manda a la persona a donde corresponde si no puede ver la página. Es solo comodidad de
 * navegación: quien protege los datos es el backend, que revisa los permisos en cada petición.
 */
export async function exigirRol(rol: Rol): Promise<Usuario | null> {
  try {
    const usuario = await usuarioActual();
    if (usuario.rol === rol) return usuario;
    location.replace(INICIO[usuario.rol]);
  } catch (error) {
    if (!(error instanceof ErrorApi) || error.estado !== 401) throw error;
    location.replace('/');
  }
  return null;
}
