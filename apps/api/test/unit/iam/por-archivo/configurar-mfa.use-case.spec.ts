import { beforeEach, describe, expect, it } from 'vitest';

import { ConfigurarMfaUseCase } from '../../../../src/modules/iam/application/use-cases/configurar-mfa.use-case';
import { IniciarMfaUseCase } from '../../../../src/modules/iam/application/use-cases/iniciar-mfa.use-case';
import { CodigoMfaInvalidoError, DatoInvalidoError, SesionInvalidaError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, Entorno } from '../dobles';

/**
 * Nivel 1 — configurar-mfa.use-case.ts (RF-011 paso 2): con el código correcto activa MFA y eleva la sesión.
 * Caja blanca: cuenta inexistente · sin QR generado · código incorrecto · sesión muerta · camino feliz.
 */
describe('[IAM][Core][Fast] ConfigurarMfa (RF-011)', () => {
  let e: Entorno;
  let caso: ConfigurarMfaUseCase;
  let cuentaId: string;
  let sesionId: string;

  beforeEach(async () => {
    e = crearEntorno();
    caso = new ConfigurarMfaUseCase(e.cuentas, e.sesiones, e.totp, e.tokens, e.emisor, e.bus, e.reloj.ahora);
    cuentaId = (await cuentaActiva(e, { rol: 'EDITOR' })).id;
    await e.emisor.abrir({ sujetoId: cuentaId, rol: 'EDITOR', mfa: false, requiereConfigurarMfa: true });
    sesionId = [...e.sesiones.filas.keys()][0] as string;
  });

  const iniciar = () => new IniciarMfaUseCase(e.cuentas, e.totp).ejecutar(cuentaId);

  it('con el código correcto activa MFA, marca la sesión y rota el refresh token', async () => {
    await iniciar();
    const hashAntes = e.sesiones.filas.get(sesionId)!.hashRefreshToken;
    const emitida = await caso.ejecutar({ cuentaId, sesionId, codigo: '123456' });

    expect((await e.cuentas.buscarPorId(cuentaId))!.mfaHabilitado).toBe(true);
    const sesion = e.sesiones.filas.get(sesionId)!;
    expect(sesion.mfa).toBe(true);
    expect(sesion.hashRefreshToken).not.toBe(hashAntes);
    expect(e.sesiones.refreshUsados.get(hashAntes)).toBe(sesionId);
    expect(emitida.rutaInicial).toBe('/backoffice');
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.MFA_CONFIGURADO]);
  });

  it('sin haber generado el QR, pide generarlo primero', async () => {
    await expect(caso.ejecutar({ cuentaId, sesionId, codigo: '123456' })).rejects.toBeInstanceOf(DatoInvalidoError);
  });

  it('con un código incorrecto no activa nada', async () => {
    await iniciar();
    await expect(caso.ejecutar({ cuentaId, sesionId, codigo: '000000' })).rejects.toBeInstanceOf(CodigoMfaInvalidoError);
    expect((await e.cuentas.buscarPorId(cuentaId))!.mfaHabilitado).toBe(false);
  });

  it('con la sesión cerrada, rechaza aunque el código sea correcto', async () => {
    await iniciar();
    e.sesiones.filas.get(sesionId)!.revocar(e.reloj.ahora());
    await expect(caso.ejecutar({ cuentaId, sesionId, codigo: '123456' })).rejects.toBeInstanceOf(SesionInvalidaError);
  });

  it('con una cuenta que no existe responde "no encontrado"', async () => {
    await expect(caso.ejecutar({ cuentaId: 'nadie', sesionId, codigo: '123456' })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
