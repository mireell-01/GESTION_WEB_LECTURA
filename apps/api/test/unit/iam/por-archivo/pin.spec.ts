import { describe, expect, it } from 'vitest';

import { PinInvalidoError } from '../../../../src/modules/iam/domain/errors/pin-invalido-error';
import { Pin } from '../../../../src/modules/iam/domain/value-objects/pin';

/**
 * Nivel 1 — pin.ts: 4 dígitos, sin PIN triviales ni el año de nacimiento (R-10: PIN adivinado entre compañeros).
 * Clases de equivalencia: formato inválido · trivial · año del niño · válido.
 */
describe('[IAM][Core][Fast] Pin: formato y PIN fáciles de adivinar', () => {
  it.each(['', '123', '12345', 'abcd', '12a4', ' 258', '25 8'])('rechaza el formato "%s"', (valor) => {
    expect(() => Pin.de(valor)).toThrow('exactamente 4 números');
  });

  it.each(['0000', '1111', '5555', '9999', '1234', '4321'])('rechaza el PIN trivial %s', (valor) => {
    expect(() => Pin.de(valor)).toThrow(PinInvalidoError);
    expect(() => Pin.de(valor)).toThrow('muy fácil de adivinar');
  });

  it('rechaza el año de nacimiento del niño, pero ese mismo número sirve para otro niño', () => {
    expect(() => Pin.de('2018', 2018)).toThrow('muy fácil de adivinar');
    expect(Pin.de('2018', 2017).value).toBe('2018');
    expect(Pin.de('2018').value).toBe('2018');
  });

  it.each(['2580', '0001', '9998', '1235', '4320'])('acepta %s (vecino de un trivial, pero no trivial)', (valor) => {
    expect(Pin.de(valor).value).toBe(valor);
  });
});
