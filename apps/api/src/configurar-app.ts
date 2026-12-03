import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { Express } from 'express';

import { cabecerasSeguridad, contextoSolicitud, FiltroErrores, idPeticion } from './modules/shared-kernel/public-api';

/** Versión mayor del API en la ruta (SRS §7, "Versionado"). */
export const PREFIJO_API = 'api/v1';

/**
 * Qué proxies son de confianza para leer la IP real en X-Forwarded-For. Un número es la cantidad de saltos
 * conocidos delante de la API (en Railway: su balanceador y la web, 2); un texto, direcciones o grupos de Express
 * («loopback, uniquelocal»). Sin valor, solo el propio servidor (la web en la misma máquina).
 */
export function confianzaProxy(valor: string | undefined): string | number {
  const limpio = valor?.trim();
  if (!limpio) return 'loopback';
  return /^\d+$/.test(limpio) ? Number(limpio) : limpio;
}

/**
 * Adaptadores primarios globales (prefijo, CORS, X-Request-Id, validación y errores).
 * Se comparte entre main.ts y las pruebas de integración para que ambos usen la misma configuración.
 */
export function configurarApp(app: INestApplication): INestApplication {
  // La IP real del cliente llega en X-Forwarded-For desde el proxy (Next.js en local, CDN/ALB en la nube);
  // solo se confía en proxies conocidos para que el límite de tasa por IP (RNF-019) no se pueda burlar.
  const express = app.getHttpAdapter().getInstance() as Express;
  express.set('trust proxy', confianzaProxy(process.env['TRUST_PROXY']));
  // No anunciar con qué está hecha la API (pista gratis para un atacante).
  express.disable('x-powered-by');
  app.use(cabecerasSeguridad);
  app.use(idPeticion);
  // RF-077: la IP de cada solicitud acompaña a sus acciones hasta la auditoría.
  app.use(contextoSolicitud);
  app.setGlobalPrefix(PREFIJO_API);
  app.enableCors({
    origin: process.env['WEB_ORIGIN'] ?? 'http://localhost:3002',
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new FiltroErrores());
  return app;
}
