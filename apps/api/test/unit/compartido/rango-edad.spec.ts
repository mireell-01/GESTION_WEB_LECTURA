import { describe, expect, it } from 'vitest';

import { edadEnAnios, RANGOS_EDAD, rangoEdadDe, rangoEdadPorNacimiento, rangosVecinos } from '../../../src/modules/shared-kernel/domain/value-objects/rango-edad';

/**
 * Nivel 1 — rango-edad.ts (SRS §2.2): R1 6–7 años · R2 8–9 · R3 10–12, con las edades límite admitidas (5 y 13). Solo se
 * guarda año y mes de nacimiento (datos mínimos, Ley 29733): el cumpleaños cuenta desde el inicio de su mes.
 */
const HOY = new Date(2026, 9, 15); // 15 de octubre de 2026 (hora local)

describe('[Compartido][Core][Fast] Rango de edad del estudiante', () => {
  it.each([
    [5, 'R1'],
    [7, 'R1'],
    [8, 'R2'],
    [9, 'R2'],
    [10, 'R3'],
    [12, 'R3'],
    [13, 'R3'],
  ] as const)('%i años → %s', (edad, rango) => {
    expect(rangoEdadDe(edad)).toBe(rango);
  });

  it('la edad cuenta el cumpleaños desde el inicio de su mes', () => {
    expect(edadEnAnios(2018, 9, HOY)).toBe(8); // ya cumplió en septiembre
    expect(edadEnAnios(2018, 10, HOY)).toBe(8); // cumple este mes: ya cuenta
    expect(edadEnAnios(2018, 11, HOY)).toBe(7); // cumple en noviembre
  });

  it('del nacimiento al rango', () => {
    expect(rangoEdadPorNacimiento(2018, 11, HOY)).toBe('R1');
    expect(rangoEdadPorNacimiento(2018, 10, HOY)).toBe('R2');
    expect(rangoEdadPorNacimiento(2016, 1, HOY)).toBe('R3');
  });

  it('los vecinos de cada rango son él mismo y los de al lado (RF-028)', () => {
    expect(RANGOS_EDAD).toEqual(['R1', 'R2', 'R3']);
    expect(rangosVecinos('R1')).toEqual(['R1', 'R2']);
    expect(rangosVecinos('R2')).toEqual(['R1', 'R2', 'R3']);
    expect(rangosVecinos('R3')).toEqual(['R2', 'R3']);
  });
});
