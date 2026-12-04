import { describe, expect, it } from 'vitest';

import { crearEntorno } from '../dobles';

/**
 * Nivel 1 — emisor-sesiones.ts (RF-003, RF-009): abre la sesión guardando solo la huella del refresh token y entrega
 * el access token con la ruta inicial del rol.
 */
describe('[IAM][Core][Fast] EmisorSesiones (RF-003, RF-009)', () => {
  it('guarda la sesión con la huella del refresh token, no el token', async () => {
    const e = crearEntorno();
    const emitida = await e.emisor.abrir({ sujetoId: 'c-1', rol: 'FAMILIAR', mfa: false });
    const [sesion] = [...e.sesiones.filas.values()];
    expect(sesion!.hashRefreshToken).toBe(`huella(${emitida.refreshToken})`);
    expect(sesion!.hashRefreshToken).not.toBe(emitida.refreshToken);
  });

  it('el access token lleva sujeto, rol, MFA y el id de la sesión, y dura 15 minutos', async () => {
    const e = crearEntorno();
    const emitida = await e.emisor.abrir({ sujetoId: 'c-1', rol: 'DOCENTE', mfa: true });
    const datos = e.tokens.verificarAccessToken(emitida.accessToken);
    const [sesion] = [...e.sesiones.filas.values()];
    expect(datos).toEqual({ sub: 'c-1', rol: 'DOCENTE', mfa: true, sid: sesion!.id });
    expect(emitida.expiraEnMin).toBe(15);
  });

  it.each([
    ['ESTUDIANTE', false, '/estudiante'],
    ['FAMILIAR', false, '/familia'],
    ['EDITOR', false, '/backoffice'],
    ['EDITOR', true, '/backoffice/mfa'],
  ])('rol %s con requiereConfigurarMfa=%s aterriza en %s', async (rol, requiere, ruta) => {
    const e = crearEntorno();
    const emitida = await e.emisor.abrir({ sujetoId: 'x', rol, mfa: false, requiereConfigurarMfa: requiere });
    expect(emitida.rutaInicial).toBe(ruta);
    expect(emitida.requiereConfigurarMfa).toBe(requiere);
  });
});
