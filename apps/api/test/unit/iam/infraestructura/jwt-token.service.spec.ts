import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { JwtTokenService } from '../../../../src/modules/iam/infrastructure/crypto/jwt-token.service';

/** Nivel 1 — jwt-token.service.ts: access token HS256 de 15 min (RF-003) y tokens opacos con huella SHA-256. */
const SECRETO = 'secreto-de-pruebas-de-al-menos-32-caracteres!!';
const DATOS = { sub: 'cuenta-1', rol: 'DOCENTE', mfa: false, sid: 'sesion-1' };

describe('[IAM][Core][Slow] JwtTokenService (RF-003)', () => {
  const tokens = new JwtTokenService(SECRETO);

  afterEach(() => vi.useRealTimers());

  it('rechaza secretos cortos al construirse', () => {
    expect(() => new JwtTokenService('corto')).toThrow(/32 caracteres/);
  });

  it('firma y verifica el access token con sub, rol, mfa y sid', () => {
    const token = tokens.emitirAccessToken(DATOS);
    expect(tokens.verificarAccessToken(token)).toEqual(DATOS);
    const decodificado = jwt.decode(token) as jwt.JwtPayload;
    expect(decodificado.iss).toBe('lectoaventura');
    expect((decodificado.exp as number) - (decodificado.iat as number)).toBe(15 * 60);
  });

  it('rechaza tokens firmados con otro secreto, alterados o con alg "none"', () => {
    const ajeno = new JwtTokenService('otro-secreto-de-pruebas-de-32-caracteres-xx').emitirAccessToken(DATOS);
    expect(tokens.verificarAccessToken(ajeno)).toBeNull();

    const [cabecera, , firma] = tokens.emitirAccessToken(DATOS).split('.');
    const cuerpoAdmin = Buffer.from(JSON.stringify({ ...DATOS, rol: 'ADMIN_PLATAFORMA', iss: 'lectoaventura' })).toString('base64url');
    expect(tokens.verificarAccessToken(`${cabecera}.${cuerpoAdmin}.${firma}`)).toBeNull();

    const sinFirma = jwt.sign({ rol: 'ADMIN_PLATAFORMA', sid: 's', mfa: true }, '', { algorithm: 'none', subject: 'x', issuer: 'lectoaventura' });
    expect(tokens.verificarAccessToken(sinFirma)).toBeNull();
    expect(tokens.verificarAccessToken('no-es-un-jwt')).toBeNull();
  });

  it('el access token vence a los 15 minutos', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-15T15:00:00Z'));
    const token = tokens.emitirAccessToken(DATOS);
    vi.setSystemTime(new Date('2026-10-15T15:14:59Z'));
    expect(tokens.verificarAccessToken(token)).not.toBeNull();
    vi.setSystemTime(new Date('2026-10-15T15:15:01Z'));
    expect(tokens.verificarAccessToken(token)).toBeNull();
  });

  it('los tokens opacos son únicos y su huella es SHA-256 determinista', () => {
    const a = tokens.generarTokenOpaco();
    const b = tokens.generarTokenOpaco();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokens.huella(a)).toBe(tokens.huella(a));
    expect(tokens.huella(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});
