import { describe, expect, it } from 'vitest';

import { ALFABETO_CODIGO_AULA, CodigoAula, LONGITUD_CODIGO_AULA } from '../../../../src/modules/escuela/domain/value-objects/codigo-aula';

/** Nivel 1 — codigo-aula.ts: 6 caracteres de un alfabeto sin letras o números que se confunden (0/O, 1/I/L). */
describe('[Escuela][Menor][Fast] CodigoAula', () => {
  it('el alfabeto no tiene caracteres que se confunden', () => {
    for (const c of ['0', 'O', '1', 'I', 'L']) expect(ALFABETO_CODIGO_AULA).not.toContain(c);
    expect(LONGITUD_CODIGO_AULA).toBe(6);
  });

  it('genera 6 caracteres tomados del alfabeto según la fuente aleatoria', () => {
    expect(CodigoAula.generar(() => 0).value).toBe('AAAAAA');
    const ultimo = ALFABETO_CODIGO_AULA.length - 1;
    expect(CodigoAula.generar(() => ultimo).value).toBe('999999');
  });

  it('desde la base de datos conserva el valor', () => {
    expect(CodigoAula.desdePersistencia('K7M3PQ').value).toBe('K7M3PQ');
  });
});
