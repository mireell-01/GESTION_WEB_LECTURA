import { describe, expect, it } from 'vitest';

import { MAX_MATRICULAS_ACTIVAS } from '../../../../src/modules/escuela/domain/entities/aula';
import { AulaLlenaError, EstudianteRepetidoEnAulaError } from '../../../../src/modules/escuela/domain/errors/errores-escuela';
import { generarPinTarjeta, PoliticaMatricula } from '../../../../src/modules/escuela/domain/services/politica-matricula';

/**
 * Nivel 1 — politica-matricula.ts: capacidad del aula (45), estudiantes distinguibles y PIN de las tarjetas.
 * El PIN se prueba con una fuente "aleatoria" controlada (doble): se ve qué intentos rechaza y cuál acepta.
 */
function secuencia(...digitos: number[]) {
  return () => {
    const d = digitos.shift();
    if (d === undefined) throw new Error('faltan dígitos en la prueba');
    return d;
  };
}

describe('[Escuela][Core][Fast] PoliticaMatricula: capacidad y estudiantes distinguibles', () => {
  it('el aula admite hasta 45: 44 + 1 sí, 45 + 1 no, 40 + 6 no', () => {
    expect(MAX_MATRICULAS_ACTIVAS).toBe(45);
    expect(() => PoliticaMatricula.validarCapacidad(44)).not.toThrow();
    expect(() => PoliticaMatricula.validarCapacidad(45)).toThrow(AulaLlenaError);
    expect(() => PoliticaMatricula.validarCapacidad(40, 5)).not.toThrow();
    expect(() => PoliticaMatricula.validarCapacidad(40, 6)).toThrow(AulaLlenaError);
  });

  it('no deja dos estudiantes con el mismo alias y avatar (sin importar mayúsculas ni espacios)', () => {
    const aula = [{ alias: 'Mateo', avatar: 'leon' }];
    expect(() => PoliticaMatricula.validarDistinguible(aula, { alias: ' MATEO ', avatar: 'leon' })).toThrow(EstudianteRepetidoEnAulaError);
    expect(() => PoliticaMatricula.validarDistinguible(aula, { alias: 'Mateo', avatar: 'zorro' })).not.toThrow();
    expect(() => PoliticaMatricula.validarDistinguible(aula, { alias: 'Mateus', avatar: 'leon' })).not.toThrow();
  });
});

describe('[Escuela][Core][Fast] generarPinTarjeta: PIN difíciles de adivinar', () => {
  it('un PIN variado sale al primer intento', () => {
    expect(generarPinTarjeta(secuencia(2, 5, 8, 0), 2018)).toBe('2580');
  });

  it.each([
    ['con solo dos dígitos distintos', [1, 1, 2, 2]],
    ['en escalera subiendo', [3, 4, 5, 6]],
    ['en escalera bajando', [6, 5, 4, 3]],
    ['que parece un año 19xx', [1, 9, 8, 7]],
    ['que parece un año 20xx', [2, 0, 1, 5]],
    ['igual al año de nacimiento', [2, 0, 1, 8]],
  ])('descarta un PIN %s y prueba otro', (_caso, malo) => {
    expect(generarPinTarjeta(secuencia(...malo, 2, 5, 8, 0), 2018)).toBe('2580');
  });

  it('tres dígitos distintos ya no se consideran repetidos', () => {
    expect(generarPinTarjeta(secuencia(7, 7, 3, 9), 2018)).toBe('7739');
  });
});
