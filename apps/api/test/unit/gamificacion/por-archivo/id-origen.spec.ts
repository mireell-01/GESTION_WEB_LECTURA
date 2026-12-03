import { describe, expect, it } from 'vitest';

import { idDeterminista } from '../../../../src/modules/gamificacion/domain/services/id-origen';

/**
 * Nivel 1 — id-origen.ts: un logro sin id propio (subir de nivel, una racha, un mundo) siempre produce el mismo UUID v8,
 * así el libro de puntos lo rechaza si llega dos veces.
 */
const UUID_V8 = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('[Gamificacion][Core][Fast] Identificador determinista de un logro', () => {
  it('mismo logro, mismo id; con formato UUID versión 8 y variante RFC 9562', () => {
    const id = idDeterminista('racha', 'nino-1', '2026-12-02');
    expect(id).toBe(idDeterminista('racha', 'nino-1', '2026-12-02'));
    expect(id).toMatch(UUID_V8);
  });

  it('cambia con cualquier parte, con el orden y con dónde se cortan las partes', () => {
    const base = idDeterminista('nivel', 'nino-1', 'INF', 'A');
    expect(idDeterminista('nivel', 'nino-2', 'INF', 'A')).not.toBe(base);
    expect(idDeterminista('nivel', 'nino-1', 'INF', 'AD')).not.toBe(base);
    expect(idDeterminista('nino-1', 'nivel', 'INF', 'A')).not.toBe(base);
    expect(idDeterminista('ab', 'c')).not.toBe(idDeterminista('a', 'bc'));
  });

  it('aun sin partes da un UUID válido', () => {
    expect(idDeterminista()).toMatch(UUID_V8);
  });
});
