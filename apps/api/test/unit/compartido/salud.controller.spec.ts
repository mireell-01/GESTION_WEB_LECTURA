import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { HEADERS_METADATA } from '@nestjs/common/constants';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SaludController } from '../../../src/modules/shared-kernel/interface/salud.controller';
import { ES_PUBLICO, PrismaService } from '../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — salud.controller.ts: el «pulso» de la API (GET /api/v1/salud) para el vigilante del servidor. Es público,
 * no se guarda en caché, no se queda colgado y no muestra datos ni secretos aunque PostgreSQL falle.
 */
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function controlador(consulta: () => Promise<unknown>): SaludController {
  return new SaludController({ $queryRaw: consulta } as unknown as PrismaService);
}

describe('[Compartido][Core][Fast] Pulso de la API (GET /salud)', () => {
  it('es público y no se guarda en caché', () => {
    expect(Reflect.getMetadata(ES_PUBLICO, SaludController.prototype.revisar)).toBe(true);
    expect(Reflect.getMetadata(HEADERS_METADATA, SaludController.prototype.revisar)).toEqual([{ name: 'Cache-Control', value: 'no-store' }]);
  });

  it('responde ok si PostgreSQL contesta', async () => {
    await expect(controlador(() => Promise.resolve([{ '?column?': 1 }])).revisar()).resolves.toEqual({ estado: 'ok', baseDeDatos: 'ok' });
  });

  it('responde 503 si PostgreSQL falla, y el log no lleva secretos', async () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const falla = controlador(() => Promise.reject(new Error('conexión rechazada password=secreto123')));
    await expect(falla.revisar()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(String(log.mock.calls[0]?.[0])).toContain('PostgreSQL no responde');
    expect(String(log.mock.calls[0]?.[0])).not.toContain('secreto123');
  });

  it('responde 503 si PostgreSQL no contesta en 3 segundos (no se queda colgado)', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    const respuesta = controlador(() => new Promise(() => undefined)).revisar();
    const revisada = expect(respuesta).rejects.toBeInstanceOf(ServiceUnavailableException);
    await vi.advanceTimersByTimeAsync(3_000);
    await revisada;
  });

  it('a los 2,9 segundos todavía espera', async () => {
    vi.useFakeTimers();
    let terminada = false;
    void controlador(() => new Promise(() => undefined))
      .revisar()
      .catch(() => undefined)
      .finally(() => (terminada = true));
    await vi.advanceTimersByTimeAsync(2_900);
    expect(terminada).toBe(false);
  });
});
