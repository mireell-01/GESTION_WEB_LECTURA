import { describe, expect, it } from 'vitest';

import { PinInvalidoError } from '../../../../src/modules/iam/domain/errors/pin-invalido-error';

/** Nivel 1 — pin-invalido-error.ts: el adulto eligió un PIN que no cumple las reglas (400). */
describe('[IAM][Menor][Fast] PinInvalidoError', () => {
  it('es de validación y conserva el motivo', () => {
    const error = new PinInvalidoError('Ese PIN es muy fácil de adivinar; elige otro');
    expect(error.tipo).toBe('VALIDACION');
    expect(error.message).toBe('Ese PIN es muy fácil de adivinar; elige otro');
  });
});
