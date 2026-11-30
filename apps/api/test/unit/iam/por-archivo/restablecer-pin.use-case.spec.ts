import { describe, expect, it } from 'vitest';

import { RestablecerPinUseCase } from '../../../../src/modules/iam/application/use-cases/restablecer-pin.use-case';
import { PinInvalidoError } from '../../../../src/modules/iam/domain/errors/pin-invalido-error';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — restablecer-pin.use-case.ts (RN-03): solo el responsable cambia el PIN; desbloquea el perfil, cierra las
 * sesiones del niño y queda en la auditoría.
 */
async function preparar() {
  const e = crearEntorno();
  const cuenta = await cuentaActiva(e);
  const perfil = await perfilEstudiante(e, cuenta.id);
  const caso = new RestablecerPinUseCase(e.perfiles, e.sesiones, e.hash, e.bus, e.reloj.ahora);
  return { e, cuenta, perfil, caso };
}

describe('[IAM][Core][Fast] RestablecerPin (RN-03)', () => {
  it('cambia el PIN, desbloquea y cierra las sesiones del niño', async () => {
    const { e, cuenta, perfil, caso } = await preparar();
    for (let i = 0; i < 5; i++) perfil.registrarIntentoFallido(e.reloj.ahora());
    await e.emisor.abrir({ sujetoId: perfil.id, rol: 'ESTUDIANTE', mfa: false });

    await caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id, pinNuevo: '3691' });
    expect(perfil.hashPin).toBe('hash:3691');
    expect(perfil.estaBloqueado(e.reloj.ahora())).toBe(false);
    expect([...e.sesiones.filas.values()].every((s) => s.revocadaEn)).toBe(true);
    expect(e.bus.publicados[0]).toMatchObject({ nombreEvento: EVENTOS_IAM.PIN_RESTABLECIDO, datos: { actorId: cuenta.id } });
  });

  it('rechaza un PIN trivial o el año de nacimiento del niño (2018)', async () => {
    const { cuenta, perfil, caso } = await preparar();
    await expect(caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id, pinNuevo: '1234' })).rejects.toBeInstanceOf(PinInvalidoError);
    await expect(caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id, pinNuevo: '2018' })).rejects.toBeInstanceOf(PinInvalidoError);
    expect(perfil.hashPin).toBe('hash:2580');
  });

  it('otra familia no puede cambiar el PIN', async () => {
    const { e, perfil, caso } = await preparar();
    const otra = await cuentaActiva(e);
    await expect(caso.ejecutar({ cuentaId: otra.id, perfilId: perfil.id, pinNuevo: '3691' })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
