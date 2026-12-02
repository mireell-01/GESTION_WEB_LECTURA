import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';

// Carga apps/api/.env antes de importar los módulos (que leen process.env al definirse).
try {
  process.loadEnvFile();
} catch {
  // Sin .env: se usan las variables del entorno.
}

// En producción, si falta configurar algo (correo, https, secretos), se detiene aquí y dice qué falta.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { verificarEntornoDeProduccion } = require('./modules/shared-kernel/public-api') as typeof import('./modules/shared-kernel/public-api');
verificarEntornoDeProduccion();

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AppModule } = require('./app.module') as typeof import('./app.module');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { configurarApp } = require('./configurar-app') as typeof import('./configurar-app');

/** COMPOSITION ROOT: arranque de la aplicación. */
async function bootstrap(): Promise<void> {
  const app = configurarApp(await NestFactory.create(AppModule));
  app.enableShutdownHooks();

  const puerto = Number(process.env['PORT'] ?? 3001);
  // HOST=127.0.0.1 deja la API solo para la web del mismo servidor (Render); sin HOST escucha en todas las interfaces.
  const host = process.env['HOST'];
  await (host ? app.listen(puerto, host) : app.listen(puerto));

  console.log(`🛰️  API Lectoaventura escuchando en http://localhost:${puerto}/api/v1`);
}

void bootstrap();
