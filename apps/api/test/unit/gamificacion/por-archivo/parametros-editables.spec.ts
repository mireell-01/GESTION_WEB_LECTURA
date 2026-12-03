import { describe, expect, it } from 'vitest';

import { PARAMETROS_POR_DEFECTO } from '../../../../src/modules/gamificacion/domain/services/parametros';
import { aJsonParametros, LIMITES, ParametrosInvalidosError, validarParametros } from '../../../../src/modules/gamificacion/domain/services/parametros-editables';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/**
 * Nivel 1 — parametros-editables.ts (RF-078): una versión nueva de los parámetros se publica completa y en rango, o no
 * se publica. Valores límite de cada rango y mensajes que dicen qué corregir.
 */
const CON_UMBRAL = ['PRIMERA_LECTURA', 'DETECTIVE_EVIDENCIAS'];
const valida = () => {
  const { version: _v, ...p } = structuredClone(PARAMETROS_POR_DEFECTO);
  return { ...p, insignias: { DETECTIVE_EVIDENCIAS: 3 } };
};
const errores = (entrada: unknown): string[] => {
  try {
    validarParametros(entrada, CON_UMBRAL);
    return [];
  } catch (error) {
    return ((error as ParametrosInvalidosError).detalle?.['errores'] as string[]) ?? [];
  }
};
const con = (cambio: (p: ReturnType<typeof valida>) => void) => {
  const p = valida();
  cambio(p);
  return p;
};

describe('[Gamificacion][Core][Fast] Validar una versión nueva de los parámetros (RF-078)', () => {
  it('los rangos admitidos', () => {
    expect(LIMITES).toMatchObject({ puntos: { min: 0, max: 500 }, topeDiario: { min: 10, max: 10_000 }, porcentajeRepeticion: { min: 0, max: 100 }, palabras: { min: 1, max: 100 } });
  });

  it('una versión completa y en rango se acepta tal cual', () => {
    expect(validarParametros(valida(), CON_UMBRAL)).toEqual(valida());
  });

  it.each([
    ['puntos en 0 (mínimo)', (p: ReturnType<typeof valida>) => (p.puntos.itemCorrecto = 0), true],
    ['puntos en 500 (máximo)', (p: ReturnType<typeof valida>) => (p.puntos.itemCorrecto = 500), true],
    ['puntos en 501', (p: ReturnType<typeof valida>) => (p.puntos.itemCorrecto = 501), false],
    ['puntos negativos', (p: ReturnType<typeof valida>) => (p.puntos.retoDelDia = -1), false],
    ['puntos con decimales', (p: ReturnType<typeof valida>) => (p.puntos.lecturaCompletada = 2.5), false],
    ['tope diario en 10', (p: ReturnType<typeof valida>) => (p.antiFarming.topeDiario = 10), true],
    ['tope diario en 9', (p: ReturnType<typeof valida>) => (p.antiFarming.topeDiario = 9), false],
    ['repetir al 100 %', (p: ReturnType<typeof valida>) => (p.antiFarming.porcentajeRepeticion = 100), true],
    ['repetir al 101 %', (p: ReturnType<typeof valida>) => (p.antiFarming.porcentajeRepeticion = 101), false],
    ['6 bonos de racha', (p: ReturnType<typeof valida>) => (p.puntos.racha = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6 }), true],
    ['7 bonos de racha', (p: ReturnType<typeof valida>) => (p.puntos.racha = { '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7 }), false],
    ['sin bonos de racha', (p: ReturnType<typeof valida>) => (p.puntos.racha = {}), false],
    ['racha de 365 días', (p: ReturnType<typeof valida>) => (p.puntos.racha = { '365': 1000 }), true],
    ['racha de 366 días', (p: ReturnType<typeof valida>) => (p.puntos.racha = { '366': 10 }), false],
    ['bono de racha de 1001', (p: ReturnType<typeof valida>) => (p.puntos.racha = { '3': 1001 }), false],
    ['días de racha que no son número', (p: ReturnType<typeof valida>) => (p.puntos.racha = { tres: 10 }), false],
    ['las mismas palabras en las dos edades', (p: ReturnType<typeof valida>) => (p.respuestasAbiertas = { palabrasMinimasR2: 7, palabrasMinimasR3: 7 }), true],
    ['menos palabras a los 10–12 que a los 6–9', (p: ReturnType<typeof valida>) => (p.respuestasAbiertas = { palabrasMinimasR2: 8, palabrasMinimasR3: 7 }), false],
    ['umbral de insignia en 1000', (p: ReturnType<typeof valida>) => (p.insignias = { PRIMERA_LECTURA: 1000 }), true],
    ['umbral de insignia en 0', (p: ReturnType<typeof valida>) => (p.insignias = { PRIMERA_LECTURA: 0 }), false],
    ['umbral a una insignia que no se gana contando', (p: ReturnType<typeof valida>) => (p.insignias = { MAESTRO_INFERENCIAS: 3 } as Record<string, number>), false],
    ['base del nivel lector en 9', (p: ReturnType<typeof valida>) => (p.nivelLector = { base: 9 }), false],
  ])('%s → válida: %s', (_caso, cambio, ok) => {
    expect(errores(con(cambio)).length === 0).toBe(ok);
  });

  it('si algo falla no se publica nada y dice qué corregir, sin repetir mensajes', () => {
    const p = con((x) => {
      x.puntos.racha = { '0': 5, '00': 5 };
      x.antiFarming.topeDiario = 1;
    });
    expect(() => validarParametros(p, CON_UMBRAL)).toThrow(ParametrosInvalidosError);
    const lista = errores(p);
    expect(lista).toContain('el tope de puntos por día debe ser un número entero entre 10 y 10000');
    expect(lista.filter((e) => e.startsWith('los días de cada bono de racha'))).toHaveLength(1);
    const error = new ParametrosInvalidosError(['a', 'b']);
    expect(error).toBeInstanceOf(ErrorDeNegocio);
    expect(error).toMatchObject({ message: 'Revisa los parámetros: a; b', tipo: 'VALIDACION' });
  });

  it('algo que no es un objeto da un error por cada valor que falta', () => {
    expect(errores('nada').length).toBeGreaterThanOrEqual(10);
    expect(errores([])).toEqual(errores(null));
  });

  it('se guarda con el formato de la versión 1 (el nivel lector como fórmula)', () => {
    const json = aJsonParametros(validarParametros(valida(), CON_UMBRAL));
    expect(json).toEqual({
      puntos: PARAMETROS_POR_DEFECTO.puntos,
      antiFarming: PARAMETROS_POR_DEFECTO.antiFarming,
      nivelLector: { umbral: '100 * n * (n + 1) / 2' },
      respuestasAbiertas: PARAMETROS_POR_DEFECTO.respuestasAbiertas,
      insignias: { DETECTIVE_EVIDENCIAS: 3 },
    });
  });
});
