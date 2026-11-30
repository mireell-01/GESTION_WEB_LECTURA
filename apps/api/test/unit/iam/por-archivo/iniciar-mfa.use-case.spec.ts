import { describe, expect, it } from 'vitest';

import { IniciarMfaUseCase } from '../../../../src/modules/iam/application/use-cases/iniciar-mfa.use-case';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva } from '../dobles';

/** Nivel 1 — iniciar-mfa.use-case.ts (RF-011 paso 1): genera el secreto pendiente y la URL del código QR. */
describe('[IAM][Core][Fast] IniciarMfa (RF-011)', () => {
  it('guarda el secreto como pendiente (aún no activo) y devuelve la URL otpauth', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e, { rol: 'REVISOR', email: 'rev@lectoaventura.test' });
    const r = await new IniciarMfaUseCase(e.cuentas, e.totp).ejecutar(cuenta.id);
    expect(r.secreto).toBe('SECRETO-TOTP');
    expect(r.urlOtpauth).toBe('otpauth://totp/LectoAventura:rev@lectoaventura.test?secret=SECRETO-TOTP');
    const guardada = await e.cuentas.buscarPorId(cuenta.id);
    expect(guardada!.mfaSecretPendiente).toBe('SECRETO-TOTP');
    expect(guardada!.mfaHabilitado).toBe(false);
  });

  it('con una cuenta que no existe responde "no encontrado"', async () => {
    const e = crearEntorno();
    await expect(new IniciarMfaUseCase(e.cuentas, e.totp).ejecutar('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
