import { afterEach, describe, expect, it, vi } from 'vitest';

import { crearEvento } from '../../../src/modules/shared-kernel/domain/events/domain-event';

/**
 * Nivel 1 — domain-event.ts: la forma común de todo evento de dominio (nombre, agregado, momento y datos). El momento
 * se puede fijar (las pruebas y los casos de uso usan su reloj) o es «ahora».
 */
afterEach(() => {
  vi.useRealTimers();
});

describe('[Compartido][Menor][Fast] Eventos de dominio', () => {
  it('arma el evento con lo que recibe', () => {
    const cuando = new Date('2026-10-20T15:00:00Z');
    expect(crearEvento('lectura.SesionLecturaFinalizada', 's-1', { estudianteId: 'e-1' }, cuando)).toEqual({
      nombreEvento: 'lectura.SesionLecturaFinalizada', agregadoId: 's-1', ocurreEn: cuando, datos: { estudianteId: 'e-1' },
    });
  });

  it('sin momento, ocurre ahora', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    expect(crearEvento('x.Algo', 'a-1', {}).ocurreEn).toEqual(new Date('2026-12-01T12:00:00Z'));
  });
});
