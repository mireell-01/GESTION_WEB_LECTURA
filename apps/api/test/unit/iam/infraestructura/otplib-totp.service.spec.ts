import { authenticator } from 'otplib';
import { describe, expect, it } from 'vitest';

import { OtplibTotpService } from '../../../../src/modules/iam/infrastructure/crypto/otplib-totp.service';

/** Nivel 1 — otplib-totp.service.ts: códigos de 6 números de la app autenticadora (RF-011, RFC 6238). */
describe('[IAM][Core][Fast] OtplibTotpService (RF-011)', () => {
  const totp = new OtplibTotpService();

  it('acepta el código actual de la app autenticadora y rechaza otros', () => {
    const secreto = totp.generarSecreto();
    expect(totp.verificar(secreto, authenticator.generate(secreto))).toBe(true);
    expect(totp.verificar(secreto, '000000')).toBe(false);
    expect(totp.verificar(secreto, '12345')).toBe(false);
    expect(totp.verificar(secreto, 'abcdef')).toBe(false);
  });

  it('genera la URL otpauth con el emisor LectoAventura', () => {
    expect(totp.urlConfiguracion('ana@lectoaventura.test', 'JBSWY3DPEHPK3PXP')).toMatch(
      /^otpauth:\/\/totp\/LectoAventura:ana%40lectoaventura\.test\?secret=JBSWY3DPEHPK3PXP/,
    );
  });
});
