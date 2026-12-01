import { describe, expect, it } from 'vitest';

import { esUuid, uuidV7 } from '../../../src/modules/shared-kernel/infrastructure/uuid';

/**
 * Nivel 1 — uuid.ts: identificadores UUID v7 (RFC 9562, SRS §7) ordenados por tiempo, y la guarda que reconoce un id
 * bien formado antes de consultar la base (partición de equivalencia y valores límite del largo).
 */
describe('[Compartido][Menor][Fast] UUID v7', () => {
  it('tiene el formato, la versión 7 y la variante RFC 9562', () => {
    const id = uuidV7();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('los primeros 48 bits son los milisegundos', () => {
    expect(uuidV7(0x0123456789ab).slice(0, 13)).toBe('01234567-89ab');
    expect(uuidV7(0).slice(0, 13)).toBe('00000000-0000');
  });

  it('ordenar por texto es ordenar por momento de creación', () => {
    const ids = [3_000, 1_000, 2_000].map((ms) => uuidV7(1_790_000_000_000 + ms));
    expect([...ids].sort()).toEqual([ids[1], ids[2], ids[0]]);
  });

  it('en el mismo milisegundo igual son distintos (74 bits al azar)', () => {
    const ids = new Set(Array.from({ length: 500 }, () => uuidV7(1_790_000_000_000)));
    expect(ids.size).toBe(500);
  });
});

describe('[Compartido][Menor][Fast] Reconocer un UUID', () => {
  it.each([uuidV7(), '0193a5f2-7c1e-7abc-8def-0123456789ab', '0193A5F2-7C1E-7ABC-8DEF-0123456789AB'])('%s es un UUID', (v) => {
    expect(esUuid(v)).toBe(true);
  });

  it.each([
    ['sin guiones', '0193a5f27c1e7abc8def0123456789ab'],
    ['35 caracteres', '0193a5f2-7c1e-7abc-8def-0123456789a'],
    ['37 caracteres', '0193a5f2-7c1e-7abc-8def-0123456789abc'],
    ['una letra que no es hexadecimal', '0193a5f2-7c1e-7abc-8def-0123456789ag'],
    ['texto cualquiera', 'no-existe'],
    ['vacío', ''],
    ['un número', 42],
    ['null', null],
  ])('no es un UUID: %s', (_caso, v) => {
    expect(esUuid(v)).toBe(false);
  });
});
