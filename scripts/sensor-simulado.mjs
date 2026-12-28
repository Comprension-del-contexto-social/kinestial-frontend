// Imita al middleware del sensor (protocolo-sensor.md, sección 3), para probar sin hardware:
//   npm run sensor:simulado
import { WebSocketServer } from 'ws';

const servidor = new WebSocketServer({ host: '127.0.0.1', port: 8765 });
const inicio = Date.now();

servidor.on('connection', (navegador) => {
  const enviar = (mensaje) => navegador.send(JSON.stringify(mensaje));
  enviar({ tipo: 'estado', sensor: 'conectado' });

  const muestreo = setInterval(() => {
    const ms = Date.now() - inicio;
    const giro = 60 * Math.sin(ms / 800);
    enviar({ tipo: 'muestra', ms, acel: [0.12, 9.71, 0.2], giro: [0.4, giro, 0.1], mov: Math.abs(giro) > 10 });
  }, 20);

  navegador.on('message', (dato) => {
    if (JSON.parse(dato).tipo === 'calibrar') {
      setTimeout(() => enviar({ tipo: 'calibracion', resultado: 'valida' }), 2000);
    }
  });
  navegador.on('close', () => clearInterval(muestreo));
});

console.log('Sensor simulado en ws://127.0.0.1:8765');
