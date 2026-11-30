import { describe, expect, it } from 'vitest';

import { ValidarAccesoUseCase } from '../../../../src/modules/iam/application/use-cases/validar-acceso.use-case';
import { SesionInvalidaError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { crearEntorno } from '../dobles';

/**
 * Nivel 1 — validar-acceso.use-case.ts (RF-003, RF-010): cada petición comprueba el token y que su sesión siga viva.
 * Caja blanca: sin token · token falso · sesión de otro sujeto · revocada · inactiva · activa (y cuándo guarda actividad).
 */
async function preparar(rol = 'FAMILIAR') {
  const e = crearEntorno();
  const emitida = await e.emisor.abrir({ sujetoId: 'c-1', rol, mfa: false });
  const sesion = [...e.sesiones.filas.values()][0]!;
  return { e, token: emitida.accessToken, sesion, caso: new ValidarAccesoUseCase(e.sesiones, e.tokens, e.reloj.ahora) };
}

describe('[IAM][Core][Fast] ValidarAcceso (RF-003, RF-010)', () => {
  it('con un token válido devuelve quién es, con el rol de la sesión', async () => {
    const { token, sesion, caso } = await preparar();
    expect(await caso.ejecutar(token)).toEqual({ sub: 'c-1', rol: 'FAMILIAR', mfa: false, sid: sesion.id });
  });

  it.each([
    ['sin token', undefined],
    ['con un token que no es nuestro', 'token-falso'],
  ])('rechaza %s', async (_caso, token) => {
    const { caso } = await preparar();
    await expect(caso.ejecutar(token)).rejects.toBeInstanceOf(SesionInvalidaError);
  });

  it('rechaza un token cuya sesión pertenece a otra persona', async () => {
    const { e, sesion, caso } = await preparar();
    const ajeno = e.tokens.emitirAccessToken({ sub: 'otra', rol: 'FAMILIAR', mfa: false, sid: sesion.id });
    await expect(caso.ejecutar(ajeno)).rejects.toBeInstanceOf(SesionInvalidaError);
  });

  it('una sesión cerrada dice "Tu sesión se cerró."', async () => {
    const { e, token, sesion, caso } = await preparar();
    sesion.revocar(e.reloj.ahora());
    await expect(caso.ejecutar(token)).rejects.toThrow('Tu sesión se cerró.');
  });

  it('el niño se desconecta a los 10 min sin actividad (minuto 10 sí, 11 no)', async () => {
    const a = await preparar('ESTUDIANTE');
    a.e.reloj.avanzarMin(10);
    await expect(a.caso.ejecutar(a.token)).resolves.toBeTruthy();
    const b = await preparar('ESTUDIANTE');
    b.e.reloj.avanzarMin(11);
    await expect(b.caso.ejecutar(b.token)).rejects.toThrow(/por inactividad/);
  });

  it('solo guarda la actividad si pasó al menos un minuto desde la última', async () => {
    const { e, token, sesion, caso } = await preparar();
    const inicio = sesion.ultimaActividadEn;
    e.reloj.actual = new Date(inicio.getTime() + 59_000);
    await caso.ejecutar(token);
    expect(sesion.ultimaActividadEn).toEqual(inicio);
    e.reloj.actual = new Date(inicio.getTime() + 60_000);
    await caso.ejecutar(token);
    expect(sesion.ultimaActividadEn).toEqual(e.reloj.ahora());
  });
});
