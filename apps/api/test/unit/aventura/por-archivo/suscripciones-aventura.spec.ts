import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoAventura } from '../../../../src/modules/aventura/application/casos-uso-aventura';
import { SuscripcionesAventura } from '../../../../src/modules/aventura/infrastructure/suscripciones-aventura';
import { BusEventos, crearEvento, EVENTOS_INTEGRACION, EventoDominio, ManejadorEvento } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — suscripciones-aventura.ts (SAD §6): el mapa avanza solo con los eventos de Diagnóstico, Lectura y Progreso.
 * Si el caso de uso falla, el evento falla (queda pendiente en el outbox).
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
  const progreso = {
    posicionarTrasDiagnostico: vi.fn(async () => undefined),
    registrarAvance: vi.fn(async () => undefined),
    evaluarDesbloqueo: vi.fn(async () => undefined),
  };
  const bus = new BusQueEntrega();
  new SuscripcionesAventura(bus, { progreso } as unknown as CasosUsoAventura).onModuleInit();
  return { progreso, bus };
}
const evento = (nombre: string, datos: object) => crearEvento(nombre, 'nino-1', datos);

describe('[Aventura][Core][Fast] Aventura escucha a Diagnóstico, Lectura y Progreso (SAD §6)', () => {
  it('escucha exactamente cuatro eventos', () => {
    expect([...preparar().bus.manejadores.keys()].sort()).toEqual(
      [EVENTOS_INTEGRACION.DIAGNOSTICO_FINALIZADO, EVENTOS_INTEGRACION.SESION_LECTURA_INICIADA, EVENTOS_INTEGRACION.SESION_LECTURA_FINALIZADA, EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA].sort(),
    );
  });

  it('el diagnóstico terminado ubica al niño con sus maestrías', async () => {
    const { progreso, bus } = preparar();
    const maestrias = { LIT: 70, INF: 10, VOC: 70, CRI: 10, ARG: 10 };
    await bus.publicar([evento(EVENTOS_INTEGRACION.DIAGNOSTICO_FINALIZADO, { estudianteId: 'nino-1', maestrias })]);
    expect(progreso.posicionarTrasDiagnostico).toHaveBeenCalledWith('nino-1', maestrias);
  });

  it('empezar o terminar una lectura registra el avance; la maestría evalúa el desbloqueo', async () => {
    const { progreso, bus } = preparar();
    await bus.publicar([
      evento(EVENTOS_INTEGRACION.SESION_LECTURA_INICIADA, { estudianteId: 'nino-1', lecturaId: 'l-1' }),
      evento(EVENTOS_INTEGRACION.SESION_LECTURA_FINALIZADA, { estudianteId: 'nino-1', lecturaId: 'l-2' }),
      evento(EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA, { estudianteId: 'nino-1' }),
    ]);
    expect(progreso.registrarAvance.mock.calls).toEqual([['nino-1', 'l-1'], ['nino-1', 'l-2']]);
    expect(progreso.evaluarDesbloqueo).toHaveBeenCalledWith('nino-1');
  });

  it('si el caso de uso falla, el evento falla', async () => {
    const { progreso, bus } = preparar();
    progreso.evaluarDesbloqueo.mockRejectedValueOnce(new Error('base caída'));
    await expect(bus.publicar([evento(EVENTOS_INTEGRACION.MAESTRIA_ACTUALIZADA, { estudianteId: 'nino-1' })])).rejects.toThrow('base caída');
  });
});
