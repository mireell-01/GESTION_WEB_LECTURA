import { describe, expect, it } from 'vitest';

import { DatoAsignacionInvalidoError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { FechaLima } from '../../../../src/modules/escuela/domain/value-objects/fecha-lima';

/**
 * Nivel 1 — escuela/domain/value-objects/fecha-lima.ts: fechas de entrega en hora de Lima (UTC−5).
 * Valores límite: medianoche de Lima (05:00 UTC) y fechas imposibles como el 31 de febrero.
 */
describe('[Escuela][Core][Fast] FechaLima: fechas de entrega en hora de Lima', () => {
  it('lee AAAA-MM-DD y rechaza otros formatos o fechas imposibles', () => {
    expect(FechaLima.de(' 2026-10-15 ').value).toBe('2026-10-15');
    for (const malo of ['15/10/2026', '2026-1-5', '2026-02-31', '2026-13-01', '', 'mañana']) {
      expect(() => FechaLima.de(malo)).toThrow(DatoAsignacionInvalidoError);
    }
    expect(FechaLima.de('2028-02-29').value).toBe('2028-02-29');
  });

  it('"hoy" depende de la hora de Lima: a las 04:59 UTC todavía es el día anterior', () => {
    expect(FechaLima.hoy(new Date('2026-10-16T04:59:59Z')).value).toBe('2026-10-15');
    expect(FechaLima.hoy(new Date('2026-10-16T05:00:00Z')).value).toBe('2026-10-16');
  });

  it('el día empieza a las 00:00 y termina a las 23:59:59.999 de Lima', () => {
    const dia = FechaLima.de('2026-10-15');
    expect(dia.inicio.toISOString()).toBe('2026-10-15T05:00:00.000Z');
    expect(dia.fin.toISOString()).toBe('2026-10-16T04:59:59.999Z');
  });

  it('suma días (también cruzando el fin de mes) y compara fechas', () => {
    expect(FechaLima.de('2026-10-30').sumarDias(3).value).toBe('2026-11-02');
    expect(FechaLima.de('2026-10-15').sumarDias(-1).value).toBe('2026-10-14');
    expect(FechaLima.de('2026-10-14').esAnteriorA(FechaLima.de('2026-10-15'))).toBe(true);
    expect(FechaLima.de('2026-10-15').esAnteriorA(FechaLima.de('2026-10-15'))).toBe(false);
  });
});
