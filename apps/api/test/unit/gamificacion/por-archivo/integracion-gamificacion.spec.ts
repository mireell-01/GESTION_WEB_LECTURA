import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoGamificacion } from '../../../../src/modules/gamificacion/application/casos-uso-gamificacion';
import { IntegracionGamificacion } from '../../../../src/modules/gamificacion/infrastructure/integracion-gamificacion';
import { EVENTOS_AVENTURA } from '../../../../src/modules/aventura/public-api';
import { BusEventos, crearEvento, EVENTOS_INTEGRACION, EventoDominio, ManejadorEvento } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — integracion-gamificacion.ts (SAD §6): Gamificación escucha a Lectura, Progreso y Aventura y pasa cada evento
 * a su caso de uso. Si el caso de uso falla, el evento falla (el outbox lo reintenta).
 */
class BusQueEntrega implements BusEventos {
  readonly manejadores = new Map<string, ManejadorEvento<object>>();
  async publicar(eventos: EventoDominio<object>[]) {
    for (const e of eventos) await this.manejadores.get(e.nombreEvento)?.(e);
  }
  suscribir<T extends object>(nombre: string, manejador: ManejadorEvento<T>) {
    this.manejadores.set(nombre, manejador as ManejadorEvento<object>);
  }
}

function preparar() {
  const logros = {
    alItem: vi.fn(async () => undefined),
    alLecturaFinalizada: vi.fn(async () => undefined),
    alNivelSubido: vi.fn(async () => undefined),
    alMaestria: vi.fn(async () => undefined),
    alMundo: vi.fn(async () => undefined),
  };
  const bus = new BusQueEntrega();
  new IntegracionGamificacion(bus, { logros } as unknown as CasosUsoGamificacion).onModuleInit();
  return { logros, bus };
}

describe('[Gamificacion][Core][Fast] Gamificación escucha al resto de la plataforma (SAD §6)', () => {
  it('escucha exactamente cinco eventos', () => {
    expect([...preparar().bus.manejadores.keys()].sort()).toEqual(
      [EVENTOS_INTEGRACION.ITEM_RESPONDIDO, EVENTOS_INTEGRACION.SESION_LECTURA_FINALIZADA, EVENTOS_INTEGRACION.MAESTRIA_NIVEL_SUBIDO, EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA, EVENTOS_AVENTURA.MUNDO_DESBLOQUEADO].sort(),
    );
  });

  it.each([
    [EVENTOS_INTEGRACION.ITEM_RESPONDIDO, 'alItem'],
    [EVENTOS_INTEGRACION.SESION_LECTURA_FINALIZADA, 'alLecturaFinalizada'],
    [EVENTOS_INTEGRACION.MAESTRIA_NIVEL_SUBIDO, 'alNivelSubido'],
    [EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA, 'alMaestria'],
    [EVENTOS_AVENTURA.MUNDO_DESBLOQUEADO, 'alMundo'],
  ] as const)('%s → logros.%s con los datos del evento', async (nombre, metodo) => {
    const { logros, bus } = preparar();
    const datos = { estudianteId: 'nino-1', marca: nombre };
    await bus.publicar([crearEvento(nombre, 'agregado-1', datos)]);
    expect(logros[metodo]).toHaveBeenCalledWith(datos);
    for (const [otro, espia] of Object.entries(logros)) if (otro !== metodo) expect(espia).not.toHaveBeenCalled();
  });

  it('si el caso de uso falla, el evento falla para reintentarse', async () => {
    const { logros, bus } = preparar();
    logros.alItem.mockRejectedValueOnce(new Error('base ocupada'));
    await expect(bus.publicar([crearEvento(EVENTOS_INTEGRACION.ITEM_RESPONDIDO, 'r-1', { estudianteId: 'nino-1' })])).rejects.toThrow('base ocupada');
  });
});
