import { describe, expect, it, vi } from 'vitest';

import { CasosUsoEscuela } from '../../../../src/modules/escuela/application/casos-uso-escuela';
import { FamiliaYEstudianteController } from '../../../../src/modules/escuela/interface/http/familia-y-estudiante.controller';
import { LIMITE_TASA, ROLES_PERMITIDOS, UsuarioAutenticado } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — familia-y-estudiante.controller.ts: quién puede llamar a cada ruta (roles) y que se delega en el caso de
 * uso con el usuario autenticado (nunca con un id enviado por el cliente). Doble: casos de uso espía.
 */
function preparar() {
  const casos = {
    generarInvitacion: { ejecutar: vi.fn(async () => 'invitacion') },
    canjearInvitacion: { ejecutar: vi.fn(async () => 'vinculado') },
    misionesDelDocente: { ejecutar: vi.fn(async () => ['m']) },
    mensajesDocente: { paraEstudiante: vi.fn(async () => ['msj']), marcarLeido: vi.fn(async () => ({ leido: true })) },
  };
  return { casos, ctrl: new FamiliaYEstudianteController(casos as unknown as CasosUsoEscuela) };
}
const yo = (sub: string, rol: UsuarioAutenticado['rol']): UsuarioAutenticado => ({ sub, rol, mfa: false, sid: 's' });
const roles = (metodo: keyof FamiliaYEstudianteController) => Reflect.getMetadata(ROLES_PERMITIDOS, FamiliaYEstudianteController.prototype[metodo]);

describe('[Escuela][Core][Fast] FamiliaYEstudianteController: roles y delegación', () => {
  it('cada ruta exige su rol', () => {
    expect(roles('invitarFamiliar')).toEqual(['DOCENTE']);
    expect(roles('vincular')).toEqual(['FAMILIAR']);
    for (const m of ['misAsignaciones', 'misMensajes', 'leido'] as const) expect(roles(m)).toEqual(['ESTUDIANTE']);
  });

  it('vincular a una familia tiene límite de 10 intentos por minuto por IP (frena adivinar códigos)', () => {
    expect(Reflect.getMetadata(LIMITE_TASA, FamiliaYEstudianteController.prototype.vincular)).toEqual([{ nombre: 'vincular-familia', maximoPorMinuto: 10, por: 'ip' }]);
  });

  it('usa el id del usuario autenticado y la IP de la petición', async () => {
    const { casos, ctrl } = preparar();
    await ctrl.invitarFamiliar(yo('doc', 'DOCENTE'), 'est-1', '10.0.0.1');
    await ctrl.vincular(yo('fam', 'FAMILIAR'), { codigo: 'K7M3-PQ2R' }, '10.0.0.2');
    expect(casos.generarInvitacion.ejecutar).toHaveBeenCalledWith({ docenteId: 'doc', estudianteId: 'est-1', ip: '10.0.0.1' });
    expect(casos.canjearInvitacion.ejecutar).toHaveBeenCalledWith({ cuentaFamiliarId: 'fam', codigo: 'K7M3-PQ2R', ip: '10.0.0.2' });
  });

  it('el niño solo ve y marca lo suyo', async () => {
    const { casos, ctrl } = preparar();
    expect(await ctrl.misAsignaciones(yo('nino', 'ESTUDIANTE'))).toEqual(['m']);
    expect(await ctrl.misMensajes(yo('nino', 'ESTUDIANTE'))).toEqual(['msj']);
    await ctrl.leido(yo('nino', 'ESTUDIANTE'), 'msj-1');
    expect(casos.misionesDelDocente.ejecutar).toHaveBeenCalledWith('nino');
    expect(casos.mensajesDocente.marcarLeido).toHaveBeenCalledWith('nino', 'msj-1');
  });
});
