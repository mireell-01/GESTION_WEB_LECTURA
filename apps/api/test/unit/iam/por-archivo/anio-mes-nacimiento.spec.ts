import { describe, expect, it } from 'vitest';

import { DatoInvalidoError } from '../../../../src/modules/iam/domain/errors/errores-iam';
import {
  AnioMesNacimiento,
  EDAD_MAXIMA,
  EDAD_MINIMA,
} from '../../../../src/modules/iam/domain/value-objects/anio-mes-nacimiento';

/**
 * Nivel 1 — anio-mes-nacimiento.ts (RN-02: del menor solo se guarda año y mes; edad de 5 a 13 años).
 * Partición de equivalencia y valores límite con "hoy" fijo: 15 de octubre de 2026.
 */
const HOY = new Date(2026, 9, 15, 10);

describe('[IAM][Core][Fast] AnioMesNacimiento: mes y edad permitidos (RN-02)', () => {
  it.each([0, 13, -1, 1.5])('rechaza el mes %s (fuera de 1..12 o no entero)', (mes) => {
    expect(() => AnioMesNacimiento.de(2018, mes, HOY)).toThrow(DatoInvalidoError);
  });

  it.each([1, 12])('acepta el mes límite %s', (mes) => {
    expect(AnioMesNacimiento.de(2018, mes, HOY).mes).toBe(mes);
  });

  it('los límites de edad son 5 y 13 años', () => {
    expect([EDAD_MINIMA, EDAD_MAXIMA]).toEqual([5, 13]);
  });

  it.each([
    { caso: 'mínimo − 1 (4 años: cumple en noviembre)', anio: 2021, mes: 11, valido: false },
    { caso: 'mínimo (5 años justos)', anio: 2021, mes: 10, valido: true },
    { caso: 'mínimo + 1 (6 años)', anio: 2020, mes: 1, valido: true },
    { caso: 'máximo − 1 (12 años)', anio: 2013, mes: 12, valido: true },
    { caso: 'máximo (13 años)', anio: 2013, mes: 10, valido: true },
    { caso: 'máximo + 1 (14 años)', anio: 2012, mes: 10, valido: false },
  ])('valor límite de edad: $caso', ({ anio, mes, valido }) => {
    const crear = () => AnioMesNacimiento.de(anio, mes, HOY);
    if (valido) expect(crear().anio).toBe(anio);
    else expect(crear).toThrow(/de 5 a 13 años/);
  });

  it('rechaza un año que no es entero', () => {
    expect(() => AnioMesNacimiento.de(2018.5, 5, HOY)).toThrow(DatoInvalidoError);
  });
});

describe('[IAM][Menor][Fast] AnioMesNacimiento: edad y rango de lectura', () => {
  it('calcula la edad según si ya pasó el mes de cumpleaños', () => {
    expect(AnioMesNacimiento.de(2018, 10, HOY).edad(HOY)).toBe(8);
    expect(AnioMesNacimiento.de(2018, 11, HOY).edad(HOY)).toBe(7);
  });

  it('ubica la edad en su rango (R1 6-7, R2 8-9, R3 10-12)', () => {
    expect(AnioMesNacimiento.de(2019, 5, HOY).rangoEdad(HOY)).toBe('R1');
    expect(AnioMesNacimiento.de(2018, 5, HOY).rangoEdad(HOY)).toBe('R2');
    expect(AnioMesNacimiento.de(2015, 5, HOY).rangoEdad(HOY)).toBe('R3');
  });

  it('desde la base de datos se reconstruye sin volver a validar (el dato ya fue aceptado antes)', () => {
    const viejo = AnioMesNacimiento.desdePersistencia(2010, 3);
    expect([viejo.anio, viejo.mes]).toEqual([2010, 3]);
  });
});
