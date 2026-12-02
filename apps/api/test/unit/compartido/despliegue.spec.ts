import { ServiceUnavailableException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  cabecerasSeguridad,
  PrismaService,
  problemasDeProduccion,
  verificarEntornoDeProduccion,
} from '../../../src/modules/shared-kernel/public-api';
import { SaludController } from '../../../src/modules/shared-kernel/interface/salud.controller';

/**
 * Nivel 1 — Lo que la API necesita para salir a internet: no arranca en producción si falta configurar algo
 * (correo, https, secretos), responde con cabeceras de seguridad y tiene un "pulso" para el vigilante del servidor.
 */
const SECRETO = 'x'.repeat(40);
const CLAVE_SMTP = 'clave-smtp-que-no-debe-aparecer';

/** Una configuración de producción completa y correcta. */
function produccion(cambios: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://usuario:clave@servidor:5432/lectoaventura',
    JWT_SECRET: SECRETO,
    WEB_ORIGIN: 'https://lectoaventura.ejemplo.pe',
    SMTP_HOST: 'smtp.ejemplo.pe',
    SMTP_USER: 'apikey',
    SMTP_PASS: CLAVE_SMTP,
    CORREO_REMITENTE: 'LectoAventura <hola@ejemplo.pe>',
    ...cambios,
  };
}

describe('[Compartido][Core][Fast] Configuración obligatoria en producción', () => {
  it('con todo configurado no hay problemas', () => {
    expect(problemasDeProduccion(produccion())).toEqual([]);
    expect(() => verificarEntornoDeProduccion(produccion())).not.toThrow();
  });

  it('sin SMTP_HOST avisa que nadie recibiría la verificación ni la recuperación de contraseña', () => {
    const problemas = problemasDeProduccion(produccion({ SMTP_HOST: undefined }));
    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toMatch(/SMTP_HOST.*verificación.*recuperación de contraseña/);
  });

  it('con SMTP_HOST exige también usuario, clave y remitente', () => {
    expect(problemasDeProduccion(produccion({ SMTP_PASS: ' ' }))).toEqual([expect.stringMatching(/SMTP_USER o SMTP_PASS/)]);
    expect(problemasDeProduccion(produccion({ CORREO_REMITENTE: undefined }))).toEqual([expect.stringMatching(/CORREO_REMITENTE/)]);
  });

  it('exige https en WEB_ORIGIN, un JWT_SECRET largo y la conexión a PostgreSQL', () => {
    expect(problemasDeProduccion(produccion({ WEB_ORIGIN: 'http://lectoaventura.ejemplo.pe' }))).toEqual([expect.stringMatching(/https:\/\//)]);
    expect(problemasDeProduccion(produccion({ WEB_ORIGIN: undefined }))).toEqual([expect.stringMatching(/Falta WEB_ORIGIN/)]);
    expect(problemasDeProduccion(produccion({ JWT_SECRET: 'corto' }))).toEqual([expect.stringMatching(/JWT_SECRET.*32/)]);
    expect(problemasDeProduccion(produccion({ DATABASE_URL: '' }))).toEqual([expect.stringMatching(/DATABASE_URL/)]);
  });

  it('en producción detiene el arranque con la lista de lo que falta, sin mostrar ningún valor secreto', () => {
    const intento = () => verificarEntornoDeProduccion(produccion({ SMTP_HOST: undefined, JWT_SECRET: 'corto' }));
    expect(intento).toThrow(/La API no arranca/);
    try {
      intento();
    } catch (error) {
      const mensaje = (error as Error).message;
      expect(mensaje).toContain('SMTP_HOST');
      expect(mensaje).toContain('JWT_SECRET');
      expect(mensaje).not.toContain('corto');
      expect(mensaje).not.toContain('usuario:clave');
    }
  });

  it('fuera de producción no exige nada (en la computadora los correos se ven en /dev/correos)', () => {
    expect(() => verificarEntornoDeProduccion({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => verificarEntornoDeProduccion({})).not.toThrow();
    expect(() => verificarEntornoDeProduccion({ NODE_ENV: 'test' })).not.toThrow();
  });
});

describe('[Compartido][Core][Fast] Cabeceras de seguridad de la API', () => {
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

  it('no deja adivinar tipos de archivo, ni meter la API en un marco, ni filtrar direcciones', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const c = cabecerasDe();
    expect(c['X-Content-Type-Options']).toBe('nosniff');
    expect(c['X-Frame-Options']).toBe('DENY');
    expect(c['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(c['Strict-Transport-Security']).toBeUndefined();
  });

  it('en producción pide siempre https (HSTS por un año)', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(cabecerasDe()['Strict-Transport-Security']).toBe('max-age=31536000; includeSubDomains');
  });
});

describe('[Compartido][Core][Fast] Pulso de la API (GET /salud)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function controlador(consulta: () => Promise<unknown>): SaludController {
    return new SaludController({ $queryRaw: consulta } as unknown as PrismaService);
  }

  it('responde ok si PostgreSQL contesta', async () => {
    await expect(controlador(() => Promise.resolve([{ '?column?': 1 }])).revisar()).resolves.toEqual({ estado: 'ok', baseDeDatos: 'ok' });
  });

  it('responde 503 si PostgreSQL falla', async () => {
    await expect(controlador(() => Promise.reject(new Error('conexión rechazada'))).revisar()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('responde 503 si PostgreSQL no contesta en 3 segundos (no se queda colgado)', async () => {
    vi.useFakeTimers();
    const respuesta = controlador(() => new Promise(() => undefined)).revisar();
    const revisada = expect(respuesta).rejects.toBeInstanceOf(ServiceUnavailableException);
    await vi.advanceTimersByTimeAsync(3_000);
    await revisada;
  });
});
