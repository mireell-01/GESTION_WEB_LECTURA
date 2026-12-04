import { describe, expect, it } from 'vitest';

import { MonedasInsuficientesError, RecompensaNoEsTuyaError, RecompensaYaCanjeadaError } from '../../../../src/modules/gamificacion/domain/errors/errores-gamificacion';
import { ErrorDeNegocio } from '../../../../src/modules/shared-kernel/public-api';

/** Nivel 1 — errores-gamificacion.ts (RF-062): los avisos de la tienda, en palabras de niño y como conflicto (409). */
describe('[Gamificacion][Menor][Fast] Errores de la tienda de recompensas (RF-062)', () => {
  it('faltan monedas: dice cuántas, en singular o plural, y lo deja en el detalle', () => {
    const una = new MonedasInsuficientesError(1);
    expect(una.message).toBe('Te faltan 1 moneda para esta recompensa');
    expect(new MonedasInsuficientesError(3).message).toBe('Te faltan 3 monedas para esta recompensa');
    expect(una).toBeInstanceOf(ErrorDeNegocio);
    expect(una).toMatchObject({ tipo: 'CONFLICTO', detalle: { faltan: 1 }, faltan: 1, name: 'MonedasInsuficientesError' });
  });

  it('ya canjeada y no es tuya: conflictos con su mensaje', () => {
    expect(new RecompensaYaCanjeadaError()).toMatchObject({ message: 'Esta recompensa ya es tuya', tipo: 'CONFLICTO', name: 'RecompensaYaCanjeadaError' });
    expect(new RecompensaNoEsTuyaError()).toMatchObject({ message: 'Primero canjea esta recompensa en la tienda', tipo: 'CONFLICTO', name: 'RecompensaNoEsTuyaError' });
  });
});
