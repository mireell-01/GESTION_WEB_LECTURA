import { describe, expect, it } from 'vitest';

import { EnlaceInvalidoError, MotivoEnlaceInvalido } from '../../../../src/modules/iam/domain/errors/enlace-invalido-error';

/** Nivel 1 — enlace-invalido-error.ts: cada motivo tiene su mensaje para que la pantalla diga qué hacer (RF-002, RF-004). */
describe('[IAM][Menor][Fast] EnlaceInvalidoError: un mensaje por motivo', () => {
  it.each<[MotivoEnlaceInvalido, RegExp]>([
    ['VENCIDO', /venció\. Pide uno nuevo/],
    ['REEMPLAZADO', /reemplazado por uno más nuevo/],
    ['INVALIDO', /no es válido, ya fue usado o venció/],
  ])('%s', (motivo, mensaje) => {
    const error = new EnlaceInvalidoError(motivo);
    expect(error.message).toMatch(mensaje);
    expect(error.tipo).toBe('VALIDACION');
    expect(error.detalle).toEqual({ motivo });
  });

  it('sin motivo usa INVALIDO', () => {
    expect(new EnlaceInvalidoError().detalle).toEqual({ motivo: 'INVALIDO' });
  });
});
