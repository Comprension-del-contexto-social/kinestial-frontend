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

/** Las páginas son estáticas, así que el identificador viaja en la dirección: /paciente?id=... */
export const parametro = (nombre: string) => new URLSearchParams(location.search).get(nombre) ?? '';
