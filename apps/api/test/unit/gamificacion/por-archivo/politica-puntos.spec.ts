import { describe, expect, it } from 'vitest';

import { PARAMETROS_POR_DEFECTO as P } from '../../../../src/modules/gamificacion/domain/services/parametros';
import { bonoRacha, conRepeticion, dentroDelTope, palabrasMinimas, puntosDeItem } from '../../../../src/modules/gamificacion/domain/services/politica-puntos';

/**
 * Nivel 1 — politica-puntos.ts (RN-10, RN-11, RN-12, RN-19): cuánto vale cada logro, con particiones de equivalencia
 * y valores límite (palabras mínimas, tope diario, porcentaje al repetir, hitos de racha).
 */
const item = (esCorrecta: boolean | null, pistasUsadas = 0, palabras: number | null = null) => ({ esCorrecta, pistasUsadas, palabras });

describe('[Gamificacion][Core][Fast] Política de puntos (RN-10, RN-11, RN-12, RN-19)', () => {
  it('palabras mínimas de una abierta: 5 de 6 a 9 años (R1 escribe como R2) y 10 de 10 a 12', () => {
    expect(palabrasMinimas('R1', P)).toBe(5);
    expect(palabrasMinimas('R2', P)).toBe(5);
    expect(palabrasMinimas(null, P)).toBe(5);
    expect(palabrasMinimas('R3', P)).toBe(10);
  });

  it('acertar a la primera vale 10; tras una o más pistas, 6; equivocarse no da ni quita', () => {
    expect(puntosDeItem(item(true), P, 'R2')).toEqual({ motivo: 'ITEM_CORRECTO', puntos: 10 });
    expect(puntosDeItem(item(true, 1), P, 'R2')).toEqual({ motivo: 'CORRECTO_TRAS_PISTA', puntos: 6 });
    expect(puntosDeItem(item(true, 3), P, 'R2')).toEqual({ motivo: 'CORRECTO_TRAS_PISTA', puntos: 6 });
    expect(puntosDeItem(item(false), P, 'R2')).toBeNull();
  });

  it.each([
    ['R2', 4, null],
    ['R2', 5, 10],
    ['R3', 9, null],
    ['R3', 10, 10],
    ['R1', 5, 10],
  ] as const)('abierta en %s con %i palabras → %s puntos de esfuerzo', (rango, palabras, puntos) => {
    const r = puntosDeItem(item(null, 0, palabras), P, rango);
    expect(r === null ? null : r.puntos).toBe(puntos);
    if (r) expect(r.motivo).toBe('RESPUESTA_ABIERTA');
  });

  it('una abierta sin palabras contadas no da puntos', () => {
    expect(puntosDeItem(item(null, 0, null), P, 'R2')).toBeNull();
  });

  it('repetir una lectura da el 25 % redondeado; la primera vez, todo', () => {
    expect(conRepeticion(20, true, P)).toBe(5);
    expect(conRepeticion(10, true, P)).toBe(3);
    expect(conRepeticion(6, true, P)).toBe(2);
    expect(conRepeticion(1, true, P)).toBe(0);
    expect(conRepeticion(20, false, P)).toBe(20);
  });

  it.each([
    [10, 0, 10],
    [10, 290, 10],
    [10, 295, 5],
    [10, 300, 0],
    [10, 320, 0],
  ])('tope diario de 300: %i puntos con %i ya ganados hoy → %i', (puntos, yaHoy, otorgados) => {
    expect(dentroDelTope(puntos, yaHoy, P)).toBe(otorgados);
  });

  it('la racha da bono solo en sus hitos (3, 7 y 30 días) o en los que fije la administración', () => {
    expect([1, 2, 3, 4, 7, 29, 30, 31].map((d) => bonoRacha(d, P))).toEqual([null, null, 10, null, 30, null, 100, null]);
    expect(bonoRacha(5, { ...P, puntos: { ...P.puntos, racha: { '5': 50 } } })).toBe(50);
  });
});
