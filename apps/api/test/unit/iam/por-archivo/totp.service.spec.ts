import { authenticator } from 'otplib';
import { describe, expect, it } from 'vitest';

import type { TotpService } from '../../../../src/modules/iam/application/ports/totp.service';
import { OtplibTotpService } from '../../../../src/modules/iam/infrastructure/crypto/otplib-totp.service';
import { TotpFalso } from '../dobles';

/**
 * Nivel 1 — ports/totp.service.ts: contrato del puerto TotpService (RF-011). Lo cumplen otplib y el doble de las
 * pruebas: hay secreto, la URL para el código QR lleva el emisor, el correo y el secreto, y solo vale el código actual
 * de 6 números.
 */
function contratoTotp(nombre: string, crear: () => TotpService, codigoValido: (secreto: string) => string) {
  describe(`${nombre}`, () => {
    const totp = crear();

    it('genera un secreto y la URL otpauth con LectoAventura, el correo y ese secreto', () => {
      const secreto = totp.generarSecreto();
      expect(secreto.length).toBeGreaterThan(0);
      const url = totp.urlConfiguracion('ana@lectoaventura.test', secreto);
      expect(url.startsWith('otpauth://totp/LectoAventura:')).toBe(true);
      expect(decodeURIComponent(url)).toContain('ana@lectoaventura.test');
      expect(url).toContain(`secret=${secreto}`);
    });

    it('acepta el código vigente y rechaza otros o con formato inválido', () => {
      const secreto = totp.generarSecreto();
      const bueno = codigoValido(secreto);
      expect(totp.verificar(secreto, bueno)).toBe(true);
      const otro = String((Number(bueno) + 500_000) % 1_000_000).padStart(6, '0');
      expect(totp.verificar(secreto, otro)).toBe(false);
      for (const malo of ['', '12345', '1234567', 'abcdef']) expect(totp.verificar(secreto, malo), malo).toBe(false);
    });
  });
}

describe('[IAM][Core][Fast] Contrato de TotpService', () => {
  contratoTotp('OtplibTotpService (real)', () => new OtplibTotpService(), (s) => authenticator.generate(s));
  contratoTotp('TotpFalso (doble)', () => new TotpFalso(), () => '123456');
});
