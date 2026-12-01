import { describe, expect, it } from 'vitest';

import { esHabilidad, HABILIDADES, NOMBRE_HABILIDAD } from '../../../src/modules/shared-kernel/domain/value-objects/habilidad';

/**
 * Nivel 1 — habilidad.ts: las 5 habilidades lectoras del SRS (§3.0) y la guarda que valida un dato que llega de afuera
 * (partición de equivalencia: válidas, de otro caso, de otro tipo).
 */
describe('[Compartido][Menor][Fast] Habilidades lectoras', () => {
  it('son 5, en el orden del SRS, y cada una tiene su nombre', () => {
    expect(HABILIDADES).toEqual(['LIT', 'INF', 'VOC', 'CRI', 'ARG']);
    expect(Object.keys(NOMBRE_HABILIDAD)).toEqual([...HABILIDADES]);
    expect(NOMBRE_HABILIDAD.INF).toBe('Inferencias');
  });

  it.each(HABILIDADES)('%s es una habilidad', (h) => {
    expect(esHabilidad(h)).toBe(true);
  });

  it.each([['lit'], ['LITERAL'], [''], [null], [undefined], [1], [['LIT']]])('%j no es una habilidad', (valor) => {
    expect(esHabilidad(valor)).toBe(false);
  });
});
