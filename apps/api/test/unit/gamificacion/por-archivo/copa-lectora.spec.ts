import { describe, expect, it } from 'vitest';

import { clasificar, semanaDeCopa } from '../../../../src/modules/gamificacion/domain/services/copa-lectora';

/** Nivel 1 — domain/services/copa-lectora.ts: la semana de la Copa (lunes a domingo, Lima) y la tabla con empates. */
describe('[Gamificacion][Menor][Fast] Semana y tabla de la Copa Lectora', () => {
  it.each([
    ['2026-11-30', '2026-11-30', '2026-12-06', 7],
    ['2026-12-02', '2026-11-30', '2026-12-06', 5],
    ['2026-12-06', '2026-11-30', '2026-12-06', 1],
    ['2027-01-01', '2026-12-28', '2027-01-03', 3],
  ])('el %s la semana va del %s al %s y quedan %i días (contando hoy)', (hoy, desde, hasta, diasQuedan) => {
    expect(semanaDeCopa(hoy)).toEqual({ desde, hasta, diasQuedan });
  });

  it('más puntos primero; un empate comparte el puesto y el siguiente salta (1, 1, 3)', () => {
    const tabla = clasificar([
      { alias: 'Puma', puntos: 30 },
      { alias: 'Cóndor', puntos: 50 },
      { alias: 'Llama', puntos: 50 },
      { alias: 'Vicuña', puntos: 0 },
    ]);
    expect(tabla.map((c) => [c.posicion, c.alias])).toEqual([[1, 'Cóndor'], [1, 'Llama'], [3, 'Puma'], [4, 'Vicuña']]);
  });

  it('a igual puntaje se ordena por alias en español (la Ñ va después de la N)', () => {
    expect(clasificar([{ alias: 'Ñandú', puntos: 5 }, { alias: 'Nube', puntos: 5 }, { alias: 'Oca', puntos: 5 }]).map((c) => c.alias)).toEqual(['Nube', 'Ñandú', 'Oca']);
  });

  it('conserva los demás datos, no cambia la lista recibida y sin nadie da una tabla vacía', () => {
    const lista = [{ alias: 'B', puntos: 1, id: 'b' }, { alias: 'A', puntos: 2, id: 'a' }];
    expect(clasificar(lista)[0]).toEqual({ alias: 'A', puntos: 2, id: 'a', posicion: 1 });
    expect(lista[0]?.alias).toBe('B');
    expect(clasificar([])).toEqual([]);
  });
});
