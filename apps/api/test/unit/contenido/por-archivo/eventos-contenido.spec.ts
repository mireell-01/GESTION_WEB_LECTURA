import { describe, expect, it } from 'vitest';

import { EVENTOS_CONTENIDO } from '../../../../src/modules/contenido/domain/events/eventos-contenido';

/** Nivel 1 — eventos-contenido.ts: nombres únicos con el prefijo del módulo. */
describe('[Contenido][Menor][Fast] Eventos de Contenido', () => {
  it('son únicos y llevan el prefijo "contenido."', () => {
    const nombres = Object.values(EVENTOS_CONTENIDO);
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const n of nombres) expect(n).toMatch(/^contenido\.[A-Z][A-Za-z]+$/);
    expect(EVENTOS_CONTENIDO.VERSION_PUBLICADA).toBe('contenido.VersionLecturaPublicada');
  });
});
