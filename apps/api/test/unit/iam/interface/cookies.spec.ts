import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SesionEmitida } from '../../../../src/modules/iam/application/dto/iam.dto';
import { borrarCookieRefresh, COOKIE_REFRESH, leerCookie, responderSesion } from '../../../../src/modules/iam/interface/http/cookies';

/**
 * Nivel 1 — cookies.ts: la cookie del refresh token (RF-003, ADR-005). JavaScript no la puede leer (httpOnly), no
 * viaja a otros sitios (SameSite=Strict), solo va a las rutas de sesión y el refresh token nunca sale en el cuerpo.
 * En la tablet compartida del estudiante es de sesión: se borra al cerrar el navegador (R-02).
 */
const req = (cookie?: string) => ({ headers: cookie === undefined ? {} : { cookie } }) as unknown as Request;
const res = () => ({ cookie: vi.fn(), clearCookie: vi.fn() });
const sesion = (rol: string): SesionEmitida => ({
  accessToken: 'access', refreshToken: 'refresh-secreto', expiraEnMin: 15, rol, rutaInicial: '/inicio', requiereConfigurarMfa: false,
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('[IAM][Core][Fast] Cookie del refresh token', () => {
  it('lee la cookie pedida entre varias, decodificada y aunque su valor tenga "="', () => {
    expect(leerCookie(req('tema=claro; la_refresh=abc%2B123%3D%3D; otra=1'), COOKIE_REFRESH)).toBe('abc+123==');
    expect(leerCookie(req('la_refresh=a=b=c'), COOKIE_REFRESH)).toBe('a=b=c');
  });

  it('sin cabecera, o sin esa cookie exacta, no hay valor', () => {
    expect(leerCookie(req(), COOKIE_REFRESH)).toBeUndefined();
    expect(leerCookie(req(''), COOKIE_REFRESH)).toBeUndefined();
    expect(leerCookie(req('la_refresh2=x; xla_refresh=y'), COOKIE_REFRESH)).toBeUndefined();
  });

  it('el refresh token del adulto va en una cookie httpOnly, Strict, de 7 días y solo para /api/v1/auth', () => {
    const r = res();
    const cuerpo = responderSesion(r as unknown as Response, sesion('DOCENTE'));
    expect(r.cookie).toHaveBeenCalledWith('la_refresh', 'refresh-secreto', {
      httpOnly: true, sameSite: 'strict', secure: false, path: '/api/v1/auth', maxAge: 7 * 86_400_000,
    });
    expect(cuerpo).toEqual({ accessToken: 'access', expiraEnMin: 15, rol: 'DOCENTE', rutaInicial: '/inicio', requiereConfigurarMfa: false });
    expect(JSON.stringify(cuerpo)).not.toContain('refresh-secreto');
  });

  it('la del estudiante es de sesión (sin maxAge): se borra al cerrar el navegador de la tablet', () => {
    const r = res();
    responderSesion(r as unknown as Response, sesion('ESTUDIANTE'));
    expect(r.cookie.mock.calls[0]?.[2]).toMatchObject({ maxAge: undefined, httpOnly: true });
  });

  it('en producción solo viaja por HTTPS (secure)', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const r = res();
    responderSesion(r as unknown as Response, sesion('FAMILIAR'));
    expect(r.cookie.mock.calls[0]?.[2]).toMatchObject({ secure: true });
  });

  it('se borra con la misma ruta y banderas con que se creó', () => {
    const r = res();
    borrarCookieRefresh(r as unknown as Response);
    expect(r.clearCookie).toHaveBeenCalledWith('la_refresh', { path: '/api/v1/auth', httpOnly: true, sameSite: 'strict' });
  });
});
