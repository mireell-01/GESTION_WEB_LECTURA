import { describe, expect, it } from 'vitest';

import { nivelSubio, PerfilLector } from '../../../../src/modules/progreso/domain/entities/perfil-lector';

const AHORA = new Date('2026-10-22T15:00:00Z');

/** Nivel 1 — perfil-lector.ts: el agregado con exactamente 5 maestrías, su historial y cuándo sube el nivel (RF-052, RF-053, RN-11). */
describe('[Progreso][Core][Fast] PerfilLector (RF-052, RF-053)', () => {
  it('nace con las 5 habilidades en 0 y parte del reto inicial una sola vez', () => {
    const p = PerfilLector.nuevo('nino');
    expect(p.todas().map((m) => [m.habilidad, m.valor, m.itemsContados])).toEqual([['LIT', 0, 0], ['INF', 0, 0], ['VOC', 0, 0], ['CRI', 0, 0], ['ARG', 0, 0]]);
    expect(p.tieneHistoria).toBe(false);
    expect(p.iniciarConDiagnostico({ maestrias: { LIT: 110, INF: 45.556, VOC: 70 }, items: { LIT: 3, INF: 3, VOC: 3, CRI: 3, ARG: 3 }, diagnosticoId: 'd1', ahora: AHORA })).toBe(true);
    expect(p.valores()).toEqual({ LIT: 100, INF: 45.56, VOC: 70, CRI: 0, ARG: 0 });
    expect(p.cambios()).toHaveLength(5);
    expect(p.cambios()[0]).toMatchObject({ origen: 'DIAGNOSTICO', origenId: 'd1', nivelAnterior: null, nivelNuevo: null });
    expect(p.iniciarConDiagnostico({ maestrias: { LIT: 0 }, items: { LIT: 3 }, diagnosticoId: 'd2', ahora: AHORA })).toBe(false);
  });

  it('cada ítem mueve su habilidad (EMA) y cuenta un ítem más; el nivel se declara con 5 (RN-08)', () => {
    const p = PerfilLector.desdePersistencia('nino', [{ habilidad: 'INF', valor: 60, itemsContados: 4, actualizadoEn: AHORA, version: 2 }]);
    expect(p.estaPersistido).toBe(true);
    const c = p.registrar({ habilidad: 'INF', puntajeItem: 1, nivelDificultad: 3, origen: 'ITEM', origenId: 'r1', ahora: AHORA });
    expect(c).toMatchObject({ habilidad: 'INF', anterior: 60, nuevo: 72, itemsContados: 5, nivelAnterior: null, nivelNuevo: 'A' });
    expect(nivelSubio(c)).toBe(false); // declararse por primera vez no es "subir"
    const d = p.registrar({ habilidad: 'INF', puntajeItem: 1, nivelDificultad: 5, origen: 'ITEM', origenId: 'r2', ahora: AHORA });
    expect(d).toMatchObject({ nuevo: 80.4, nivelAnterior: 'A', nivelNuevo: 'A' });
    const e = p.registrar({ habilidad: 'INF', puntajeItem: 1, nivelDificultad: 5, origen: 'ITEM', origenId: 'r3', ahora: AHORA });
    expect(e).toMatchObject({ nuevo: 86.28, nivelNuevo: 'AD' });
    expect(nivelSubio(e)).toBe(true);
    expect(p.habilidadesCambiadas()).toEqual(['INF']);
    p.confirmarCambios();
    expect(p.de('INF').version).toBe(3);
    expect(p.cambios()).toEqual([]);
  });

  it('RF-054 y RN-20: las que hay que reforzar y la más débil (a igualdad, la menos practicada)', () => {
    const p = PerfilLector.desdePersistencia('nino', [
      { habilidad: 'LIT', valor: 80, itemsContados: 9, actualizadoEn: AHORA, version: 1 },
      { habilidad: 'INF', valor: 30, itemsContados: 6, actualizadoEn: AHORA, version: 1 },
      { habilidad: 'VOC', valor: 30, itemsContados: 2, actualizadoEn: AHORA, version: 1 },
      { habilidad: 'CRI', valor: 55, itemsContados: 5, actualizadoEn: AHORA, version: 1 },
      { habilidad: 'ARG', valor: 45, itemsContados: 5, actualizadoEn: AHORA, version: 1 },
    ]);
    expect(p.aReforzar()).toEqual(['INF']);
    expect(p.habilidadMasDebil()).toBe('VOC');
    expect(p.promedio()).toBe(48);
    expect(PerfilLector.nuevo('otro').habilidadMasDebil()).toBe('LIT');
  });
});
