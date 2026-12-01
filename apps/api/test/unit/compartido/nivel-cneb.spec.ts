import { describe, expect, it } from 'vitest';

import { ETIQUETA_NIVEL, MINIMO_ITEMS_NIVEL, nivelCnebDe, nivelDeclarado } from '../../../src/modules/shared-kernel/domain/value-objects/nivel-cneb';

/**
 * Nivel 1 — nivel-cneb.ts (RN-08): la escala de logro del Currículo Nacional. Valores límite en cada corte (40, 65, 85)
 * y en el mínimo de ítems para declarar un nivel (5).
 */
describe('[Compartido][Core][Fast] Escala CNEB (RN-08)', () => {
  it.each([
    [0, 'C'],
    [39, 'C'],
    [39.9, 'C'],
    [40, 'B'],
    [64, 'B'],
    [65, 'A'],
    [84, 'A'],
    [85, 'AD'],
    [100, 'AD'],
  ] as const)('una maestría de %d es nivel %s', (maestria, nivel) => {
    expect(nivelCnebDe(maestria)).toBe(nivel);
  });

  it(`con menos de ${MINIMO_ITEMS_NIVEL} ítems aún no se declara nivel («Aún descubriendo»)`, () => {
    expect(MINIMO_ITEMS_NIVEL).toBe(5);
    expect(nivelDeclarado(90, 4)).toBeNull();
    expect(nivelDeclarado(90, 0)).toBeNull();
    expect(nivelDeclarado(90, 5)).toBe('AD');
    expect(nivelDeclarado(50, 12)).toBe('B');
  });

  it('cada nivel tiene su etiqueta', () => {
    expect(ETIQUETA_NIVEL).toEqual({ C: 'En inicio', B: 'En proceso', A: 'Logrado', AD: 'Destacado' });
  });
});
