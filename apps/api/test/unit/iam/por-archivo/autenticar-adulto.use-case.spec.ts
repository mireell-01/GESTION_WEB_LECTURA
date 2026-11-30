import { describe, expect, it } from 'vitest';

import { AutenticarAdultoUseCase } from '../../../../src/modules/iam/application/use-cases/autenticar-adulto.use-case';
import { CredencialesInvalidasError } from '../../../../src/modules/iam/domain/errors/credenciales-invalidas-error';
import {
  CodigoMfaInvalidoError,
  CodigoMfaRequeridoError,
  CuentaNoVerificadaError,
  CuentaSuspendidaError,
} from '../../../../src/modules/iam/domain/errors/errores-iam';
import { crearEntorno, cuentaActiva } from '../dobles';

/**
 * Nivel 1 — autenticar-adulto.use-case.ts (RF-003, RF-011). Caja blanca, en el orden del código:
 * credenciales · suspendida · sin verificar · MFA activo (falta código / incorrecto / correcto) · sin MFA (¿obligatorio?).
 */
const CLAVE = 'Lectura-Segura-2026';

function preparar() {
  const e = crearEntorno();
  return { e, caso: new AutenticarAdultoUseCase(e.cuentas, e.hash, e.totp, e.emisor) };
}

describe('[IAM][Core][Fast] AutenticarAdulto (RF-003, RF-011)', () => {
  it('con correo (sin importar mayúsculas) y contraseña correctos abre la sesión en su panel', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'ana@lectoaventura.test', rol: 'DOCENTE' });
    const s = await caso.ejecutar({ email: '  ANA@lectoaventura.test ', contrasena: CLAVE });
    expect(s.rutaInicial).toBe('/docente');
    expect(s.requiereConfigurarMfa).toBe(false);
  });

  it('contraseña equivocada o correo inexistente dan el mismo error (no revela si el correo existe)', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'ana@lectoaventura.test' });
    await expect(caso.ejecutar({ email: 'ana@lectoaventura.test', contrasena: 'otra-clave-123' })).rejects.toBeInstanceOf(CredencialesInvalidasError);
    await expect(caso.ejecutar({ email: 'nadie@lectoaventura.test', contrasena: CLAVE })).rejects.toBeInstanceOf(CredencialesInvalidasError);
  });

  it('una cuenta suspendida no entra aunque la contraseña sea correcta', async () => {
    const { e, caso } = preparar();
    (await cuentaActiva(e, { email: 'sus@lectoaventura.test' })).suspender();
    await expect(caso.ejecutar({ email: 'sus@lectoaventura.test', contrasena: CLAVE })).rejects.toBeInstanceOf(CuentaSuspendidaError);
  });

  it('una cuenta sin verificar pide revisar el correo', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'pend@lectoaventura.test', verificada: false });
    await expect(caso.ejecutar({ email: 'pend@lectoaventura.test', contrasena: CLAVE })).rejects.toBeInstanceOf(CuentaNoVerificadaError);
  });

  it('con MFA activo: sin código lo pide, con uno incorrecto lo rechaza y con el correcto entra con mfa=true', async () => {
    const { e, caso } = preparar();
    const cuenta = await cuentaActiva(e, { email: 'ed@lectoaventura.test', rol: 'EDITOR' });
    cuenta.iniciarMfa('SECRETO-TOTP');
    cuenta.confirmarMfa();
    const datos = { email: 'ed@lectoaventura.test', contrasena: CLAVE };
    await expect(caso.ejecutar(datos)).rejects.toBeInstanceOf(CodigoMfaRequeridoError);
    await expect(caso.ejecutar({ ...datos, codigoMfa: '000000' })).rejects.toBeInstanceOf(CodigoMfaInvalidoError);
    const s = await caso.ejecutar({ ...datos, codigoMfa: '123456' });
    expect(e.tokens.verificarAccessToken(s.accessToken)?.mfa).toBe(true);
    expect(s.rutaInicial).toBe('/backoffice');
  });

  it('el personal de contenido sin MFA entra, pero debe configurarlo primero', async () => {
    const { e, caso } = preparar();
    await cuentaActiva(e, { email: 'rev@lectoaventura.test', rol: 'REVISOR' });
    const s = await caso.ejecutar({ email: 'rev@lectoaventura.test', contrasena: CLAVE });
    expect(s.requiereConfigurarMfa).toBe(true);
    expect(s.rutaInicial).toBe('/backoffice/mfa');
  });
});
