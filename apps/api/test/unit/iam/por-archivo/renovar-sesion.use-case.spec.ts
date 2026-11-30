import { describe, expect, it } from 'vitest';

import { RenovarSesionUseCase } from '../../../../src/modules/iam/application/use-cases/renovar-sesion.use-case';
import { SesionInvalidaError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { crearEntorno } from '../dobles';

/**
 * Nivel 1 — renovar-sesion.use-case.ts (RF-003, ADR-005): rota el refresh token en cada uso; si alguien presenta uno
 * ya usado (posible robo), cierra la sesión. Caja blanca: sin token · desconocido · reutilizado · muerta · válida.
 */
async function preparar(rol = 'FAMILIAR', mfa = false) {
  const e = crearEntorno();
  const emitida = await e.emisor.abrir({ sujetoId: 'c-1', rol, mfa });
  const sesion = [...e.sesiones.filas.values()][0]!;
  return { e, sesion, refresh: emitida.refreshToken, caso: new RenovarSesionUseCase(e.sesiones, e.tokens, e.emisor, e.bus, e.reloj.ahora) };
}

describe('[IAM][Core][Fast] RenovarSesion (RF-003, ADR-005)', () => {
  it('entrega un refresh token nuevo y el anterior deja de servir', async () => {
    const { sesion, refresh, caso } = await preparar();
    const nueva = await caso.ejecutar(refresh);
    expect(nueva.refreshToken).not.toBe(refresh);
    expect(sesion.hashRefreshToken).toBe(`huella(${nueva.refreshToken})`);
    expect(nueva.rutaInicial).toBe('/familia');
  });

  it('presentar un refresh token ya usado cierra la sesión y lo anota en la auditoría', async () => {
    const { e, sesion, refresh, caso } = await preparar();
    await caso.ejecutar(refresh);
    await expect(caso.ejecutar(refresh)).rejects.toBeInstanceOf(SesionInvalidaError);
    expect(sesion.revocadaEn).toEqual(e.reloj.ahora());
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.REUTILIZACION_REFRESH]);
  });

  it('una segunda reutilización no vuelve a avisar (la sesión ya estaba cerrada)', async () => {
    const { e, refresh, caso } = await preparar();
    await caso.ejecutar(refresh);
    await caso.ejecutar(refresh).catch(() => undefined);
    await caso.ejecutar(refresh).catch(() => undefined);
    expect(e.bus.publicados).toHaveLength(1);
  });

  it('sin token o con uno desconocido responde "sesión inválida" sin avisar', async () => {
    const { e, caso } = await preparar();
    await expect(caso.ejecutar(undefined)).rejects.toBeInstanceOf(SesionInvalidaError);
    await expect(caso.ejecutar('desconocido')).rejects.toBeInstanceOf(SesionInvalidaError);
    expect(e.bus.publicados).toHaveLength(0);
  });

  it('una sesión vencida por inactividad no se renueva', async () => {
    const { e, refresh, caso } = await preparar('ESTUDIANTE');
    e.reloj.avanzarMin(11);
    await expect(caso.ejecutar(refresh)).rejects.toBeInstanceOf(SesionInvalidaError);
  });

  it.each([
    ['EDITOR sin MFA', 'EDITOR', false, true],
    ['EDITOR con MFA', 'EDITOR', true, false],
    ['DOCENTE sin MFA', 'DOCENTE', false, false],
  ])('%s → debe configurar MFA: %s', async (_caso, rol, mfa, requiere) => {
    const { refresh, caso } = await preparar(rol, mfa);
    expect((await caso.ejecutar(refresh)).requiereConfigurarMfa).toBe(requiere);
  });
});
