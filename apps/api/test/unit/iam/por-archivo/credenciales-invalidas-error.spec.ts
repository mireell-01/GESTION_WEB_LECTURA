import { describe, expect, it } from 'vitest';

import { CredencialesInvalidasError } from '../../../../src/modules/iam/domain/errors/credenciales-invalidas-error';

/** Nivel 1 — credenciales-invalidas-error.ts: el mismo mensaje si falla el correo o la contraseña (no revela cuál). */
describe('[IAM][Core][Fast] CredencialesInvalidasError', () => {
  it('es 401 y no dice si el correo existe', () => {
    const error = new CredencialesInvalidasError();
    expect(error.tipo).toBe('NO_AUTENTICADO');
    expect(error.message).toBe('Correo o contraseña incorrectos');
  });
});
