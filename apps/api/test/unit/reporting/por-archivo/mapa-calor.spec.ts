import { describe, expect, it } from 'vitest';

import { celdasDe, habilidadesEnInicio } from '../../../../src/modules/reporting/domain/services/mapa-calor';

/**
 * Nivel 1 — mapa-calor.ts (RF-063, RN-08): las cinco celdas de cada estudiante en el mapa de calor, con su maestría y el
 * nivel CNEB (AD/A/B/C con cortes 85/65/40) solo cuando hay 5 ítems o más.
 */
describe('[Reporting][Menor][Fast] Mapa de calor estudiantes × habilidades (RF-063)', () => {
  it('las cinco habilidades en el orden del SRS; sin medidas, «aún descubriendo»', () => {
    expect(celdasDe([{ habilidad: 'INF', valor: 72.456, items: 6 }, { habilidad: 'LIT', valor: 30, items: 4 }, { habilidad: 'OTRA', valor: 99, items: 9 }])).toEqual([
      { habilidad: 'LIT', valor: 30, items: 4, nivel: null },
      { habilidad: 'INF', valor: 72.46, items: 6, nivel: 'A' },
      { habilidad: 'VOC', valor: null, items: 0, nivel: null },
      { habilidad: 'CRI', valor: null, items: 0, nivel: null },
      { habilidad: 'ARG', valor: null, items: 0, nivel: null },
    ]);
  });

  it.each([
    [85, 'AD'],
    [84.99, 'A'],
    [65, 'A'],
    [64.99, 'B'],
    [40, 'B'],
    [39.99, 'C'],
    [0, 'C'],
  ])('RN-08: maestría %s con 5 ítems → %s', (valor, nivel) => {
    expect(celdasDe([{ habilidad: 'VOC', valor, items: 5 }])[2]?.nivel).toBe(nivel);
  });

  it('las habilidades en inicio son las de nivel C declarado (no las que aún se están descubriendo)', () => {
    const celdas = celdasDe([
      { habilidad: 'LIT', valor: 20, items: 5 },
      { habilidad: 'INF', valor: 39.99, items: 7 },
      { habilidad: 'VOC', valor: 40, items: 5 },
      { habilidad: 'ARG', valor: 10, items: 4 },
    ]);
    expect(habilidadesEnInicio(celdas)).toEqual(['LIT', 'INF']);
    expect(habilidadesEnInicio(celdasDe([]))).toEqual([]);
  });
});
