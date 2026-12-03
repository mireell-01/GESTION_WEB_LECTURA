import { describe, expect, it } from 'vitest';

import { MAX_LECTURAS_POR_MISION, MAX_MISIONES_POR_MUNDO } from '../../../../src/modules/aventura/application/dto/contrato-aventura';
import * as mision from '../../../../src/modules/aventura/domain/entities/mision';

/**
 * Nivel 1 — dto/contrato-aventura.ts: la interfaz HTTP valida con los mismos límites que el dominio, sin importarlo
 * directamente (ADR-001). Si el dominio cambia un límite, el formulario cambia con él.
 */
describe('[Aventura][Menor][Fast] Límites que la interfaz toma del dominio', () => {
  it('hasta 20 misiones por mundo y edad, y hasta 10 lecturas por misión (SRS §7)', () => {
    expect(MAX_MISIONES_POR_MUNDO).toBe(20);
    expect(MAX_LECTURAS_POR_MISION).toBe(10);
  });

  it('son los mismos valores del dominio', () => {
    expect(MAX_MISIONES_POR_MUNDO).toBe(mision.MAX_MISIONES_POR_MUNDO);
    expect(MAX_LECTURAS_POR_MISION).toBe(mision.MAX_LECTURAS_POR_MISION);
  });
});
