import { describe, expect, it } from 'vitest';

import { SolicitarEliminacionUseCase } from '../../../../src/modules/iam/application/use-cases/solicitar-eliminacion.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — solicitar-eliminacion.use-case.ts (RF-013, derecho de cancelación de la Ley 29733): borra al instante los
 * datos personales del niño, cierra sus sesiones y avisa a los demás módulos.
 */
describe('[IAM][Core][Fast] SolicitarEliminacion (RF-013)', () => {
  it('anonimiza el perfil, cierra sus sesiones y publica el evento', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e);
    const perfil = await perfilEstudiante(e, cuenta.id, { alias: 'Diego' });
    await e.emisor.abrir({ sujetoId: perfil.id, rol: 'ESTUDIANTE', mfa: false });

    const r = await new SolicitarEliminacionUseCase(e.perfiles, e.sesiones, e.bus, e.reloj.ahora).ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });
    expect(r).toEqual({ eliminadoEn: e.reloj.ahora().toISOString() });
    expect(perfil.alias).toBe('Perfil eliminado');
    expect(perfil.hashPin).toBe('');
    expect([...e.sesiones.filas.values()].every((s) => s.revocadaEn)).toBe(true);
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.PERFIL_ELIMINADO]);
  });

  it('no se puede eliminar dos veces ni eliminar el perfil de otra familia', async () => {
    const e = crearEntorno();
    const cuenta = await cuentaActiva(e);
    const otra = await cuentaActiva(e);
    const perfil = await perfilEstudiante(e, cuenta.id);
    const caso = new SolicitarEliminacionUseCase(e.perfiles, e.sesiones, e.bus, e.reloj.ahora);
    await expect(caso.ejecutar({ cuentaId: otra.id, perfilId: perfil.id })).rejects.toBeInstanceOf(NoEncontradoError);
    await caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id });
    await expect(caso.ejecutar({ cuentaId: cuenta.id, perfilId: perfil.id })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
