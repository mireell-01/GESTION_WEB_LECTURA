import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CasosUsoAsistente } from '../../../../src/modules/asistente/application/casos-uso-asistente';
import { CADA_6_HORAS, RetencionAsistente } from '../../../../src/modules/asistente/infrastructure/retencion-asistente';

/**
 * Nivel 1 — retencion-asistente.ts (SRS §7, ADR-008): las conversaciones del asistente se borran a los 30 días. La
 * limpieza corre 30 segundos después de arrancar y luego cada 6 horas; no corre en pruebas automáticas ni con
 * ASISTENTE_TRABAJOS=off. Un fallo no detiene la API: queda en el log, sin secretos.
 */
function preparar(borrar: () => Promise<number> = async () => 0) {
  const casos = { retencion: { borrarVencidas: vi.fn(borrar) } };
  return { casos, trabajo: new RetencionAsistente(casos as unknown as CasosUsoAsistente) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('[Asistente][Core][Fast] Limpieza de conversaciones de más de 30 días (SRS §7)', () => {
  it('corre cada 6 horas', () => {
    expect(CADA_6_HORAS).toBe(21_600_000);
  });

  it('en la API: a los 30 segundos de arrancar y luego cada 6 horas; al apagar se detiene', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ASISTENTE_TRABAJOS', '');
    const { casos, trabajo } = preparar();
    trabajo.onModuleInit();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(casos.retencion.borrarVencidas).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(casos.retencion.borrarVencidas).toHaveBeenCalledTimes(1);
    expect(casos.retencion.borrarVencidas).toHaveBeenLastCalledWith(new Date('2026-12-03T10:00:30Z'));
    await vi.advanceTimersByTimeAsync(CADA_6_HORAS - 30_000);
    expect(casos.retencion.borrarVencidas).toHaveBeenCalledTimes(2);
    expect(casos.retencion.borrarVencidas).toHaveBeenLastCalledWith(new Date('2026-12-03T16:00:00Z'));
    trabajo.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(4 * CADA_6_HORAS);
    expect(casos.retencion.borrarVencidas).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['en las pruebas automáticas', 'test', ''],
    ['con ASISTENTE_TRABAJOS=off', 'production', 'off'],
  ])('no corre %s', async (_caso, nodeEnv, trabajos) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('ASISTENTE_TRABAJOS', trabajos);
    const { casos, trabajo } = preparar();
    trabajo.onModuleInit();
    await vi.advanceTimersByTimeAsync(2 * CADA_6_HORAS);
    expect(casos.retencion.borrarVencidas).not.toHaveBeenCalled();
    expect(() => trabajo.onModuleDestroy()).not.toThrow();
  });

  it('anota cuántas conversaciones borró solo si borró alguna', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await preparar(async () => 0).trabajo.ejecutar();
    expect(log).not.toHaveBeenCalled();
    await preparar(async () => 3).trabajo.ejecutar();
    expect(log).toHaveBeenCalledWith('Conversaciones del asistente borradas por antigüedad: 3');
  });

  it('si falla, no se cae: queda en el log sin secretos', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const fallida = preparar(async () => {
      throw new Error('sin conexión contrasena=secreta');
    });
    await expect(fallida.trabajo.ejecutar()).resolves.toBeUndefined();
    const mensaje = String(error.mock.calls[0]?.[0]);
    expect(mensaje).toContain('Falló la limpieza de conversaciones');
    expect(mensaje).not.toContain('secreta');
  });
});
