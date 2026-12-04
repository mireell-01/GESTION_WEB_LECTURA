import { describe, expect, it } from 'vitest';

import { tasaSinPista, tasasPorHabilidad } from '../../../../src/modules/reporting/domain/services/tasa-sin-pista';

/**
 * Nivel 1 — tasa-sin-pista.ts (RF-064): qué porcentaje de las preguntas cerradas acertó el niño sin pedir pistas. Las
 * abiertas no cuentan: las valora la docente.
 */
const RESPUESTAS = [
  { habilidad: 'LIT', esCorrecta: true, pistasUsadas: 0 },
  { habilidad: 'LIT', esCorrecta: true, pistasUsadas: 1 },
  { habilidad: 'LIT', esCorrecta: false, pistasUsadas: 0 },
  { habilidad: 'INF', esCorrecta: null, pistasUsadas: 0 },
  { habilidad: 'INF', esCorrecta: true, pistasUsadas: 0 },
  { habilidad: 'OTRA', esCorrecta: false, pistasUsadas: 0 },
];

describe('[Reporting][Menor][Fast] Tasa de acierto sin pista (RF-064)', () => {
  it('cuenta solo las cerradas: acertar con pista no suma', () => {
    expect(tasaSinPista(RESPUESTAS)).toEqual({ cerradas: 5, sinPista: 2, tasa: 40 });
  });

  it('sin preguntas cerradas todavía, no hay tasa (no es 0 %)', () => {
    expect(tasaSinPista([])).toEqual({ cerradas: 0, sinPista: 0, tasa: null });
    expect(tasaSinPista([{ habilidad: 'CRI', esCorrecta: null, pistasUsadas: 0 }])).toEqual({ cerradas: 0, sinPista: 0, tasa: null });
  });

  it('redondea al entero más cercano', () => {
    const dosDeTres = [true, true, false].map((esCorrecta) => ({ habilidad: 'VOC', esCorrecta, pistasUsadas: 0 }));
    expect(tasaSinPista(dosDeTres).tasa).toBe(67);
  });

  it('por habilidad: las cinco del SRS, en su orden, aunque no tengan respuestas', () => {
    expect(tasasPorHabilidad(RESPUESTAS)).toEqual({
      LIT: { cerradas: 3, sinPista: 1, tasa: 33 },
      INF: { cerradas: 1, sinPista: 1, tasa: 100 },
      VOC: { cerradas: 0, sinPista: 0, tasa: null },
      CRI: { cerradas: 0, sinPista: 0, tasa: null },
      ARG: { cerradas: 0, sinPista: 0, tasa: null },
    });
    expect(Object.keys(tasasPorHabilidad([]))).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
  });
});
