import { describe, expect, it } from 'vitest';

import { EstadoDeMundo, ProgresoAventura } from '../../../../src/modules/aventura/domain/entities/progreso-aventura';

/**
 * Nivel 1 — entities/progreso-aventura.ts (RF-030, RF-031, RF-033): el estado de los 5 mundos siempre válido (primero
 * completados, luego un disponible y después bloqueados), la celebración una sola vez y las copias defensivas.
 */
const MUNDOS = [1, 2, 3, 4, 5].map((numero) => ({ id: `mundo-${numero}`, numero }));
const AHORA = new Date('2026-12-02T15:00:00Z');
const LUEGO = new Date('2026-12-05T15:00:00Z');

describe('[Aventura][Core][Fast] Progreso en el mapa de aventuras', () => {
  it('posicionar acepta los mundos en cualquier orden; un mundo inicial inexistente no se admite', () => {
    const p = ProgresoAventura.posicionar('nino-1', [...MUNDOS].reverse(), 3, AHORA);
    expect(p.mundos.map((m) => [m.numero, m.estado])).toEqual([[1, 'COMPLETADO'], [2, 'COMPLETADO'], [3, 'DISPONIBLE'], [4, 'BLOQUEADO'], [5, 'BLOQUEADO']]);
    expect(p.porCelebrar()).toEqual([]);
    expect(() => ProgresoAventura.posicionar('nino-1', MUNDOS, 6, AHORA)).toThrow('No existe el mundo 6');
  });

  it('completar el actual abre el siguiente con su fecha; el abierto queda por celebrar una vez', () => {
    const p = ProgresoAventura.posicionar('nino-1', MUNDOS, 1, AHORA);
    const { completado, desbloqueado } = p.completarActual(LUEGO);
    expect(completado).toMatchObject({ numero: 1, estado: 'COMPLETADO', completadoEn: LUEGO });
    expect(desbloqueado).toMatchObject({ numero: 2, estado: 'DISPONIBLE', desbloqueadoEn: LUEGO, celebradoEn: null });
    expect(p.actual?.numero).toBe(2);
    expect(p.porCelebrar().map((m) => m.numero)).toEqual([2]);
    expect(p.marcarCelebrado('mundo-2', LUEGO)).toBe(true);
    expect(p.marcarCelebrado('mundo-2', LUEGO)).toBe(false);
    expect(p.marcarCelebrado('mundo-3', LUEGO)).toBe(false);
    expect(p.marcarCelebrado('mundo-99', LUEGO)).toBe(false);
  });

  it('al terminar el último no queda mundo actual; ya no hay nada que completar', () => {
    const p = ProgresoAventura.posicionar('nino-1', MUNDOS, 5, AHORA);
    expect(p.completarActual(LUEGO).desbloqueado).toBeNull();
    expect(p.actual).toBeNull();
    expect(() => p.completarActual(LUEGO)).toThrow('No hay un mundo disponible');
  });

  it('entrega copias: cambiar lo que devuelve no cambia el progreso', () => {
    const p = ProgresoAventura.posicionar('nino-1', MUNDOS, 1, AHORA);
    (p.mundos[0] as EstadoDeMundo).estado = 'COMPLETADO';
    (p.actual as EstadoDeMundo).estado = 'BLOQUEADO';
    (p.estadoDe('mundo-1') as EstadoDeMundo).estado = 'BLOQUEADO';
    expect(p.estadoDe('mundo-1')?.estado).toBe('DISPONIBLE');
    expect(p.estadoDe('mundo-9')).toBeNull();
  });

  it('desde la base ordena por número y rechaza estados imposibles', () => {
    const base = ProgresoAventura.posicionar('nino-1', MUNDOS, 2, AHORA).mundos;
    expect(ProgresoAventura.desdePersistencia('nino-1', [...base].reverse()).actual?.numero).toBe(2);
    const cambiar = (i: number, cambios: Partial<EstadoDeMundo>) => base.map((m, j) => (j === i ? { ...m, ...cambios } : m));
    expect(() => ProgresoAventura.desdePersistencia('nino-1', [])).toThrow('necesita los mundos');
    expect(() => ProgresoAventura.desdePersistencia('nino-1', base.slice(1))).toThrow('sin saltos');
    expect(() => ProgresoAventura.desdePersistencia('nino-1', cambiar(2, { estado: 'DISPONIBLE', desbloqueadoEn: AHORA }))).toThrow('Progreso inválido');
    expect(() => ProgresoAventura.desdePersistencia('nino-1', cambiar(1, { desbloqueadoEn: null }))).toThrow('fechas del mundo 2');
    expect(() => ProgresoAventura.desdePersistencia('nino-1', cambiar(0, { completadoEn: null }))).toThrow('fechas del mundo 1');
    expect(() => ProgresoAventura.desdePersistencia('nino-1', cambiar(4, { desbloqueadoEn: AHORA }))).toThrow('fechas del mundo 5');
  });
});
