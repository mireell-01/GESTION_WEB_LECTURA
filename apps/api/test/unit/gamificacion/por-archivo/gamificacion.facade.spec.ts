import { describe, expect, it, vi } from 'vitest';

import { GamificacionFacade } from '../../../../src/modules/gamificacion/application/gamificacion.facade';
import type { ParametrosAdminUseCase } from '../../../../src/modules/gamificacion/application/use-cases/parametros-admin.use-case';

/** Nivel 1 — gamificacion.facade.ts: lo único que Administración usa de Gamificación son los parámetros (RF-078). */
describe('[Gamificacion][Menor][Fast] Fachada pública de Gamificación', () => {
  it('vigentes, historial y publicar pasan al caso de uso de parámetros con quién publica', async () => {
    const parametros = { vigentes: vi.fn(async () => ({ version: 3 })), historial: vi.fn(async () => [{ version: 3 }]), publicar: vi.fn(async () => ({ version: 4 })) };
    const facade = new GamificacionFacade(parametros as unknown as ParametrosAdminUseCase);
    expect(await facade.parametrosVigentes()).toEqual({ version: 3 });
    expect(await facade.historialParametros()).toEqual([{ version: 3 }]);
    expect(await facade.publicarParametros({ puntos: {} }, 'admin-1')).toEqual({ version: 4 });
    expect(parametros.publicar).toHaveBeenCalledWith({ puntos: {} }, 'admin-1');
  });

  it('no expone nada del juego del niño (puntos, insignias, canjes)', () => {
    const metodos = Object.getOwnPropertyNames(GamificacionFacade.prototype).filter((m) => m !== 'constructor').sort();
    expect(metodos).toEqual(['historialParametros', 'parametrosVigentes', 'publicarParametros']);
  });
});
