import { describe, expect, it } from 'vitest';

import { formaDe, ITEMS_POR_RANGO, ORDEN_HABILIDADES, TIPOS_DIAGNOSTICO } from '../../../../src/modules/diagnostico/domain/value-objects/plan-diagnostico';
import { HABILIDADES } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — value-objects/plan-diagnostico.ts (RF-034, RF-037): cuántas preguntas por edad y qué forma toca. */
describe('[Diagnostico][Core][Fast] Plan del diagnóstico', () => {
  it('dos tipos: el inicial y la reevaluación', () => {
    expect(TIPOS_DIAGNOSTICO).toEqual(['INICIAL', 'REEVALUACION']);
  });

  it('10 preguntas a los 6–7 años y 15 después, siempre múltiplo de las 5 habilidades', () => {
    expect(ITEMS_POR_RANGO).toEqual({ R1: 10, R2: 15, R3: 15 });
    for (const n of Object.values(ITEMS_POR_RANGO)) expect(n % HABILIDADES.length).toBe(0);
  });

  it('el orden de las habilidades dentro de cada lectura usa las 5, una vez cada una', () => {
    expect(ORDEN_HABILIDADES).toEqual(['LIT', 'VOC', 'INF', 'CRI', 'ARG']);
    expect([...ORDEN_HABILIDADES].sort()).toEqual([...HABILIDADES].sort());
  });

  it('el inicial siempre es la forma A; las reevaluaciones alternan B, A, B…', () => {
    expect(formaDe('INICIAL', 1)).toBe('A');
    expect([1, 2, 3, 4].map((s) => formaDe('REEVALUACION', s))).toEqual(['B', 'A', 'B', 'A']);
  });
});
