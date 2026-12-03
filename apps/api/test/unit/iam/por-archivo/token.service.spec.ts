import { describe, expect, it } from 'vitest';

import type { TokenService } from '../../../../src/modules/iam/application/ports/token.service';
import { JwtTokenService } from '../../../../src/modules/iam/infrastructure/crypto/jwt-token.service';
import { TokensFalsos } from '../dobles';

/**
 * Nivel 1 — ports/token.service.ts: contrato del puerto TokenService (RF-003). Lo cumplen el JWT real y el doble de
 * las pruebas: el access token devuelve sus mismos datos, lo ajeno no valida, los tokens opacos no se repiten y su
 * huella es determinista y distinta del token (solo la huella se guarda).
 */
const DATOS = { sub: 'cuenta-1', rol: 'FAMILIAR', mfa: true, sid: 'sesion-1' };

function contratoTokens(nombre: string, crear: () => TokenService) {
  describe(`${nombre}`, () => {
    const tokens = crear();

    it('el access token se verifica con los mismos datos con que se emitió', () => {
      expect(tokens.verificarAccessToken(tokens.emitirAccessToken(DATOS))).toEqual(DATOS);
    });

    it('un texto cualquiera no es un access token válido', () => {
      expect(tokens.verificarAccessToken('basura')).toBeNull();
      expect(tokens.verificarAccessToken('')).toBeNull();
    });

    it('los tokens opacos no se repiten y su huella es estable, distinta del token y distinta entre tokens', () => {
      const a = tokens.generarTokenOpaco();
      const b = tokens.generarTokenOpaco();
      expect(a).not.toBe(b);
      expect(tokens.huella(a)).toBe(tokens.huella(a));
      expect(tokens.huella(a)).not.toBe(a);
      expect(tokens.huella(a)).not.toBe(tokens.huella(b));
    });
  });
}

describe('[IAM][Core][Fast] Contrato de TokenService', () => {
  contratoTokens('JwtTokenService (real)', () => new JwtTokenService('secreto-de-pruebas-de-al-menos-32-caracteres!!'));
  contratoTokens('TokensFalsos (doble)', () => new TokensFalsos());
});
