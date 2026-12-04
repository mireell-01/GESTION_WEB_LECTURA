import { describe, expect, it } from 'vitest';

import { ContrasenaInvalidaError } from '../../../../src/modules/iam/domain/errors/contrasena-invalida-error';

/** Nivel 1 — contrasena-invalida-error.ts: error de validación (400) con el motivo recibido. */
describe('[IAM][Menor][Fast] ContrasenaInvalidaError', () => {
  it('lleva el motivo tal cual y es de validación', () => {
    const error = new ContrasenaInvalidaError('Muy corta');
    expect(error.message).toBe('Muy corta');
    expect(error.tipo).toBe('VALIDACION');
    expect(error.detalle).toBeUndefined();
  });
});
