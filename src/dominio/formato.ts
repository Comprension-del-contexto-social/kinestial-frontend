import type { Lado, MovimientoSeguido, Rango } from './tipos';

const FECHA = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
const FECHA_CORTA = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' });
const FECHA_DIA = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const formatearFecha = (iso: string) => FECHA.format(new Date(iso));
export const formatearFechaCorta = (iso: string) => FECHA_CORTA.format(new Date(iso));
export const formatearFechaDia = (fecha: Date) => {
  const texto = FECHA_DIA.format(fecha);
  return texto[0].toUpperCase() + texto.slice(1);
};

/** Fecha local de hoy en el formato de <input type="date">. */
export const hoyParaCampo = () => new Date().toLocaleDateString('sv-SE');

export const formatearRango = ({ minimo, maximo }: Rango) => `${minimo}° a ${maximo}°`;

export const formatearVelocidad = (valor: number) => `${Math.round(valor)}°/s`;

export function formatearDuracion(ms: number): string {
  const segundos = Math.floor(ms / 1000);
  return `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
}

const ARTICULACIONES = { RODILLA: 'Rodilla', CODO: 'Codo', HOMBRO: 'Hombro' } as const;
const MOVIMIENTOS = { FLEXION: 'Flexión', ABDUCCION: 'Abducción' } as const;

export function nombreLado(lado: Lado, articulacion: MovimientoSeguido['articulacion']): string {
  const terminacion = articulacion === 'RODILLA' ? 'a' : 'o';
  return (lado === 'DERECHO' ? 'derech' : 'izquierd') + terminacion;
}

export const nombreArticulacion = ({ articulacion, lado }: MovimientoSeguido) =>
  `${ARTICULACIONES[articulacion]} ${nombreLado(lado, articulacion)}`;

export const nombreMovimiento = ({ movimiento }: MovimientoSeguido) => MOVIMIENTOS[movimiento];

export const iniciales = (nombre: string) =>
  nombre
    .split(' ')
    .slice(0, 2)
    .map((palabra) => palabra[0])
    .join('')
    .toUpperCase();
