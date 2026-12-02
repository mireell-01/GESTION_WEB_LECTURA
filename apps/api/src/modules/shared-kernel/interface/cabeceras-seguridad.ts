import type { NextFunction, Request, Response } from 'express';

/** Un año: el navegador recuerda que este sitio solo se abre con https. */
const UN_ANIO_S = 31_536_000;

/**
 * Cabeceras de seguridad de cada respuesta de la API (sin dependencias extra):
 * - nosniff: el navegador no "adivina" el tipo de un archivo (un PDF o una imagen no se ejecutan como página).
 * - X-Frame-Options DENY: ninguna otra página puede meter la API dentro de un marco para engañar.
 * - Referrer-Policy: las direcciones internas no se filtran a otros sitios.
 * - HSTS, solo en producción: siempre con candado (https).
 */
export function cabecerasSeguridad(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env['NODE_ENV'] === 'production') {
    res.setHeader('Strict-Transport-Security', `max-age=${UN_ANIO_S}; includeSubDomains`);
  }
  next();
}
