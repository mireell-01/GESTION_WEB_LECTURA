import { beforeEach, describe, expect, it } from 'vitest';

import { ActualizarPerfilUseCase } from '../../../../src/modules/iam/application/use-cases/actualizar-perfil.use-case';
import { EVENTOS_IAM } from '../../../../src/modules/iam/domain/events/eventos-iam';
import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntorno, cuentaActiva, Entorno, perfilEstudiante } from '../dobles';

/**
 * Nivel 1 — actualizar-perfil.use-case.ts (RF-071): el responsable edita alias/avatar y activa o desactiva el perfil.
 * Caja blanca: ramas activo=false (y ya activo), activo=true y sin cambio de estado. Dobles: repositorios en memoria.
 */
describe('[IAM][Core][Fast] ActualizarPerfil (RF-071)', () => {
  let e: Entorno;
  let caso: ActualizarPerfilUseCase;
  let cuentaId: string;
  let perfilId: string;

  beforeEach(async () => {
    e = crearEntorno();
    caso = new ActualizarPerfilUseCase(e.perfiles, e.sesiones, e.bus, e.reloj.ahora);
    cuentaId = (await cuentaActiva(e)).id;
    perfilId = (await perfilEstudiante(e, cuentaId)).id;
  });

  it('cambia alias y avatar y devuelve la vista actualizada', async () => {
    const vista = await caso.ejecutar({ cuentaId, perfilId, alias: 'Lu', avatar: 'panda' });
    expect([vista.alias, vista.avatar, vista.activo]).toEqual(['Lu', 'panda', true]);
    expect(e.bus.publicados).toHaveLength(0);
  });

  it('desactivar cierra sus sesiones y avisa con un evento', async () => {
    const sesion = await e.emisor.abrir({ sujetoId: perfilId, rol: 'ESTUDIANTE', mfa: false });
    expect(sesion.accessToken).toBeTruthy();
    const vista = await caso.ejecutar({ cuentaId, perfilId, activo: false });
    expect(vista.activo).toBe(false);
    expect([...e.sesiones.filas.values()].every((s) => s.revocadaEn)).toBe(true);
    expect(e.bus.nombres()).toEqual([EVENTOS_IAM.PERFIL_DESACTIVADO]);
  });

  it('desactivar algo ya desactivado no vuelve a avisar', async () => {
    await caso.ejecutar({ cuentaId, perfilId, activo: false });
    await caso.ejecutar({ cuentaId, perfilId, activo: false });
    expect(e.bus.publicados).toHaveLength(1);
  });

  it('activo=true lo reactiva', async () => {
    await caso.ejecutar({ cuentaId, perfilId, activo: false });
    expect((await caso.ejecutar({ cuentaId, perfilId, activo: true })).activo).toBe(true);
  });

  it('no deja tocar el perfil de otra familia', async () => {
    const otra = await cuentaActiva(e);
    await expect(caso.ejecutar({ cuentaId: otra.id, perfilId, alias: 'Intruso' })).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
