import { describe, expect, it } from 'vitest';

import { PoliticaSesion } from '../../../../src/modules/iam/domain/services/politica-sesion';

/** Nivel 1 — politica-sesion.ts (RF-003, RF-010, ADR-005): cuánto dura cada sesión. */
const T0 = new Date('2026-10-15T15:00:00Z');

describe('[IAM][Core][Fast] PoliticaSesion: tiempos de vida (RF-003, RF-010)', () => {
  it('el token de acceso dura 15 minutos', () => {
    expect(PoliticaSesion.ACCESS_TOKEN_MIN).toBe(15);
  });

  it('el niño se desconecta a los 10 minutos sin actividad; el adulto, a los 30', () => {
    expect(PoliticaSesion.ventanaInactividadMin(true)).toBe(10);
    expect(PoliticaSesion.ventanaInactividadMin(false)).toBe(30);
    expect(PoliticaSesion.expiracionPorInactividad(T0, true)).toEqual(new Date('2026-10-15T15:10:00Z'));
    expect(PoliticaSesion.expiracionPorInactividad(T0, false)).toEqual(new Date('2026-10-15T15:30:00Z'));
  });

  it('la sesión del niño tiene un tope absoluto de 8 horas; la del adulto no', () => {
    expect(PoliticaSesion.expiracionAbsoluta(T0, true)).toEqual(new Date('2026-10-15T23:00:00Z'));
    expect(PoliticaSesion.expiracionAbsoluta(T0, false)).toBeNull();
  });
});
