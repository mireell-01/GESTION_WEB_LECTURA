import { describe, expect, it, vi } from 'vitest';

import type { CasosUsoProgreso } from '../../../../src/modules/progreso/application/casos-uso-progreso';
import { IntegracionProgreso } from '../../../../src/modules/progreso/infrastructure/integracion-progreso';
import { EVENTOS_INTEGRACION, type BusEventos, type EventoDominio, type RegistroMaestria, type RegistroNivelLector } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — integracion-progreso.ts: al arrancar, Progreso escucha el reto inicial, cada ítem cerrado y cada respuesta
 * abierta valorada (SAD §6), y deja registrados en el shared-kernel la maestría (para Aventura) y el nivel de lectura
 * (para la biblioteca).
 */
function preparar() {
  const manejadores = new Map<string, (e: EventoDominio<object>) => Promise<void>>();
  const bus = { suscribir: vi.fn((nombre: string, m: (e: EventoDominio<object>) => Promise<void>) => manejadores.set(nombre, m)) } as unknown as BusEventos;
  const perfil = {
    alDiagnostico: vi.fn(async () => undefined), alItem: vi.fn(async () => undefined), alValoracion: vi.fn(async () => undefined),
    maestriasDe: vi.fn(async () => ({ LIT: 50, INF: 50, VOC: 50, CRI: 50, ARG: 50 })), nivelDe: vi.fn(async () => 3),
  };
  const maestria = { registrar: vi.fn() };
  const nivel = { registrar: vi.fn() };
  new IntegracionProgreso(bus, { perfil } as unknown as CasosUsoProgreso, maestria as unknown as RegistroMaestria, nivel as unknown as RegistroNivelLector).onModuleInit();
  return { manejadores, perfil, maestria, nivel };
}
const evento = (datos: object) => ({ datos }) as EventoDominio<object>;

describe('[Progreso][Core][Fast] Progreso en el resto de la plataforma', () => {
  it('escucha exactamente el reto inicial, los ítems y las valoraciones', () => {
    expect([...preparar().manejadores.keys()]).toEqual([
      EVENTOS_INTEGRACION.DIAGNOSTICO_FINALIZADO, EVENTOS_INTEGRACION.ITEM_RESPONDIDO, EVENTOS_INTEGRACION.RESPUESTA_ABIERTA_VALORADA,
    ]);
  });

  it('cada evento llega con sus datos al caso de uso que le toca', async () => {
    const { manejadores, perfil } = preparar();
    await manejadores.get(EVENTOS_INTEGRACION.DIAGNOSTICO_FINALIZADO)?.(evento({ d: 1 }));
    await manejadores.get(EVENTOS_INTEGRACION.ITEM_RESPONDIDO)?.(evento({ i: 2 }));
    await manejadores.get(EVENTOS_INTEGRACION.RESPUESTA_ABIERTA_VALORADA)?.(evento({ v: 3 }));
    expect(perfil.alDiagnostico).toHaveBeenCalledWith({ d: 1 });
    expect(perfil.alItem).toHaveBeenCalledWith({ i: 2 });
    expect(perfil.alValoracion).toHaveBeenCalledWith({ v: 3 });
  });

  it('si un manejador falla, el error sube (el evento queda pendiente para reintentarse)', async () => {
    const { manejadores, perfil } = preparar();
    perfil.alItem.mockRejectedValueOnce(new Error('choque'));
    await expect(manejadores.get(EVENTOS_INTEGRACION.ITEM_RESPONDIDO)?.(evento({}))).rejects.toThrow('choque');
  });

  it('registra la maestría y el nivel de lectura del estudiante en el shared-kernel', async () => {
    const { perfil, maestria, nivel } = preparar();
    const fuenteMaestria = maestria.registrar.mock.calls[0]?.[0] as { maestriasDe: (id: string) => Promise<unknown> };
    const fuenteNivel = nivel.registrar.mock.calls[0]?.[0] as { nivelDe: (id: string) => Promise<unknown> };
    expect(await fuenteMaestria.maestriasDe('nino-1')).toEqual({ LIT: 50, INF: 50, VOC: 50, CRI: 50, ARG: 50 });
    expect(await fuenteNivel.nivelDe('nino-1')).toBe(3);
    expect(perfil.maestriasDe).toHaveBeenCalledWith('nino-1');
    expect(perfil.nivelDe).toHaveBeenCalledWith('nino-1');
  });
});
