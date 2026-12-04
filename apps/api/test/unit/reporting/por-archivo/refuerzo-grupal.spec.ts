import { describe, expect, it } from 'vitest';

import type { Habilidad, NivelCNEB } from '../../../../src/modules/shared-kernel/public-api';
import { Celda } from '../../../../src/modules/reporting/domain/services/mapa-calor';
import { dificultadesCompartidas, UMBRAL_DIFICULTAD_COMPARTIDA } from '../../../../src/modules/reporting/domain/services/refuerzo-grupal';

/**
 * Nivel 1 — refuerzo-grupal.ts (RF-066): una dificultad es del grupo cuando el 30 % del aula o más está en nivel C en
 * esa habilidad; se muestran de la más extendida a la menos.
 */
const celdas = (enC: Habilidad[], otro: NivelCNEB = 'A'): Celda[] =>
  (['LIT', 'INF', 'VOC', 'CRI', 'ARG'] as const).map((habilidad) => ({ habilidad, valor: 50, items: 5, nivel: enC.includes(habilidad) ? 'C' : otro }));
const aula = (...grupos: Habilidad[][]) => grupos.map((enC, i) => ({ id: `est-${i + 1}`, celdas: celdas(enC) }));

describe('[Reporting][Menor][Fast] Refuerzo grupal: dificultades compartidas (RF-066)', () => {
  it('el umbral es el 30 % del aula', () => {
    expect(UMBRAL_DIFICULTAD_COMPARTIDA).toBe(0.3);
  });

  it('desde el 30 % es del grupo; de la más extendida a la menos y, si empatan, en el orden del SRS', () => {
    const estudiantes = aula(['VOC', 'CRI', 'LIT'], ['VOC', 'CRI'], ['VOC', 'LIT', 'INF'], ['VOC', 'LIT', 'CRI', 'INF'], [], [], [], [], [], []);
    expect(dificultadesCompartidas(estudiantes)).toEqual([
      { habilidad: 'VOC', estudianteIds: ['est-1', 'est-2', 'est-3', 'est-4'], porcentaje: 40 },
      { habilidad: 'LIT', estudianteIds: ['est-1', 'est-3', 'est-4'], porcentaje: 30 },
      { habilidad: 'CRI', estudianteIds: ['est-1', 'est-2', 'est-4'], porcentaje: 30 },
    ]);
  });

  it('por debajo del 30 % no aparece (2 de 10 tienen dificultad en inferencias)', () => {
    const estudiantes = aula(['INF'], ['INF'], [], [], [], [], [], [], [], []);
    expect(dificultadesCompartidas(estudiantes)).toEqual([]);
  });

  it('«aún descubriendo» no cuenta como dificultad', () => {
    const sinNivel = [{ id: 'est-1', celdas: celdas([]).map((c) => ({ ...c, nivel: null })) }];
    expect(dificultadesCompartidas(sinNivel)).toEqual([]);
  });

  it('en un aula pequeña redondea el porcentaje; sin estudiantes no hay nada', () => {
    expect(dificultadesCompartidas(aula(['ARG'], [], []))).toEqual([{ habilidad: 'ARG', estudianteIds: ['est-1'], porcentaje: 33 }]);
    expect(dificultadesCompartidas([])).toEqual([]);
  });
});
