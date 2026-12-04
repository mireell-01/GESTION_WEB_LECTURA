import { describe, expect, it } from 'vitest';

import { aReforzar, factorDificultad, nivelLectura, puntajeObservado, siguienteMaestria } from '../../../../src/modules/progreso/domain/services/maestria';

/** Nivel 1 — maestria.ts: la maestría se mueve con cada ítem (RN-07) y marca qué reforzar (RF-054). */
describe('[Progreso][Core][Fast] Maestría (RN-07) y refuerzo (RF-054)', () => {
  it('el ítem vale su puntaje × (0,8 + 0,1 × dificultad) × 100, acotado a 100', () => {
    expect(factorDificultad(3)).toBeCloseTo(1.1);
    expect(puntajeObservado(1, 1)).toBeCloseTo(90);
    expect(puntajeObservado(0.75, 3)).toBeCloseTo(82.5);
    expect(puntajeObservado(1, 5)).toBe(100);
    expect(puntajeObservado(0, 4)).toBe(0);
  });

  it('EMA α = 0,3; el primer ítem de una habilidad sin historia toma su valor', () => {
    expect(siguienteMaestria(0, 0, 82.5)).toBe(82.5);
    expect(siguienteMaestria(70, 0, 100)).toBe(79); // con valor del reto inicial, aunque no traiga ítems
    expect(siguienteMaestria(50, 3, 100)).toBe(65);
    expect(siguienteMaestria(70, 6, 0)).toBe(49);
    expect(siguienteMaestria(33.333, 2, 33.333)).toBe(33.33);
  });

  it('"a reforzar" con maestría menor a 40 y al menos 5 ítems', () => {
    expect(aReforzar(39.9, 5)).toBe(true);
    expect(aReforzar(39.9, 4)).toBe(false);
    expect(aReforzar(40, 9)).toBe(false);
  });

  it('nivel de lectura: el de su edad, −1 en inicio, +1 logrado, +2 destacado, entre 1 y 5', () => {
    expect([nivelLectura('R2', 50), nivelLectura('R2', 30), nivelLectura('R2', 70), nivelLectura('R2', 90)]).toEqual([2, 1, 3, 4]);
    expect(nivelLectura('R1', 10)).toBe(1);
    expect(nivelLectura('R3', 95)).toBe(5);
  });
});
