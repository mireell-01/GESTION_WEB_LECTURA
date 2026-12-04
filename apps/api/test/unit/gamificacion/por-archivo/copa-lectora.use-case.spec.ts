import { describe, expect, it } from 'vitest';

import { NoEncontradoError } from '../../../../src/modules/shared-kernel/public-api';
import { crearEntornoGamificacion } from '../dobles';

/**
 * Nivel 1 — copa-lectora.use-case.ts: la Copa del aula con los puntos de esta semana (hora de Lima). Solo alias y avatar;
 * un compañero inactivo no aparece; el niño siempre se ve a sí mismo.
 */
function preparar(ahora = '2026-10-21T15:00:00Z') {
  const e = crearEntornoGamificacion();
  e.reloj.actual = new Date(ahora);
  for (const [id, alias] of [['ana', 'Puma'], ['beto', 'Cóndor'], ['caro', 'Llama']] as const) e.identidad.perfiles.set(id, { alias, avatar: 'panda', rangoEdad: 'R2' });
  const asiento = (estudianteId: string, puntos: number, fechaLima: string) =>
    e.repo.asientos.push({ estudianteId, motivo: 'LECTURA_COMPLETADA', puntos, origenId: `${estudianteId}-${fechaLima}-${puntos}`, fechaLima, creadoEn: new Date() });
  return { e, asiento };
}

describe('[Gamificacion][Menor][Fast] Copa Lectora del aula', () => {
  it('un niño que no existe: 404', async () => {
    const { e } = preparar();
    await expect(e.copa.copa('nadie')).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('sin aula activa: no compite, pero ve la semana', async () => {
    const { e } = preparar();
    expect(await e.copa.copa('ana')).toEqual({ enAula: false, aula: null, semana: { desde: '2026-10-19', hasta: '2026-10-25', diasQuedan: 5 }, totalAula: 0, participantes: [] });
  });

  it('valor límite: el domingo a las 23:30 de Lima todavía es la misma semana (queda 1 día)', async () => {
    const { e } = preparar('2026-10-26T04:30:00Z');
    expect((await e.copa.copa('ana')).semana).toEqual({ desde: '2026-10-19', hasta: '2026-10-25', diasQuedan: 1 });
  });

  it('cuenta solo los puntos de esta semana, suma los del aula y marca al niño', async () => {
    const { e, asiento } = preparar();
    e.aulas.aulas.push({ nombre: '3.° A', estudianteIds: ['ana', 'beto', 'caro'] });
    asiento('ana', 30, '2026-10-19');
    asiento('ana', 100, '2026-10-18');
    asiento('beto', 50, '2026-10-25');
    asiento('beto', 70, '2026-10-26');
    const copa = await e.copa.copa('ana');
    expect(copa).toMatchObject({ enAula: true, aula: '3.° A', totalAula: 80 });
    expect(copa.participantes.map((p) => [p.posicion, p.alias, p.puntos, p.soyYo])).toEqual([
      [1, 'Cóndor', 50, false],
      [2, 'Puma', 30, true],
      [3, 'Llama', 0, false],
    ]);
  });

  it('un compañero inactivo no aparece; el accesorio que luce cada uno se muestra', async () => {
    const { e } = preparar();
    e.aulas.aulas.push({ nombre: '3.° A', estudianteIds: ['ana', 'beto', 'inactivo'] });
    e.repo.puestas.set('beto', { accesorioId: 'r-lupa', personajeId: 'r-llama' });
    const copa = await e.copa.copa('ana');
    expect(copa.participantes.map((p) => p.alias)).toEqual(['Cóndor', 'Puma']);
    expect(copa.participantes.find((p) => p.alias === 'Cóndor')?.accesorio).toBe('LUPA');
    expect(copa.participantes.find((p) => p.alias === 'Puma')?.accesorio).toBeNull();
    expect(JSON.stringify(copa)).not.toContain('beto');
  });
});
