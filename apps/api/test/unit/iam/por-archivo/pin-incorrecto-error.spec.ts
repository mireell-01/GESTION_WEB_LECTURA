import { describe, expect, it } from 'vitest';

import { PinIncorrectoError } from '../../../../src/modules/iam/domain/errors/pin-incorrecto-error';

/** Nivel 1 — pin-incorrecto-error.ts: 401 con los intentos que le quedan al niño (si se conocen). */
describe('[IAM][Core][Fast] PinIncorrectoError', () => {
  it('con intentos restantes los incluye en el detalle', () => {
    const error = new PinIncorrectoError(3);
    expect(error.tipo).toBe('NO_AUTENTICADO');
    expect(error.detalle).toEqual({ intentosRestantes: 3 });
  });

  it('con 0 intentos también los informa (valor límite)', () => {
    expect(new PinIncorrectoError(0).detalle).toEqual({ intentosRestantes: 0 });
  });

  it('sin intentos conocidos no agrega detalle', () => {
    expect(new PinIncorrectoError().detalle).toBeUndefined();
  });
});
