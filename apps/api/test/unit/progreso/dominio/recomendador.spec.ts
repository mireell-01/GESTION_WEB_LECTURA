import { describe, expect, it } from 'vitest';

import { CandidatosRecomendacion, recomendar } from '../../../../src/modules/progreso/domain/services/recomendador';

/** Nivel 1 — recomendador.ts: entre 1 y 3 recomendaciones, en orden de prioridad (RF-055, RN-20). */
describe('[Progreso][Menor][Fast] Recomendaciones (RF-055, RN-20)', () => {
  const base = (p: Partial<CandidatosRecomendacion> = {}): CandidatosRecomendacion => ({
    asignaciones: [],
    mision: null,
    fichas: [
      { id: 'inf-2', nivelDificultad: 2, habilidades: ['INF'] },
      { id: 'inf-4', nivelDificultad: 4, habilidades: ['INF'] },
      { id: 'lit-2', nivelDificultad: 2, habilidades: ['LIT'] },
    ],
    terminadas: new Set(),
    habilidadDebil: 'INF',
    nivel: 3,
    ...p,
  });

  it('la asignación docente va primero, luego la misión en curso y la de la habilidad más débil a su nivel', () => {
    const r = recomendar(base({
      asignaciones: [{ asignacionId: 'a1', tipo: 'LECTURA', contenidoId: 'asignada', titulo: 'La asignada' }],
      mision: { misionId: 'm1', mision: 'Pistas del bosque', lecturaId: 'de-mision' },
    }));
    expect(r.map((x) => [x.tipo, x.lecturaId])).toEqual([['ASIGNACION_DOCENTE', 'asignada'], ['LECTURA_MISION', 'de-mision'], ['LECTURA_HABILIDAD_DEBIL', 'inf-2']]);
    expect(r[1]?.mision).toEqual({ id: 'm1', titulo: 'Pistas del bosque' });
    expect(r[2]).toMatchObject({ habilidad: 'INF', motivo: 'Habilidad por reforzar: INF' });
  });

  it('a igual cercanía a su nivel elige la más fácil; nunca repite ni recomienda lo ya leído', () => {
    expect(recomendar(base({ nivel: 3 }))[0]?.lecturaId).toBe('inf-2');
    expect(recomendar(base({ nivel: 4 }))[0]?.lecturaId).toBe('inf-4');
    expect(recomendar(base({ terminadas: new Set(['inf-2']) }))[0]?.lecturaId).toBe('inf-4');
    const repetida = recomendar(base({ mision: { misionId: 'm1', mision: 'M', lecturaId: 'inf-2' } }));
    expect(repetida.map((x) => x.lecturaId)).toEqual(['inf-2', 'inf-4']);
  });

  it('una asignación ya leída se salta; una de misión se recomienda con su misión', () => {
    const r = recomendar(base({
      asignaciones: [
        { asignacionId: 'a1', tipo: 'LECTURA', contenidoId: 'leida', titulo: 'Leída' },
        { asignacionId: 'a2', tipo: 'MISION', contenidoId: 'mision-x', titulo: 'Misión X' },
      ],
      terminadas: new Set(['leida']),
    }));
    expect(r[0]).toMatchObject({ tipo: 'ASIGNACION_DOCENTE', lecturaId: null, asignacionId: 'a2', mision: { id: 'mision-x', titulo: 'Misión X' } });
  });

  it('a lo sumo 3; sin nada de lo anterior, refuerzo con otra lectura o volviendo a leer (siempre ≥ 1 si hay lecturas)', () => {
    const muchas = recomendar(base({
      asignaciones: [{ asignacionId: 'a1', tipo: 'LECTURA', contenidoId: 'x', titulo: 'X' }],
      mision: { misionId: 'm', mision: 'M', lecturaId: 'y' },
    }));
    expect(muchas).toHaveLength(3);
    const otra = recomendar(base({ habilidadDebil: 'ARG' }));
    expect(otra).toEqual([expect.objectContaining({ tipo: 'REFUERZO', lecturaId: 'inf-2', motivo: 'Para seguir practicando' })]);
    const releer = recomendar(base({ habilidadDebil: 'LIT', terminadas: new Set(['inf-2', 'inf-4', 'lit-2']) }));
    expect(releer).toEqual([expect.objectContaining({ tipo: 'REFUERZO', lecturaId: 'lit-2', motivo: 'Volver a leer para practicar' })]);
    expect(recomendar(base({ fichas: [] }))).toEqual([]);
  });
});
