import { useCallback, useEffect, useState } from 'preact/hooks';
import { mensajeDe } from '@/api/cliente';

/** Pide datos al montar la vista. `datos` es null mientras cargan o si hubo un error. */
export function useCarga<T>(pedir: () => Promise<T>) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setError(null);
    pedir().then(setDatos, (e) => setError(mensajeDe(e)));
    // La vista vive lo mismo que la página: `pedir` no cambia entre dibujos.
  }, []);

  useEffect(cargar, [cargar]);
  return { datos, error, recargar: cargar };
}

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

/**
 * Las páginas son estáticas, así que el identificador viaja en la dirección: /paciente?id=...
 * Cualquiera puede armar un enlace, por eso se ignora lo que no sea un identificador.
 */
export function parametro(nombre: string): string {
  const valor = new URLSearchParams(location.search).get(nombre) ?? '';
  return UUID.test(valor) ? valor : '';
}
