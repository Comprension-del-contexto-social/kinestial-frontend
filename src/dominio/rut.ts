/** Deja el RUT como viaja a la API: sin puntos, con guion y K mayúscula. */
export function normalizarRut(texto: string): string {
  const limpio = texto.replace(/[^0-9kK]/g, '').toUpperCase();
  return limpio.length < 2 ? limpio : `${limpio.slice(0, -1)}-${limpio.slice(-1)}`;
}

export function formatearRut(texto: string): string {
  const [numero, digito] = normalizarRut(texto).split('-');
  return digito ? `${numero.replace(/\B(?=(\d{3})+$)/g, '.')}-${digito}` : numero;
}

/** Comprueba el dígito verificador (módulo 11). Detecta errores de tipeo; no dice si el RUT existe. */
export function esRutValido(texto: string): boolean {
  const partes = /^(\d{7,8})-([\dK])$/.exec(normalizarRut(texto));
  if (!partes) return false;
  const suma = [...partes[1]].reverse().reduce((total, cifra, i) => total + Number(cifra) * (2 + (i % 6)), 0);
  const resto = 11 - (suma % 11);
  return partes[2] === (resto === 11 ? '0' : resto === 10 ? 'K' : String(resto));
}
