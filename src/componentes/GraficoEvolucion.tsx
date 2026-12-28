import { CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import { useEffect, useRef } from 'preact/hooks';
import { color } from '@/dibujo/colores';
import { formatearFecha, formatearFechaCorta } from '@/dominio/formato';
import type { PuntoEvolucion, Rango } from '@/dominio/tipos';

// Solo las piezas que usa este gráfico: el resto de Chart.js queda fuera del paquete.
Chart.register(CategoryScale, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip);

interface Props {
  /** De la sesión más antigua a la más reciente. */
  puntos: PuntoEvolucion[];
  rango: Rango | null;
  conBasal?: boolean;
}

/** Ángulo máximo por sesión con su banda de incertidumbre (RNF-01). */
export function GraficoEvolucion({ puntos, rango, conBasal }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const valores = puntos.map((p) => p.anguloMaximo.valor);
    const margen = (signo: number) => puntos.map((p) => p.anguloMaximo.valor + signo * p.anguloMaximo.incertidumbre);
    const recta = (valor: number) => puntos.map(() => valor);
    const sinPuntos = { pointRadius: 0, pointHitRadius: 0 };
    // El tamaño de letra sigue a la vista: 14 px para el especialista y 16 px para el paciente.
    const base = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const fuente = { family: 'Inter Variable', size: base > 16 ? 16 : 14 };
    const eje = { ticks: { font: fuente, color: color('texto-secundario') }, border: { display: false } };

    const grafico = new Chart(lienzo.current!, {
      type: 'line',
      data: {
        labels: puntos.map((p) => formatearFechaCorta(p.fecha)),
        datasets: [
          { data: valores, borderColor: color('serie'), backgroundColor: color('serie'), borderWidth: 2, pointRadius: 5, pointHoverRadius: 7 },
          { data: margen(-1), borderWidth: 0, ...sinPuntos },
          { data: margen(1), borderWidth: 0, backgroundColor: color('banda'), fill: '-1', ...sinPuntos },
          ...(rango ? [{ data: recta(rango.maximo), borderColor: color('texto'), borderWidth: 2, ...sinPuntos }] : []),
          ...(conBasal ? [{ data: recta(valores[0]), borderColor: color('texto-secundario'), borderDash: [6, 6], borderWidth: 2, ...sinPuntos }] : []),
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { ...eje, grid: { display: false } },
          y: {
            ...eje,
            beginAtZero: true,
            suggestedMax: Math.max(...valores, rango?.maximo ?? 0) + 10,
            grid: { color: color('pagina') },
            ticks: { ...eje.ticks, maxTicksLimit: 6, callback: (v) => `${v}°` },
          },
        },
        plugins: {
          tooltip: {
            filter: (item) => item.datasetIndex === 0,
            displayColors: false,
            titleFont: fuente,
            bodyFont: fuente,
            callbacks: {
              title: ([item]) => (item ? formatearFecha(puntos[item.dataIndex].fecha) : ''),
              label: ({ dataIndex }) => {
                const { valor, incertidumbre } = puntos[dataIndex].anguloMaximo;
                return `${Math.round(valor)}° ± ${incertidumbre}°`;
              },
            },
          },
        },
      },
    });
    return () => grafico.destroy();
  }, [puntos]);

  return (
    <div className="pila-media">
      <div style={{ height: '300px', position: 'relative' }}>
        <canvas ref={lienzo} role="img" aria-label="Ángulo máximo por sesión. Los mismos valores están en la lista de sesiones." />
      </div>
      <ul className="leyenda">
        <li><i />Ángulo máximo</li>
        <li><i className="marca-banda" />Margen de ± 5°</li>
        {rango && <li><i className="marca-objetivo" />Rango objetivo: {rango.maximo}°</li>}
        {conBasal && <li><i className="marca-basal" />Primera sesión</li>}
      </ul>
    </div>
  );
}
