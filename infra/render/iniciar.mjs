// Arranque en Render: la API (solo dentro del servicio, 127.0.0.1:3001) y la web (en el puerto público de Render)
// en un mismo servicio gratuito. Si una de las dos se cae, se apaga la otra y el proceso termina con error, para que
// Render vuelva a levantar el servicio completo.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Puerto interno de la API (se puede cambiar solo para probar este arranque en una computadora).
const PUERTO_API = process.env.PUERTO_API_INTERNO ?? '3001';
// Cada parte se limita para que las dos quepan en los 512 MB del plan gratuito.
const MEMORIA_MB = '192';

// La dirección pública del servicio la pone Render (https://….onrender.com). WEB_ORIGIN solo hace falta para un
// dominio propio.
const webOrigin = process.env.WEB_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (!webOrigin) {
  console.error('✖ Falta WEB_ORIGIN (o RENDER_EXTERNAL_URL): la dirección pública de LectoAventura.');
  process.exit(1);
}

const entorno = { ...process.env, NODE_ENV: 'production', WEB_ORIGIN: webOrigin };
const next = createRequire(join(RAIZ, 'apps', 'web', 'package.json')).resolve('next/dist/bin/next');

const partes = [
  spawn(process.execPath, [`--max-old-space-size=${MEMORIA_MB}`, 'dist/main.js'], {
    cwd: join(RAIZ, 'apps', 'api'),
    env: { ...entorno, PORT: PUERTO_API, HOST: '127.0.0.1' },
    stdio: 'inherit',
  }),
  spawn(process.execPath, [`--max-old-space-size=${MEMORIA_MB}`, next, 'start', '-p', process.env.PORT ?? '10000', '-H', '0.0.0.0'], {
    cwd: join(RAIZ, 'apps', 'web'),
    env: { ...entorno, API_URL: `http://127.0.0.1:${PUERTO_API}` },
    stdio: 'inherit',
  }),
];

let apagando = false;
function apagar(codigo) {
  if (apagando) return;
  apagando = true;
  for (const p of partes) if (p.exitCode === null) p.kill('SIGTERM');
  // Si alguna no se detiene a tiempo, se fuerza la salida.
  setTimeout(() => process.exit(codigo), 10_000).unref();
  Promise.all(partes.map((p) => (p.exitCode === null ? new Promise((r) => p.once('exit', r)) : null))).then(() => process.exit(codigo));
}

for (const p of partes) p.once('exit', (codigo) => apagar(apagando ? 0 : (codigo ?? 1) || 1));
for (const senal of ['SIGTERM', 'SIGINT']) process.once(senal, () => apagar(0));
