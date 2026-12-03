import { describe, expect, it } from 'vitest';

import { NIVELES_PISTA, PUNTAJE_POR_PISTAS, puntajeDeRubrica, puntajeItem } from '../../../../src/modules/lectura/domain/services/politica-pistas';

/** Nivel 1 — services/politica-pistas.ts (RN-07, RF-051): cuánto vale una pregunta según la ayuda que necesitó. */
describe('[Lectura][Core][Fast] Puntaje del ítem según las pistas (RN-07)', () => {
  it('tres niveles de pista y cuatro puntajes', () => {
    expect(NIVELES_PISTA).toEqual(['P1', 'P2', 'P3']);
    expect(PUNTAJE_POR_PISTAS).toEqual([1, 0.75, 0.5, 0.25]);
  });

  it('fuera de rango se acota: menos de 0 cuenta como sin pista y más de 3 como tres', () => {
    expect(puntajeItem(-2, false)).toBe(1);
    expect(puntajeItem(3, false)).toBe(0.25);
    expect(puntajeItem(9, false)).toBe(0.25);
  });

  it('si hizo falta la explicación modelada vale 0, con o sin pistas', () => {
    expect([0, 1, 3].map((n) => puntajeItem(n, true))).toEqual([0, 0, 0]);
  });

  it('la rúbrica docente de 3 niveles, a dos decimales', () => {
    expect([0, 1, 2, 3].map(puntajeDeRubrica)).toEqual([0, 0.33, 0.67, 1]);
  });
});
