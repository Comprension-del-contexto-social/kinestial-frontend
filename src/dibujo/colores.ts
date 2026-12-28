/** Canvas no entiende variables de CSS: hay que leer su valor. */
export const color = (variable: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${variable}`).trim();
