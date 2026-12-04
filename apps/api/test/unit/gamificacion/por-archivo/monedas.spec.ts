import { describe, expect, it } from 'vitest';

import { MonedasInsuficientesError, RecompensaYaCanjeadaError } from '../../../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { monedasDisponibles, PUNTOS_POR_MONEDA, validarCanje } from '../../../../src/modules/gamificacion/domain/services/monedas';

/** Nivel 1 — monedas.ts (RF-062): 1 moneda por cada 10 puntos; se gastan en canjes sin tocar los puntos ni el nivel. */
describe('[Gamificacion][Core][Fast] Monedas de recompensa (RF-062)', () => {
  it('una moneda por cada 10 puntos', () => {
    expect(PUNTOS_POR_MONEDA).toBe(10);
  });

  it.each([
    [0, 0, 0],
    [9, 0, 0],
    [10, 0, 1],
    [19, 0, 1],
    [20, 0, 2],
    [200, 5, 15],
    [200, 20, 0],
    [50, 9, 0],
  ])('valores límite: %i puntos y %i gastadas → %i disponibles (nunca negativo)', (puntosTotales, gastadas, disponibles) => {
    expect(monedasDisponibles({ puntosTotales, gastadas })).toBe(disponibles);
  });

  it('canjear con lo justo se puede; con una menos, avisa cuántas faltan', () => {
    expect(() => validarCanje({ puntosTotales: 50, gastadas: 0, yaEsTuya: false }, 5)).not.toThrow();
    expect(() => validarCanje({ puntosTotales: 49, gastadas: 0, yaEsTuya: false }, 5)).toThrow(MonedasInsuficientesError);
    try {
      validarCanje({ puntosTotales: 40, gastadas: 2, yaEsTuya: false }, 5);
    } catch (error) {
      expect((error as MonedasInsuficientesError).faltan).toBe(3);
    }
  });

  it('lo que ya es tuyo no se vuelve a canjear, aunque alcancen las monedas', () => {
    expect(() => validarCanje({ puntosTotales: 1000, gastadas: 0, yaEsTuya: true }, 5)).toThrow(RecompensaYaCanjeadaError);
  });
});
