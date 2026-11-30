import { describe, expect, it } from 'vitest';

import { PerfilBloqueadoError } from '../../../../src/modules/iam/domain/errors/perfil-bloqueado-error';

/** Nivel 1 — perfil-bloqueado-error.ts (RN-03): perfil bloqueado tras 5 PIN incorrectos. */
describe('[IAM][Core][Fast] PerfilBloqueadoError (RN-03)', () => {
  it('es 423 y dice hasta cuándo dura el bloqueo', () => {
    const hasta = new Date('2026-10-15T15:15:00Z');
    const error = new PerfilBloqueadoError(hasta);
    expect(error.tipo).toBe('BLOQUEADO');
    expect(error.desbloqueaEn).toBe(hasta);
    expect(error.detalle).toEqual({ desbloqueaEn: '2026-10-15T15:15:00.000Z' });
    expect(error.message).toMatch(/Pide ayuda a un adulto/);
  });
});
