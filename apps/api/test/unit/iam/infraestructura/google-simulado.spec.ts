import { createPublicKey, verify } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { EMISOR_SIMULADO, GoogleSimulado } from '../../../../src/modules/iam/infrastructure/google/google-simulado';
import { retoPkce } from '../../../../src/modules/iam/infrastructure/google/oidc-google';

/**
 * Nivel 1 — google-simulado.ts: el "Google de prueba" (solo fuera de producción y con una web local). Imita a un
 * proveedor OpenID Connect: el código vale una vez, 5 minutos, con las credenciales del cliente y el verificador PKCE;
 * el ID token va firmado con RS256 y se comprueba con sus llaves públicas.
 */
const VUELTA = 'http://localhost:3002/api/v1/auth/google/callback';
const VERIFICADOR = 'verificador-pkce-de-43-caracteres-o-mas-aaaaaa';

function preparar() {
  let ahora = new Date('2026-11-13T15:00:00Z');
  const simulado = new GoogleSimulado(VUELTA, () => ahora);
  const autorizar = (cambios: Record<string, string | undefined> = {}) =>
    simulado.autorizar({
      clientId: simulado.clientId, redirectUri: VUELTA, state: 'estado-1', nonce: 'nonce-1', codeChallenge: retoPkce(VERIFICADOR), email: 'Ana@Gmail.com', ...cambios,
    });
  const codigo = (cambios: Record<string, string | undefined> = {}) => new URL(autorizar(cambios)).searchParams.get('code') as string;
  const canjear = (code: string, cambios: Record<string, string | undefined> = {}) =>
    simulado.canjear({ code, clientId: simulado.clientId, clientSecret: simulado.clientSecret, redirectUri: VUELTA, codeVerifier: VERIFICADOR, ...cambios });
  return { simulado, autorizar, codigo, canjear, avanzarMin: (m: number) => (ahora = new Date(ahora.getTime() + m * 60_000)) };
}

const partes = (idToken: string) => {
  const [cabecera, cuerpo, firma] = idToken.split('.') as [string, string, string];
  const leer = (b: string) => JSON.parse(Buffer.from(b, 'base64url').toString()) as Record<string, unknown>;
  return { cabecera: leer(cabecera), reclamos: leer(cuerpo), datos: `${cabecera}.${cuerpo}`, firma: Buffer.from(firma, 'base64url') };
};

describe('[IAM][Core][Fast] Google de prueba (GoogleSimulado)', () => {
  it('pide state, nonce y el reto PKCE; y solo el cliente y la vuelta propios', () => {
    const { autorizar } = preparar();
    for (const falta of ['state', 'nonce', 'codeChallenge']) expect(() => autorizar({ [falta]: undefined }), falta).toThrow(/Faltan/);
    expect(() => autorizar({ clientId: 'otro-cliente' })).toThrow(/desconocidos/);
    expect(() => autorizar({ redirectUri: 'http://localhost:3002/otra' })).toThrow(/desconocidos/);
  });

  it('vuelve a nuestra dirección con el código y el mismo state', () => {
    const url = new URL(preparar().autorizar());
    expect(`${url.origin}${url.pathname}`).toBe(VUELTA);
    expect(url.searchParams.get('state')).toBe('estado-1');
    expect(url.searchParams.get('code')).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });

  it('el ID token trae emisor, audiencia, nonce, correo en minúsculas verificado y vence en 1 hora', () => {
    const { simulado, codigo, canjear } = preparar();
    const { cabecera, reclamos } = partes(canjear(codigo()).id_token);
    expect(cabecera).toMatchObject({ alg: 'RS256', typ: 'JWT' });
    expect(reclamos).toMatchObject({ iss: EMISOR_SIMULADO, aud: simulado.clientId, email: 'ana@gmail.com', email_verified: true, name: 'ana', nonce: 'nonce-1' });
    expect((reclamos['exp'] as number) - (reclamos['iat'] as number)).toBe(3600);
  });

  it('la misma persona tiene siempre el mismo sub (no depende de mayúsculas)', () => {
    const { codigo, canjear } = preparar();
    const sub = (email: string) => partes(canjear(codigo({ email })).id_token).reclamos['sub'];
    expect(sub('ana@gmail.com')).toBe(sub('ANA@gmail.com'));
    expect(sub('ana@gmail.com')).not.toBe(sub('luis@gmail.com'));
  });

  it('la firma se comprueba con la llave pública que publica (JWKS) y con ninguna otra cosa', () => {
    const { simulado, codigo, canjear } = preparar();
    const { cabecera, datos, firma } = partes(canjear(codigo()).id_token);
    const [jwk] = simulado.jwks().keys;
    expect(jwk).toMatchObject({ kid: cabecera['kid'], alg: 'RS256', use: 'sig', kty: 'RSA' });
    expect(jwk).not.toHaveProperty('d');
    const llave = createPublicKey({ key: jwk as never, format: 'jwk' });
    expect(verify('RSA-SHA256', Buffer.from(datos), llave, firma)).toBe(true);
    expect(verify('RSA-SHA256', Buffer.from(`${datos}x`), llave, firma)).toBe(false);
  });

  it('el código sirve una sola vez, aunque el primer intento falle', () => {
    const { codigo, canjear } = preparar();
    const c = codigo();
    expect(() => canjear(c, { codeVerifier: 'otro-verificador-de-43-caracteres-aaaaaaaaa' })).toThrow(/PKCE/);
    expect(() => canjear(c)).toThrow(/inválido o vencido/);
  });

  it('pide el secreto del cliente y la misma vuelta', () => {
    const { codigo, canjear } = preparar();
    expect(() => canjear(codigo(), { clientSecret: 'adivinado' })).toThrow(/Credenciales/);
    expect(() => canjear(codigo(), { redirectUri: 'http://localhost:3002/otra' })).toThrow(/Credenciales/);
  });

  it('el código vence a los 5 minutos (valor límite)', () => {
    const p = preparar();
    const justo = p.codigo();
    const tarde = p.codigo();
    p.avanzarMin(5);
    expect(() => p.canjear(justo)).not.toThrow();
    p.avanzarMin(0.001);
    expect(() => p.canjear(tarde)).toThrow(/vencido/);
  });

  it('por "red": /jwks y /token responden; un error es 400 invalid_grant y otra ruta, 404', async () => {
    const { simulado, codigo } = preparar();
    expect((await (await simulado.pedir(`${EMISOR_SIMULADO}/jwks`)).json()).keys).toHaveLength(1);
    const cuerpo = (code: string) =>
      new URLSearchParams({ code, client_id: simulado.clientId, client_secret: simulado.clientSecret, redirect_uri: VUELTA, code_verifier: VERIFICADOR }).toString();
    const ok = await simulado.pedir(`${EMISOR_SIMULADO}/token`, { method: 'POST', body: cuerpo(codigo()) });
    expect(ok.status).toBe(200);
    expect((await ok.json()).id_token.split('.')).toHaveLength(3);
    const mal = await simulado.pedir(`${EMISOR_SIMULADO}/token`, { method: 'POST', body: cuerpo('codigo-inventado') });
    expect(mal.status).toBe(400);
    expect(await mal.json()).toEqual({ error: 'invalid_grant' });
    expect((await simulado.pedir(`${EMISOR_SIMULADO}/otra`)).status).toBe(404);
  });
});
