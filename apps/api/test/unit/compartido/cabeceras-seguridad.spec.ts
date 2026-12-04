import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { cabecerasSeguridad } from '../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — cabeceras-seguridad.ts: lo que cada respuesta de la API le dice al navegador para protegerse. El candado
 * obligatorio (HSTS) se pide solo en producción, para no romper el desarrollo en http://localhost.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

function cabecerasDe(): Record<string, string> {
  const puestas: Record<string, string> = {};
  const res = { setHeader: (nombre: string, valor: string) => (puestas[nombre] = valor) } as unknown as Response;
  const siguiente = vi.fn() as unknown as NextFunction;
  cabecerasSeguridad({} as Request, res, siguiente);
  expect(siguiente).toHaveBeenCalledOnce();
  return puestas;
}

describe('[Compartido][Core][Fast] Cabeceras de seguridad de la API', () => {
  it('no deja adivinar tipos de archivo, ni meter la API en un marco, ni filtrar direcciones', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(cabecerasDe()).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
  });

  it('en producción pide siempre https (HSTS por un año)', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(cabecerasDe()['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains');
  });

  it('en pruebas tampoco pide HSTS', () => {
    vi.stubEnv('NODE_ENV', 'test');
    expect(cabecerasDe()['Strict-Transport-Security']).toBeUndefined();
  });
});
