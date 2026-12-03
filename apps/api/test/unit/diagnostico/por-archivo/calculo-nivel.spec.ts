import { describe, expect, it } from 'vitest';

import { calcularResultado, factorDificultad, itemsDe, maestriasDe, RespuestaCalificada } from '../../../../src/modules/diagnostico/domain/services/calculo-nivel';

/**
 * Nivel 1 — services/calculo-nivel.ts (RF-035, RN-07, RN-08): el valor inicial de cada habilidad (0–100), su nivel CNEB
 * y, con menos de 5 preguntas, sin nivel declarado.
 */
const r = (habilidad: RespuestaCalificada['habilidad'], nivelDificultad: number, esCorrecta: boolean): RespuestaCalificada => ({ habilidad, nivelDificultad, esCorrecta });

describe('[Diagnostico][Core][Fast] Cálculo del nivel inicial (RF-035)', () => {
  it('el factor de dificultad va de 0,9 (fácil) a 1,3 (difícil)', () => {
    expect([1, 2, 3, 4, 5].map((d) => Math.round(factorDificultad(d) * 100) / 100)).toEqual([0.9, 1, 1.1, 1.2, 1.3]);
  });

  it('promedia la habilidad, redondea a un decimal y le pone su nivel; sin preguntas queda en 0', () => {
    const res = calcularResultado([r('LIT', 1, true), r('LIT', 2, false), r('LIT', 3, true)]);
    expect(res.LIT).toEqual({ valor: 66.7, nivel: 'A', items: 3, nivelDeclarado: null });
    expect(res.INF).toEqual({ valor: 0, nivel: 'C', items: 0, nivelDeclarado: null });
  });

  it('nunca pasa de 100 aunque todas sean difíciles; con 5 preguntas el nivel ya se declara', () => {
    const res = calcularResultado(Array.from({ length: 5 }, () => r('VOC', 5, true)));
    expect(res.VOC).toEqual({ valor: 100, nivel: 'AD', items: 5, nivelDeclarado: 'AD' });
  });

  it('los cortes del CNEB: 85 AD, 65 A, 40 B y menos es C', () => {
    const nivel = (correctas: number, total: number) =>
      calcularResultado(Array.from({ length: total }, (_, i) => r('CRI', 2, i < correctas))).CRI.nivel;
    expect([nivel(17, 20), nivel(13, 20), nivel(8, 20), nivel(7, 20)]).toEqual(['AD', 'A', 'B', 'C']);
  });

  it('maestriasDe e itemsDe entregan las 5 habilidades (lo que publica DiagnosticoFinalizado)', () => {
    const res = calcularResultado([r('ARG', 1, true), r('ARG', 1, false)]);
    expect(maestriasDe(res)).toEqual({ LIT: 0, INF: 0, VOC: 0, CRI: 0, ARG: 45 });
    expect(itemsDe(res)).toEqual({ LIT: 0, INF: 0, VOC: 0, CRI: 0, ARG: 2 });
  });
});
