import { describe, expect, it } from 'vitest';

import { ConsentimientoRequeridoError } from '../../../../src/modules/iam/domain/errors/consentimiento-requerido-error';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — consentimiento-requerido-error.ts: sin consentimiento vigente no se crea el perfil del niño. */
describe('[IAM][Core][Fast] ConsentimientoRequeridoError', () => {
  it('es un conflicto (409) que explica que falta el consentimiento del adulto', () => {
    const error = new ConsentimientoRequeridoError();
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect(error.tipo).toBe('CONFLICTO');
    expect(error.name).toBe('ConsentimientoRequeridoError');
    expect(error.message).toMatch(/consentimiento vigente del adulto responsable/);
  });
});
