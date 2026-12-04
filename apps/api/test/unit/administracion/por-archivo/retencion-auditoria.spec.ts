import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CasosUsoAdministracion } from '../../../../src/modules/administracion/application/casos-uso-administracion';
import { CADA_DIA, RetencionAuditoria } from '../../../../src/modules/administracion/infrastructure/retencion-auditoria';

/**
 * Nivel 1 — retencion-auditoria.ts (RF-077): la limpieza de la auditoría de más de 2 años corre un minuto después de
 * arrancar y luego una vez al día; no corre en pruebas automáticas ni con ADMINISTRACION_TRABAJOS=off. Un fallo no
 * detiene la API: queda en el log, sin secretos.
 */
function preparar(depurar: () => Promise<number> = async () => 0) {
  const casos = { auditoria: { depurar: vi.fn(depurar) } };
  return { casos, trabajo: new RetencionAuditoria(casos as unknown as CasosUsoAdministracion) };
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

describe('[Administracion][Core][Fast] Limpieza diaria de la auditoría (RF-077)', () => {
  it('corre una vez al día', () => {
    expect(CADA_DIA).toBe(86_400_000);
  });

  it('en la API: al minuto de arrancar y luego cada día, con la fecha de ese momento; al apagar se detiene', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMINISTRACION_TRABAJOS', '');
    const { casos, trabajo } = preparar();
    trabajo.onModuleInit();
    await vi.advanceTimersByTimeAsync(59_999);
    expect(casos.auditoria.depurar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(casos.auditoria.depurar).toHaveBeenCalledTimes(1);
    expect(casos.auditoria.depurar).toHaveBeenLastCalledWith(new Date('2026-12-03T10:01:00Z'));
    await vi.advanceTimersByTimeAsync(CADA_DIA - 60_000);
    expect(casos.auditoria.depurar).toHaveBeenCalledTimes(2);
    trabajo.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(3 * CADA_DIA);
    expect(casos.auditoria.depurar).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['en las pruebas automáticas', 'test', ''],
    ['con ADMINISTRACION_TRABAJOS=off', 'production', 'off'],
  ])('no corre %s', async (_caso, nodeEnv, trabajos) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('ADMINISTRACION_TRABAJOS', trabajos);
    const { casos, trabajo } = preparar();
    trabajo.onModuleInit();
    await vi.advanceTimersByTimeAsync(2 * CADA_DIA);
    expect(casos.auditoria.depurar).not.toHaveBeenCalled();
    expect(() => trabajo.onModuleDestroy()).not.toThrow();
  });

  it('anota cuántos registros borró solo si borró alguno', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    await preparar(async () => 0).trabajo.ejecutar();
    expect(log).not.toHaveBeenCalled();
    await preparar(async () => 12).trabajo.ejecutar();
    expect(log).toHaveBeenCalledWith('Registros de auditoría borrados por antigüedad (más de 2 años): 12');
  });

  it('si falla, no se cae: queda en el log sin secretos', async () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await expect(preparar(async () => { throw new Error('sin conexión contrasena=secreta'); }).trabajo.ejecutar()).resolves.toBeUndefined();
    const mensaje = String(error.mock.calls[0]?.[0]);
    expect(mensaje).toContain('Falló la limpieza de la auditoría');
    expect(mensaje).not.toContain('secreta');
  });
});
