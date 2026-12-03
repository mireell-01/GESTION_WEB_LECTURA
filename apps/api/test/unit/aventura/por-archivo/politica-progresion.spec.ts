import { describe, expect, it } from 'vitest';

import type { AvanceLectura } from '../../../../src/modules/shared-kernel/public-api';
import {
  avanzarEstado,
  estadoSegunAvance,
  evaluarUmbral,
  MISIONES_PARA_DESBLOQUEAR,
  mundoInicial,
  UMBRAL_MAESTRIA,
} from '../../../../src/modules/aventura/domain/services/politica-progresion';

/**
 * Nivel 1 — politica-progresion.ts (RF-031 a RF-033, RN-09): mundo inicial tras el diagnóstico, umbral para abrir el
 * siguiente mundo y estado de cada misión. Valores límite en 64/65 y en 2/3 misiones.
 */
const todas = (valor: number) => ({ LIT: valor, INF: valor, VOC: valor, CRI: valor, ARG: valor });

describe('[Aventura][Core][Fast] Política de progresión (RF-031 a RF-033, RN-09)', () => {
  it('umbral de 65 y 3 misiones', () => {
    expect([UMBRAL_MAESTRIA, MISIONES_PARA_DESBLOQUEAR]).toEqual([65, 3]);
  });

  it.each([
    [{ ...todas(0), LIT: 65, VOC: 65 }, 2],
    [{ ...todas(0), LIT: 64, VOC: 100 }, 1],
    [{ ...todas(0), LIT: 100, VOC: 64.9 }, 1],
    [todas(100), 2],
    [null, 1],
  ])('mundo inicial con %o → %i (nunca más allá del 2)', (maestrias, mundo) => {
    expect(mundoInicial(maestrias)).toBe(mundo);
  });

  it('abre el siguiente mundo solo con todas las habilidades foco en 65 o más y 3 misiones', () => {
    expect(evaluarUmbral(['LIT', 'VOC'], todas(65), 3)).toEqual({ cumple: true, habilidadesPendientes: [], misionesFaltantes: 0 });
    expect(evaluarUmbral(['LIT', 'VOC'], { ...todas(65), VOC: 64 }, 3)).toEqual({ cumple: false, habilidadesPendientes: ['VOC'], misionesFaltantes: 0 });
    expect(evaluarUmbral(['LIT', 'VOC'], todas(90), 2)).toEqual({ cumple: false, habilidadesPendientes: [], misionesFaltantes: 1 });
    expect(evaluarUmbral(['LIT', 'VOC'], todas(90), 7)).toMatchObject({ cumple: true, misionesFaltantes: 0 });
  });

  it('sin maestría conocida no abre nada y todas las habilidades foco quedan pendientes', () => {
    expect(evaluarUmbral(['INF', 'VOC'], null, 5)).toEqual({ cumple: false, habilidadesPendientes: ['INF', 'VOC'], misionesFaltantes: 0 });
  });

  it('estado de una misión según el avance de sus lecturas', () => {
    const avance = new Map<string, AvanceLectura>([['a', 'FINALIZADA'], ['b', 'EN_CURSO']]);
    expect(estadoSegunAvance([], avance)).toBe('PENDIENTE');
    expect(estadoSegunAvance(['c'], avance)).toBe('PENDIENTE');
    expect(estadoSegunAvance(['a', 'c'], avance)).toBe('EN_CURSO');
    expect(estadoSegunAvance(['b'], avance)).toBe('EN_CURSO');
    expect(estadoSegunAvance(['a'], avance)).toBe('COMPLETADA');
  });

  it('el estado de una misión solo avanza', () => {
    expect(avanzarEstado('PENDIENTE', 'EN_CURSO')).toBe('EN_CURSO');
    expect(avanzarEstado('EN_CURSO', 'COMPLETADA')).toBe('COMPLETADA');
    expect(avanzarEstado('COMPLETADA', 'EN_CURSO')).toBe('COMPLETADA');
    expect(avanzarEstado('EN_CURSO', 'PENDIENTE')).toBe('EN_CURSO');
    expect(avanzarEstado('PENDIENTE', 'PENDIENTE')).toBe('PENDIENTE');
  });
});
