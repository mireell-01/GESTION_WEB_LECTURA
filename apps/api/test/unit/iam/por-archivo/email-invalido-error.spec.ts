import { describe, expect, it } from 'vitest';

import { EmailInvalidoError } from '../../../../src/modules/iam/domain/errors/email-invalido-error';

/** Nivel 1 — email-invalido-error.ts: error de validación que muestra el correo escrito. */
describe('[IAM][Menor][Fast] EmailInvalidoError', () => {
  it('incluye el valor escrito para que la persona lo corrija', () => {
    const error = new EmailInvalidoError('ana@colegio');
    expect(error.tipo).toBe('VALIDACION');
    expect(error.message).toBe('El correo electrónico no es válido: ana@colegio');
  });
});
